import React, { useMemo, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { ArrowRight, ExternalLink, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { GoogleMapsIcon } from '@/src/components/common/BrandIcons';

export const DEFAULT_GOOGLE_MAPS_URL = 'https://maps.app.goo.gl/sBC1epR4XqYZsJGbA';

// Coordinates resolved directly from https://maps.app.goo.gl/sBC1epR4XqYZsJGbA
export const AURA_LOCATION_COORDS: { lat: number; lng: number } = {
  lat: 9.000303,
  lng: 38.783766,
};

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

interface AuraLocationMarkerProps {
  title: string;
  locationLabel: string;
  mapsUrl: string;
  directionsLabel: string;
}

const AuraLocationMarker: React.FC<AuraLocationMarkerProps> = ({
  title,
  locationLabel,
  mapsUrl,
  directionsLabel,
}) => {
  const [infoOpen, setInfoOpen] = useState(true);
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={AURA_LOCATION_COORDS}
        title={title}
        onClick={() => setInfoOpen((prev) => !prev)}
      >
        <Pin
          background="#315B36"
          borderColor="#D5AA55"
          glyphColor="#F5F1E7"
          scale={1.2}
        />
      </AdvancedMarker>

      {infoOpen && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={260}
          onCloseClick={() => setInfoOpen(false)}
        >
          <div className="p-1 text-start space-y-1.5 font-sans">
            <div className="flex items-center gap-1.5">
              <GoogleMapsIcon className="h-4 w-4 shrink-0" />
              <p className="text-sm font-semibold text-[#203D2A] leading-tight">
                {title}
              </p>
            </div>
            <p className="text-xs text-[#555a51] leading-snug">{locationLabel}</p>
            <p className="text-[11px] font-mono text-[#777B73] ltr-isolate">
              {AURA_LOCATION_COORDS.lat.toFixed(6)}, {AURA_LOCATION_COORDS.lng.toFixed(6)}
            </p>
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#315B36] hover:text-[#65A84F] underline underline-offset-2"
            >
              <span>{directionsLabel}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

export interface AuraGoogleMapProps {
  mapsUrl?: string;
  locationLabel?: string;
  className?: string;
}

export const AuraGoogleMap: React.FC<AuraGoogleMapProps> = ({
  mapsUrl,
  locationLabel,
  className = '',
}) => {
  const { t, i18n } = useTranslation();
  const safeMapsUrl = mapsUrl && /^https?:\/\//i.test(mapsUrl.trim())
    ? mapsUrl.trim()
    : DEFAULT_GOOGLE_MAPS_URL;
  const resolvedLabel = locationLabel || t('common.locationFull');

  const mapLanguage = useMemo(() => {
    const code = (i18n.language || 'en').split('-')[0].toLowerCase();
    return ['en', 'am', 'fr', 'ar'].includes(code) ? code : 'en';
  }, [i18n.language]);

  if (!MAPS_API_KEY) {
    return (
      <a
        href={safeMapsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`group rounded-2xl border border-[#D5AA55]/45 hover:border-[#65A84F] bg-white/70 hover:bg-white/95 transition-all flex flex-col items-center justify-center p-8 text-center h-[320px] sm:h-[360px] w-full ${className}`}
      >
        <GoogleMapsIcon className="h-11 w-11 mb-3 transition-transform duration-300 group-hover:scale-110" />
        <p className="font-serif text-2xl text-[#203D2A]">Google Maps</p>
        <p className="mt-1.5 text-xs text-[#777B73] max-w-sm flex items-center gap-1.5 justify-center">
          <MapPin className="h-3.5 w-3.5 text-[#D5AA55] shrink-0" />
          <span>{resolvedLabel}</span>
        </p>
        <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#315B36]">
          {t('common.directions')}
          <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
        </span>
      </a>
    );
  }

  return (
    <div
      className={`relative rounded-2xl overflow-hidden border border-[#D5AA55]/45 bg-[#E8E5DA]/40 h-[320px] sm:h-[360px] w-full ${className}`}
    >
      <APIProvider
        apiKey={MAPS_API_KEY}
        libraries={['marker']}
        language={mapLanguage}
        region="ET"
      >
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={AURA_LOCATION_COORDS}
          defaultZoom={16}
          gestureHandling="cooperative"
          mapTypeControl={false}
          streetViewControl={false}
          fullscreenControl={true}
          zoomControl={true}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
        >
          <AuraLocationMarker
            title="AURA Spa & Wellness"
            locationLabel={resolvedLabel}
            mapsUrl={safeMapsUrl}
            directionsLabel={t('common.directions')}
          />
        </GoogleMap>
      </APIProvider>

      <a
        href={safeMapsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-3 start-3 z-10 inline-flex items-center gap-1.5 rounded-xl bg-white/95 hover:bg-white text-[#203D2A] border border-[#D5AA55]/45 shadow-md px-3 py-2 text-xs font-medium transition-colors"
      >
        <GoogleMapsIcon className="h-3.5 w-3.5 shrink-0" />
        <span>{t('common.directions')}</span>
        <ExternalLink className="h-3 w-3 text-[#777B73] shrink-0" />
      </a>
    </div>
  );
};
