import { useEffect, useRef } from 'react';
import { Award, CheckCircle2, Heart, PackageCheck, ShieldCheck, Sparkles } from 'lucide-react';
import { CAKEPLUS_BRAND } from '../lib/cakeplusBrand';
import type { AppView } from '../types/bakery';
import { SafeImage } from './SafeImage';

interface KitchenStoryViewProps {
  onNavigate: (view: AppView, category?: string) => void;
}

const PREPARATION_STEPS = [
  {
    number: '01',
    title: 'Fresh, Quality Ingredients',
    description:
      'Every bake starts with carefully chosen, fresh ingredients selected for rich natural flavour and consistent quality.',
    image:
      'https://cakeplus.in/wp-content/uploads/2026/07/Fresh-Cream-Cake_Strawberry-3.png',
    alt: 'Cake Plus fresh strawberry cream cake',
  },
  {
    number: '02',
    title: 'Trusted Recipes & Mixing',
    description:
      'Our recipes are trusted favourites refined for today’s taste, blended thoughtfully to achieve smooth textures and balanced sweetness.',
    image:
      'https://cakeplus.in/wp-content/uploads/2026/07/Fresh-Cream-Cake_Mango-3.png',
    alt: 'Cake Plus mango fresh cream cake',
  },
  {
    number: '03',
    title: 'Baked to Soft Perfection',
    description:
      'Each sponge is baked with care so every fresh cream, butter cream, and signature cake tastes light, moist, and memorable.',
    image:
      'https://cakeplus.in/wp-content/uploads/2026/07/Butter-Cream-Cake_Honey-3.png',
    alt: 'Cake Plus freshly baked honey butter cream cake',
  },
];

const ART_GALLERY = [
  {
    title: 'Fondant Craftsmanship',
    image:
      'https://cakeplus.in/wp-content/uploads/2026/02/Black-Designer-Fondant-Cake-1.png',
    alt: 'Cake Plus designer fondant cake',
  },
  {
    title: 'Layered Cream Finishes',
    image:
      'https://cakeplus.in/wp-content/uploads/2026/02/Strawberry-Chocolate-Cake-2.png',
    alt: 'Cake Plus strawberry chocolate layered cake',
  },
  {
    title: 'Chocolate Drip Designs',
    image:
      'https://cakeplus.in/wp-content/uploads/2026/02/Black-Forest-Drip-Cake-1.png',
    alt: 'Cake Plus black forest drip cake',
  },
  {
    title: 'Elegant Piping & Detail',
    image:
      'https://cakeplus.in/wp-content/uploads/2026/02/Vanilla-Drip-Cake-2.png',
    alt: 'Cake Plus vanilla drip decorated cake',
  },
];

const HYGIENE_PILLARS = [
  {
    title: 'Quality Ingredients',
    description:
      'We use fresh, high-quality ingredients across every cake to maintain authentic taste and reliable standards.',
    icon: Sparkles,
  },
  {
    title: 'Clean, Hygienic Preparation',
    description:
      'Every cake is prepared in a clean, hygienic environment with consistent care at each stage of making.',
    icon: ShieldCheck,
  },
  {
    title: 'Carefully Packed Fresh',
    description:
      'Finished creations are neatly and carefully packed to protect freshness, safety, and presentation.',
    icon: PackageCheck,
  },
];

const CELEBRATION_SHOWCASE = [
  {
    title: 'Birthdays',
    category: 'Birthday Cakes',
    description: 'Playful theme cakes, vibrant colours, and joyful centrepieces for every age.',
    image:
      'https://cakeplus.in/wp-content/uploads/2026/03/Jungle-Safari-Adventure-Cake.png',
    alt: 'Cake Plus birthday celebration cake',
  },
  {
    title: 'Weddings',
    category: 'Wedding Cakes',
    description: 'Graceful multi-layer designs crafted to elevate grand wedding moments.',
    image:
      'https://cakeplus.in/wp-content/uploads/2026/02/Luxury-Wedding-Cake-1.png',
    alt: 'Cake Plus luxury wedding cake',
  },
  {
    title: 'Anniversaries',
    category: 'Anniversary Cakes',
    description: 'Refined floral and milestone cakes designed to honour lasting memories.',
    image:
      'https://cakeplus.in/wp-content/uploads/2026/02/Floral-Wedding-Cake-1.png',
    alt: 'Cake Plus floral anniversary cake',
  },
  {
    title: 'Special Occasions',
    category: 'Party Cakes',
    description: 'Festive party cakes and signature flavours for every meaningful gathering.',
    image:
      'https://cakeplus.in/wp-content/uploads/2026/02/Black-Forest-Cake-1.png',
    alt: 'Cake Plus special occasion party cake',
  },
];

function useScrollReveal() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const elements = Array.from(root.querySelectorAll<HTMLElement>('.cp-reveal'));
    if (!elements.length) return;

    if (!('IntersectionObserver' in window)) {
      elements.forEach((el) => el.classList.add('cp-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('cp-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -24px 0px' }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return containerRef;
}

export function KitchenStoryView({ onNavigate }: KitchenStoryViewProps) {
  const { aboutPage } = CAKEPLUS_BRAND;
  const containerRef = useScrollReveal();

  return (
    <div ref={containerRef} className="space-y-16 lg:space-y-24 py-10 lg:py-14">
      {/* 1. The Kitchen */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border-2 border-[#F4C4CF] rounded-3xl p-7 sm:p-11 lg:p-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center shadow-sm">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
              Inside Cake Plus
            </p>
            <h1 className="font-display text-3xl sm:text-5xl text-[#303030] leading-tight text-balance">
              The Kitchen
            </h1>
            <p className="text-sm sm:text-base text-[#4A4A4A] leading-relaxed">
              Welcome to the Cake+ kitchen—where fresh ingredients, trusted recipes, and thoughtful
              craftsmanship come together to create trending designer cakes, ice cream cakes, and
              classic cream cakes.
            </p>
            <p className="text-sm sm:text-base text-[#4A4A4A] leading-relaxed">
              Every creation is made with care to balance rich flavour, smooth texture, and visual
              appeal, turning simple ingredients into cakes worthy of your happiest moments.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF] text-xs font-semibold text-[#303030]">
                <Heart className="w-3.5 h-3.5 text-[#E34F4D]" />
                <span>Crafted with Care</span>
              </div>
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF] text-xs font-semibold text-[#303030]">
                <Award className="w-3.5 h-3.5 text-[#E34F4D]" />
                <span>Premium Quality</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-12 gap-4 items-center">
            <div className="col-span-7 aspect-[4/5] rounded-3xl overflow-hidden bg-[#FFF7F8] border border-[#F4C4CF] shadow-sm">
              <SafeImage
                src={aboutPage.heroImage}
                alt="Signature Cake Plus crafted cake"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="col-span-5 space-y-4">
              <div className="aspect-square rounded-2xl overflow-hidden bg-[#FFF7F8] border border-[#F4C4CF] shadow-xs">
                <SafeImage
                  src={aboutPage.heroAccentImage}
                  alt="Cake Plus specialty creation"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#FFF7F8] border border-[#F4C4CF] shadow-xs">
                <SafeImage
                  src={aboutPage.celebrateImage}
                  alt="Cake Plus celebration cakes"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. From Ingredients to Creation */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 cp-reveal">
        <div className="bg-[#FFF4F6] border border-[#F4C4CF] rounded-3xl px-6 py-10 sm:px-10 sm:py-14 lg:px-14 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2.5">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
              Our Baking Process
            </p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
              From Ingredients to Creation
            </h2>
            <p className="text-sm sm:text-base text-[#4A4A4A] leading-relaxed">
              From selecting fresh ingredients to careful mixing and baking, every step focuses on
              taste, softness, and consistency.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PREPARATION_STEPS.map((step) => (
              <article
                key={step.number}
                className="bg-white border border-[#F4C4CF] rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 flex flex-col"
              >
                <div className="aspect-[4/3] bg-[#FFF7F8] border-b border-[#F4C4CF] overflow-hidden relative">
                  <SafeImage
                    src={step.image}
                    alt={step.alt}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-3 left-3 font-mono text-xs font-semibold text-white bg-[#E34F4D] rounded-lg px-2.5 py-1 shadow-xs tabular-nums">
                    {step.number}
                  </span>
                </div>
                <div className="p-6 space-y-2 flex-1">
                  <h3 className="font-display text-xl text-[#303030]">{step.title}</h3>
                  <p className="text-sm text-[#4A4A4A] leading-relaxed">{step.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 3. The Art of Cake Making */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 cp-reveal">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
              Frosting, Design &amp; Finishing
            </p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#303030] leading-tight text-balance">
              The Art of Cake Making
            </h2>
            <p className="text-sm sm:text-base text-[#4A4A4A] leading-relaxed">
              Once baked, each cake is transformed with smooth frosting, layered creams, rich
              drips, and detailed finishing designed to match both classic tastes and modern cake
              trends.
            </p>
            <ul className="space-y-3 pt-1">
              {[
                'Smooth fresh cream and butter cream frosting finishes',
                'Creative theme details, drips, and fondant styling',
                'Personalized designs tailored for unforgettable celebrations',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-[#303030]">
                  <CheckCircle2 className="w-4 h-4 text-[#E34F4D] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 gap-4 sm:gap-5">
            {ART_GALLERY.map((item, idx) => (
              <div
                key={item.title}
                className={`bg-white border border-[#F4C4CF] rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all duration-200 ${
                  idx % 2 === 1 ? 'sm:mt-6' : ''
                }`}
              >
                <div className="aspect-square bg-[#FFF7F8] overflow-hidden">
                  <SafeImage
                    src={item.image}
                    alt={item.alt}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="px-4 py-3 border-t border-[#FFDBE2]">
                  <p className="text-xs sm:text-sm font-semibold text-[#303030]">{item.title}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Freshness and Hygiene */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 cp-reveal">
        <div className="bg-[#E34F4D] text-white rounded-3xl p-8 sm:p-12 lg:p-14 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#EAC76F]">
                Our Promise
              </p>
              <h2 className="font-display text-3xl sm:text-4xl leading-tight text-balance">
                Freshness and Hygiene
              </h2>
              <p className="text-sm sm:text-base text-white/95 leading-relaxed">
                Quality begins with how food is cared for. At Cake+, every cake is made using fresh,
                high-quality ingredients, prepared in a clean, hygienic environment, and packed with
                attention to freshness and presentation.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {HYGIENE_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.title}
                    className="bg-white/14 border border-white/25 rounded-2xl p-5 space-y-3"
                  >
                    <div className="w-10 h-10 rounded-xl bg-white text-[#E34F4D] flex items-center justify-center shadow-xs">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-display text-lg text-white leading-snug">{pillar.title}</h3>
                    <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
                      {pillar.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5. Every Celebration Has a Cake */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-9 cp-reveal">
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
            Made for Your Moments
          </p>
          <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
            Every Celebration Has a Cake
          </h2>
          <p className="text-sm sm:text-base text-[#4A4A4A] leading-relaxed">
            From birthdays and weddings to anniversaries and special gatherings, our cakes are
            crafted to bring sweetness, style, and joy to every occasion.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {CELEBRATION_SHOWCASE.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => onNavigate('cakes', item.category)}
              className="group text-left bg-white border border-[#F4C4CF] hover:border-[#E34F4D] rounded-3xl overflow-hidden shadow-xs hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 flex flex-col cursor-pointer"
            >
              <div className="aspect-square bg-[#FFF7F8] border-b border-[#F4C4CF] overflow-hidden">
                <SafeImage
                  src={item.image}
                  alt={item.alt}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="p-5 space-y-1.5 flex-1">
                <h3 className="font-display text-xl text-[#303030] group-hover:text-[#E34F4D] transition-colors">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#4A4A4A] leading-relaxed">
                  {item.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
