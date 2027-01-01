import { useEffect, useState } from 'react';
import { Calendar, Download, FileText, Megaphone, Share2, Sparkles, X } from 'lucide-react';
import {
  isCampaignActiveAt,
  subscribeToPublishedStorefrontCampaigns,
} from '../lib/broadcastService';
import { formatCampaignDateTime } from '../lib/dateUtils';
import { fetchImageById } from '../lib/firestoreService';
import type { BroadcastCampaign } from '../types/bakery';
import { SafeImage } from './SafeImage';

interface CustomerCampaignsSectionProps {
  campaigns?: BroadcastCampaign[];
  onToast: (message: string) => void;
}

export function CustomerCampaignsSection({
  campaigns: controlledCampaigns,
  onToast,
}: CustomerCampaignsSectionProps) {
  const [fallbackCampaigns, setFallbackCampaigns] = useState<BroadcastCampaign[]>([]);
  const [previewCampaign, setPreviewCampaign] = useState<BroadcastCampaign | null>(null);
  const [resolvedPdfUrl, setResolvedPdfUrl] = useState<string | null>(null);

  useEffect(() => {
    if (controlledCampaigns !== undefined) return;
    return subscribeToPublishedStorefrontCampaigns((items) => {
      setFallbackCampaigns(items.filter((c) => isCampaignActiveAt(c)));
    });
  }, [controlledCampaigns]);

  const campaigns = controlledCampaigns ?? fallbackCampaigns;

  // Close open brochure preview immediately if the promotion expires, is cancelled, or deleted
  useEffect(() => {
    if (!previewCampaign) return;
    if (!campaigns.some((c) => c.id === previewCampaign.id)) {
      setPreviewCampaign(null);
    }
  }, [campaigns, previewCampaign]);

  useEffect(() => {
    if (!previewCampaign) {
      setResolvedPdfUrl(null);
      return;
    }
    if (previewCampaign.mediaType === 'pdf' && previewCampaign.mediaUrl) {
      if (previewCampaign.mediaUrl.startsWith('imgref:')) {
        const id = previewCampaign.mediaUrl.slice(7);
        void fetchImageById(id).then(setResolvedPdfUrl);
      } else {
        setResolvedPdfUrl(previewCampaign.mediaUrl);
      }
    } else if (previewCampaign.mediaType === 'image' && previewCampaign.mediaUrl?.startsWith('imgref:')) {
      void fetchImageById(previewCampaign.mediaUrl.slice(7)).then(setResolvedPdfUrl);
    } else {
      setResolvedPdfUrl(previewCampaign.mediaUrl || null);
    }
  }, [previewCampaign]);

  if (campaigns.length === 0) return null;

  const handleDownload = async (c: BroadcastCampaign) => {
    try {
      let url = c.mediaUrl || '';
      if (url.startsWith('imgref:')) {
        const loaded = await fetchImageById(url.slice(7));
        if (!loaded) {
          onToast('Brochure file is unavailable right now.');
          return;
        }
        url = loaded;
      }
      if (!url) {
        onToast('No brochure file attached to this promotion.');
        return;
      }
      const a = document.createElement('a');
      a.href = url;
      a.download = c.mediaFileName || `${c.title.replace(/\s+/g, '_')}.${c.mediaType === 'pdf' ? 'pdf' : 'jpg'}`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onToast('Downloading brochure...');
    } catch {
      onToast('Could not download the brochure. Try opening it first.');
    }
  };

  const handleShare = async (c: BroadcastCampaign) => {
    const shareText = `${c.title}${c.offerDetails ? ` — ${c.offerDetails}` : ''}\n${c.description}\n${window.location.origin}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: c.title,
          text: shareText,
          url: window.location.origin,
        });
        return;
      } catch {
        // User cancelled or share unsupported — fall through to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      onToast('Promotion details copied to clipboard.');
    } catch {
      onToast('Sharing is not supported on this device.');
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="mb-8">
        <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D] mb-1">
          Latest from Cake+
        </p>
        <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
          Festive Specials &amp; Announcements
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {campaigns.map((c) => {
          const isPromo = c.kind === 'promotion';
          return (
            <article
              key={c.id}
              className="bg-white border border-[#F4C4CF] rounded-3xl overflow-hidden flex flex-col shadow-xs hover:border-[#E34F4D] transition-colors"
            >
              {c.mediaType === 'image' && c.mediaUrl ? (
                <button
                  type="button"
                  onClick={() => setPreviewCampaign(c)}
                  className="aspect-[16/10] w-full bg-[#FFF7F8] overflow-hidden cursor-pointer"
                >
                  <SafeImage
                    src={c.mediaUrl}
                    alt={c.title}
                    className="w-full h-full object-cover"
                  />
                </button>
              ) : c.mediaType === 'pdf' ? (
                <button
                  type="button"
                  onClick={() => setPreviewCampaign(c)}
                  className="h-44 w-full bg-[#FFF7F8] border-b border-[#FFDBE2] flex flex-col items-center justify-center gap-2 text-[#E34F4D] cursor-pointer hover:bg-[#FFF0F3] transition-colors"
                >
                  <FileText className="w-10 h-10 stroke-[1.5]" />
                  <span className="text-xs font-semibold px-4 truncate max-w-full">
                    {c.mediaFileName || 'View PDF Brochure'}
                  </span>
                </button>
              ) : null}

              <div className="p-6 flex-1 flex flex-col">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E34F4D] uppercase tracking-wide">
                    {isPromo ? <Sparkles className="w-3.5 h-3.5" /> : <Megaphone className="w-3.5 h-3.5" />}
                    {isPromo ? c.festival || 'Festival Special' : 'Announcement'}
                  </span>
                </div>
                <h3 className="font-display text-xl text-[#303030] mb-1.5">{c.title}</h3>
                {c.offerDetails && (
                  <p className="text-xs font-semibold text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-2.5 py-1.5 mb-2">
                    {c.offerDetails}
                  </p>
                )}
                <p className="text-sm text-[#4A4A4A] leading-relaxed flex-1 line-clamp-3">
                  {c.description}
                </p>
                {(c.validFrom || c.validUntil) && (
                  <p className="text-[11px] text-[#6E6E6E] mt-3 flex items-center gap-1.5 font-mono">
                    <Calendar className="w-3 h-3" />
                    {c.validFrom ? formatCampaignDateTime(c.validFrom) : 'Now'} –{' '}
                    {c.validUntil ? formatCampaignDateTime(c.validUntil) : 'Ongoing'}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-[#FFDBE2]">
                  {c.mediaType !== 'none' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPreviewCampaign(c)}
                        className="px-3 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] text-[#303030] rounded-lg hover:border-[#E34F4D] cursor-pointer"
                      >
                        View Brochure
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownload(c)}
                        className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#F4C4CF] text-[#303030] rounded-lg hover:border-[#E34F4D] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        Download
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleShare(c)}
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#F4C4CF] text-[#303030] rounded-lg hover:border-[#E34F4D] inline-flex items-center gap-1 cursor-pointer ml-auto"
                  >
                    <Share2 className="w-3 h-3" />
                    Share
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {previewCampaign && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setPreviewCampaign(null)}
        >
          <div
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#E34F4D]">
                  {previewCampaign.kind === 'promotion'
                    ? previewCampaign.festival || 'Festival Promotion'
                    : 'Cake+ Announcement'}
                </p>
                <h3 className="font-display text-2xl text-[#303030]">{previewCampaign.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewCampaign(null)}
                aria-label="Close preview"
                className="p-1.5 rounded-lg hover:bg-[#FFF7F8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {previewCampaign.mediaType === 'image' && resolvedPdfUrl && (
              <div className="rounded-2xl overflow-hidden bg-[#FFF7F8] border border-[#FFDBE2]">
                <img
                  src={resolvedPdfUrl}
                  alt={previewCampaign.title}
                  className="w-full max-h-[60vh] object-contain"
                />
              </div>
            )}

            {previewCampaign.mediaType === 'pdf' && resolvedPdfUrl && (
              <div className="rounded-2xl overflow-hidden border border-[#F4C4CF] bg-[#FFF7F8]">
                <iframe
                  title={previewCampaign.title}
                  src={resolvedPdfUrl}
                  className="w-full h-[55vh]"
                />
              </div>
            )}

            {previewCampaign.offerDetails && (
              <p className="text-sm font-semibold text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl px-4 py-2.5">
                {previewCampaign.offerDetails}
              </p>
            )}
            <p className="text-sm text-[#4A4A4A] leading-relaxed whitespace-pre-line">
              {previewCampaign.description}
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {previewCampaign.mediaType !== 'none' && (
                <button
                  type="button"
                  onClick={() => void handleDownload(previewCampaign)}
                  className="px-4 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl hover:bg-[#c83e3c] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Brochure
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleShare(previewCampaign)}
                className="px-4 py-2 text-xs font-semibold bg-white border border-[#F4C4CF] text-[#303030] rounded-xl hover:border-[#E34F4D] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
