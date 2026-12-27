import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SafeImage } from './SafeImage';

export interface HeroSlideItem {
  image: string;
  alt: string;
}

interface HeroSliderLegacyBackupProps {
  slides: readonly HeroSlideItem[];
}

/**
 * Exact backup of the previous Cake+ homepage hero slider implementation.
 * Automatically rendered whenever ENABLE_HERO_SLIDER_ANIMATION is set to false.
 */
export function HeroSliderLegacyBackup({ slides }: HeroSliderLegacyBackupProps) {
  const [slideIdx, setSlideIdx] = useState(0);

  return (
    <section className="w-full overflow-hidden bg-white border-b border-[#F4C4CF]">
      <div className="max-w-[1680px] mx-auto relative aspect-[1000/420] min-h-[220px] sm:min-h-[340px]">
        <SafeImage
          src={slides[slideIdx].image}
          alt={slides[slideIdx].alt}
          className="w-full h-full object-cover"
        />

        <button
          onClick={() => setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)}
          aria-label="Previous slide"
          className="hidden sm:flex absolute left-4 lg:left-6 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-[#303030] hover:bg-[#E34F4D] hover:text-white items-center justify-center shadow-md cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
          aria-label="Next slide"
          className="hidden sm:flex absolute right-4 lg:right-6 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-[#303030] hover:bg-[#E34F4D] hover:text-white items-center justify-center shadow-md cursor-pointer transition-colors"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2">
          {slides.map((s, i) => (
            <button
              key={s.image}
              onClick={() => setSlideIdx(i)}
              aria-label={`Show slide ${i + 1}`}
              className={`h-2.5 rounded-full transition-all cursor-pointer ${
                i === slideIdx ? 'w-7 bg-[#E34F4D]' : 'w-2.5 bg-white/80 hover:bg-white'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
