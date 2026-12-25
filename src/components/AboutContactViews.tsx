import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  Images,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { CAKEPLUS_BRAND, getWhatsAppUrl } from '../lib/cakeplusBrand';
import { formatCurrency } from '../lib/dateUtils';
import type { AppView } from '../types/bakery';
import { CakePlusMap } from './CakePlusMap';
import { SafeImage } from './SafeImage';

interface StaticViewProps {
  onNavigate: (view: AppView, category?: string) => void;
}

type BranchItem = (typeof CAKEPLUS_BRAND.aboutPage.branches)[number];

export function AboutView({ onNavigate }: StaticViewProps) {
  const { aboutPage } = CAKEPLUS_BRAND;
  const [activeBranch, setActiveBranch] = useState<BranchItem | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  const openBranchGallery = (branch: BranchItem) => {
    setActiveBranch(branch);
    setActivePhotoIndex(0);
  };

  const closeBranchGallery = () => {
    setActiveBranch(null);
    setActivePhotoIndex(0);
  };

  const showPrevPhoto = () => {
    if (!activeBranch || activeBranch.photos.length === 0) return;
    setActivePhotoIndex((prev) =>
      prev === 0 ? activeBranch.photos.length - 1 : prev - 1
    );
  };

  const showNextPhoto = () => {
    if (!activeBranch || activeBranch.photos.length === 0) return;
    setActivePhotoIndex((prev) =>
      prev === activeBranch.photos.length - 1 ? 0 : prev + 1
    );
  };

  useEffect(() => {
    if (!activeBranch) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeBranchGallery();
      } else if (e.key === 'ArrowLeft' && activeBranch.photos.length > 1) {
        setActivePhotoIndex((prev) =>
          prev === 0 ? activeBranch.photos.length - 1 : prev - 1
        );
      } else if (e.key === 'ArrowRight' && activeBranch.photos.length > 1) {
        setActivePhotoIndex((prev) =>
          prev === activeBranch.photos.length - 1 ? 0 : prev + 1
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeBranch]);

  return (
    <div className="space-y-16 lg:space-y-24 py-10 lg:py-14">
      {/* Page Hero Title */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-2">
        <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
          About Us
        </p>
        <h1 className="font-display text-3xl sm:text-5xl text-[#303030]">
          Cake Plus · Tiruppur
        </h1>
        <p className="text-sm sm:text-base text-[#4A4A4A] max-w-2xl mx-auto">
          Home · About Us
        </p>
      </div>

      {/* A. Where Every Celebration Begins */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border-2 border-[#F4C4CF] rounded-3xl p-7 sm:p-11 lg:p-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center shadow-sm">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
              Our Story
            </p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#303030] leading-tight text-balance">
              Where Every Celebration Begins with a Perfectly Crafted Cake
            </h2>
            {aboutPage.introParagraphs.map((paragraph, idx) => (
              <p key={idx} className="text-sm sm:text-base text-[#4A4A4A] leading-relaxed">
                {paragraph}
              </p>
            ))}
            <div className="pt-3 flex flex-wrap gap-3">
              <button
                onClick={() => onNavigate('cakes', 'All Cakes')}
                className="px-6 py-3 bg-[#E34F4D] hover:bg-[#c93e3c] text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                Explore Cakes
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => onNavigate('custom-cake')}
                className="px-6 py-3 bg-[#FFF7F8] border border-[#F4C4CF] hover:border-[#E34F4D] text-[#303030] text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Request Custom Cake
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative space-y-4">
            <div className="aspect-square rounded-3xl overflow-hidden bg-[#FFF7F8] border border-[#F4C4CF] shadow-sm">
              <SafeImage
                src={aboutPage.heroImage}
                alt="Cake Plus crafted celebration cake"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="hidden sm:block w-36 h-36 absolute -bottom-6 -left-6 rounded-2xl overflow-hidden bg-white border-4 border-white shadow-xl">
              <SafeImage
                src={aboutPage.heroAccentImage}
                alt="Cake Plus specialty cake"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* B. Celebrate Every Moment */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="bg-[#E34F4D] text-white rounded-3xl p-8 sm:p-12 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <h2 className="font-display text-3xl sm:text-4xl leading-tight text-balance">
                Celebrate Every Moment with Our Cakes
              </h2>
              <p className="text-sm sm:text-base text-white/95 leading-relaxed max-w-2xl">
                Whether it’s a birthday, wedding, or any special occasion, our cakes are designed to
                add sweetness, style, and happiness to every celebration.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3">
                {aboutPage.stats.map((stat) => (
                  <div
                    key={stat.label}
                    className="bg-white/15 border border-white/25 rounded-2xl p-4 text-center"
                  >
                    <p className="font-display text-3xl text-[#EAC76F] tabular-nums">{stat.value}</p>
                    <p className="text-xs font-semibold text-white mt-0.5">{stat.label}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="lg:col-span-5">
              <div className="rounded-2xl overflow-hidden bg-white/10 border border-white/25 aspect-[41/27]">
                <SafeImage
                  src={aboutPage.celebrateImage}
                  alt="Celebrate every moment with Cake Plus"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {aboutPage.galleryImages.map((img, i) => (
            <div
              key={img}
              className="aspect-square rounded-2xl overflow-hidden bg-white border border-[#F4C4CF] p-2 shadow-xs"
            >
              <SafeImage
                src={img}
                alt={`Cake Plus delight ${i + 1}`}
                className="w-full h-full object-cover rounded-xl"
              />
            </div>
          ))}
        </div>
      </section>

      {/* C. Turning Every Celebration into a Sweet Memory */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#F4C4CF] rounded-3xl p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center shadow-xs">
          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            <div className="aspect-square rounded-2xl overflow-hidden bg-[#FFF7F8] border border-[#F4C4CF]">
              <SafeImage
                src={aboutPage.sweetMemoryImages[0]}
                alt="Cake Plus celebration treat"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="aspect-square rounded-2xl overflow-hidden bg-[#FFF7F8] border border-[#F4C4CF] mt-6">
              <SafeImage
                src={aboutPage.sweetMemoryImages[1]}
                alt="Cake Plus sweet memory cake"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="col-span-2 aspect-[335/180] rounded-2xl overflow-hidden bg-[#FFF7F8] border border-[#F4C4CF]">
              <SafeImage
                src={aboutPage.sweetMemoryImages[2]}
                alt="Cake Plus desserts and fresh bakes"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
              Sweet Memories
            </p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#303030] leading-tight text-balance">
              Turning Every Celebration into a Sweet Memory
            </h2>
            {aboutPage.sweetMemoryParagraphs.map((p, idx) => (
              <p key={idx} className="text-sm sm:text-base text-[#4A4A4A] leading-relaxed">
                {p}
              </p>
            ))}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              {aboutPage.sweetMemoryHighlights.map((label, idx) => {
                const Icon = [Heart, Sparkles, Award][idx];
                const bg = ['bg-[#E34F4D]', 'bg-[#FD85B2]', 'bg-[#A8A3D8]'][idx];
                return (
                  <div
                    key={label}
                    className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#FFF7F8] border border-[#F4C4CF]"
                  >
                    <div
                      className={`w-9 h-9 rounded-xl ${bg} text-white flex items-center justify-center shrink-0`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-sm font-semibold text-[#303030]">{label}</span>
                  </div>
                );
              })}
            </div>
            <div className="pt-2">
              <button
                onClick={() => onNavigate('products', 'All Products')}
                className="px-6 py-3 bg-[#E34F4D] hover:bg-[#c93e3c] text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                Shop Now
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* D. Dessert Packages */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
            Celebration Bundles
          </p>
          <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">Dessert Packages</h2>
          <p className="text-sm text-[#4A4A4A]">
            Official celebration cake packages available at Cake Plus Tiruppur.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {aboutPage.dessertPackages.map((pkg) => (
            <div
              key={pkg.name}
              className="bg-white border-2 border-[#F4C4CF] rounded-3xl overflow-hidden flex flex-col shadow-xs"
            >
              <div
                className="p-6 text-white flex items-center justify-between gap-4"
                style={{ backgroundColor: pkg.color }}
              >
                <div>
                  <h3 className="font-display text-2xl">{pkg.name}</h3>
                  <p className="text-xs font-semibold text-white/90 mt-0.5">{pkg.capacity}</p>
                </div>
                <p className="font-display text-3xl tabular-nums">{formatCurrency(pkg.price)}</p>
              </div>
              <div className="aspect-[16/10] bg-[#FFF7F8] overflow-hidden border-b border-[#F4C4CF]">
                <SafeImage
                  src={pkg.image}
                  alt={`${pkg.name} package`}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between gap-6">
                <ul className="space-y-2.5 text-sm text-[#4A4A4A]">
                  {pkg.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#E34F4D] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => onNavigate('custom-cake')}
                  className="w-full py-3 px-4 rounded-xl bg-[#E34F4D] hover:bg-[#c93e3c] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Get This Package
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* E. Our Delivery Partners */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#F4C4CF] rounded-3xl p-8 sm:p-12 text-center space-y-6 shadow-xs">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
              Order Across Tiruppur
            </p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
              Our Delivery Partners
            </h2>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-8 sm:gap-14 pt-2">
            {aboutPage.deliveryPartners.map((partner) => (
              <div
                key={partner.name}
                className="bg-[#FFF7F8] border-2 border-[#F4C4CF] rounded-3xl p-6 w-48 h-48 flex flex-col items-center justify-center gap-3"
              >
                <SafeImage
                  src={partner.logo}
                  alt={partner.name}
                  className="w-28 h-28 object-contain"
                />
                <span className="text-sm font-semibold text-[#303030]">{partner.name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Our Branches */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#FFF4F6] border border-[#F4C4CF] rounded-3xl px-6 py-10 sm:px-10 sm:py-14 lg:px-14 lg:py-16 space-y-10 shadow-xs">
          <div className="text-center max-w-2xl mx-auto space-y-2.5">
            <h2 className="font-display text-3xl sm:text-4xl text-[#303030] tracking-tight">
              Our Branches
            </h2>
            <p className="text-sm sm:text-base text-[#4A4A4A]">
              Visit Your Nearest Cake+ Store
            </p>
          </div>

          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-6 items-stretch">
            {aboutPage.branches.map((branch, idx) => (
              <article
                key={branch.id}
                className={`md:col-span-2 ${
                  idx === 2 ? 'md:col-start-2' : ''
                } bg-white border border-[#F4C4CF] hover:border-[#E34F4D] rounded-2xl p-7 sm:p-8 flex flex-col justify-between gap-6 shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 h-full md:min-h-[252px]`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <h3 className="font-display text-2xl sm:text-[26px] text-[#303030] leading-snug">
                      {branch.name}
                    </h3>
                    <span className="font-mono text-xs font-semibold tracking-widest text-[#E34F4D] bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg px-2.5 py-1 shrink-0 tabular-nums">
                      {branch.number}
                    </span>
                  </div>

                  <p className="text-sm sm:text-[15px] text-[#4A4A4A] leading-relaxed">
                    {branch.address}
                  </p>
                </div>

                <div className="pt-5 border-t border-[#FFDBE2] flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => openBranchGallery(branch)}
                    className="w-full py-2.5 px-5 rounded-xl bg-[#E34F4D] hover:bg-[#c93e3c] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                  >
                    <Images className="w-4 h-4 shrink-0" />
                    <span>View Photos</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Branch Photo Gallery Modal */}
      {activeBranch && (
        <div
          className="fixed inset-0 z-50 bg-[#303030]/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="branch-gallery-title"
          onClick={closeBranchGallery}
        >
          <div
            className="bg-white border-2 border-[#F4C4CF] rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-5 bg-[#FFF7F8] border-b border-[#F4C4CF] flex items-start justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold tracking-widest text-[#E34F4D] bg-white border border-[#F4C4CF] rounded-md px-2 py-0.5 tabular-nums">
                    {activeBranch.number}
                  </span>
                  <h3
                    id="branch-gallery-title"
                    className="font-display text-2xl text-[#303030] truncate"
                  >
                    {activeBranch.name}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-[#4A4A4A] leading-relaxed">
                  {activeBranch.address}
                </p>
              </div>
              <button
                type="button"
                onClick={closeBranchGallery}
                aria-label="Close photo gallery"
                className="w-9 h-9 rounded-xl bg-white border border-[#F4C4CF] hover:border-[#E34F4D] hover:text-[#E34F4D] text-[#303030] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Gallery Body */}
            <div className="p-5 sm:p-6 space-y-4">
              <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[#FFF7F8] border border-[#F4C4CF] flex items-center justify-center">
                {activeBranch.photos.length > 0 ? (
                  <>
                    <SafeImage
                      src={activeBranch.photos[activePhotoIndex]}
                      alt={`${activeBranch.name} photograph ${activePhotoIndex + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={showPrevPhoto}
                      disabled={activeBranch.photos.length <= 1}
                      aria-label="Previous photo"
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white border border-[#F4C4CF] text-[#303030] hover:text-[#E34F4D] flex items-center justify-center shadow-md disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={showNextPhoto}
                      disabled={activeBranch.photos.length <= 1}
                      aria-label="Next photo"
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white border border-[#F4C4CF] text-[#303030] hover:text-[#E34F4D] flex items-center justify-center shadow-md disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                ) : (
                  <div className="px-6 py-10 text-center space-y-3 max-w-md">
                    <div className="w-14 h-14 rounded-2xl bg-white border border-[#F4C4CF] text-[#E34F4D] flex items-center justify-center mx-auto shadow-xs">
                      <Images className="w-7 h-7" />
                    </div>
                    <div className="space-y-1">
                      <p className="font-display text-xl text-[#303030]">
                        No Branch Photos Available Yet
                      </p>
                      <p className="text-sm text-[#4A4A4A] leading-relaxed">
                        Authentic photographs for <strong>{activeBranch.name}</strong> have not been
                        uploaded yet. Only verified photos of this branch will be displayed here.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Navigation Footer Bar */}
              <div className="flex items-center justify-between gap-4 pt-1">
                <button
                  type="button"
                  onClick={showPrevPhoto}
                  disabled={activeBranch.photos.length <= 1}
                  className="px-4 py-2 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF] hover:border-[#E34F4D] text-[#303030] hover:text-[#E34F4D] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 disabled:hover:border-[#F4C4CF] disabled:hover:text-[#303030] disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>

                <span className="text-xs font-semibold text-[#4A4A4A] tabular-nums">
                  {activeBranch.photos.length > 0
                    ? `Photo ${activePhotoIndex + 1} of ${activeBranch.photos.length}`
                    : '0 photos uploaded'}
                </span>

                <button
                  type="button"
                  onClick={showNextPhoto}
                  disabled={activeBranch.photos.length <= 1}
                  className="px-4 py-2 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF] hover:border-[#E34F4D] text-[#303030] hover:text-[#E34F4D] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 disabled:hover:border-[#F4C4CF] disabled:hover:text-[#303030] disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* F. Trusted by Our Customers */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-1.5">
          <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
            Customer Love
          </p>
          <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
            Trusted by Our Customers
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {aboutPage.testimonials.map((t, idx) => {
            const borderColor = [
              'border-t-[#E34F4D]',
              'border-t-[#FD85B2]',
              'border-t-[#EAC76F]',
              'border-t-[#A8A3D8]',
            ][idx % 4];
            return (
              <div
                key={t.name}
                className={`bg-white border border-[#F4C4CF] border-t-4 ${borderColor} rounded-2xl p-6 flex flex-col justify-between gap-4 shadow-xs`}
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-[#F5B400] text-[#F5B400]" />
                    ))}
                  </div>
                  <p className="text-sm text-[#4A4A4A] leading-relaxed">{t.feedback}</p>
                </div>
                <p className="text-sm font-semibold text-[#303030] pt-3 border-t border-[#FFDBE2]">
                  {t.name}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* G. Our Weekly Timings */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border-2 border-[#F4C4CF] rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-sm">
          <div className="lg:col-span-7 p-8 sm:p-12 space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
                Opening Hours
              </p>
              <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
                Our Weekly Timings
              </h2>
              <p className="text-sm sm:text-base text-[#4A4A4A] leading-relaxed">
                We’re open all week to serve you fresh cakes, desserts, drinks, and treats. Visit
                us during our working hours to enjoy quality, taste, and warm service every single
                day.
              </p>
            </div>
            <div className="divide-y divide-[#FFDBE2] border border-[#F4C4CF] rounded-2xl overflow-hidden">
              {aboutPage.weeklyTimings.map((row, idx) => (
                <div
                  key={row.day}
                  className={`flex items-center justify-between px-5 py-3 text-sm ${
                    idx % 2 === 0 ? 'bg-[#FFF7F8]' : 'bg-white'
                  }`}
                >
                  <span className="font-semibold text-[#303030] flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-[#E34F4D]" />
                    {row.day}
                  </span>
                  <span className="font-mono text-xs sm:text-sm font-medium text-[#4A4A4A]">
                    {row.hours}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#FFF7F8] min-h-[280px]">
            <SafeImage
              src={aboutPage.timingsImage}
              alt="Cake Plus Tiruppur bakery fresh treats"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>
    </div>
  );
}

export function ContactView({ onNavigate }: StaticViewProps) {
  const [deliveryDate, setDeliveryDate] = useState('');
  const [deliveryTime, setDeliveryTime] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [category, setCategory] = useState(CAKEPLUS_BRAND.contactCategories[0]);
  const [customerNote, setCustomerNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const whatsappInquiryUrl = getWhatsAppUrl(
    [
      'Hello Cake+, I would like to enquire about your products.',
      `Category: ${category}`,
      `Quantity: ${quantity}`,
      deliveryDate ? `Delivery Date: ${deliveryDate}` : '',
      deliveryTime ? `Delivery Time: ${deliveryTime}` : '',
      customerNote.trim() ? `Details: ${customerNote.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  );

  const handleInquirySubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 space-y-12">
      {/* Header with Cake+ Logo */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <img
          src={CAKEPLUS_BRAND.logoUrl}
          alt="Cake Plus logo"
          referrerPolicy="no-referrer"
          className="h-12 w-auto object-contain mx-auto"
        />
        <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
          Contact Us
        </p>
        <h1 className="font-display text-3xl sm:text-5xl text-[#303030]">
          Our Support that’s always on
        </h1>
        <p className="text-sm sm:text-base text-[#4A4A4A] leading-relaxed">
          From birthdays to weddings and every special occasion, our cakes are thoughtfully crafted
          to add elegance, flavor, and joy to your celebrations.
        </p>
      </div>

      {/* Contact Info Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-2.5 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-[#E34F4D] text-white flex items-center justify-center">
            <MapPin className="w-5 h-5" />
          </div>
          <h2 className="font-display text-lg text-[#303030]">Visit Our Shop</h2>
          <p className="text-xs sm:text-sm text-[#4A4A4A] leading-relaxed">
            {CAKEPLUS_BRAND.address}
          </p>
        </div>

        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-2.5 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-[#FD85B2] text-white flex items-center justify-center">
            <Phone className="w-5 h-5" />
          </div>
          <h2 className="font-display text-lg text-[#303030]">Call Us</h2>
          <a
            href={CAKEPLUS_BRAND.phoneHref}
            className="font-mono text-base font-semibold text-[#E34F4D] hover:underline block"
          >
            {CAKEPLUS_BRAND.phoneDisplay}
          </a>
          <p className="text-xs text-[#4A4A4A]">Direct orders &amp; celebration inquiries</p>
        </div>

        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-2.5 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-[#EAC76F] text-[#303030] flex items-center justify-center">
            <Mail className="w-5 h-5" />
          </div>
          <h2 className="font-display text-lg text-[#303030]">Email Id</h2>
          <a
            href={`mailto:${CAKEPLUS_BRAND.email}`}
            className="text-sm font-semibold text-[#E34F4D] hover:underline break-all block"
          >
            {CAKEPLUS_BRAND.email}
          </a>
        </div>

        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-2.5 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-[#A8A3D8] text-white flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <h2 className="font-display text-lg text-[#303030]">Working Hours</h2>
          <p className="text-sm font-semibold text-[#303030]">{CAKEPLUS_BRAND.hoursSummary}</p>
          <p className="text-xs text-[#4A4A4A]">Open all 7 days</p>
        </div>
      </div>

      {/* WhatsApp & Directions Quick Bar */}
      <div className="bg-[#E34F4D] rounded-3xl p-6 sm:p-8 text-white flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
        <div className="space-y-1 text-center md:text-left">
          <h2 className="font-display text-2xl sm:text-3xl">Connect with Cake Plus Directly</h2>
          <p className="text-sm text-white/95">
            Instant replies on WhatsApp for cake availability, pricing, and custom orders.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
          <a
            href={getWhatsAppUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="px-5 py-3 bg-[#25D366] hover:bg-[#1ebe5a] text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 shadow-md transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp Cake+
          </a>
          <a
            href={CAKEPLUS_BRAND.googleMapsDirectionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-5 py-3 bg-white text-[#E34F4D] hover:bg-[#FFF7F8] text-sm font-semibold rounded-xl inline-flex items-center gap-2 shadow-sm transition-colors"
          >
            <Navigation className="w-4 h-4" />
            Get Directions
          </a>
        </div>
      </div>

      {/* Interactive Google Map + Quick Inquiry Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D] mb-1">
              Find Us in Tiruppur
            </p>
            <h2 className="font-display text-2xl sm:text-3xl text-[#303030]">
              Our Bakery Location
            </h2>
          </div>
          <CakePlusMap />

          <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#E34F4D] mb-1">
                Follow Us
              </p>
              <p className="text-sm text-[#4A4A4A]">
                Stay updated with our latest designer cakes &amp; offers.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Facebook', href: CAKEPLUS_BRAND.facebook, cls: 'hover:border-[#1877F2] hover:text-[#1877F2]' },
                { label: 'Instagram', href: CAKEPLUS_BRAND.instagram, cls: 'hover:border-[#E1306C] hover:text-[#E1306C]' },
                { label: 'YouTube', href: CAKEPLUS_BRAND.youtube, cls: 'hover:border-[#FF0000] hover:text-[#FF0000]' },
              ].map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`px-4 py-2 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF] ${s.cls} text-xs font-semibold text-[#303030] transition-colors`}
                >
                  {s.label}
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border-2 border-[#F4C4CF] rounded-3xl p-6 sm:p-8 space-y-5 shadow-sm">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
              Quick Enquiry
            </p>
            <h2 className="font-display text-2xl sm:text-3xl text-[#303030]">
              Where Every Celebration Begins with Cake
            </h2>
          </div>

          <form onSubmit={handleInquirySubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#303030] mb-1">
                  Date To Delivery
                </label>
                <input
                  type="date"
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#303030] mb-1">
                  Delivery Time
                </label>
                <input
                  type="time"
                  value={deliveryTime}
                  onChange={(e) => setDeliveryTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#303030] mb-1">
                  No of Quantity
                </label>
                <select
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]"
                >
                  {Array.from({ length: 10 }, (_, i) => String(i + 1)).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#303030] mb-1">
                  Choose Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]"
                >
                  {CAKEPLUS_BRAND.contactCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#303030] mb-1">
                Message / Cake Details
              </label>
              <textarea
                rows={3}
                value={customerNote}
                onChange={(e) => setCustomerNote(e.target.value)}
                placeholder="Flavour, weight, design notes, or question..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]"
              />
            </div>

            <a
              href={whatsappInquiryUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setSubmitted(true)}
              className="w-full py-3 px-5 bg-[#25D366] hover:bg-[#1ebe5a] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <MessageCircle className="w-4 h-4" />
              Send Enquiry on WhatsApp
            </a>

            {submitted && (
              <p className="text-xs text-[#2F5E4E] bg-[#F0FDF4] border border-[#BBF7D0] px-3.5 py-2.5 rounded-xl">
                Your enquiry message is ready on WhatsApp. You can also call us directly at{' '}
                {CAKEPLUS_BRAND.phoneDisplay}.
              </p>
            )}
          </form>

          <div className="pt-4 border-t border-[#FFDBE2] flex items-center justify-between gap-3">
            <p className="text-xs text-[#4A4A4A]">Want a detailed custom cake upload?</p>
            <button
              onClick={() => onNavigate('custom-cake')}
              className="text-xs font-semibold text-[#E34F4D] hover:underline cursor-pointer"
            >
              Open Custom Studio →
            </button>
          </div>
        </div>
      </div>

      {/* Weekly Timings Reference */}
      <div className="bg-white border border-[#F4C4CF] rounded-3xl p-6 sm:p-8">
        <h2 className="font-display text-2xl text-[#303030] mb-4">Weekly Opening Hours</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {CAKEPLUS_BRAND.aboutPage.weeklyTimings.map((t) => (
            <div
              key={t.day}
              className="px-4 py-3 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF] flex items-center justify-between text-xs"
            >
              <span className="font-semibold text-[#303030]">{t.day}</span>
              <span className="font-mono text-[#4A4A4A]">{t.hours}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
