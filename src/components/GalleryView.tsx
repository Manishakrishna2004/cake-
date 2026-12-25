import { useCallback, useEffect, useRef, useState } from 'react';
import { Cake, ChevronLeft, ChevronRight, Expand, X } from 'lucide-react';
import {
  CUSTOMIZED_CAKE_GALLERY,
  GALLERY_CATEGORY,
  type GalleryPhoto,
} from '../lib/galleryData';
import type { AppView } from '../types/bakery';

interface GalleryViewProps {
  onNavigate: (view: AppView, category?: string) => void;
  photos?: GalleryPhoto[];
}

export function GalleryView({
  onNavigate,
  photos = CUSTOMIZED_CAKE_GALLERY,
}: GalleryViewProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [isClosing, setIsClosing] = useState(false);
  const [fullImageLoaded, setFullImageLoaded] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const activePhoto = selectedIndex !== null ? photos[selectedIndex] ?? null : null;

  const openPhoto = useCallback((index: number) => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsClosing(false);
    setFullImageLoaded(false);
    setSelectedIndex(index);
  }, []);

  const closeViewer = useCallback(() => {
    if (selectedIndex === null || isClosing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setSelectedIndex(null);
      setIsClosing(false);
      setFullImageLoaded(false);
      return;
    }
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setSelectedIndex(null);
      setIsClosing(false);
      setFullImageLoaded(false);
      closeTimerRef.current = null;
    }, 160);
  }, [selectedIndex, isClosing]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const showPrev = useCallback(() => {
    if (photos.length === 0) return;
    setFullImageLoaded(false);
    setSelectedIndex((prev) =>
      prev === null ? 0 : (prev - 1 + photos.length) % photos.length
    );
  }, [photos.length]);

  const showNext = useCallback(() => {
    if (photos.length === 0) return;
    setFullImageLoaded(false);
    setSelectedIndex((prev) => (prev === null ? 0 : (prev + 1) % photos.length));
  }, [photos.length]);

  // Keyboard navigation (ArrowLeft, ArrowRight, Escape) & scroll lock
  useEffect(() => {
    if (selectedIndex === null) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        showPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        showNext();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeViewer();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedIndex, showPrev, showNext, closeViewer]);

  return (
    <div className="bg-[#FFDBE2] cp-page-fade">
      {/* Page Hero Band */}
      <section className="bg-white border-b border-[#F4C4CF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 text-center">
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#E34F4D] mb-3">
            Our Cake Collection
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] leading-[1.08] text-[#303030] max-w-3xl mx-auto">
            Customized Cakes
          </h1>
          <p className="mt-4 text-sm sm:text-base text-[#4A4A4A] max-w-2xl mx-auto leading-relaxed">
            Explore the customized cakes we&apos;ve created for birthdays, weddings, anniversaries
            and every special celebration.
          </p>

          {/* Single Category Indicator — no unrelated filters */}
          <div className="mt-8 inline-flex flex-col items-center">
            <span className="text-xs sm:text-sm font-semibold tracking-wide text-[#E34F4D] px-4 py-1.5">
              {GALLERY_CATEGORY}
            </span>
            <span className="w-16 h-[2px] rounded-full bg-[#E34F4D]" />
          </div>
        </div>
      </section>

      {/* Responsive Static Masonry Gallery Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        {photos.length === 0 ? (
          <div className="bg-white border border-[#F4C4CF] rounded-3xl p-12 text-center shadow-xs max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF0F3] text-[#E34F4D] flex items-center justify-center mx-auto mb-4">
              <Cake className="w-6 h-6" />
            </div>
            <h2 className="font-display text-2xl text-[#303030]">Gallery Coming Soon</h2>
            <p className="mt-2 text-sm text-[#4A4A4A]">
              Our authentic customized cake photographs are being prepared for this collection.
            </p>
          </div>
        ) : (
          <div className="columns-1 sm:columns-2 lg:columns-3 gap-5 sm:gap-6">
            {photos.map((photo, index) => (
              <figure
                key={photo.id}
                className="break-inside-avoid mb-5 sm:mb-6 bg-white rounded-2xl border border-[#F4C4CF]/80 shadow-xs p-2.5 sm:p-3 group"
              >
                <button
                  type="button"
                  onClick={() => openPhoto(index)}
                  className="relative block w-full overflow-hidden rounded-xl bg-[#FFF7F8] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#E34F4D] focus:ring-offset-2"
                  aria-label={`View full-size photo: ${photo.title}`}
                >
                  <img
                    src={photo.thumbnailSrc}
                    alt={photo.alt}
                    width={photo.width}
                    height={photo.height}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-auto block transition-transform duration-200 ease-out group-hover:scale-[1.02]"
                  />
                  <span className="opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 ease-out flex absolute bottom-3 right-3 w-9 h-9 rounded-full bg-white/95 border border-[#F4C4CF] text-[#E34F4D] shadow-sm items-center justify-center">
                    <Expand className="w-4 h-4" />
                  </span>
                </button>
                <figcaption className="flex items-center justify-between gap-3 pt-3 px-1 pb-0.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#303030] truncate">{photo.title}</p>
                    <p className="text-[11px] text-[#6E6E6E]">{photo.category}</p>
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-[#E34F4D] shrink-0 tabular-nums">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        )}

        {/* Custom Cake Invitation Card */}
        <div className="mt-14 bg-white border border-[#F4C4CF] rounded-3xl p-8 sm:p-10 shadow-xs flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="text-center md:text-left max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E34F4D] mb-2">
              Made to Order
            </p>
            <h2 className="font-display text-2xl sm:text-3xl text-[#303030]">
              Want a Customized Cake for Your Celebration?
            </h2>
            <p className="mt-2 text-sm text-[#4A4A4A] leading-relaxed">
              Share your theme, flavour, weight, or reference photo and our bakers will craft a
              fresh cake tailored to your special day.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('custom-cake')}
            className="px-6 py-3.5 rounded-xl bg-[#E34F4D] text-white text-sm font-semibold hover:bg-[#c93e3c] transition-colors duration-150 ease-out shadow-xs whitespace-nowrap inline-flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Cake className="w-4 h-4" />
            Design a Custom Cake
          </button>
        </div>
      </section>

      {/* Full-Size Lightbox Viewer with subtle fade-in/out */}
      {activePhoto && selectedIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activePhoto.title}
          onClick={closeViewer}
          className={`fixed inset-0 z-50 bg-[#FFF5F7]/95 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8 ${
            isClosing ? 'cp-lightbox-out' : 'cp-lightbox-in'
          }`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative bg-white border border-[#F4C4CF] rounded-3xl shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#FFDBE2] bg-white shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E34F4D]">
                  {activePhoto.category} ·{' '}
                  <span className="font-mono tabular-nums">
                    {String(selectedIndex + 1).padStart(2, '0')} /{' '}
                    {String(photos.length).padStart(2, '0')}
                  </span>
                </p>
                <h2 className="font-display text-lg sm:text-xl text-[#303030] truncate">
                  {activePhoto.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeViewer}
                aria-label="Close full-size viewer"
                className="w-9 h-9 rounded-full bg-[#FFF7F8] border border-[#F4C4CF] text-[#303030] hover:bg-[#E34F4D] hover:text-white hover:border-[#E34F4D] transition-colors duration-150 ease-out flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Image Stage — instant display, original aspect ratio */}
            <div className="relative flex-1 min-h-0 bg-[#FFF7F8] flex items-center justify-center p-4 sm:p-6 overflow-hidden">
              {photos.length > 1 && (
                <button
                  type="button"
                  onClick={showPrev}
                  aria-label="Previous cake photograph"
                  className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white border border-[#F4C4CF] text-[#303030] hover:bg-[#E34F4D] hover:text-white hover:border-[#E34F4D] transition-colors duration-150 ease-out shadow-sm flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <div className="relative flex items-center justify-center max-w-full max-h-[68vh]">
                {!fullImageLoaded && (
                  <img
                    src={activePhoto.thumbnailSrc}
                    alt=""
                    aria-hidden="true"
                    className="max-w-full max-h-[68vh] w-auto h-auto object-contain rounded-2xl shadow-sm"
                  />
                )}
                <img
                  key={activePhoto.id}
                  src={activePhoto.originalSrc}
                  alt={activePhoto.alt}
                  decoding="async"
                  onLoad={() => setFullImageLoaded(true)}
                  className={`max-w-full max-h-[68vh] w-auto h-auto object-contain rounded-2xl shadow-sm ${
                    fullImageLoaded ? 'block' : 'hidden'
                  }`}
                />
              </div>

              {photos.length > 1 && (
                <button
                  type="button"
                  onClick={showNext}
                  aria-label="Next cake photograph"
                  className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white border border-[#F4C4CF] text-[#303030] hover:bg-[#E34F4D] hover:text-white hover:border-[#E34F4D] transition-colors duration-150 ease-out shadow-sm flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Bottom Controls Hint */}
            <div className="flex items-center justify-between gap-4 px-5 py-3 border-t border-[#FFDBE2] bg-white text-xs text-[#6E6E6E] shrink-0">
              <span>Use ← / → arrow keys to browse · Esc to close</span>
              {photos.length > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={showPrev}
                    className="px-3 py-1 rounded-lg border border-[#F4C4CF] text-[#303030] font-semibold hover:border-[#E34F4D] hover:text-[#E34F4D] transition-colors duration-150 ease-out cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={showNext}
                    className="px-3 py-1 rounded-lg border border-[#F4C4CF] text-[#303030] font-semibold hover:border-[#E34F4D] hover:text-[#E34F4D] transition-colors duration-150 ease-out cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
