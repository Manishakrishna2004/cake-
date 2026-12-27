import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type TransitionEvent,
} from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { HeroSliderLegacyBackup, type HeroSlideItem } from './HeroSliderLegacyBackup';

/**
 * ROLLBACK TOGGLE:
 * Set ENABLE_HERO_SLIDER_ANIMATION to `false` to immediately disable the sliding
 * animation and restore the exact previous hero implementation.
 */
export const ENABLE_HERO_SLIDER_ANIMATION = true;

const HERO_HOLD_DURATION_MS = 3000;
const HERO_SLIDE_DURATION_MS = 900;

interface HeroSliderAnimatedProps {
  slides: readonly HeroSlideItem[];
}

export function HeroSliderAnimated({ slides }: HeroSliderAnimatedProps) {
  if (!ENABLE_HERO_SLIDER_ANIMATION || slides.length <= 1) {
    return <HeroSliderLegacyBackup slides={slides} />;
  }

  return <HeroSlidingTrack slides={slides} />;
}

function HeroSlidingTrack({ slides }: HeroSliderAnimatedProps) {
  const count = slides.length;

  // Seamless looping track: [clone of last, slide 0, slide 1, slide 2, clone of first]
  const trackSlides = useMemo<HeroSlideItem[]>(
    () => [slides[count - 1], ...slides, slides[0]],
    [slides, count]
  );

  // Track starts on index 1 (first real image).
  const [trackIndex, setTrackIndex] = useState(1);
  const [useTransition, setUseTransition] = useState(true);

  const sectionRef = useRef<HTMLElement | null>(null);
  const trackIndexRef = useRef(1);
  const isTransitioningRef = useRef(false);
  const isHoveredRef = useRef(false);
  const isMountedRef = useRef(true);
  const holdTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const snapTimerRef = useRef<number | null>(null);
  const rafRef1 = useRef<number | null>(null);
  const rafRef2 = useRef<number | null>(null);
  const transitionGenRef = useRef(0);

  const activeDot = (((trackIndex - 1) % count) + count) % count;

  const isActuallyHovered = useCallback((): boolean => {
    const el = sectionRef.current;
    if (!el) return false;
    try {
      return el.matches(':hover');
    } catch {
      return isHoveredRef.current;
    }
  }, []);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const clearSnapTimers = useCallback(() => {
    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    if (rafRef1.current !== null) {
      window.cancelAnimationFrame(rafRef1.current);
      rafRef1.current = null;
    }
    if (rafRef2.current !== null) {
      window.cancelAnimationFrame(rafRef2.current);
      rafRef2.current = null;
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    clearHoldTimer();
    clearFallbackTimer();
    clearSnapTimers();
  }, [clearFallbackTimer, clearHoldTimer, clearSnapTimers]);

  // Ref holds the latest slideTo function so timers never capture stale closures.
  const slideToRef = useRef<(target: number) => void>(() => {});

  const scheduleHold = useCallback(
    (forceReset = false) => {
      if (forceReset) {
        clearHoldTimer();
      } else if (holdTimerRef.current !== null) {
        // Prevent duplicate hold timers.
        return;
      }

      if (!isMountedRef.current || document.hidden || isTransitioningRef.current) return;

      // Never let a stale hover flag permanently freeze autoplay.
      if (isHoveredRef.current && !isActuallyHovered()) {
        isHoveredRef.current = false;
      }
      if (isHoveredRef.current) return;

      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        if (!isMountedRef.current || document.hidden || isTransitioningRef.current) return;
        if (isHoveredRef.current && !isActuallyHovered()) {
          isHoveredRef.current = false;
        }
        if (isHoveredRef.current) return;
        slideToRef.current(trackIndexRef.current + 1);
      }, HERO_HOLD_DURATION_MS);
    },
    [clearHoldTimer, isActuallyHovered]
  );

  const completeCloneSnap = useCallback(
    (gen: number) => {
      if (!isMountedRef.current || gen !== transitionGenRef.current) return;
      clearSnapTimers();
      setUseTransition(true);
      isTransitioningRef.current = false;
      scheduleHold(true);
    },
    [clearSnapTimers, scheduleHold]
  );

  const finishTransition = useCallback(
    (gen: number, landedIndex: number) => {
      if (!isMountedRef.current || gen !== transitionGenRef.current) return;
      clearFallbackTimer();

      // Silently snap from boundary clone to its matching real slide with transition disabled.
      if (landedIndex === 0 || landedIndex === count + 1) {
        const realIndex = landedIndex === 0 ? count : 1;
        clearSnapTimers();
        setUseTransition(false);
        trackIndexRef.current = realIndex;
        setTrackIndex(realIndex);

        // Complete snap via rAF when painting, or via timeout fallback if rAF is throttled
        // (e.g. hero scrolled offscreen or tab transitioning).
        rafRef1.current = window.requestAnimationFrame(() => {
          rafRef1.current = null;
          rafRef2.current = window.requestAnimationFrame(() => {
            rafRef2.current = null;
            completeCloneSnap(gen);
          });
        });
        snapTimerRef.current = window.setTimeout(() => {
          completeCloneSnap(gen);
        }, 80);
        return;
      }

      isTransitioningRef.current = false;
      scheduleHold(true);
    },
    [clearFallbackTimer, clearSnapTimers, completeCloneSnap, count, scheduleHold]
  );

  const slideTo = useCallback(
    (target: number) => {
      if (!isMountedRef.current) return;
      clearAllTimers();

      // If already resting on the requested slide, just reset the hold timer cleanly.
      if (target === trackIndexRef.current && !isTransitioningRef.current) {
        scheduleHold(true);
        return;
      }

      // Guard against overshooting boundary clones during rapid clicks.
      const clampedTarget = Math.max(0, Math.min(count + 1, target));
      const gen = transitionGenRef.current + 1;
      transitionGenRef.current = gen;
      isTransitioningRef.current = true;
      setUseTransition(true);
      trackIndexRef.current = clampedTarget;
      setTrackIndex(clampedTarget);

      // Guaranteed completion fallback when transitionend is skipped (offscreen/reduced motion).
      fallbackTimerRef.current = window.setTimeout(() => {
        finishTransition(gen, clampedTarget);
      }, HERO_SLIDE_DURATION_MS + 80);
    },
    [clearAllTimers, count, finishTransition, scheduleHold]
  );

  slideToRef.current = slideTo;

  const handleTrackTransitionEnd = (e: TransitionEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.propertyName !== 'transform') return;
    if (!isTransitioningRef.current) return;
    finishTransition(transitionGenRef.current, trackIndexRef.current);
  };

  const handlePrev = () => {
    if (trackIndexRef.current <= 0) return;
    slideTo(trackIndexRef.current - 1);
  };

  const handleNext = () => {
    if (trackIndexRef.current >= count + 1) return;
    slideTo(trackIndexRef.current + 1);
  };

  const handleDot = (dotIdx: number) => {
    const targetTrack = dotIdx + 1;
    slideTo(targetTrack);
  };

  const handlePointerEnter = (e: PointerEvent<HTMLElement>) => {
    // Only pause on true mouse hover; touch taps should never leave autoplay stuck.
    if (e.pointerType !== 'mouse') return;
    isHoveredRef.current = true;
    clearHoldTimer();
  };

  const handlePointerLeave = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    isHoveredRef.current = false;
    if (!isTransitioningRef.current && !document.hidden) {
      scheduleHold(true);
    }
  };

  useEffect(() => {
    // Reset lifecycle flags cleanly on every mount (including route return & StrictMode remount).
    isMountedRef.current = true;
    isTransitioningRef.current = false;
    isHoveredRef.current = isActuallyHovered();
    transitionGenRef.current += 1;

    // Normalize boundary clone if somehow present on remount.
    if (trackIndexRef.current === 0 || trackIndexRef.current === count + 1) {
      const realIndex = trackIndexRef.current === 0 ? count : 1;
      setUseTransition(false);
      trackIndexRef.current = realIndex;
      setTrackIndex(realIndex);
      setUseTransition(true);
    }

    scheduleHold(true);

    const resumeIfNeeded = () => {
      if (!isMountedRef.current || document.hidden) return;
      const hoveredNow = isActuallyHovered();
      if (isHoveredRef.current !== hoveredNow) {
        isHoveredRef.current = hoveredNow;
      }
      if (hoveredNow) {
        clearHoldTimer();
        return;
      }
      if (!isTransitioningRef.current) {
        setUseTransition(true);
        scheduleHold(false);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        clearAllTimers();
        transitionGenRef.current += 1;
        isTransitioningRef.current = false;

        if (trackIndexRef.current === 0 || trackIndexRef.current === count + 1) {
          const realIndex = trackIndexRef.current === 0 ? count : 1;
          setUseTransition(false);
          trackIndexRef.current = realIndex;
          setTrackIndex(realIndex);
        }
      } else {
        isHoveredRef.current = isActuallyHovered();
        setUseTransition(true);
        scheduleHold(true);
      }
    };

    // Scrolling NEVER pauses autoplay — this only clears stale mouse-hover flags
    // when a banner scrolls out from under a stationary pointer.
    const handleScrollOrResize = () => {
      if (!isHoveredRef.current) return;
      if (!isActuallyHovered()) {
        isHoveredRef.current = false;
        resumeIfNeeded();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', resumeIfNeeded);
    window.addEventListener('pageshow', resumeIfNeeded);
    window.addEventListener('scroll', handleScrollOrResize, { passive: true });
    window.addEventListener('resize', handleScrollOrResize, { passive: true });

    return () => {
      isMountedRef.current = false;
      transitionGenRef.current += 1;
      isTransitioningRef.current = false;
      isHoveredRef.current = false;
      clearAllTimers();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', resumeIfNeeded);
      window.removeEventListener('pageshow', resumeIfNeeded);
      window.removeEventListener('scroll', handleScrollOrResize);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [clearAllTimers, clearHoldTimer, count, isActuallyHovered, scheduleHold]);

  return (
    <section
      ref={sectionRef}
      className="w-full overflow-hidden bg-white border-b border-[#F4C4CF]"
      aria-roledescription="carousel"
      aria-label="Cake Plus featured banners"
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      <div className="max-w-[1680px] mx-auto relative aspect-[1000/420] min-h-[220px] sm:min-h-[340px] overflow-hidden">
        {/* === HERO SLIDER ANIMATION TRACK === */}
        <div
          onTransitionEnd={handleTrackTransitionEnd}
          className={`cp-hero-track ${useTransition ? 'cp-hero-track-animated' : 'cp-hero-track-instant'}`}
          style={{ transform: `translate3d(-${trackIndex * 100}%, 0, 0)` }}
        >
          {trackSlides.map((slide, idx) => (
            <div
              key={`${slide.image}-${idx}`}
              aria-hidden={idx !== trackIndex}
              className="w-full h-full shrink-0"
            >
              <img
                src={slide.image}
                alt={slide.alt}
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={handlePrev}
          aria-label="Previous slide"
          className="hidden sm:flex absolute left-4 lg:left-6 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/90 text-[#303030] hover:bg-[#E34F4D] hover:text-white items-center justify-center shadow-md cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={handleNext}
          aria-label="Next slide"
          className="hidden sm:flex absolute right-4 lg:right-6 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/90 text-[#303030] hover:bg-[#E34F4D] hover:text-white items-center justify-center shadow-md cursor-pointer transition-colors"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2">
          {slides.map((s, i) => (
            <button
              key={s.image}
              type="button"
              onClick={() => handleDot(i)}
              aria-label={`Show slide ${i + 1}`}
              aria-current={i === activeDot ? 'true' : undefined}
              className={`h-2.5 rounded-full transition-all cursor-pointer ${
                i === activeDot ? 'w-7 bg-[#E34F4D]' : 'w-2.5 bg-white/80 hover:bg-white'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
