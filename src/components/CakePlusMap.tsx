import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { ExternalLink, Navigation } from 'lucide-react';
import { CAKEPLUS_BRAND } from '../lib/cakeplusBrand';

interface ResolvedPlace {
  name: string;
  address: string;
  location: { lat: number; lng: number };
  googleMapsUri?: string;
}

interface PlaceResultLike {
  displayName?: string;
  formattedAddress?: string;
  location?: { lat: () => number; lng: () => number };
  googleMapsURI?: string;
}

function CakePlusPlaceMarker({
  onFallback,
}: {
  onFallback: (reason: string) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const [place, setPlace] = useState<ResolvedPlace | null>(null);
  const [infoOpen, setInfoOpen] = useState(true);
  const [markerRef, marker] = useAdvancedMarkerRef();
  const inFlightRef = useRef(false);
  const resolvedRef = useRef(false);
  const onFallbackRef = useRef(onFallback);
  onFallbackRef.current = onFallback;

  useEffect(() => {
    if (!placesLib || resolvedRef.current || inFlightRef.current) return;
    let cancelled = false;
    inFlightRef.current = true;

    placesLib.Place.searchByText({
      textQuery: CAKEPLUS_BRAND.mapsQuery,
      fields: ['displayName', 'formattedAddress', 'location', 'googleMapsURI'],
      maxResultCount: 1,
    })
      .then((res: { places?: PlaceResultLike[] }) => {
        resolvedRef.current = true;
        inFlightRef.current = false;
        if (cancelled) return;
        const first = res?.places?.[0];
        if (!first?.location) {
          onFallbackRef.current('embed');
          return;
        }
        setPlace({
          name: first.displayName || CAKEPLUS_BRAND.name,
          address: first.formattedAddress || CAKEPLUS_BRAND.address,
          location: {
            lat: first.location.lat(),
            lng: first.location.lng(),
          },
          googleMapsUri: first.googleMapsURI || undefined,
        });
      })
      .catch((err: unknown) => {
        resolvedRef.current = true;
        inFlightRef.current = false;
        const msg = String(err ?? '');
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('429')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (!cancelled) {
          onFallbackRef.current('embed');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib]);

  if (!place) return null;

  return (
    <GoogleMap
      mapId="DEMO_MAP_ID"
      center={place.location}
      defaultZoom={16}
      gestureHandling="cooperative"
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      className="w-full h-full"
    >
      <AdvancedMarker
        ref={markerRef}
        position={place.location}
        title={place.name}
        onClick={() => setInfoOpen(true)}
      >
        <Pin background="#E34F4D" borderColor="#9F2422" glyphColor="#FFFFFF" scale={1.25} />
      </AdvancedMarker>
      {infoOpen && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={260}
          onCloseClick={() => setInfoOpen(false)}
        >
          <div className="p-1 text-[#303030] space-y-1.5">
            <p className="font-semibold text-sm text-[#E34F4D]">{place.name}</p>
            <p className="text-xs leading-relaxed text-[#4A4A4A]">{place.address}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <a
                href={CAKEPLUS_BRAND.googleMapsDirectionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-[#E34F4D] hover:underline inline-flex items-center gap-1"
              >
                <Navigation className="w-3 h-3" />
                Get Directions
              </a>
              <a
                href={place.googleMapsUri || CAKEPLUS_BRAND.googleMapsSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium text-[#303030] hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                Open Maps
              </a>
            </div>
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
}

export function CakePlusMap() {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [useEmbedFallback, setUseEmbedFallback] = useState(!apiKey);

  useEffect(() => {
    const onQuota = () => setUseEmbedFallback(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  return (
    <div className="bg-white border-2 border-[#F4C4CF] rounded-3xl overflow-hidden shadow-sm">
      <div className="h-[360px] sm:h-[430px] w-full bg-[#FFF7F8] relative">
        {useEmbedFallback || !apiKey ? (
          <iframe
            title="Cake Plus Bakery Location - Tiruppur"
            src={CAKEPLUS_BRAND.googleMapsEmbedUrl}
            className="w-full h-full border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        ) : (
          <APIProvider
            apiKey={apiKey}
            libraries={['marker', 'places']}
            language="en"
            region="IN"
            onError={() => setUseEmbedFallback(true)}
          >
            <CakePlusPlaceMarker onFallback={() => setUseEmbedFallback(true)} />
          </APIProvider>
        )}
      </div>
      <div className="px-5 py-4 bg-[#FFF7F8] border-t border-[#F4C4CF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-[#4A4A4A] leading-relaxed">
          <strong className="text-[#303030]">Cake Plus Tiruppur:</strong>{' '}
          {CAKEPLUS_BRAND.address}
        </p>
        <div className="flex flex-wrap gap-2 shrink-0">
          <a
            href={CAKEPLUS_BRAND.googleMapsDirectionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 bg-[#E34F4D] hover:bg-[#c93e3c] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors"
          >
            <Navigation className="w-3.5 h-3.5" />
            Get Directions
          </a>
          <a
            href={CAKEPLUS_BRAND.googleMapsSearchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 bg-white border border-[#F4C4CF] hover:border-[#E34F4D] text-[#303030] text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#E34F4D]" />
            Open Google Maps
          </a>
        </div>
      </div>
    </div>
  );
}
