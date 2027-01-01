import { Mail, MapPin, Phone } from 'lucide-react';
import { CAKEPLUS_BRAND, getWhatsAppUrl } from '../lib/cakeplusBrand';
import type { AppView } from '../types/bakery';
import { FacebookLogo, InstagramLogo, WhatsAppLogo, YouTubeLogo } from './SocialIcons';

interface FooterProps {
  onNavigate: (view: AppView, category?: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <>
      <footer className="relative mt-16 overflow-hidden bg-[#E34F4D] text-white">
        {/* Decorative sprinkle wave band from cakeplus.in */}
        <div
          aria-hidden="true"
          className="h-14 sm:h-20 w-full bg-[#FFDBE2] bg-top bg-repeat-x"
          style={{
            backgroundImage: `url("${CAKEPLUS_BRAND.footerDecorSvg}")`,
            backgroundSize: 'auto 100%',
          }}
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-5">
            <button
              onClick={() => onNavigate('store')}
              className="inline-block bg-white px-4 py-2.5 rounded-2xl shadow-md cursor-pointer"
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
              {[
                { label: 'Facebook', href: CAKEPLUS_BRAND.facebook, hover: 'hover:bg-[#1877F2]', Icon: FacebookLogo },
                { label: 'Instagram', href: CAKEPLUS_BRAND.instagram, hover: 'hover:bg-[#E1306C]', Icon: InstagramLogo },
                { label: 'YouTube', href: CAKEPLUS_BRAND.youtube, hover: 'hover:bg-[#FF0000]', Icon: YouTubeLogo },
              ].map(({ label, href, hover, Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  title={label}
                  className={`w-10 h-10 rounded-xl bg-white/20 ${hover} text-white transition-colors inline-flex items-center justify-center`}
                >
                  <Icon className="w-5 h-5" />
                </a>
              ))}
            </div>
          </div>

          {/* Shop Online */}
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
                    className="text-white/95 hover:text-[#303030] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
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
              {[
                { label: 'Home', view: 'store' as AppView },
                { label: 'About Us', view: 'about' as AppView },
                { label: 'Cakes', view: 'cakes' as AppView, cat: 'All Cakes' },
                { label: 'Products', view: 'products' as AppView, cat: 'All Products' },
                { label: 'Custom Cakes', view: 'custom-cake' as AppView },
                { label: 'Contact Us', view: 'contact' as AppView },
                { label: 'Gallery', view: 'gallery' as AppView },
              ].map((link) => (
                <li key={link.label}>
                  <button
                    onClick={() => onNavigate(link.view, link.cat)}
                    className="text-white/95 hover:text-[#303030] cursor-pointer inline-block transition-colors"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Address & Contact */}
          <div className="lg:col-span-3 space-y-3.5 text-sm">
            <h3 className="font-display text-xl text-white mb-4 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FFDBE2]" />
              Address
            </h3>
            <a
              href={CAKEPLUS_BRAND.googleMapsSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-2.5 text-white/95 hover:text-[#303030] leading-relaxed transition-colors"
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
              className="flex items-center gap-2.5 text-white/95 hover:text-[#303030] break-all transition-colors"
            >
              <Mail className="w-4 h-4 shrink-0 text-[#EAC76F]" />
              <span>{CAKEPLUS_BRAND.email}</span>
            </a>
            <div className="pt-1">
              <a
                href={getWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5a] text-white text-xs font-semibold shadow-sm transition-colors"
              >
                <WhatsAppLogo variant="badge" className="w-4 h-4 shrink-0" />
                Chat on WhatsApp
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Strip */}
        <div className="bg-[#E34F4D] py-4 px-4">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/95">
            <p>© 2026 cakeplus.in All Rights Reserved.</p>
            <p className="text-white/90">
              Pooluvapatti, Tiruppur · {CAKEPLUS_BRAND.hoursSummary}
            </p>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Contact Button */}
      <a
        href={getWhatsAppUrl()}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="WhatsApp Cake Plus"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#25D366] hover:bg-[#1ebe5a] text-white text-xs font-semibold shadow-lg transition-colors"
      >
        <WhatsAppLogo variant="badge" className="w-5 h-5 shrink-0" />
        <span className="hidden sm:inline">WhatsApp us</span>
      </a>
    </>
  );
}
