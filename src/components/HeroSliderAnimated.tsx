import { useCallback, useEffect, useMemo, useRef, useState, type TransitionEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { HeroSliderLegacyBackup, type HeroSlideItem } from './HeroSliderLegacyBackup';

/**
 * ROLLBACK TOGGLE:
 * Set ENABLE_HERO_SLIDER_ANIMATION to `false` to immediately disable the sliding
 * animation and restore the exact previous hero implementation.
 */
export const ENABLE_HERO_SLIDER_ANIMATION = true;

const HERO_HOLD_DURATION_MS = 4500;
const HERO_SLIDE_DURATION_MS = 1500;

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

  const trackIndexRef = useRef(1);
  const isTransitioningRef = useRef(false);
  const isHoveredRef = useRef(false);
  const isMountedRef = useRef(true);
  const holdTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const rafRef1 = useRef<number | null>(null);
  const rafRef2 = useRef<number | null>(null);
  const transitionGenRef = useRef(0);

  const activeDot = ((trackIndex - 1) % count + count) % count;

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

  const clearRafs = useCallback(() => {
    if (rafRef1.current !== null) {
      window.cancelAnimationFrame(rafRef1.current);
      rafRef1.current = null;
    }
    if (rafRef2.current !== null) {
      window.cancelAnimationFrame(rafRef2.current);
      rafRef2.current = null;
    }
  }, []);

  const scheduleHold = useCallback(
    (advanceFn: () => void) => {
      clearHoldTimer();
      if (!isMountedRef.current || isHoveredRef.current || document.hidden) return;
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        if (!isMountedRef.current || isHoveredRef.current || document.hidden) return;
        advanceFn();
      }, HERO_HOLD_DURATION_MS);
    },
    [clearHoldTimer]
  );

  // Store the slideTo ref so hold timers always call the latest handler without stale closures.
  const slideToRef = useRef<(target: number) => void>(() => {});

  const finishTransition = useCallback(
    (gen: number, landedIndex: number) => {
      if (!isMountedRef.current || gen !== transitionGenRef.current) return;
      clearFallbackTimer();
      isTransitioningRef.current = false;

      const scheduleNextAuto = () => {
        scheduleHold(() => {
          slideToRef.current(trackIndexRef.current + 1);
        });
      };

      // Silently snap from boundary clone to its matching real slide with transition off.
      if (landedIndex === 0 || landedIndex === count + 1) {
        const realIndex = landedIndex === 0 ? count : 1;
        clearRafs();
        setUseTransition(false);
        trackIndexRef.current = realIndex;
        setTrackIndex(realIndex);

        rafRef1.current = window.requestAnimationFrame(() => {
          rafRef1.current = null;
          rafRef2.current = window.requestAnimationFrame(() => {
            rafRef2.current = null;
            if (!isMountedRef.current) return;
            setUseTransition(true);
            scheduleNextAuto();
          });
        });
        return;
      }

      scheduleNextAuto();
    },
    [clearFallbackTimer, clearRafs, count, scheduleHold]
  );

  const slideTo = useCallback(
    (target: number) => {
      if (!isMountedRef.current) return;
      clearHoldTimer();
      clearFallbackTimer();
      clearRafs();

      // If already on the requested target and not moving, just reset the hold timer.
      if (target === trackIndexRef.current && !isTransitioningRef.current) {
        scheduleHold(() => {
          slideToRef.current(trackIndexRef.current + 1);
        });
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

      // Fallback completes cleanly even if transitionend is skipped (e.g. reduced motion).
      fallbackTimerRef.current = window.setTimeout(() => {
        finishTransition(gen, clampedTarget);
      }, HERO_SLIDE_DURATION_MS + 120);
    },
    [clearFallbackTimer, clearHoldTimer, clearRafs, count, finishTransition, scheduleHold]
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

  const handleMouseEnter = () => {
    isHoveredRef.current = true;
    clearHoldTimer();
  };

  const handleMouseLeave = () => {
    isHoveredRef.current = false;
    if (!isTransitioningRef.current && !document.hidden) {
      scheduleHold(() => {
        slideToRef.current(trackIndexRef.current + 1);
      });
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    scheduleHold(() => {
      slideToRef.current(trackIndexRef.current + 1);
    });

    const handleVisibilityChange = () => {
      if (document.hidden) {
        clearHoldTimer();
        clearFallbackTimer();
        clearRafs();
        transitionGenRef.current += 1;
        isTransitioningRef.current = false;

        // If hidden mid-slide on a clone frame, normalize cleanly to its real slide.
        if (trackIndexRef.current === 0 || trackIndexRef.current === count + 1) {
          const realIndex = trackIndexRef.current === 0 ? count : 1;
          setUseTransition(false);
          trackIndexRef.current = realIndex;
          setTrackIndex(realIndex);
        }
      } else {
        setUseTransition(true);
        if (!isHoveredRef.current) {
          scheduleHold(() => {
            slideToRef.current(trackIndexRef.current + 1);
          });
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isMountedRef.current = false;
      clearHoldTimer();
      clearFallbackTimer();
      clearRafs();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [clearFallbackTimer, clearHoldTimer, clearRafs, count, scheduleHold]);

  return (
    <section
      className="w-full overflow-hidden bg-white border-b border-[#F4C4CF]"
      aria-roledescription="carousel"
      aria-label="Cake Plus featured banners"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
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
