import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import L from 'leaflet';
import { AlertTriangle, ChevronRight, ExternalLink, Info, Layers, MapPin, RotateCcw, Search, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  fetchIndiaDistrictsGeoJson,
  fetchIndiaStatesGeoJson,
  getDistrictCentroids,
  getOutbreakRecordsSync,
  getWeeklySummaries,
} from '../services/surveillanceApi';
import {
  CHOROPLETH_SCALE,
  canonicalGeoState,
  formatIsoDateIST,
  formatNumber,
  getChoroplethColor,
  normalizeGeoName,
} from '../utils/format';
import {
  getWeek26CountForDistrict,
  lookupMaharashtraDistrict,
} from '../services/researchDataService';
import {
  buildEcosystemHref,
  compareRegions,
  computePeriodComparison,
  getAllAtlasLayerProvenance,
} from '../services/provenanceService';
import { DataStatusBadge } from '../components/DataStatusBadge';
import { ProvenanceNote, SeverityLabel } from '../components/SeverityTag';
import { GlossaryTooltip } from '../components/Tooltip';
import { EditorialPageHeader } from '../components/EditorialPrimitives';
import type { EnrichedOutbreakRecord, MapMetric } from '../types/surveillance';

type BoundaryLevel = 'states' | 'districts';

interface RegionAggregate {
  key: string;
  name: string;
  stateName: string;
  outbreaks: number;
  cases: number;
  deaths: number;
  avgSeverity: number;
  records: EnrichedOutbreakRecord[];
}

const METRIC_OPTIONS: {
  id: MapMetric;
  label: string;
  enabled: boolean;
  reason?: string;
}[] = [
  { id: 'outbreaks', label: 'Outbreak Count (Observed)', enabled: true },
  { id: 'cases', label: 'Reported Cases (Observed)', enabled: true },
  { id: 'deaths', label: 'Reported Deaths (Observed)', enabled: true },
  { id: 'severity_index', label: 'Mean Severity Index (Derived)', enabled: true },
  {
    id: 'incidence_100k',
    label: 'Syndromic Incidence / 100k (Unavailable)',
    enabled: false,
    reason: 'District population denominators are absent from the 2026 IDSP PDF.',
  },
  {
    id: 'admissions',
    label: 'Hospital Admissions (Unavailable)',
    enabled: false,
    reason: 'Inpatient admissions counts are not reported consistently in the source PDF.',
  },
  {
    id: 'completeness',
    label: 'Reporting Completeness % (Unavailable)',
    enabled: false,
    reason: 'Requires total expected reporting facility rosters per district.',
  },
];

export function RiskMapPage() {
  const allRecords = getOutbreakRecordsSync();
  const weeklySummaries = getWeeklySummaries();
  const centroids = getDistrictCentroids();
  const [searchParams, setSearchParams] = useSearchParams();

  const [level, setLevel] = useState<BoundaryLevel>(() =>
    searchParams.get('district') ? 'districts' : 'states'
  );
  const [metric, setMetric] = useState<MapMetric>('cases');
  const [weekFilter, setWeekFilter] = useState<string>('all');
  const [diseaseFilter, setDiseaseFilter] = useState<string>(() => searchParams.get('disease') || 'all');
  const [showMarkers, setShowMarkers] = useState<boolean>(true);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedFeatureInfo, setSelectedFeatureInfo] = useState<{ label: string; stateLabel: string } | null>(null);
  const [geoQuery, setGeoQuery] = useState<string>('');
  const [geoDropdownOpen, setGeoDropdownOpen] = useState<boolean>(false);
  const [infoOpen, setInfoOpen] = useState<boolean>(false);
  const [compareOpen, setCompareOpen] = useState<boolean>(false);
  const [compareA, setCompareA] = useState<string>('Maharashtra::Nagpur');
  const [compareB, setCompareB] = useState<string>('Maharashtra::Satara');
  const [focusStateName, setFocusStateName] = useState<string | null>(() =>
    searchParams.get('state') || (searchParams.get('focus') === 'maharashtra' ? 'Maharashtra' : null)
  );

  const [statesGeo, setStatesGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [districtsGeo, setDistrictsGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [geoLoading, setGeoLoading] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [tileErrorCount, setTileErrorCount] = useState<number>(0);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const geoLayerRef = useRef<L.GeoJSON | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const diseaseOptions = useMemo(
    () => [...new Set(allRecords.map(r => r.disease))].sort(),
    [allRecords]
  );

  // Filtered outbreak records
  const filteredRecords = useMemo(() => {
    return allRecords.filter(r => {
      if (weekFilter !== 'all' && String(r.weekNumber) !== weekFilter) return false;
      if (diseaseFilter !== 'all' && r.disease !== diseaseFilter) return false;
      return true;
    });
  }, [allRecords, weekFilter, diseaseFilter]);

  // Build district-name lookup via centroids file so GeoJSON district names match source names
  const districtGeoToCanonical = useMemo(() => {
    const map = new Map<string, string>();
    for (const [key, c] of Object.entries(centroids)) {
      const [srcState, srcDist] = key.split('::');
      const gKey = `${canonicalGeoState(c.geoState)}::${normalizeGeoName(c.geoDistrict)}`;
      map.set(gKey, `${canonicalGeoState(srcState)}::${normalizeGeoName(srcDist)}`);
      map.set(`${canonicalGeoState(srcState)}::${normalizeGeoName(srcDist)}`, `${canonicalGeoState(srcState)}::${normalizeGeoName(srcDist)}`);
    }
    // Simplified GeoJSON ships Delhi as one merged polygon rather than 11 reorganized districts.
    map.set('delhi::delhi', 'delhi::southeast');
    return map;
  }, [centroids]);

  // Aggregate by state or district
  const aggregates = useMemo(() => {
    const map = new Map<string, RegionAggregate>();
    for (const r of filteredRecords) {
      const key =
        level === 'states'
          ? canonicalGeoState(r.state)
          : `${canonicalGeoState(r.state)}::${normalizeGeoName(r.district)}`;
      const existing = map.get(key);
      if (existing) {
        existing.outbreaks += 1;
        existing.cases += r.cases ?? 0;
        existing.deaths += r.deaths ?? 0;
        existing.records.push(r);
      } else {
        map.set(key, {
          key,
          name: level === 'states' ? r.state : r.district,
          stateName: r.state,
          outbreaks: 1,
          cases: r.cases ?? 0,
          deaths: r.deaths ?? 0,
          avgSeverity: r.severityScore,
          records: [r],
        });
      }
    }
    for (const agg of map.values()) {
      agg.avgSeverity =
        agg.records.reduce((s, x) => s + x.severityScore, 0) / agg.records.length;
    }
    return map;
  }, [filteredRecords, level]);

  const metricValue = (agg: RegionAggregate | undefined): number => {
    if (!agg) return 0;
    if (metric === 'outbreaks') return agg.outbreaks;
    if (metric === 'cases') return agg.cases;
    if (metric === 'deaths') return agg.deaths;
    if (metric === 'severity_index') return Math.round(agg.avgSeverity);
    return 0;
  };

  const maxMetricVal = useMemo(() => {
    let max = 0;
    for (const agg of aggregates.values()) {
      const v = metricValue(agg);
      if (v > max) max = v;
    }
    return max;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aggregates, metric]);

  // Lazy-load GeoJSON boundary assets
  useEffect(() => {
    let cancelled = false;
    if (level === 'states' && !statesGeo) {
      setGeoLoading(true);
      setGeoError(null);
      fetchIndiaStatesGeoJson()
        .then(data => {
          if (!cancelled) setStatesGeo(data);
        })
        .catch(err => {
          if (!cancelled) setGeoError(err instanceof Error ? err.message : 'Could not load state map.');
        })
        .finally(() => {
          if (!cancelled) setGeoLoading(false);
        });
    } else if (level === 'districts' && !districtsGeo) {
      setGeoLoading(true);
      setGeoError(null);
      fetchIndiaDistrictsGeoJson()
        .then(data => {
          if (!cancelled) setDistrictsGeo(data);
        })
        .catch(err => {
          if (!cancelled) setGeoError(err instanceof Error ? err.message : 'Could not load district map.');
        })
        .finally(() => {
          if (!cancelled) setGeoLoading(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [level, statesGeo, districtsGeo]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [22.5, 79.0],
      zoom: 5,
      minZoom: 4,
      maxZoom: 11,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    // Dedicated panes guarantee centroid markers never render behind reloaded district polygons.
    const choroplethPane = map.createPane('choroplethPane');
    choroplethPane.style.zIndex = '350';
    const markersPane = map.createPane('markersPane');
    markersPane.style.zIndex = '450';

    const tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 18,
    });
    tileLayer.on('tileerror', () => {
      setTileErrorCount(c => c + 1);
    });
    tileLayer.addTo(map);

    // Inject SVG diagonal hatch pattern inside the choropleth pane SVG defs for zero-report regions
    const ensureHatchPattern = () => {
      const svg = map.getPane('choroplethPane')?.querySelector('svg');
      if (!svg || svg.querySelector('#aarogynet-hatch')) return;
      const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
      const pattern = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
      pattern.setAttribute('id', 'aarogynet-hatch');
      pattern.setAttribute('width', '8');
      pattern.setAttribute('height', '8');
      pattern.setAttribute('patternUnits', 'userSpaceOnUse');
      pattern.setAttribute('patternTransform', 'rotate(45)');

      const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      bg.setAttribute('width', '8');
      bg.setAttribute('height', '8');
      bg.setAttribute('fill', '#F4F1EB');

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', '0');
      line.setAttribute('y1', '0');
      line.setAttribute('x2', '0');
      line.setAttribute('y2', '8');
      line.setAttribute('stroke', '#CFC8BC');
      line.setAttribute('stroke-width', '1.5');

      pattern.appendChild(bg);
      pattern.appendChild(line);
      defs.appendChild(pattern);
      svg.insertBefore(defs, svg.firstChild);
    };

    map.on('layeradd', ensureHatchPattern);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(mapContainerRef.current);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      geoLayerRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Re-render choropleth layer when data, level, metric, or selection changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const activeGeo = level === 'states' ? statesGeo : districtsGeo;
    if (geoLayerRef.current) {
      map.removeLayer(geoLayerRef.current);
      geoLayerRef.current = null;
    }

    if (!activeGeo) return;

    const getKeyForFeature = (feat: GeoJSON.Feature): { key: string; label: string; stateLabel: string } => {
      const props = (feat.properties || {}) as Record<string, string>;
      if (level === 'states') {
        const stRaw = props.STNAME_SH || props.STNAME || 'Unknown';
        return {
          key: canonicalGeoState(props.STNAME || stRaw),
          label: stRaw,
          stateLabel: stRaw,
        };
      }
      const rawDist = (props.district || '').trim();
      const stRaw = props.st_nm || '';
      const distRaw = rawDist || (stRaw ? `Unlabeled border polygon (${stRaw})` : 'Unlabeled border polygon');
      const rawKey = `${canonicalGeoState(stRaw)}::${normalizeGeoName(rawDist || 'unlabeled_enclave')}`;
      const mapped = rawDist ? (districtGeoToCanonical.get(rawKey) || rawKey) : rawKey;
      return {
        key: mapped,
        label: distRaw,
        stateLabel: stRaw,
      };
    };

    const layer = L.geoJSON(activeGeo, {
      pane: 'choroplethPane',
      style: feat => {
        if (!feat) return {};
        const { key } = getKeyForFeature(feat);
        const agg = aggregates.get(key);
        const val = metricValue(agg);
        const isSelected = selectedKey === key;

        if (!agg || agg.outbreaks === 0) {
          return {
            fillColor: '#F4F1EB',
            fillOpacity: 0.50,
            color: isSelected ? '#1E4D6B' : '#B5BDC4',
            weight: isSelected ? 2 : 0.6,
            className: 'hatch-region',
          };
        }

        return {
          fillColor: getChoroplethColor(val, maxMetricVal),
          fillOpacity: 0.88,
          color: isSelected ? '#102B3F' : '#5E6872',
          weight: isSelected ? 2.4 : level === 'states' ? 1 : 0.65,
        };
      },
      onEachFeature: (feat, lyr) => {
        const info = getKeyForFeature(feat);
        const agg = aggregates.get(info.key);
        const val = metricValue(agg);

        const tooltipHtml =
          agg && agg.outbreaks > 0
            ? `<div style="min-width:165px">
                <div style="font-weight:700;color:#1C242B">${agg.name}</div>
                <div style="font-size:11px;color:#4A5560;margin-bottom:4px">${level === 'districts' ? agg.stateName : 'State / UT'}</div>
                <div style="font-family:Roboto Mono,monospace;font-size:11px;color:#1E4D6B">${metric === 'cases' ? `${formatNumber(val)} cases` : metric === 'deaths' ? `${formatNumber(val)} deaths` : metric === 'outbreaks' ? `${val} outbreaks` : `Severity ${val}/100`}</div>
                <div style="font-size:11px;color:#4A5560">${agg.outbreaks} alerts · ${formatNumber(agg.cases)} cases · ${agg.deaths} deaths</div>
              </div>`
            : `<div>
                <div style="font-weight:700;color:#1C242B">${info.label}</div>
                <div style="font-size:11px;color:#4A5560">No reported outbreaks in current filter.<br/><em>Do not interpret as low risk.</em></div>
              </div>`;

        lyr.bindTooltip(tooltipHtml, { sticky: true });

        // Apply SVG hatch fill to zero-report polygons
        lyr.on('add', () => {
          if (!agg || agg.outbreaks === 0) {
            const pathEl = (lyr as L.Path).getElement?.();
            if (pathEl) pathEl.setAttribute('fill', 'url(#aarogynet-hatch)');
          }
        });

        lyr.on('click', () => {
          setSelectedKey(info.key);
          setSelectedFeatureInfo({ label: info.label, stateLabel: info.stateLabel });
        });
      },
    }).addTo(map);

    // Ensure hatch pattern applied immediately on the choropleth pane SVG
    const svg = map.getPane('choroplethPane')?.querySelector('svg');
    if (svg && !svg.querySelector('#aarogynet-hatch')) {
      const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
      const pattern = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
      pattern.setAttribute('id', 'aarogynet-hatch');
      pattern.setAttribute('width', '8');
      pattern.setAttribute('height', '8');
      pattern.setAttribute('patternUnits', 'userSpaceOnUse');
      pattern.setAttribute('patternTransform', 'rotate(45)');
      const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      bg.setAttribute('width', '8');
      bg.setAttribute('height', '8');
      bg.setAttribute('fill', '#F4F1EB');
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', '0');
      line.setAttribute('y1', '0');
      line.setAttribute('x2', '0');
      line.setAttribute('y2', '8');
      line.setAttribute('stroke', '#CFC8BC');
      line.setAttribute('stroke-width', '1.5');
      pattern.appendChild(bg);
      pattern.appendChild(line);
      defs.appendChild(pattern);
      svg.insertBefore(defs, svg.firstChild);
    }
    layer.eachLayer(lyr => {
      const pathEl = (lyr as L.Path).getElement?.();
      if (pathEl && pathEl.classList.contains('hatch-region')) {
        pathEl.setAttribute('fill', 'url(#aarogynet-hatch)');
      }
    });

    geoLayerRef.current = layer;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statesGeo, districtsGeo, level, aggregates, metric, maxMetricVal, selectedKey, districtGeoToCanonical]);

  // Proportional centroid markers for outbreaks
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showMarkers) return;

    // Group by centroid coordinate so overlapping alerts show combined circle
    const byCoord = new Map<string, { lat: number; lng: number; records: EnrichedOutbreakRecord[] }>();
    for (const r of filteredRecords) {
      if (r.lat === null || r.lng === null) continue;
      const k = `${r.state}::${r.district}`;
      const cur = byCoord.get(k);
      if (cur) cur.records.push(r);
      else byCoord.set(k, { lat: r.lat, lng: r.lng, records: [r] });
    }

    for (const entry of byCoord.values()) {
      const totalCases = entry.records.reduce((s, r) => s + (r.cases ?? 0), 0);
      const totalDeaths = entry.records.reduce((s, r) => s + (r.deaths ?? 0), 0);
      const hasCritical = entry.records.some(r => r.severity === 'critical');
      const radius = Math.min(18, Math.max(4, Math.sqrt(Math.max(1, totalCases)) * 0.72));
      const first = entry.records[0];

      const marker = L.circleMarker([entry.lat, entry.lng], {
        pane: 'markersPane',
        radius,
        fillColor: totalDeaths > 0 ? '#881C24' : hasCritical ? '#9A3412' : '#1E4D6B',
        fillOpacity: 0.86,
        color: '#FFFFFF',
        weight: 1.4,
      });

      marker.bindPopup(
        `<div style="min-width:190px">
          <div style="font-weight:700;color:#1C242B">${first.district}, ${first.state}</div>
          <div style="font-size:11px;color:#4A5560;margin:2px 0 6px">${entry.records.length} alert(s) · ${formatNumber(totalCases)} cases · ${totalDeaths} deaths</div>
          <div style="font-size:11px;color:#4A5560">Top: ${first.disease} (${first.id})</div>
          <div style="font-size:10px;color:#6E7780;margin-top:4px">District centroid — not household location.</div>
        </div>`
      );
      marker.on('click', () => {
        setSelectedKey(
          level === 'states'
            ? canonicalGeoState(first.state)
            : `${canonicalGeoState(first.state)}::${normalizeGeoName(first.district)}`
        );
      });
      marker.addTo(group);
    }
  }, [filteredRecords, showMarkers, level]);

  const selectedAggregate = selectedKey ? aggregates.get(selectedKey) : undefined;

  const selectedWeeklyTrend = useMemo(() => {
    if (!selectedAggregate) return [];
    return Array.from({ length: 13 }, (_, i) => i + 1).map(wk => {
      const sub = selectedAggregate.records.filter(r => r.weekNumber === wk);
      return {
        label: `W${wk}`,
        cases: sub.reduce((s, r) => s + (r.cases ?? 0), 0),
        alerts: sub.length,
      };
    });
  }, [selectedAggregate]);

  const topRegions = useMemo(() => {
    return [...aggregates.values()]
      .sort((a, b) => metricValue(b) - metricValue(a))
      .slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aggregates, metric]);

  const locationIndex = useMemo(() => {
    const states = [...new Set(allRecords.map(r => r.state))].sort().map(state => ({
      type: 'state' as const,
      label: state,
      sublabel: 'State / UT',
      state,
      key: canonicalGeoState(state),
    }));
    const seenDist = new Set<string>();
    const districts: {
      type: 'district';
      label: string;
      sublabel: string;
      state: string;
      district: string;
      key: string;
    }[] = [];
    for (const r of allRecords) {
      const k = `${canonicalGeoState(r.state)}::${normalizeGeoName(r.district)}`;
      if (seenDist.has(k)) continue;
      seenDist.add(k);
      districts.push({
        type: 'district',
        label: r.district,
        sublabel: r.state,
        state: r.state,
        district: r.district,
        key: k,
      });
    }
    districts.sort((a, b) => a.label.localeCompare(b.label));
    return [...states, ...districts];
  }, [allRecords]);

  const geoSuggestions = useMemo(() => {
    const q = geoQuery.trim().toLowerCase();
    if (!q) return locationIndex.slice(0, 8);
    return locationIndex
      .filter(item => `${item.label} ${item.sublabel}`.toLowerCase().includes(q))
      .slice(0, 10);
  }, [geoQuery, locationIndex]);

  const zoomToKey = (targetLevel: BoundaryLevel, key: string, stateName?: string) => {
    const map = mapRef.current;
    if (!map) return;

    if (targetLevel === 'states' && statesGeo) {
      const feat = statesGeo.features.find(f => {
        const props = (f.properties || {}) as Record<string, string>;
        return canonicalGeoState(props.STNAME || props.STNAME_SH || '') === key;
      });
      if (feat) {
        const bounds = L.geoJSON(feat).getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [28, 28], maxZoom: 7 });
          return;
        }
      }
    }

    if (targetLevel === 'districts' && districtsGeo) {
      const feat = districtsGeo.features.find(f => {
        const props = (f.properties || {}) as Record<string, string>;
        const rawKey = `${canonicalGeoState(props.st_nm || '')}::${normalizeGeoName(props.district || '')}`;
        const mapped = districtGeoToCanonical.get(rawKey) || rawKey;
        return mapped === key;
      });
      if (feat) {
        const bounds = L.geoJSON(feat).getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [36, 36], maxZoom: 9 });
          return;
        }
      }
    }

    // Fallback to matching centroid point(s)
    const pts = allRecords
      .filter(r =>
        targetLevel === 'states'
          ? canonicalGeoState(r.state) === key
          : `${canonicalGeoState(r.state)}::${normalizeGeoName(r.district)}` === key
      )
      .filter(r => r.lat !== null && r.lng !== null)
      .map(r => [r.lat as number, r.lng as number] as [number, number]);
    if (pts.length === 1) {
      map.setView(pts[0], targetLevel === 'districts' ? 8 : 6);
    } else if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: targetLevel === 'districts' ? 8 : 7 });
    } else if (stateName && statesGeo) {
      zoomToKey('states', canonicalGeoState(stateName));
    }
  };

  // Sync URL ?state=...&district=...&focus=maharashtra deep links
  useEffect(() => {
    const stParam = searchParams.get('state');
    const distParam = searchParams.get('district');
    const focusParam = searchParams.get('focus');
    if (focusParam === 'maharashtra' && !stParam && !distParam) {
      setLevel('districts');
      setFocusStateName('Maharashtra');
      setSelectedKey(null);
      setSelectedFeatureInfo(null);
      if (districtsGeo && mapRef.current) {
        const mhFeatures = districtsGeo.features.filter(
          f => canonicalGeoState(((f.properties || {}) as Record<string, string>).st_nm || '') === 'maharashtra'
        );
        if (mhFeatures.length > 0) {
          const b = L.geoJSON({ type: 'FeatureCollection', features: mhFeatures } as GeoJSON.FeatureCollection).getBounds();
          if (b.isValid()) {
            mapRef.current.fitBounds(b, { padding: [26, 26], maxZoom: 7 });
            return;
          }
        }
      }
      mapRef.current?.fitBounds([[15.6, 72.6], [22.1, 80.9]], { padding: [24, 24] });
      return;
    }
    if (!stParam && !distParam) return;
    if (distParam && stParam) {
      const k = `${canonicalGeoState(stParam)}::${normalizeGeoName(distParam)}`;
      setLevel('districts');
      setFocusStateName(stParam);
      setSelectedKey(k);
      window.setTimeout(() => zoomToKey('districts', k, stParam), 180);
    } else if (stParam) {
      const k = canonicalGeoState(stParam);
      setLevel('states');
      setFocusStateName(stParam);
      setSelectedKey(k);
      window.setTimeout(() => zoomToKey('states', k, stParam), 180);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, statesGeo, districtsGeo]);

  const handleResetView = () => {
    mapRef.current?.setView([22.5, 79.0], 5);
    setSelectedKey(null);
    setSelectedFeatureInfo(null);
    setFocusStateName(null);
    setGeoQuery('');
    setSearchParams({}, { replace: true });
  };

  const handleFocusMaharashtra = () => {
    setLevel('districts');
    setFocusStateName('Maharashtra');
    setSelectedKey(null);
    setSelectedFeatureInfo(null);
    setSearchParams({ focus: 'maharashtra' }, { replace: true });
    if (districtsGeo && mapRef.current) {
      const mhFeatures = districtsGeo.features.filter(
        f => canonicalGeoState(((f.properties || {}) as Record<string, string>).st_nm || '') === 'maharashtra'
      );
      if (mhFeatures.length > 0) {
        const b = L.geoJSON({ type: 'FeatureCollection', features: mhFeatures } as GeoJSON.FeatureCollection).getBounds();
        if (b.isValid()) {
          mapRef.current.fitBounds(b, { padding: [26, 26], maxZoom: 7 });
          return;
        }
      }
    }
    mapRef.current?.fitBounds([[15.6, 72.6], [22.1, 80.9]], { padding: [24, 24] });
  };

  const selectedMhDistrictContext = useMemo(() => {
    if (level !== 'districts') return null;
    const candidateName = selectedAggregate?.stateName === 'Maharashtra'
      ? selectedAggregate.name
      : selectedFeatureInfo && canonicalGeoState(selectedFeatureInfo.stateLabel) === 'maharashtra'
        ? selectedFeatureInfo.label
        : null;
    if (!candidateName) return null;
    const meta = lookupMaharashtraDistrict(candidateName);
    const w26 = getWeek26CountForDistrict(candidateName);
    return { name: candidateName, meta, w26 };
  }, [level, selectedAggregate, selectedFeatureInfo]);

  const atlasLayerProvenance = useMemo(() => getAllAtlasLayerProvenance(), []);

  const districtChoices = useMemo(() => {
    const map = new Map<string, { state: string; district: string; label: string }>();
    for (const r of allRecords) {
      const k = `${r.state}::${r.district}`;
      if (!map.has(k)) {
        map.set(k, { state: r.state, district: r.district, label: `${r.district} (${r.state})` });
      }
    }
    return Array.from(map.entries())
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [allRecords]);

  const activePeriodComparison = useMemo(() => {
    const st = selectedAggregate
      ? selectedAggregate.stateName
      : selectedFeatureInfo
        ? selectedFeatureInfo.stateLabel
        : focusStateName;
    const dist =
      level === 'districts' && selectedAggregate ? selectedAggregate.name : null;
    return computePeriodComparison(
      allRecords,
      st || null,
      dist,
      diseaseFilter !== 'all' ? diseaseFilter : null
    );
  }, [allRecords, selectedAggregate, selectedFeatureInfo, focusStateName, level, diseaseFilter]);

  const districtComparison = useMemo(() => {
    const [stateA, distA] = compareA.split('::');
    const [stateB, distB] = compareB.split('::');
    if (!stateA || !distA || !stateB || !distB) return null;
    return compareRegions(
      allRecords,
      { state: stateA, district: distA },
      { state: stateB, district: distB }
    );
  }, [allRecords, compareA, compareB]);

  const quickDiseases = [
    { id: 'all', label: 'All Alerts' },
    { id: 'Acute Diarrhoeal Disease', label: 'Diarrhoeal (ADD)' },
    { id: 'Suspected Food Poisoning', label: 'Food Poisoning' },
    { id: 'Measles', label: 'Measles' },
    { id: 'Chickenpox', label: 'Chickenpox' },
    { id: 'Hepatitis A', label: 'Hepatitis A' },
    { id: 'Dengue', label: 'Dengue' },
    { id: 'Malaria', label: 'Malaria' },
  ];

  const handleDrillToDistricts = (stateName: string) => {
    setFocusStateName(stateName);
    setLevel('districts');
    setSelectedKey(null);
    setSelectedFeatureInfo(null);
    const stKey = canonicalGeoState(stateName);
    const pts = allRecords
      .filter(r => canonicalGeoState(r.state) === stKey && r.lat !== null && r.lng !== null)
      .map(r => [r.lat as number, r.lng as number] as [number, number]);
    if (pts.length > 0 && mapRef.current) {
      mapRef.current.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 7 });
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6 lg:py-8">
      <EditorialPageHeader
        index="01"
        kicker="Geospatial atlas"
        accent="teal"
        meta="State & district surveillance · 760 simplified polygons"
        title="India public health digital atlas"
        description="Explore verified IDSP 2026 outbreak density by State/UT or district, compare reporting windows and districts side-by-side, inspect layer provenance, and jump straight into Evidence & Stories."
        actions={
          <>
            <button
              type="button"
              onClick={() => setCompareOpen(v => !v)}
              aria-expanded={compareOpen}
              className={compareOpen ? 'an-btn-primary' : 'an-btn-secondary'}
            >
              Compare periods &amp; districts
            </button>
            <button
              type="button"
              onClick={() => setInfoOpen(v => !v)}
              aria-expanded={infoOpen}
              className={`an-btn-secondary ${
                infoOpen ? 'border-[var(--an-brand)] bg-[var(--an-brand-tint)] text-[var(--an-brand)]' : ''
              }`}
            >
              <Info className="h-3.5 w-3.5" aria-hidden="true" />
              Layer provenance
            </button>
            <button
              type="button"
              onClick={handleFocusMaharashtra}
              className="an-btn-secondary border-[var(--an-teal)] text-[var(--an-teal-ink)] hover:bg-[var(--an-teal-tint)]"
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              Focus Maharashtra
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className="an-btn-secondary"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </>
        }
      />

      {/* Collapsible Layer Provenance & Availability Panel */}
      {infoOpen && (
        <section
          aria-label="Atlas layer provenance and data availability"
          className="mt-3 rounded border border-[#DDD8CE] bg-[#EFECE6]/60 p-4 text-xs"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-sm font-bold text-[#1C242B]">
                Verified Layer Provenance &amp; Data Availability Register
              </h2>
              <p className="text-[11px] text-[#4A5560]">
                Unavailable or restricted layers remain explicitly flagged and are never rendered as populated data.
              </p>
            </div>
            <Link to="/data-quality" className="text-xs font-semibold text-[#1E4D6B] underline underline-offset-2">
              Open Full Data Quality Audit
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {atlasLayerProvenance.map(layer => (
              <div key={layer.layerId} className="rounded border border-[#DDD8CE] bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-[#1C242B]">{layer.layerLabel}</div>
                  <DataStatusBadge status={layer.dataStatus} compact />
                </div>
                <div className="mt-1 font-mono text-[10px] text-[#3B5B78]">{layer.datasetId}</div>
                <div className="mt-1 text-[11px] text-[#4A5560]">
                  <strong>Source:</strong> {layer.sourceOrganization}
                </div>
                <div className="mt-0.5 text-[11px] text-[#4A5560]">
                  <strong>Period:</strong> {layer.referencePeriod} · Verified {layer.lastVerified}
                </div>
                <div className="mt-1 text-[10.5px] leading-snug text-[#4A5560]">
                  {layer.completenessNote}
                </div>
                <a
                  href={layer.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#1E4D6B] hover:underline"
                >
                  Official source <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                </a>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Collapsible Period & District Comparison Panel */}
      {compareOpen && (
        <section
          aria-label="Reporting period and district comparison"
          className="mt-3 grid grid-cols-1 gap-4 rounded border border-[#DDD8CE] bg-white p-4 text-xs lg:grid-cols-2"
        >
          <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-sm font-bold text-[#1C242B]">
                Period Comparison (Wk 1–4 vs Wk 5–8)
              </h2>
              <span className="font-mono text-[10px] text-[#4A5560]">
                {selectedAggregate
                  ? selectedAggregate.name
                  : focusStateName || 'All India'}
                {diseaseFilter !== 'all' ? ` · ${diseaseFilter}` : ''}
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
              <div className="rounded border border-[#DDD8CE] bg-white p-2">
                <div className="font-mono text-[10px] text-[#4A5560]">Wk 1–4</div>
                <div className="mt-0.5 text-sm font-bold tabular-nums text-[#1C242B]">
                  {activePeriodComparison.early.alerts} alerts
                </div>
                <div className="text-[11px] tabular-nums text-[#4A5560]">
                  {formatNumber(activePeriodComparison.early.cases)} cases · {activePeriodComparison.early.deaths} deaths
                </div>
              </div>
              <div className="rounded border border-[#DDD8CE] bg-white p-2">
                <div className="font-mono text-[10px] text-[#4A5560]">Wk 5–8</div>
                <div className="mt-0.5 text-sm font-bold tabular-nums text-[#1C242B]">
                  {activePeriodComparison.late.alerts} alerts
                </div>
                <div className="text-[11px] tabular-nums text-[#4A5560]">
                  {formatNumber(activePeriodComparison.late.cases)} cases · {activePeriodComparison.late.deaths} deaths
                </div>
              </div>
              <div className="rounded border border-[#DDD8CE] bg-white p-2">
                <div className="font-mono text-[10px] text-[#4A5560]">Change</div>
                <div className="mt-0.5 text-sm font-bold tabular-nums text-[#1E4D6B]">
                  {activePeriodComparison.alertsDelta >= 0 ? '+' : ''}
                  {activePeriodComparison.alertsDelta} alerts
                </div>
                <div className="text-[11px] tabular-nums text-[#4A5560]">
                  {activePeriodComparison.casesDelta >= 0 ? '+' : ''}
                  {formatNumber(activePeriodComparison.casesDelta)} cases
                </div>
              </div>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-[#4A5560]">
              {activePeriodComparison.directionNote}
            </p>
          </div>

          <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-3">
            <h2 className="font-serif text-sm font-bold text-[#1C242B]">
              Side-by-Side District Comparison
            </h2>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="text-[10.5px] font-semibold text-[#4A5560]">
                District A
                <select
                  value={compareA}
                  onChange={e => setCompareA(e.target.value)}
                  className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2 py-1 text-xs font-normal text-[#1C242B]"
                >
                  {districtChoices.map(c => (
                    <option key={c.key} value={c.key}>{c.label}</option>
                  ))}
                </select>
              </label>
              <label className="text-[10.5px] font-semibold text-[#4A5560]">
                District B
                <select
                  value={compareB}
                  onChange={e => setCompareB(e.target.value)}
                  className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2 py-1 text-xs font-normal text-[#1C242B]"
                >
                  {districtChoices.map(c => (
                    <option key={c.key} value={c.key}>{c.label}</option>
                  ))}
                </select>
              </label>
            </div>
            {districtComparison && (
              <>
                <div className="mt-2.5 overflow-x-auto">
                  <table className="w-full border-collapse text-[11px]">
                    <thead>
                      <tr className="border-b border-[#DDD8CE] text-left text-[#4A5560]">
                        <th className="py-1 font-semibold">Metric</th>
                        <th className="py-1 text-right font-semibold">{districtComparison.a.district}</th>
                        <th className="py-1 text-right font-semibold">{districtComparison.b.district}</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      <tr className="border-b border-[#DDD8CE]/60">
                        <td className="py-1 text-[#4A5560]">Alerts (Wk 1–13)</td>
                        <td className="py-1 text-right font-semibold">{districtComparison.a.alerts}</td>
                        <td className="py-1 text-right font-semibold">{districtComparison.b.alerts}</td>
                      </tr>
                      <tr className="border-b border-[#DDD8CE]/60">
                        <td className="py-1 text-[#4A5560]">Reported Cases</td>
                        <td className="py-1 text-right font-semibold">{formatNumber(districtComparison.a.cases)}</td>
                        <td className="py-1 text-right font-semibold">{formatNumber(districtComparison.b.cases)}</td>
                      </tr>
                      <tr className="border-b border-[#DDD8CE]/60">
                        <td className="py-1 text-[#4A5560]">Median Lag (days)</td>
                        <td className="py-1 text-right">{districtComparison.a.medianLagDays ?? 'NR'}</td>
                        <td className="py-1 text-right">{districtComparison.b.medianLagDays ?? 'NR'}</td>
                      </tr>
                      <tr>
                        <td className="py-1 text-[#4A5560]">Top Disease</td>
                        <td className="py-1 text-right">{districtComparison.a.topDisease ?? 'None'}</td>
                        <td className="py-1 text-right">{districtComparison.b.topDisease ?? 'None'}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-[10.5px] leading-snug text-[#4A5560]">
                  {districtComparison.note}
                </p>
              </>
            )}
          </div>
        </section>
      )}

      {/* Disease Quick-Layer Switcher */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick disease layer switcher">
        <span className="mr-1 text-xs font-medium text-[var(--an-ink-muted)]">
          Quick layers:
        </span>
        {quickDiseases.map(item => (
          <button
            key={item.id}
            type="button"
            onClick={() => setDiseaseFilter(item.id)}
            aria-pressed={diseaseFilter === item.id}
            className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
              diseaseFilter === item.id
                ? 'border-[var(--an-brand)] bg-[var(--an-brand)] text-white'
                : 'border-[var(--an-divider)] bg-[var(--an-surface)] text-[var(--an-ink-muted)] hover:border-[var(--an-brand)] hover:text-[var(--an-brand)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Interactive Drill-Down Breadcrumb + Geographic Search */}
      <div className="an-panel mt-4 flex flex-col gap-3 px-3.5 py-2.5 md:flex-row md:items-center md:justify-between">
        <nav aria-label="Map drill-down breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={handleResetView}
            className={`font-semibold hover:text-[#1E4D6B] ${
              !selectedAggregate && !focusStateName ? 'text-[#1E4D6B]' : 'text-[#4A5560] underline underline-offset-2'
            }`}
          >
            India
          </button>
          {(focusStateName || selectedAggregate) && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-[#6E7780]" aria-hidden="true" />
              <button
                type="button"
                onClick={() => {
                  const st = selectedAggregate?.stateName ?? focusStateName;
                  if (st) {
                    setLevel('states');
                    setFocusStateName(st);
                    const k = canonicalGeoState(st);
                    setSelectedKey(k);
                    zoomToKey('states', k, st);
                  }
                }}
                className="font-semibold text-[#1E4D6B] hover:underline"
              >
                {selectedAggregate?.stateName ?? focusStateName}
              </button>
            </>
          )}
          {level === 'districts' && selectedAggregate && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-[#6E7780]" aria-hidden="true" />
              <span className="font-semibold text-[#1C242B]">{selectedAggregate.name}</span>
              <span className="font-mono text-[11px] text-[#4A5560]">
                ({selectedAggregate.outbreaks} {selectedAggregate.outbreaks === 1 ? 'outbreak' : 'outbreaks'})
              </span>
            </>
          )}
        </nav>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#4A5560]" aria-hidden="true" />
          <input
            type="search"
            value={geoQuery}
            onFocus={() => setGeoDropdownOpen(true)}
            onBlur={() => window.setTimeout(() => setGeoDropdownOpen(false), 160)}
            onChange={e => {
              setGeoQuery(e.target.value);
              setGeoDropdownOpen(true);
            }}
            placeholder="Find state or district on map..."
            aria-label="Search state or district on map"
            className="w-full rounded border border-[#6E7780] bg-[#F7F6F2] py-1.5 pl-8 pr-7 text-xs text-[#1C242B] placeholder:text-[#6E7780] focus:bg-white"
          />
          {geoQuery && (
            <button
              type="button"
              onClick={() => setGeoQuery('')}
              aria-label="Clear location search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#4A5560] hover:text-[#1C242B]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {geoDropdownOpen && (
            <ul
              role="listbox"
              aria-label="Geographic search suggestions"
              className="absolute right-0 top-full z-[600] mt-1 max-h-60 w-full overflow-y-auto rounded border border-[#6E7780] bg-white shadow-lg"
            >
              {geoSuggestions.length === 0 ? (
                <li className="px-3 py-2 text-xs text-[#4A5560]">No matching locations in dataset.</li>
              ) : (
                geoSuggestions.map(item => (
                  <li key={`${item.type}-${item.key}`}>
                    <button
                      type="button"
                      onMouseDown={e => {
                        e.preventDefault();
                        setGeoQuery(item.label);
                        setGeoDropdownOpen(false);
                        setFocusStateName(item.state);
                        setLevel(item.type === 'state' ? 'states' : 'districts');
                        setSelectedKey(item.key);
                        window.setTimeout(
                          () => zoomToKey(item.type === 'state' ? 'states' : 'districts', item.key, item.state),
                          80
                        );
                      }}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-[#E6EFF4]"
                    >
                      <span className="truncate font-semibold text-[#1C242B]">{item.label}</span>
                      <span className="shrink-0 font-mono text-[10px] text-[#4A5560]">{item.sublabel}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      </div>

      {/* Controls Bar */}
      <section aria-label="Map controls" className="mt-4 grid grid-cols-1 gap-3 rounded border border-[#DDD8CE] bg-white p-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label htmlFor="map-level" className="block text-[11px] font-semibold text-[#4A5560]">
            Boundary Level
          </label>
          <div className="mt-1 flex rounded border border-[#6E7780] bg-[#F7F6F2] p-0.5">
            <button
              type="button"
              onClick={() => {
                setLevel('states');
                setSelectedKey(null);
              }}
              className={`flex-1 rounded px-2 py-1 text-xs font-semibold transition-colors ${
                level === 'states' ? 'bg-[#1E4D6B] text-white' : 'text-[#4A5560] hover:text-[#1C242B]'
              }`}
            >
              States / UTs
            </button>
            <button
              type="button"
              onClick={() => {
                setLevel('districts');
                setSelectedKey(null);
              }}
              className={`flex-1 rounded px-2 py-1 text-xs font-semibold transition-colors ${
                level === 'districts' ? 'bg-[#1E4D6B] text-white' : 'text-[#4A5560] hover:text-[#1C242B]'
              }`}
            >
              Districts
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="map-metric" className="flex items-center gap-1 text-[11px] font-semibold text-[#4A5560]">
            Metric
            <GlossaryTooltip
              term="Unavailable Map Metrics"
              definition="Metrics requiring district population denominators, inpatient admission registries, or expected reporting unit lists are intentionally disabled rather than estimated or shown as zero."
            />
          </label>
          <select
            id="map-metric"
            value={metric}
            onChange={e => setMetric(e.target.value as MapMetric)}
            className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
          >
            {METRIC_OPTIONS.map(opt => (
              <option key={opt.id} value={opt.id} disabled={!opt.enabled}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="map-week" className="block text-[11px] font-semibold text-[#4A5560]">
            Time Period
          </label>
          <select
            id="map-week"
            value={weekFilter}
            onChange={e => setWeekFilter(e.target.value)}
            className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
          >
            <option value="all">All weeks (Wk 1–13)</option>
            {weeklySummaries.map(w => (
              <option key={w.weekNumber} value={String(w.weekNumber)}>
                Week {w.weekNumber} ({w.extractedCount} alerts)
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="map-disease" className="block text-[11px] font-semibold text-[#4A5560]">
            Disease / Illness
          </label>
          <select
            id="map-disease"
            value={diseaseFilter}
            onChange={e => setDiseaseFilter(e.target.value)}
            className="mt-1 w-full rounded border border-[#6E7780] bg-white px-2.5 py-1.5 text-xs text-[#1C242B]"
          >
            <option value="all">All Diseases ({diseaseOptions.length})</option>
            {diseaseOptions.map(d => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col justify-end">
          <label className="flex cursor-pointer items-center gap-2 rounded border border-[#DDD8CE] bg-[#F7F6F2] px-3 py-1.5 text-xs font-medium text-[#1C242B]">
            <input
              type="checkbox"
              checked={showMarkers}
              onChange={e => setShowMarkers(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#1E4D6B]"
            />
            <MapPin className="h-3.5 w-3.5 text-[#1E4D6B]" aria-hidden="true" />
            Centroid Markers
          </label>
        </div>
      </section>

      {/* Degraded tile warning */}
      {tileErrorCount > 3 && (
        <div
          role="status"
          className="mt-3 flex items-center gap-2 rounded border border-[#DFC7A0] bg-[#FBF4E8] px-3.5 py-2 text-xs text-[#8A5300]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          Base OpenStreetMap tiles could not load (offline or restricted network). Local India GeoJSON boundaries remain fully interactive.
        </div>
      )}

      {geoError && (
        <div
          role="alert"
          className="mt-3 rounded border border-[#D9AEB2] bg-[#F8ECEC] px-3.5 py-2.5 text-xs text-[#881C24]"
        >
          {geoError}
        </div>
      )}

      {/* Map + Inspector Grid */}
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px]">
        <div className="rounded border border-[#DDD8CE] bg-white p-2">
          <div className="relative isolate z-0 h-[540px] w-full overflow-hidden rounded border border-[#DDD8CE] bg-[#EAE6DC]">
            <div ref={mapContainerRef} className="h-full w-full" aria-label="Interactive India outbreak map" />
            {geoLoading && (
              <div className="absolute inset-0 z-[500] flex items-center justify-center bg-white/75 text-xs font-semibold text-[#1E4D6B]">
                <Layers className="mr-2 h-4 w-4" aria-hidden="true" />
                Loading {level === 'states' ? 'State/UT' : 'District'} boundaries...
              </div>
            )}
          </div>

          {/* Sequential & Semantic Legend */}
          <div className="mt-2.5 space-y-2 px-2 pb-1 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold text-[#1C242B]">
                  Scale ({metric === 'outbreaks' ? 'Alerts' : metric === 'cases' ? 'Cases' : metric === 'deaths' ? 'Deaths' : 'Severity'}, sq. root):
                </span>
                <div className="flex items-center gap-1">
                  <span className="font-mono text-[11px] text-[#4A5560]">Low</span>
                  {CHOROPLETH_SCALE.map(hex => (
                    <span
                      key={hex}
                      className="inline-block h-3.5 w-6 border border-[#6E7780]/40"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <span className="font-mono text-[11px] tabular-nums text-[#4A5560]">
                    {formatNumber(maxMetricVal)}
                  </span>
                </div>
              </div>
              <div className="text-[11px] text-[#4A5560]">
                Boundaries: simplified 2011+ India GeoJSON · Markers: district centroids
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--an-divider)]/80 pt-2 text-[11px] text-[var(--an-ink-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#247C73]" /> Baseline
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#E6A23C]" /> Watchlist
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#C65D3A]" /> Elevated
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#A52A35]" /> Critical
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="hatch-pattern-bg inline-block h-2.5 w-4 border border-[#9DA6AE]" /> Missing / no report (not safe)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#7161A8]" /> Research context
              </span>
            </div>
          </div>
        </div>

        {/* Right-side Inspector Panel */}
        <aside aria-label="Selected region details" className="an-panel flex flex-col gap-4 p-4">
          {selectedAggregate ? (
            <>
              <div className="border-b border-[#DDD8CE] pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <ProvenanceNote kind="observed" text={level === 'states' ? 'State / UT' : selectedAggregate.stateName} />
                    <h2 className="mt-1 font-serif text-lg font-bold text-[#1C242B]">
                      {selectedAggregate.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedKey(null)}
                    className="text-[11px] font-semibold text-[#1E4D6B] hover:underline"
                  >
                    Clear
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] py-2">
                    <div className="font-sans text-base font-bold tabular-nums text-[#1C242B]">
                      {selectedAggregate.outbreaks}
                    </div>
                    <div className="text-[10px] text-[#4A5560]">Alerts</div>
                  </div>
                  <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] py-2">
                    <div className="font-sans text-base font-bold tabular-nums text-[#1C242B]">
                      {formatNumber(selectedAggregate.cases)}
                    </div>
                    <div className="text-[10px] text-[#4A5560]">Cases</div>
                  </div>
                  <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] py-2">
                    <div
                      className={`font-sans text-base font-bold tabular-nums ${
                        selectedAggregate.deaths > 0 ? 'text-[#881C24]' : 'text-[#1C242B]'
                      }`}
                    >
                      {selectedAggregate.deaths}
                    </div>
                    <div className="text-[10px] text-[#4A5560]">Deaths</div>
                  </div>
                </div>
                {level === 'states' && (
                  <button
                    type="button"
                    onClick={() => handleDrillToDistricts(selectedAggregate.stateName)}
                    className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded border border-[#1E4D6B] bg-[#E6EFF4] px-3 py-1.5 text-xs font-semibold text-[#1E4D6B] transition-colors hover:bg-[#1E4D6B] hover:text-white"
                  >
                    Inspect Districts in {selectedAggregate.name}
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
                {/* Cross-Flagship Ecosystem Actions */}
                <div className="mt-2.5 grid grid-cols-1 gap-1.5">
                  <Link
                    to={buildEcosystemHref('evidence', {
                      state: selectedAggregate.stateName,
                      district: level === 'districts' ? selectedAggregate.name : null,
                      disease: diseaseFilter !== 'all' ? diseaseFilter : null,
                      period: 'w1-w8',
                    })}
                    className="an-btn-primary w-full justify-center"
                  >
                    Explore evidence &amp; solutions
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    to={buildEcosystemHref('stories', {
                      state: selectedAggregate.stateName,
                      district: level === 'districts' ? selectedAggregate.name : null,
                      disease: diseaseFilter !== 'all' ? diseaseFilter : null,
                      period: 'w1-w8',
                    })}
                    className="an-btn-secondary w-full justify-center border-[var(--an-teal)] text-[var(--an-teal-ink)] hover:bg-[var(--an-teal-tint)]"
                  >
                    Create public health story
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[var(--an-ink-muted)]">
                  Weekly reported cases (W1–W13)
                </h3>
                <div className="mt-2 h-28 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={selectedWeeklyTrend} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#4A5560' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 10, fill: '#4A5560' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #6E7780',
                          fontSize: '11px',
                        }}
                      />
                      <Bar dataKey="cases" fill="#1E4D6B" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="flex-1 overflow-hidden">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#4A5560]">
                  Reported Records ({selectedAggregate.records.length})
                </h3>
                <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
                  {selectedAggregate.records
                    .slice()
                    .sort((a, b) => b.severityScore - a.severityScore)
                    .map(r => (
                      <li key={r.id} className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-[#1E4D6B]">
                            {r.id}
                          </span>
                          <SeverityLabel tier={r.severity} />
                        </div>
                        <div className="mt-1 text-xs font-medium text-[#1C242B]">
                          {r.disease} · {r.district}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[11px] text-[#4A5560]">
                          <span className="tabular-nums">
                            {formatNumber(r.cases)} cases, {r.deaths ?? 0} deaths
                          </span>
                          <span>{formatIsoDateIST(r.startDateIso)}</span>
                        </div>
                        <Link
                          to={`/investigation/${encodeURIComponent(r.id)}`}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E4D6B] hover:underline"
                        >
                          Open brief <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                </ul>
              </div>
              {selectedMhDistrictContext && (selectedMhDistrictContext.meta.matched || selectedMhDistrictContext.w26.alertCount > 0) && (
                <div className="rounded border border-[#B9D0DE] bg-[#E6EFF4]/50 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase text-[#1E4D6B]">
                      MH Pilot Context
                    </span>
                    <DataStatusBadge status="Historical data" compact />
                  </div>
                  {selectedMhDistrictContext.meta.matched && (
                    <div className="mt-1.5 space-y-1 text-[11px] text-[#1C242B]">
                      <div>
                        <strong>Official:</strong> {selectedMhDistrictContext.meta.officialName}
                      </div>
                      <div className="font-mono text-[10px] text-[#4A5560]">
                        LGD {selectedMhDistrictContext.meta.records.map(r => r.lgdCode).join(' / ')}
                        {selectedMhDistrictContext.meta.combinedPopulation2011 !== null
                          ? ` · 2011 Pop: ${formatNumber(selectedMhDistrictContext.meta.combinedPopulation2011)}`
                          : ' · 2011 Pop: NR'}
                      </div>
                      {selectedMhDistrictContext.meta.caveats[0] && (
                        <div className="text-[10px] leading-snug text-[#7C4D00]">
                          {selectedMhDistrictContext.meta.caveats[0]}
                        </div>
                      )}
                    </div>
                  )}
                  {selectedMhDistrictContext.w26.alertCount > 0 && (
                    <div className="mt-2 border-t border-[#B9D0DE] pt-2 text-[11px]">
                      <div className="font-semibold text-[#1E4D6B]">
                        Week 26 Pilot (Separate): {selectedMhDistrictContext.w26.alertCount} alert(s) · {selectedMhDistrictContext.w26.totalCases} cases · {selectedMhDistrictContext.w26.totalDeaths} deaths
                      </div>
                      <Link to="/environment" className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#1E4D6B] hover:underline">
                        View Week 26 table <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : selectedFeatureInfo && canonicalGeoState(selectedFeatureInfo.stateLabel) === 'maharashtra' ? (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2 border-b border-[#DDD8CE] pb-2.5">
                <div>
                  <span className="font-mono text-[10px] uppercase text-[#4A5560]">Maharashtra · Zero W1–8 Alerts</span>
                  <h2 className="mt-0.5 font-serif text-lg font-bold text-[#1C242B]">
                    {selectedMhDistrictContext?.meta.officialName ?? selectedFeatureInfo.label}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedKey(null);
                    setSelectedFeatureInfo(null);
                  }}
                  className="text-[11px] font-semibold text-[#1E4D6B] hover:underline"
                >
                  Clear
                </button>
              </div>
              <p className="text-[11px] text-[#4A5560]">
                No reported alerts in IDSP Weeks 1–13. Hatched fill means no report — not low risk.
              </p>
              {selectedMhDistrictContext?.meta.matched && (
                <div className="rounded border border-[#DDD8CE] bg-[#F7F6F2] p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold uppercase text-[#4A5560]">Census 2011 / LGD</span>
                    <DataStatusBadge status="Historical data" compact />
                  </div>
                  <div className="font-mono text-[11px] font-semibold text-[#1E4D6B]">
                    LGD {selectedMhDistrictContext.meta.records.map(r => r.lgdCode).join(' / ')}
                  </div>
                  <div className="text-[11px] text-[#1C242B]">
                    2011 Population:{' '}
                    {selectedMhDistrictContext.meta.combinedPopulation2011 !== null
                      ? formatNumber(selectedMhDistrictContext.meta.combinedPopulation2011)
                      : 'Not reported'}
                  </div>
                  {selectedMhDistrictContext.meta.caveats.map((c, i) => (
                    <div key={i} className="text-[10px] leading-snug text-[#7C4D00]">{c}</div>
                  ))}
                </div>
              )}
              {selectedMhDistrictContext && selectedMhDistrictContext.w26.alertCount > 0 && (
                <div className="rounded border border-[#E6C999] bg-[#FDF4E7] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase text-[#8A5300]">IDSP Wk 26 Pilot (Separate)</span>
                    <DataStatusBadge status="Partially verified" compact />
                  </div>
                  <div className="mt-1 font-semibold text-[#1C242B]">
                    {selectedMhDistrictContext.w26.alertCount} alert(s) · {selectedMhDistrictContext.w26.totalCases} cases · {selectedMhDistrictContext.w26.totalDeaths} deaths
                  </div>
                  <ul className="mt-1.5 space-y-1 text-[11px] text-[#5E3A00]">
                    {selectedMhDistrictContext.w26.records.map(rec => (
                      <li key={rec.record_id}>
                        <span className="font-mono text-[10px]">{rec.record_id}</span> · {rec.disease_name} ({rec.reported_cases}/{rec.reported_deaths})
                      </li>
                    ))}
                  </ul>
                  <Link to="/environment" className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E4D6B] hover:underline">
                    Open Maharashtra Pilot <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              )}
              <div className="grid grid-cols-1 gap-1.5 pt-1">
                <Link
                  to={buildEcosystemHref('evidence', {
                    state: 'Maharashtra',
                    district: selectedMhDistrictContext?.meta.officialName ?? selectedFeatureInfo.label,
                    disease: diseaseFilter !== 'all' ? diseaseFilter : null,
                    period:
                      selectedMhDistrictContext && selectedMhDistrictContext.w26.alertCount > 0
                        ? 'w26-pilot'
                        : 'w1-w8',
                  })}
                  className="flex items-center justify-center gap-1.5 rounded bg-[var(--an-brand)] px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[var(--an-brand-hover)]"
                >
                  Explore Evidence &amp; Solutions
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </Link>
                <Link
                  to={buildEcosystemHref('stories', {
                    state: 'Maharashtra',
                    district: selectedMhDistrictContext?.meta.officialName ?? selectedFeatureInfo.label,
                    period:
                      selectedMhDistrictContext && selectedMhDistrictContext.w26.alertCount > 0
                        ? 'w26-pilot'
                        : 'w1-w8',
                  })}
                  className="flex items-center justify-center gap-1.5 rounded border border-[#2B6A5B] bg-[#E6F1ED] px-3 py-1.5 text-[11.5px] font-semibold text-[#2B6A5B] hover:bg-[#2B6A5B] hover:text-white"
                >
                  Create Public Health Story
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div>
                <h2 className="font-serif text-base font-bold text-[#1C242B]">
                  Region Inspector
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#4A5560]">
                  Click any shaded {level === 'states' ? 'State/UT' : 'district'} or centroid marker on the map to inspect its outbreak alerts, weekly trend, and source PDF links.
                </p>
              </div>
              <div className="border-t border-[#DDD8CE] pt-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#4A5560]">
                  Highest Reported ({level === 'states' ? 'States/UTs' : 'Districts'})
                </h3>
                <ul className="mt-2 space-y-1.5">
                  {topRegions.map(reg => (
                    <li key={reg.key}>
                      <button
                        type="button"
                        onClick={() => setSelectedKey(reg.key)}
                        className="flex w-full items-center justify-between rounded border border-[#DDD8CE] bg-[#F7F6F2] px-2.5 py-2 text-left text-xs transition-colors hover:border-[#1E4D6B] hover:bg-[#E6EFF4]/50"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-semibold text-[#1C242B]">{reg.name}</div>
                          {level === 'districts' && (
                            <div className="truncate text-[10px] text-[#4A5560]">{reg.stateName}</div>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[#1E4D6B]">
                          {formatNumber(metricValue(reg))}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-auto rounded border border-[#DDD8CE] bg-[#EFECE6]/60 p-3 text-[11px] leading-relaxed text-[#4A5560]">
                <strong className="text-[#1C242B]">Provenance note:</strong> Choropleth fills represent reported observations (or derived mean severity). 760 simplified district polygons include documented HQ centroids for post-2011 carved districts.
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
