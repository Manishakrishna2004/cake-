import { useEffect, useState } from 'react';
import { Calendar, Download, FileText, Sparkles, X } from 'lucide-react';
import { formatCampaignDateTime } from '../lib/dateUtils';
import { fetchImageById } from '../lib/firestoreService';
import type { BroadcastCampaign } from '../types/bakery';

interface FestivalPromotionPopupProps {
  promotion: BroadcastCampaign | null;
  onClose: () => void;
  onToast?: (message: string) => void;
}

export function FestivalPromotionPopup({
  promotion,
  onClose,
  onToast,
}: FestivalPromotionPopupProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [mediaReady, setMediaReady] = useState(false);

  useEffect(() => {
    if (!promotion) {
      setResolvedUrl(null);
      setMediaReady(false);
      return;
    }

    let cancelled = false;
    const rawUrl = (promotion.mediaUrl || '').trim();

    if (promotion.mediaType === 'none' || !rawUrl) {
      setResolvedUrl(null);
      setMediaReady(true);
      return;
    }

    if (rawUrl.startsWith('imgref:')) {
      setMediaReady(false);
      void fetchImageById(rawUrl.slice(7))
        .then((loaded) => {
          if (cancelled) return;
          setResolvedUrl(loaded || null);
          setMediaReady(true);
        })
        .catch(() => {
          if (cancelled) return;
          setResolvedUrl(null);
          setMediaReady(true);
        });
    } else {
      setResolvedUrl(rawUrl);
      setMediaReady(true);
    }

    return () => {
      cancelled = true;
    };
  }, [promotion]);

  useEffect(() => {
    if (!promotion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [promotion, onClose]);

  if (!promotion || !mediaReady) return null;

  const isImagePoster = promotion.mediaType === 'image' && Boolean(resolvedUrl);
  const isPdfBrochure = promotion.mediaType === 'pdf' && Boolean(resolvedUrl);

  const handleDownloadPdf = () => {
    if (!resolvedUrl) return;
    try {
      const a = document.createElement('a');
      a.href = resolvedUrl;
      a.download =
        promotion.mediaFileName || `${promotion.title.replace(/\s+/g, '_')}.pdf`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onToast?.('Opening brochure...');
    } catch {
      onToast?.('Could not open brochure.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={promotion.title}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-5 sm:p-8"
      onClick={onClose}
    >
      <div
        className="relative max-w-2xl w-full flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close promotion popup"
          className="absolute -top-3.5 -right-3.5 z-20 w-9 h-9 rounded-full bg-[#111111] text-white border-2 border-white shadow-xl flex items-center justify-center hover:bg-[#E34F4D] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4 stroke-[2.75]" />
        </button>

        {isImagePoster && resolvedUrl ? (
          <div className="w-full flex items-center justify-center rounded-xl overflow-hidden shadow-2xl bg-white">
            <img
              src={resolvedUrl}
              alt={promotion.title}
              className="block max-w-full max-h-[82vh] w-auto h-auto object-contain"
            />
          </div>
        ) : (
          <div className="w-full rounded-2xl overflow-hidden shadow-2xl bg-gradient-to-br from-[#FFE4EC] via-[#FFF7F8] to-[#DCEFFF] border-2 border-white p-8 sm:p-11 text-center space-y-5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#E34F4D]">
              <Sparkles className="w-4 h-4" />
              <span>{promotion.festival || 'Festival Special'}</span>
            </div>

            <h2 className="font-display text-3xl sm:text-5xl text-[#303030] leading-tight text-balance">
              {promotion.title}
            </h2>

            {promotion.offerDetails && (
              <p className="font-display text-2xl sm:text-4xl font-extrabold text-[#E34F4D] tracking-tight">
                {promotion.offerDetails}
              </p>
            )}

            <p className="text-sm sm:text-base text-[#4A4A4A] max-w-lg mx-auto leading-relaxed whitespace-pre-line">
              {promotion.description}
            </p>

            {(promotion.validFrom || promotion.validUntil) && (
              <p className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#4A4A4A] bg-white/80 border border-[#F4C4CF] rounded-lg px-3.5 py-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#E34F4D]" />
                {promotion.validFrom ? formatCampaignDateTime(promotion.validFrom) : 'Now'} –{' '}
                {promotion.validUntil ? formatCampaignDateTime(promotion.validUntil) : 'Limited time'}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {isPdfBrochure && (
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="px-5 py-2.5 text-xs sm:text-sm font-bold uppercase tracking-wider bg-white border border-[#F4C4CF] text-[#303030] rounded-lg hover:border-[#E34F4D] inline-flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#E34F4D]" />
                  <Download className="w-3.5 h-3.5" />
                  View Brochure
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 text-xs sm:text-sm font-bold uppercase tracking-wider bg-[#E34F4D] text-white rounded-lg hover:bg-[#c83e3c] shadow-sm cursor-pointer transition-colors"
              >
                Explore Cake+
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
