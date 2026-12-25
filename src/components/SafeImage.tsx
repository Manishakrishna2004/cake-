import { useEffect, useState } from 'react';
import { CakeSlice } from 'lucide-react';
import { fetchImageById } from '../lib/firestoreService';

interface SafeImageProps {
  src?: string;
  imageId?: string;
  alt: string;
  className?: string;
}

const imageCache = new Map<string, string>();

export function SafeImage({ src, imageId, alt, className = '' }: SafeImageProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() => {
    if (src && !src.startsWith('imgref:')) return src;
    const id = imageId || (src?.startsWith('imgref:') ? src.slice(7) : '');
    return id ? imageCache.get(id) ?? null : null;
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (src && !src.startsWith('imgref:')) {
      setResolvedUrl(src);
      return;
    }
    const id = imageId || (src?.startsWith('imgref:') ? src.slice(7) : '');
    if (!id) {
      setResolvedUrl(null);
      return;
    }
    const cached = imageCache.get(id);
    if (cached) {
      setResolvedUrl(cached);
      return;
    }
    let active = true;
    fetchImageById(id)
      .then((url) => {
        if (active && url) {
          imageCache.set(id, url);
          setResolvedUrl(url);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [src, imageId]);

  if (!resolvedUrl || failed) {
    return (
      <div
        className={`bg-[#F3F2EE] flex flex-col items-center justify-center text-[#78716C] ${className}`}
        role="img"
        aria-label={alt}
      >
        <CakeSlice className="w-7 h-7 stroke-[1.5] mb-1.5 opacity-60" />
        <span className="text-[11px] font-medium px-3 text-center truncate max-w-full">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
