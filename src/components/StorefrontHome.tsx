import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Cake,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  PackageCheck,
  Phone,
  ShieldCheck,
  Star,
  Tag,
  Truck,
} from 'lucide-react';
import { CAKEPLUS_BRAND, PRODUCTS_PAGE_CATEGORIES } from '../lib/cakeplusBrand';
import { formatCurrency } from '../lib/dateUtils';
import type { AppView, Product } from '../types/bakery';
import { SafeImage } from './SafeImage';

interface StorefrontHomeProps {
  products: Product[];
  onNavigate: (view: AppView, category?: string) => void;
  onSelectProduct: (product: Product) => void;
}

export function StorefrontHome({
  products,
  onNavigate,
  onSelectProduct,
}: StorefrontHomeProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const slides = CAKEPLUS_BRAND.heroSlides;

  useEffect(() => {
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [slides.length]);

  const signatureCakes = products
    .filter(
      (p) =>
        p.isPublished &&
        (p.category === 'Fresh Cream Cake' ||
          p.category === 'Special Flavour Cakes' ||
          p.category === "Cake+'s Special Flavour")
    )
    .slice(0, 8);

  const frozenAndDessertProducts = products
    .filter(
      (p) =>
        p.isPublished &&
        (p.category === 'Ice Creams' ||
          p.category === 'Desserts' ||
          p.category === 'Milk Shakes')
    )
    .slice(0, 4);

  const promiseIcons = [Cake, Award, PackageCheck, Tag];
  const { excellentRating } = CAKEPLUS_BRAND;

  return (
    <div className="space-y-14 lg:space-y-20 pb-8">
      {/* 1. Original Cake+ Hero Slider */}
      <section className="relative w-full bg-[#FFF7F8] overflow-hidden">
        <div className="max-w-[1600px] mx-auto relative aspect-[1000/383] min-h-[200px] sm:min-h-[300px]">
          <SafeImage
            src={slides[slideIdx].image}
            alt={slides[slideIdx].alt}
            className="w-full h-full object-cover transition-opacity duration-500"
          />
          <button
            onClick={() => setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)}
            aria-label="Previous slide"
            className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/90 text-[#303030] hover:bg-[#E34F4D] hover:text-white flex items-center justify-center shadow transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
            aria-label="Next slide"
            className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/90 text-[#303030] hover:bg-[#E34F4D] hover:text-white flex items-center justify-center shadow transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-2">
            {slides.map((s, i) => (
              <button
                key={s.image}
                onClick={() => setSlideIdx(i)}
                aria-label={`Show slide ${i + 1}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  i === slideIdx ? 'w-7 bg-[#E34F4D]' : 'w-2 bg-white/80'
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 2. Delicious Toppings — Exact 10 Cake+ Category Cards */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-8">
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D] mb-1">
              Explore Categories
            </p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
              Delicious Toppings
            </h2>
          </div>
          <button
            onClick={() => onNavigate('cakes', 'All Cakes')}
            className="text-sm font-semibold text-[#E34F4D] inline-flex items-center gap-1.5 hover:opacity-80 cursor-pointer"
          >
            All Cakes
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 sm:gap-5">
          {CAKEPLUS_BRAND.deliciousToppings.map((item) => (
            <button
              key={item.name}
              onClick={() => onNavigate('cakes', item.name)}
              className="group bg-white rounded-2xl p-3 border border-[#F4C4CF] hover:border-[#E34F4D] transition-all hover:-translate-y-1 hover:shadow-md text-center cursor-pointer"
            >
              <div className="aspect-square rounded-xl overflow-hidden bg-[#FFF7F8] mb-3">
                <SafeImage
                  src={item.image}
                  alt={item.name}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <p className="font-medium text-sm text-[#303030] group-hover:text-[#E34F4D] transition-colors">
                {item.name}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Welcome to Cake Plus — Authentic About Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-3xl border border-[#F4C4CF] p-8 sm:p-12 lg:p-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center shadow-xs">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
              Tiruppur, Tamil Nadu
            </p>
            <h1 className="font-display text-3xl sm:text-5xl text-[#303030] leading-tight text-balance">
              Welcome to Cake Plus
            </h1>
            <p className="text-base sm:text-lg font-medium text-[#E34F4D]">
              {CAKEPLUS_BRAND.tagline}
            </p>
            <p className="text-sm sm:text-base text-[#4A4A4A] leading-relaxed">
              {CAKEPLUS_BRAND.aboutP1}
            </p>
            <p className="text-sm sm:text-base text-[#4A4A4A] leading-relaxed">
              {CAKEPLUS_BRAND.aboutP2}
            </p>
            <div className="flex flex-wrap gap-3 pt-3">
              <button
                onClick={() => onNavigate('cakes', 'All Cakes')}
                className="px-6 py-3 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl hover:bg-[#c93e3c] transition-all hover:-translate-y-0.5 inline-flex items-center gap-2 cursor-pointer"
              >
                Explore Our Cakes
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => onNavigate('custom-cake')}
                className="px-6 py-3 bg-[#FFF7F8] text-[#303030] border border-[#F4C4CF] text-sm font-semibold rounded-xl hover:border-[#E34F4D] transition-colors cursor-pointer"
              >
                Customize Your Cake
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            <div className="aspect-square rounded-2xl overflow-hidden bg-[#FFF7F8] border border-[#F4C4CF]">
              <SafeImage
                src="https://cakeplus.in/wp-content/uploads/2026/02/Birthday-Cake.png"
                alt="Cake Plus Birthday Cake"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="aspect-square rounded-2xl overflow-hidden bg-[#FFF7F8] border border-[#F4C4CF] mt-6">
              <SafeImage
                src="https://cakeplus.in/wp-content/uploads/2026/02/Wedding-Cake.png"
                alt="Cake Plus Wedding Cake"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4. Our Finest Creations in Every Flavour */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-8">
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D] mb-1">
              Our Finest Cakes
            </p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
              Our Finest Creations in Every Flavour
            </h2>
          </div>
          <button
            onClick={() => onNavigate('cakes', 'All Cakes')}
            className="text-sm font-semibold text-[#E34F4D] inline-flex items-center gap-1.5 hover:opacity-80 cursor-pointer"
          >
            View All Items
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {signatureCakes.map((product) => (
            <article
              key={product.id}
              onClick={() => onSelectProduct(product)}
              className="group bg-white rounded-2xl border border-[#F4C4CF] overflow-hidden flex flex-col cursor-pointer hover:border-[#E34F4D] transition-all hover:-translate-y-1 hover:shadow-md"
            >
              <div className="aspect-square bg-[#FFF7F8] overflow-hidden">
                <SafeImage
                  src={product.imageUrl}
                  imageId={product.imageId}
                  alt={product.name}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col">
                <p className="text-[11px] font-medium text-[#E34F4D] mb-1 truncate">
                  {product.category}
                </p>
                <h3 className="font-semibold text-base text-[#303030] mb-1.5 line-clamp-1">
                  {product.name}
                </h3>
                <p className="text-xs text-[#4A4A4A] line-clamp-2 mb-3 flex-1">
                  {product.description}
                </p>
                <div className="pt-3 border-t border-[#FFDBE2] flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-[#303030] tabular-nums">
                    {product.maxPrice && product.maxPrice > product.price
                      ? `${formatCurrency(product.price)} – ${formatCurrency(product.maxPrice)}`
                      : formatCurrency(product.price)}
                  </span>
                  <span className="text-xs font-semibold text-[#E34F4D]">Select Options</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 5. Discover Our Cake Delights — 4 Promises */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D] mb-1">
            Why Cake Plus
          </p>
          <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
            Discover Our Cake Delights
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {CAKEPLUS_BRAND.promises.map((item, idx) => {
            const Icon = promiseIcons[idx];
            const accentBg = ['bg-[#E34F4D]', 'bg-[#FD85B2]', 'bg-[#EAC76F]', 'bg-[#A8A3D8]'][idx];
            const iconColor = idx === 2 ? 'text-[#303030]' : 'text-white';
            return (
              <div
                key={item.title}
                className="bg-white rounded-2xl border border-[#F4C4CF] p-6 space-y-3 hover:-translate-y-1 hover:shadow-md transition-all"
              >
                <div
                  className={`w-12 h-12 rounded-xl ${accentBg} ${iconColor} flex items-center justify-center`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display text-xl text-[#303030]">{item.title}</h3>
                <p className="text-sm text-[#4A4A4A] leading-relaxed">{item.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Authentic "Get it Delivered over Tiruppur" Marquee Strip */}
      <section className="w-full overflow-hidden bg-gradient-to-r from-[#E34F4D] via-[#FD85B2] to-[#E34F4D] py-3.5 text-white shadow-xs">
        <div className="cp-marquee-track items-center gap-10">
          {Array.from({ length: 12 }).map((_, i) => (
            <span
              key={i}
              className="inline-flex items-center gap-3 font-display text-lg sm:text-xl whitespace-nowrap"
            >
              <Truck className="w-5 h-5 text-[#EAC76F]" />
              Get it Delivered over Tirupur
              <span className="text-[#EAC76F]">✦</span>
            </span>
          ))}
        </div>
      </section>

      {/* 7. Authentic Excellent Rating Section (Loved by Cake Lovers — Google / Trustindex) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border-2 border-[#F4C4CF] rounded-3xl p-7 sm:p-10 lg:p-12 shadow-sm space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2.5">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
              Customer Reviews
            </p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
              {excellentRating.heading}
            </h2>
            <p className="text-sm sm:text-base text-[#4A4A4A] leading-relaxed">
              {excellentRating.subheading}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Summary Badge matching Trustindex Excellent Rating header */}
            <div className="lg:col-span-3 rounded-2xl bg-gradient-to-br from-[#FFF7F8] via-[#FFDBE2]/60 to-[#EAC76F]/25 border border-[#F4C4CF] p-6 flex flex-col items-center justify-center text-center space-y-3">
              <p className="font-display text-2xl text-[#303030]">{excellentRating.label}</p>
              <div className="flex items-center gap-1" aria-label="Google rating stars">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className="w-6 h-6 fill-[#F5B400] text-[#F5B400]"
                  />
                ))}
              </div>
              <p className="text-sm text-[#4A4A4A]">
                Based on <strong className="text-[#303030]">{excellentRating.reviewCount} reviews</strong>
              </p>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#303030] bg-white border border-[#F4C4CF] px-3 py-1.5 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
                Verified by {excellentRating.source}
              </span>
              <a
                href={CAKEPLUS_BRAND.googleMapsSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-[#E34F4D] hover:underline inline-flex items-center gap-1 pt-1"
              >
                View on Google Maps
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {/* Authentic Google Reviews from cakeplus.in */}
            <div className="lg:col-span-9 grid grid-cols-1 md:grid-cols-3 gap-5">
              {excellentRating.reviews.map((rev, idx) => {
                const topAccent = ['border-t-[#E34F4D]', 'border-t-[#A8A3D8]', 'border-t-[#EAC76F]'][
                  idx % 3
                ];
                return (
                  <article
                    key={rev.author}
                    className={`bg-[#FFF7F8] border border-[#F4C4CF] border-t-4 ${topAccent} rounded-2xl p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 hover:shadow-sm transition-all`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-0.5" aria-label={`${rev.stars} out of 5 stars`}>
                          {Array.from({ length: 5 }).map((_, sIdx) => (
                            <Star
                              key={sIdx}
                              className={`w-4 h-4 ${
                                sIdx < rev.stars
                                  ? 'fill-[#F5B400] text-[#F5B400]'
                                  : 'text-[#D4D4D4]'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] font-semibold text-[#4A4A4A]">
                          {excellentRating.source}
                        </span>
                      </div>
                      <p className="text-sm text-[#303030] leading-relaxed">{rev.text}</p>
                    </div>
                    <div className="pt-3 border-t border-[#F4C4CF] flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#303030] truncate">{rev.author}</p>
                      <span
                        title={excellentRating.verifiedNote}
                        className="inline-flex items-center gap-1 text-[10px] text-[#16A34A] font-medium shrink-0"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verified
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] text-center text-[#6E6E6E]">
            {excellentRating.verifiedNote}
          </p>
        </div>
      </section>

      {/* 8. "Time for a Delicious Frozen Treat!" Section matching cakeplus.in */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="rounded-3xl overflow-hidden border-2 border-[#F4C4CF] bg-white shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Vibrant Banner matching original Cake+ frozen treat CTA */}
            <div className="lg:col-span-5 bg-gradient-to-br from-[#E34F4D] via-[#EC5F6E] to-[#FD85B2] text-white p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden">
              <div
                aria-hidden="true"
                className="absolute -bottom-10 -right-10 w-44 h-44 rounded-full bg-[#EAC76F]/30 blur-2xl"
              />
              <div className="relative space-y-4">
                <div className="flex items-center gap-3">
                  <img
                    src={CAKEPLUS_BRAND.iconMarkUrl}
                    alt="Cake Plus badge"
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-xl bg-white p-1 object-contain shadow-sm"
                  />
                  <span className="text-xs font-semibold uppercase tracking-wider text-white/95">
                    Our Products · Shop Online
                  </span>
                </div>
                <h2 className="font-display text-3xl sm:text-4xl leading-tight text-balance">
                  Time for a Delicious Frozen Treat!
                </h2>
                <p className="text-sm text-white/95 leading-relaxed">
                  Cool down with our creamy Ice Creams, Fresh Juices, Milk Shakes, Desserts,
                  Drinks, Chat Items, and Cookies made fresh at Cake Plus Tiruppur.
                </p>
                <div className="bg-white/15 backdrop-blur-xs border border-white/25 rounded-2xl p-4 space-y-1.5 text-xs font-medium">
                  <p className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-[#EAC76F] shrink-0" />
                    <span>{CAKEPLUS_BRAND.hoursWeekday}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-[#EAC76F] shrink-0" />
                    <span>{CAKEPLUS_BRAND.hoursWeekend}</span>
                  </p>
                </div>
              </div>
              <div className="relative flex flex-wrap gap-3 pt-6">
                <button
                  onClick={() => onNavigate('products', 'Ice Creams')}
                  className="px-5 py-2.5 bg-white text-[#E34F4D] text-sm font-semibold rounded-xl hover:bg-[#FFF7F8] transition-all hover:-translate-y-0.5 cursor-pointer shadow-xs"
                >
                  Order Now
                </button>
                <a
                  href={CAKEPLUS_BRAND.phoneHref}
                  className="px-5 py-2.5 bg-[#303030]/25 border border-white/40 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 hover:bg-[#303030]/40 transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  Call us {CAKEPLUS_BRAND.phoneDisplay}
                </a>
              </div>
            </div>

            {/* Right Authentic Showcase + Real Frozen Products */}
            <div className="lg:col-span-7 p-6 sm:p-8 space-y-6 bg-[#FFF7F8]">
              {/* Authentic 5-category image strip from cakeplus.in home */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#E34F4D]">
                    Explore Non-Cake Categories
                  </p>
                  <button
                    onClick={() => onNavigate('products', 'All Products')}
                    className="text-xs font-semibold text-[#E34F4D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    View More
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {CAKEPLUS_BRAND.homeOnlineShowcase.map((item) => (
                    <button
                      key={item.category}
                      onClick={() => onNavigate('products', item.category)}
                      className="group bg-white rounded-xl border border-[#F4C4CF] hover:border-[#E34F4D] p-2 text-center transition-all hover:-translate-y-0.5 cursor-pointer"
                    >
                      <div className="aspect-square rounded-lg overflow-hidden bg-[#FFF7F8] mb-2">
                        <SafeImage
                          src={item.image}
                          alt={item.category}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <p className="text-[11px] font-semibold text-[#303030] group-hover:text-[#E34F4D] truncate">
                        {item.category}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Actual Frozen Dessert & Milkshake Products */}
              <div>
                <div className="flex flex-wrap gap-2 mb-3">
                  {PRODUCTS_PAGE_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => onNavigate('products', cat)}
                      className="px-3 py-1 text-[11px] font-semibold rounded-lg bg-white border border-[#F4C4CF] text-[#4A4A4A] hover:border-[#E34F4D] hover:text-[#E34F4D] transition-colors cursor-pointer"
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {frozenAndDessertProducts.map((p) => (
                    <article
                      key={p.id}
                      onClick={() => onSelectProduct(p)}
                      className="group bg-white rounded-2xl border border-[#F4C4CF] p-2.5 flex items-center gap-3.5 cursor-pointer hover:border-[#E34F4D] hover:shadow-sm transition-all"
                    >
                      <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#FFF7F8] shrink-0">
                        <SafeImage
                          src={p.imageUrl}
                          alt={p.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-semibold text-[#E34F4D] uppercase tracking-wide truncate">
                          {p.category}
                        </p>
                        <h3 className="text-sm font-semibold text-[#303030] truncate group-hover:text-[#E34F4D] transition-colors">
                          {p.name}
                        </h3>
                        <p className="text-[11px] text-[#4A4A4A] line-clamp-1 mt-0.5">
                          {p.description}
                        </p>
                        <p className="font-mono text-xs font-semibold text-[#303030] tabular-nums mt-1">
                          {formatCurrency(p.price)}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
