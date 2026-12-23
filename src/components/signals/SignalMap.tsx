import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Link } from 'react-router-dom';
import { ExternalLink, MapPin } from 'lucide-react';
import { fetchIndiaStatesGeoJson } from '../../services/surveillanceApi';
import { buildEcosystemHref } from '../../services/provenanceService';
import type { Signal } from '../../types/signals';
import { CLASSIFICATION_META } from '../../utils/signalEngine';
import { canonicalGeoState } from '../../utils/format';

export function SignalMap({
  signals,
  selectedSignalId,
  onSelectSignal,
}: {
  signals: Signal[];
  selectedSignalId: string | null;
  onSelectSignal: (signalId: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const geoLayerRef = useRef<L.GeoJSON | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoLoaded, setGeoLoaded] = useState(false);

  // Initialize Leaflet map once on a clean Civic-Maritime editorial canvas (no API-key-gated external tiles)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [22.4, 79.0],
      zoom: 4.5,
      minZoom: 3.5,
      maxZoom: 9,
      zoomSnap: 0.25,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    map.attributionControl.setPrefix('');
    map.attributionControl.addAttribution('India Boundaries: Survey of India / NWIC GeoJSON');
    markersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      geoLayerRef.current = null;
      markersRef.current = null;
    };
  }, []);

  // Load state polygons & shade states neutrally where signals exist vs no signal
  useEffect(() => {
    let active = true;
    const map = mapRef.current;
    if (!map) return;

    const stateCounts = new Map<string, number>();
    for (const s of signals) {
      if (s.state !== 'India (All States)' && s.state !== 'Multi-State') {
        const key = canonicalGeoState(s.state);
        stateCounts.set(key, (stateCounts.get(key) ?? 0) + 1);
      }
    }

    fetchIndiaStatesGeoJson()
      .then(geo => {
        if (!active || !mapRef.current) return;
        if (geoLayerRef.current) {
          geoLayerRef.current.remove();
        }
        const layer = L.geoJSON(geo, {
          style: feature => {
            const props = (feature?.properties ?? {}) as Record<string, string>;
            const rawName = props.ST_NM || props.NAME_1 || props.state || props.name || '';
            const count = stateCounts.get(canonicalGeoState(rawName)) ?? 0;
            return {
              fillColor: count >= 3 ? '#B9D0DE' : count >= 1 ? '#E6EFF4' : '#EFECE6',
              fillOpacity: count > 0 ? 0.72 : 0.45,
              color: count > 0 ? '#1E4D6B' : '#C8C2B6',
              weight: count > 0 ? 1.2 : 0.8,
            };
          },
          onEachFeature: (feature, fLayer) => {
            const props = (feature.properties ?? {}) as Record<string, string>;
            const rawName = props.ST_NM || props.NAME_1 || props.state || props.name || 'State';
            const count = stateCounts.get(canonicalGeoState(rawName)) ?? 0;
            fLayer.bindTooltip(
              `<strong>${rawName}</strong><br/>${
                count > 0
                  ? `${count} signal${count === 1 ? '' : 's'} detected`
                  : 'No qualifying signal in current filters (not zero risk)'
              }`,
              { sticky: true, direction: 'top' }
            );
          },
        }).addTo(mapRef.current);

        geoLayerRef.current = layer;
        const bounds = layer.getBounds();
        if (bounds.isValid()) {
          mapRef.current.fitBounds(bounds, { padding: [16, 16], animate: false });
        }
        setGeoLoaded(true);
        setGeoError(null);
      })
      .catch(err => {
        if (!active) return;
        setGeoError(err instanceof Error ? err.message : 'Unable to load India boundaries.');
      });

    return () => {
      active = false;
    };
  }, [signals]);

  // Render signal markers (strictly non-crimson for unvalidated statistical signals)
  useEffect(() => {
    const group = markersRef.current;
    if (!group) return;
    group.clearLayers();

    for (const s of signals) {
      if (s.lat === null || s.lng === null || s.geographicLevel === 'national') continue;
      const isSelected = s.signalId === selectedSignalId;
      const color =
        s.classification === 'elevated'
          ? '#C65D3A'
          : s.classification === 'watchlist'
            ? '#E6A23C'
            : '#1E4D6B';

      const marker = L.circleMarker([s.lat, s.lng], {
        radius: isSelected ? 11 : s.geographicLevel === 'district' ? 8 : 7,
        fillColor: color,
        fillOpacity: isSelected ? 0.95 : 0.82,
        color: isSelected ? '#1C242B' : '#FFFFFF',
        weight: isSelected ? 2.5 : 1.5,
      });

      marker.bindTooltip(
        `<div style="font-size:11.5px;line-height:1.35">
          <strong>${s.district ? `${s.district}, ${s.state}` : s.state}</strong><br/>
          ${s.disease}<br/>
          <span style="color:${CLASSIFICATION_META[s.classification].color};font-weight:600">${CLASSIFICATION_META[s.classification].label}</span>
          · ${s.observedValue ?? 'N/A'} ${s.metricUnit}
        </div>`,
        { direction: 'top', offset: [0, -6] }
      );

      marker.on('click', () => {
        onSelectSignal(s.signalId);
      });

      marker.addTo(group);
    }
  }, [signals, selectedSignalId, onSelectSignal]);

  const mappableCount = signals.filter(
    s => s.lat !== null && s.lng !== null && s.geographicLevel !== 'national'
  ).length;
  const unmappedCount = signals.length - mappableCount;

  return (
    <div className="an-panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--an-divider)] px-4 py-3">
        <div>
          <h3 className="font-display text-sm font-bold text-[var(--an-ink)]">
            Geographic signal distribution (India)
          </h3>
          <p className="mt-0.5 text-xs text-[var(--an-ink-muted)]">
            {mappableCount} state/district signal(s) plotted at approximate centroids ·{' '}
            {unmappedCount} national/multi-state signal(s) listed in table only.
          </p>
        </div>
        <Link
          to={buildEcosystemHref('atlas', { period: 'w1-w8' })}
          className="an-btn-secondary"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          Open Full Atlas
        </Link>
      </div>

      {geoError && (
        <div className="border-b border-[#E3B9AA] bg-[#FCECE6] px-4 py-2 text-xs text-[#8F3719]">
          Boundary layer failed to load: {geoError}. Signal markers remain visible.
        </div>
      )}

      <div
        ref={containerRef}
        data-testid="signal-map-container"
        className="relative h-[420px] w-full bg-[#EBF1F4]"
        aria-label="Interactive map of India showing early statistical signal locations by state and district"
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--an-divider)] bg-[var(--an-sidebar)] px-4 py-2.5 text-[11px] text-[var(--an-ink-muted)]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--an-ink)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#C65D3A]" aria-hidden="true" /> Elevated signal
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--an-ink)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E6A23C]" aria-hidden="true" /> Watchlist
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--an-ink)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#1E4D6B]" aria-hidden="true" /> Informational
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-[#C8C2B6] bg-[#EFECE6]" aria-hidden="true" /> No signal / unreported
          </span>
        </div>
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3 w-3" aria-hidden="true" />
          {geoLoaded ? 'Raw counts — not population-adjusted risk' : 'Loading boundaries…'}
        </span>
      </div>
    </div>
  );
}
