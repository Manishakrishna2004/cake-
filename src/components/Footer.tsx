import { Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { CAKEPLUS_BRAND, getWhatsAppUrl } from '../lib/cakeplusBrand';
import type { AppView } from '../types/bakery';

interface FooterProps {
  onNavigate: (view: AppView, category?: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <>
      <footer className="relative mt-14 overflow-hidden bg-[#FD85B2] text-white">
        {/* Decorative top confetti sprinkle band directly from cakeplus.in */}
        <div
          aria-hidden="true"
          className="h-14 sm:h-20 w-full bg-top bg-repeat-x bg-[#FFDBE2]"
          style={{
            backgroundImage: `url("${CAKEPLUS_BRAND.footerDecorSvg}")`,
            backgroundSize: 'auto 100%',
          }}
        />

        {/* Subtle colorful corner glow accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -left-16 w-64 h-64 rounded-full bg-[#EAC76F]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-24 -right-20 w-72 h-72 rounded-full bg-[#A8A3D8]/30 blur-3xl"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-5">
            <button
              onClick={() => onNavigate('store')}
              className="inline-block bg-white px-4 py-2.5 rounded-2xl shadow-md hover:scale-[1.03] transition-transform cursor-pointer"
              aria-label="Cake Plus Home"
            >
              <img
                src={CAKEPLUS_BRAND.logoUrl}
                alt="Cake Plus logo"
                referrerPolicy="no-referrer"
                className="h-10 w-auto object-contain"
              />
            </button>
            <p className="text-sm text-white/95 leading-relaxed max-w-sm">
              {CAKEPLUS_BRAND.footerSummary}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href={CAKEPLUS_BRAND.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-white/20 hover:bg-[#1877F2] text-white text-xs font-semibold backdrop-blur-xs transition-all hover:-translate-y-0.5 inline-flex items-center gap-1.5"
              >
                Facebook
              </a>
              <a
                href={CAKEPLUS_BRAND.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-white/20 hover:bg-[#E1306C] text-white text-xs font-semibold backdrop-blur-xs transition-all hover:-translate-y-0.5 inline-flex items-center gap-1.5"
              >
                Instagram
              </a>
              <a
                href={CAKEPLUS_BRAND.youtube}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-white/20 hover:bg-[#FF0000] text-white text-xs font-semibold backdrop-blur-xs transition-all hover:-translate-y-0.5 inline-flex items-center gap-1.5"
              >
                YouTube
              </a>
            </div>
          </div>

          {/* Shop Online (exact 7 non-cake categories) */}
          <div className="lg:col-span-3 space-y-2.5 text-sm">
            <h3 className="font-display text-xl text-white mb-4 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#EAC76F]" />
              Shop Online
            </h3>
            <ul className="space-y-2">
              {CAKEPLUS_BRAND.shopOnlineCategories.map((c) => (
                <li key={c}>
                  <button
                    onClick={() => onNavigate('products', c)}
                    className="text-white/95 hover:text-[#303030] hover:translate-x-1 transition-all inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span className="text-[#EAC76F]">›</span>
                    {c}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Quick Links */}
          <div className="lg:col-span-2 space-y-2.5 text-sm">
            <h3 className="font-display text-xl text-white mb-4 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#A8A3D8]" />
              Quick Links
            </h3>
            <ul className="space-y-2">
              <li>
                <button
                  onClick={() => onNavigate('store')}
                  className="text-white/95 hover:text-[#303030] hover:translate-x-1 transition-all cursor-pointer"
                >
                  Home
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate('about')}
                  className="text-white/95 hover:text-[#303030] hover:translate-x-1 transition-all cursor-pointer"
                >
                  About Us
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate('cakes', 'All Cakes')}
                  className="text-white/95 hover:text-[#303030] hover:translate-x-1 transition-all cursor-pointer"
                >
                  Cakes
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate('products', 'All Products')}
                  className="text-white/95 hover:text-[#303030] hover:translate-x-1 transition-all cursor-pointer"
                >
                  Products
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate('custom-cake')}
                  className="text-white/95 hover:text-[#303030] hover:translate-x-1 transition-all cursor-pointer"
                >
                  Custom Cakes
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate('contact')}
                  className="text-white/95 hover:text-[#303030] hover:translate-x-1 transition-all cursor-pointer"
                >
                  Contact Us
                </button>
              </li>
            </ul>
          </div>

          {/* Address & Contact */}
          <div className="lg:col-span-3 space-y-3.5 text-sm">
            <h3 className="font-display text-xl text-white mb-4 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E34F4D]" />
              Address
            </h3>
            <a
              href={CAKEPLUS_BRAND.googleMapsSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-2.5 text-white/95 hover:text-[#303030] transition-colors leading-relaxed"
            >
              <MapPin className="w-4 h-4 shrink-0 mt-1 text-[#EAC76F]" />
              <span>
                {CAKEPLUS_BRAND.addressLines.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </span>
            </a>
            <a
              href={CAKEPLUS_BRAND.phoneHref}
              className="flex items-center gap-2.5 font-mono font-semibold text-white hover:text-[#303030] transition-colors"
            >
              <Phone className="w-4 h-4 shrink-0 text-[#EAC76F]" />
              <span>{CAKEPLUS_BRAND.phoneDisplay}</span>
            </a>
            <a
              href={`mailto:${CAKEPLUS_BRAND.email}`}
              className="flex items-center gap-2.5 text-white/95 hover:text-[#303030] transition-colors break-all"
            >
              <Mail className="w-4 h-4 shrink-0 text-[#EAC76F]" />
              <span>{CAKEPLUS_BRAND.email}</span>
            </a>
            <div className="pt-1">
              <a
                href={getWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5a] text-white text-xs font-semibold shadow-sm transition-all hover:-translate-y-0.5"
              >
                <MessageCircle className="w-4 h-4" />
                Chat on WhatsApp
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Strip */}
        <div className="relative bg-[#E34F4D] py-4 px-4">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/95">
            <p>© 2026 cakeplus.in All Rights Reserved.</p>
            <p className="text-white/90">
              Pooluvapatti, Tiruppur · {CAKEPLUS_BRAND.hoursSummary}
            </p>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Contact Button accessible on desktop & mobile */}
      <a
        href={getWhatsAppUrl()}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="WhatsApp Cake Plus"
        className="fixed bottom-5 left-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#25D366] hover:bg-[#1ebe5a] text-white text-xs font-semibold shadow-lg transition-all hover:scale-105"
      >
        <MessageCircle className="w-5 h-5" />
        <span className="hidden sm:inline">WhatsApp us</span>
      </a>
    </>
  );
}
