import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, { type GeoJSONSource, type Map as MlMap, type Marker } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Crosshair, LocateFixed, MapPin, Pause, Play, RotateCcw, Navigation,
  Search, Route, Trash2, Download, Upload, Repeat,
  MapPinned, Copy, Smartphone,
} from 'lucide-react';
import { SectionCard, Metric, Chip } from './ui';
import {
  isNativeAndroid,
  startMockLocationNative,
  stopMockLocationNative,
  updateMockLocationNative,
  setMockRouteNative,
  openMockLocationSettingsNative,
  getMockLocationStatusNative,
  requestLocationPermission,
  requestNotificationPermission,
  openAppSettings,
} from '../lib/bridge';
import { notify, notifyMockLocationStarted, notifyMockLocationStopped } from '../lib/notifications';
import { showAlert } from '../lib/uiDialog';
import CustomSelect from './CustomSelect';

type Pt = { lat: number; lng: number };
type Waypoint = Pt & { id: string; label?: string };

const DEFAULT_CENTER: Pt = { lat: -6.175392, lng: 106.827153 }; // Monas
const SPEED_PRESETS = [
  { label: 'Jalan', kmh: 5 },
  { label: 'Sepeda', kmh: 15 },
  { label: 'Motor', kmh: 40 },
  { label: 'Mobil', kmh: 60 },
  { label: 'Cepat', kmh: 100 },
];

function uid() { return Math.random().toString(36).slice(2, 9); }
function toRad(v: number) { return (v * Math.PI) / 180; }
function haversine(a: Pt, b: Pt) {
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sa = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(sa)));
}
function bearing(a: Pt, b: Pt) {
  const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
  const x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) - Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }
function interp(a: Pt, b: Pt, t: number): Pt { return { lat: lerp(a.lat, b.lat, t), lng: lerp(a.lng, b.lng, t) }; }
function fmtDist(m: number) { return m < 1000 ? `${m.toFixed(0)} m` : `${(m / 1000).toFixed(2)} km`; }
function fmtEta(seconds: number) {
  if (!isFinite(seconds) || seconds < 0) return '-';
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}j ${m}m`;
  if (m > 0) return `${m}m ${sec}d`;
  return `${sec}d`;
}

function circleGeoJSON(center: Pt, radiusMeters: number, points = 48) {
  const coords: [number, number][] = [];
  const R = 6371000;
  const lat = toRad(center.lat);
  const lng = toRad(center.lng);
  const d = radiusMeters / R;
  for (let i = 0; i <= points; i++) {
    const brng = (i / points) * 2 * Math.PI;
    const lat2 = Math.asin(Math.sin(lat) * Math.cos(d) + Math.cos(lat) * Math.sin(d) * Math.cos(brng));
    const lng2 = lng + Math.atan2(Math.sin(brng) * Math.sin(d) * Math.cos(lat), Math.cos(d) - Math.sin(lat) * Math.sin(lat2));
    coords.push([lng2 * 180 / Math.PI, lat2 * 180 / Math.PI]);
  }
  return {
    type: 'FeatureCollection' as const,
    features: [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [coords] } }],
  };
}

function lineFromPts(pts: Pt[]): any {
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts.map(p => [p.lng, p.lat]) } }] };
}

function makeArrowEl(heading: number, active: boolean) {
  const el = document.createElement('div');
  const color = active ? '#22c55e' : '#3b82f6';
  el.style.width = '34px';
  el.style.height = '34px';
  el.style.display = 'flex';
  el.style.alignItems = 'center';
  el.style.justifyContent = 'center';
  el.style.transformOrigin = 'center';
  el.innerHTML = `<div style="transform:rotate(${heading}deg);filter:drop-shadow(0 2px 5px rgba(0,0,0,.5))">
    <svg width="28" height="28" viewBox="0 0 24 24" fill="${color}" stroke="white" stroke-width="1.2">
      <path d="M12 2 L20 20 L12 16 L4 20 Z" />
    </svg>
  </div>`;
  return el;
}

function makePinEl(color: string, label: string) {
  const el = document.createElement('div');
  el.style.display = 'flex';
  el.style.flexDirection = 'column';
  el.style.alignItems = 'center';
  el.style.transform = 'translateY(-6px)';
  el.style.cursor = 'pointer';
  el.innerHTML = `<div style="background:${color};color:white;font-size:10px;font-weight:800;padding:2px 5px;border-radius:6px;border:1.5px solid white;box-shadow:0 2px 6px rgba(0,0,0,.35);white-space:nowrap">${label}</div>
  <div style="width:2px;height:8px;background:${color}"></div>
  <div style="width:10px;height:10px;border-radius:50%;background:${color};border:2px solid white;box-shadow:0 2px 4px rgba(0,0,0,.35)"></div>`;
  return el;
}

async function fetchOsrmRoute(waypoints: Pt[]): Promise<Pt[]> {
  if (waypoints.length < 2) return waypoints;
  const coords = waypoints.map(p => `${p.lng},${p.lat}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;
  const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!res.ok) throw new Error(`OSRM ${res.status}`);
  const json = await res.json();
  const geom = json?.routes?.[0]?.geometry?.coordinates;
  if (!Array.isArray(geom) || geom.length === 0) throw new Error('No route');
  return geom.map((c: number[]) => ({ lng: c[0], lat: c[1] }));
}

async function searchPlace(q: string): Promise<Array<{ name: string; lat: number; lng: number }>> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!res.ok) return [];
  const json = await res.json();
  if (!Array.isArray(json)) return [];
  return json.map((it: any) => ({ name: it.display_name, lat: parseFloat(it.lat), lng: parseFloat(it.lon) }));
}

function buildGpx(points: Pt[], name: string): string {
  const pts = points.map(p => `      <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lng.toFixed(7)}"></trkpt>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Mandala Net" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>${name}</name>
    <trkseg>
${pts}
    </trkseg>
  </trk>
</gpx>`;
}

const LS_KEY = 'mandala_mock_route_v1';
const LS_ROUTES_KEY = 'mandala_mock_routes_v1';

type SavedRoute = { id: string; name: string; waypoints: Waypoint[]; savedAt: number };

const OSM_RASTER_STYLE: any = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '&copy; OpenStreetMap contributors',
      maxzoom: 19,
    },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
};

const VECTOR_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

export default function LocationMapCard() {
  const mapRef = useRef<MlMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const trailRef = useRef<Pt[]>([]);
  const waypointMarkersRef = useRef<Marker[]>([]);
  const elRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);
  const segRef = useRef(0);
  const segProgressRef = useRef(0);
  const lastPosRef = useRef<Pt>(DEFAULT_CENTER);
  const headingRef = useRef(0);
  const followRef = useRef(true);
  const nativePushRef = useRef(0);

  const [waypoints, setWaypoints] = useState<Waypoint[]>(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (Array.isArray(p?.waypoints) && p.waypoints.length >= 2) return p.waypoints;
      }
    } catch {}
    return [
      { id: uid(), lat: -6.175392, lng: 106.827153, label: 'Monas' },
      { id: uid(), lat: -6.182000, lng: 106.830700, label: 'Gambir' },
      { id: uid(), lat: -6.186800, lng: 106.823000, label: 'Thamrin' },
      { id: uid(), lat: -6.175392, lng: 106.827153, label: 'Monas' },
    ];
  });
  const [routePoints, setRoutePoints] = useState<Pt[]>([]);
  const [routing, setRouting] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [mode, setMode] = useState<'mock' | 'gps'>('mock');
  const [running, setRunning] = useState(false);
  const [follow, setFollow] = useState(true);
  const [loop, setLoop] = useState(true);
  const [pos, setPos] = useState<Pt>(DEFAULT_CENTER);
  const [speedKmh, setSpeedKmh] = useState(40);
  const speedRef = useRef(40);
  const [heading, setHeading] = useState(0);
  const [distanceM, setDistanceM] = useState(0);
  const [trail, setTrail] = useState<Pt[]>([DEFAULT_CENTER]);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(12);
  const [searchQ, setSearchQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<Array<{ name: string; lat: number; lng: number }>>([]);
  const [coordInput, setCoordInput] = useState('');
  const [nativeActive, setNativeActive] = useState(false);
  const [nativeError, setNativeError] = useState<string | null>(null);
  const [totalRouteDist, setTotalRouteDist] = useState(0);
  const [routeName, setRouteName] = useState('');
  const [selectedSavedRoute, setSelectedSavedRoute] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [realisticMode, setRealisticMode] = useState(() => {
    try { return localStorage.getItem('mandala_mock_realistic') === '1'; } catch { return false; }
  });
  const [pauseAtWaypointSec, setPauseAtWaypointSec] = useState(() => {
    try { const n = Number(localStorage.getItem('mandala_mock_pause_sec') || '2'); return Number.isFinite(n) ? Math.max(0, Math.min(30, n)) : 2; } catch { return 2; }
  });
  const pauseUntilRef = useRef<number>(0);
  const waypointsRef = useRef<Waypoint[]>([]);
  const lastPauseIdxRef = useRef<number>(-1);

  const DEMO_ROUTES: { name: string; waypoints: Waypoint[] }[] = [
    { name: 'Jakarta - Monas Loop', waypoints: [
      { id: uid(), lat: -6.175392, lng: 106.827153, label: 'Monas' },
      { id: uid(), lat: -6.182000, lng: 106.830700, label: 'Gambir' },
      { id: uid(), lat: -6.186800, lng: 106.823000, label: 'Thamrin' },
      { id: uid(), lat: -6.175392, lng: 106.827153, label: 'Monas' },
    ]},
    { name: 'Bandung - Alun-Alun', waypoints: [
      { id: uid(), lat: -6.921830, lng: 107.607020, label: 'Alun-alun' },
      { id: uid(), lat: -6.914744, lng: 107.609810, label: 'Braga' },
      { id: uid(), lat: -6.910000, lng: 107.610000, label: 'Merdeka' },
      { id: uid(), lat: -6.921830, lng: 107.607020, label: 'Alun-alun' },
    ]},
    { name: 'Yogyakarta - Malioboro', waypoints: [
      { id: uid(), lat: -7.792640, lng: 110.365960, label: 'Tugu' },
      { id: uid(), lat: -7.801389, lng: 110.364722, label: 'Malioboro' },
      { id: uid(), lat: -7.811111, lng: 110.364444, label: 'Kraton' },
      { id: uid(), lat: -7.792640, lng: 110.365960, label: 'Tugu' },
    ]},
  ];

  const [savedRoutes, setSavedRoutes] = useState<SavedRoute[]>(() => {
    try {
      const raw = localStorage.getItem(LS_ROUTES_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  });

  useEffect(() => { followRef.current = follow; }, [follow]);
  useEffect(() => { speedRef.current = speedKmh; }, [speedKmh]);
  useEffect(() => { waypointsRef.current = waypoints; }, [waypoints]);
  useEffect(() => { try { localStorage.setItem('mandala_mock_realistic', realisticMode ? '1' : '0'); } catch {} }, [realisticMode]);
  useEffect(() => { try { localStorage.setItem('mandala_mock_pause_sec', String(pauseAtWaypointSec)); } catch {} }, [pauseAtWaypointSec]);

  useEffect(() => {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ waypoints })); } catch {}
  }, [waypoints]);

  useEffect(() => {
    try { localStorage.setItem(LS_ROUTES_KEY, JSON.stringify(savedRoutes.slice(0, 30))); } catch {}
  }, [savedRoutes]);

  useEffect(() => {
    let d = 0;
    for (let i = 1; i < routePoints.length; i++) d += haversine(routePoints[i - 1], routePoints[i]);
    setTotalRouteDist(d);
  }, [routePoints]);

  function setSourceData(id: string, data: any) {
    const map = mapRef.current;
    if (!map) return;
    const src = map.getSource(id) as GeoJSONSource | undefined;
    if (src) src.setData(data);
  }

  const [mapStyleMode, setMapStyleMode] = useState<'vector' | 'raster'>(() => {
    try { return (localStorage.getItem('mandala_map_style') as any) === 'raster' ? 'raster' : 'vector'; } catch { return 'vector'; }
  });
  const mapStyleModeRef = useRef<'vector' | 'raster'>('vector');
  useEffect(() => { mapStyleModeRef.current = mapStyleMode; try { localStorage.setItem('mandala_map_style', mapStyleMode); } catch {} }, [mapStyleMode]);

  const runningRef = useRef(false);
  const modeRef = useRef<'mock' | 'gps'>('mock');
  useEffect(() => { runningRef.current = running; }, [running]);
  useEffect(() => { modeRef.current = mode; }, [mode]);

  const routePointsRef = useRef<Pt[]>([]);
  const accuracyRefValue = useRef<number>(12);
  useEffect(() => { routePointsRef.current = routePoints; }, [routePoints]);
  useEffect(() => { accuracyRefValue.current = accuracy ?? 12; }, [accuracy]);

  function ensureMapLayers(map: MlMap) {
    if (!map.getSource('route')) {
      map.addSource('route', { type: 'geojson', data: lineFromPts(routePointsRef.current) });
      map.addLayer({ id: 'route-line', type: 'line', source: 'route', paint: { 'line-color': '#22c55e', 'line-width': 4, 'line-opacity': 0.85 } });
    }
    if (!map.getSource('trail')) {
      map.addSource('trail', { type: 'geojson', data: lineFromPts(trailRef.current.length ? trailRef.current : [DEFAULT_CENTER]) });
      map.addLayer({ id: 'trail-line', type: 'line', source: 'trail', paint: { 'line-color': '#3b82f6', 'line-width': 4, 'line-opacity': 0.9 } });
    }
    if (!map.getSource('accuracy')) {
      map.addSource('accuracy', { type: 'geojson', data: circleGeoJSON(lastPosRef.current || DEFAULT_CENTER, Math.max(1, accuracyRefValue.current || 8)) });
      map.addLayer({ id: 'accuracy-fill', type: 'fill', source: 'accuracy', paint: { 'fill-color': '#3b82f6', 'fill-opacity': 0.08 } });
      map.addLayer({ id: 'accuracy-line', type: 'line', source: 'accuracy', paint: { 'line-color': '#3b82f6', 'line-width': 1, 'line-opacity': 0.35 } });
    }
  }

  // Init map
  useEffect(() => {
    if (!elRef.current || mapRef.current) return;
    const initialStyle = mapStyleModeRef.current === 'raster' ? OSM_RASTER_STYLE : VECTOR_STYLE_URL;
    const map = new maplibregl.Map({
      container: elRef.current,
      style: initialStyle as any,
      center: [DEFAULT_CENTER.lng, DEFAULT_CENTER.lat],
      zoom: 15,
      attributionControl: false,
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'top-right');
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

    const onStyleReady = () => {
      ensureMapLayers(map);
      setSourceData('route', lineFromPts(routePointsRef.current));
      setSourceData('trail', lineFromPts(trailRef.current.length ? trailRef.current : [DEFAULT_CENTER]));
      setSourceData('accuracy', circleGeoJSON(lastPosRef.current || DEFAULT_CENTER, Math.max(1, accuracyRefValue.current || 8)));
    };
    map.on('load', onStyleReady);
    map.on('style.load', onStyleReady);
    map.on('error', (e: any) => {
      const msg = String(e?.error?.message || e?.message || '');
      if (mapStyleModeRef.current === 'vector' && /style|glyph|sprite|source|fetch|network/i.test(msg)) {
        setMapStyleMode('raster');
      }
    });

    const posMarker = new maplibregl.Marker({ element: makeArrowEl(0, false), anchor: 'center' })
      .setLngLat([DEFAULT_CENTER.lng, DEFAULT_CENTER.lat])
      .addTo(map);

    map.on('click', (e) => {
      if (runningRef.current || modeRef.current !== 'mock') return;
      const { lat, lng } = e.lngLat;
      setWaypoints(prev => [...prev, { id: uid(), lat, lng, label: `WP${prev.length + 1}` }]);
    });

    mapRef.current = map;
    markerRef.current = posMarker;
    trailRef.current = [DEFAULT_CENTER];

    const onResize = () => map.resize();
    window.addEventListener('resize', onResize);
    setTimeout(() => map.resize(), 120);

    return () => {
      window.removeEventListener('resize', onResize);
      waypointMarkersRef.current.forEach(m => m.remove());
      waypointMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Switch style (vector/raster)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const style = mapStyleMode === 'raster' ? OSM_RASTER_STYLE : VECTOR_STYLE_URL;
    try { map.setStyle(style as any); } catch { if (mapStyleMode === 'vector') setMapStyleMode('raster'); }
  }, [mapStyleMode]);

  // Render waypoint markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    waypointMarkersRef.current.forEach(m => m.remove());
    waypointMarkersRef.current = [];
    const canEdit = !running && mode === 'mock';
    waypoints.forEach((wp, idx) => {
      const isStart = idx === 0;
      const isEnd = idx === waypoints.length - 1 && waypoints.length > 1;
      const color = isStart ? '#22c55e' : isEnd ? '#ef4444' : '#f59e0b';
      const label = isStart ? 'A' : isEnd ? 'B' : String(idx);
      const el = makePinEl(color, label);
      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom', draggable: canEdit })
        .setLngLat([wp.lng, wp.lat])
        .addTo(map);
      marker.on('dragend', () => {
        if (runningRef.current || modeRef.current !== 'mock') return;
        const ll = marker.getLngLat();
        setWaypoints(prev => prev.map(p => p.id === wp.id ? { ...p, lat: ll.lat, lng: ll.lng } : p));
      });
      el.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        if (runningRef.current || modeRef.current !== 'mock') return;
        setWaypoints(prev => prev.length <= 2 ? prev : prev.filter(p => p.id !== wp.id));
      });
      waypointMarkersRef.current.push(marker);
    });
  }, [waypoints, running, mode]);

  // Fetch OSRM route whenever waypoints change
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (waypoints.length < 2) { setRoutePoints([]); return; }
      setRouting(true);
      setRouteError(null);
      try {
        const pts = await fetchOsrmRoute(waypoints);
        if (!cancelled) setRoutePoints(pts);
      } catch {
        if (!cancelled) {
          setRoutePoints(waypoints.map(w => ({ lat: w.lat, lng: w.lng })));
          setRouteError('Routing OSRM gagal, pakai garis lurus.');
        }
      } finally {
        if (!cancelled) setRouting(false);
      }
    };
    run();
    return () => { cancelled = true; };
  }, [waypoints]);

  // Draw route line
  useEffect(() => {
    setSourceData('route', lineFromPts(routePoints));
  }, [routePoints]);

  const pushPoint = (p: Pt, acc?: number | null, spdKmh?: number | null) => {
    const prev = lastPosRef.current;
    const d = haversine(prev, p);
    const hdg = d > 0.5 ? bearing(prev, p) : headingRef.current;
    if (d > 0.5) setDistanceM(m => m + d);
    headingRef.current = hdg;
    setHeading(hdg);
    setPos(p);
    lastPosRef.current = p;
    if (typeof spdKmh === 'number' && !Number.isNaN(spdKmh)) setSpeedKmhDisplay(spdKmh);
    if (acc != null) setAccuracy(acc);

    const marker = markerRef.current;
    if (marker) {
      marker.setLngLat([p.lng, p.lat]);
      const inner = marker.getElement().querySelector('div') as HTMLDivElement | null;
      if (inner) inner.style.transform = `rotate(${hdg}deg)`;
      const svg = marker.getElement().querySelector('svg') as SVGElement | null;
      if (svg) svg.setAttribute('fill', '#22c55e');
    }

    const nextTrail = [...trailRef.current, p];
    trailRef.current = nextTrail.length > 800 ? nextTrail.slice(-800) : nextTrail;
    setSourceData('trail', lineFromPts(trailRef.current));
    setSourceData('accuracy', circleGeoJSON(p, Math.max(1, acc || 0)));

    if (followRef.current) mapRef.current?.easeTo({ center: [p.lng, p.lat], duration: 400 });
    setTrail([...trailRef.current]);

    // When native mock is active with a route, the native service owns movement.
    // Pushing updateMockLocation from JS would clear the native route.
    const now = Date.now();
    if (nativeActive && now - nativePushRef.current > 800 && routePoints.length < 2) {
      nativePushRef.current = now;
      updateMockLocationNative(p.lat, p.lng, spdKmh ?? speedKmh, hdg);
    }
  };

  const [speedDisplay, setSpeedKmhDisplay] = useState(0);

  // Mock movement along routePoints (web preview only). When native mock is active,
  // the Android foreground service moves in background and JS polls its position.
  useEffect(() => {
    if (mode !== 'mock' || !running || routePoints.length < 2 || nativeActive) return;
    const step = (ts: number) => {
      if (lastTsRef.current == null) lastTsRef.current = ts;
      const dt = Math.min((ts - lastTsRef.current) / 1000, 0.1);
      lastTsRef.current = ts;

      if (pauseUntilRef.current && ts < pauseUntilRef.current) {
        rafRef.current = requestAnimationFrame(step);
        return;
      }
      pauseUntilRef.current = 0;

      const baseSpeed = Math.max(1, speedRef.current);
      const currentSpeed = realisticMode ? Math.max(1, baseSpeed * (0.82 + ((Math.sin(ts / 1800) + 1) / 2) * 0.36)) : baseSpeed;
      let remaining = (currentSpeed / 3.6) * dt;
      let seg = segRef.current;
      let prog = segProgressRef.current;

      while (remaining > 0 && seg < routePoints.length - 1) {
        const a = routePoints[seg];
        const b = routePoints[seg + 1];
        const segDist = Math.max(0.5, haversine(a, b));
        const distOnSeg = (1 - prog) * segDist;
        if (remaining < distOnSeg) {
          prog += remaining / segDist;
          remaining = 0;
        } else {
          remaining -= distOnSeg;
          seg += 1;
          prog = 0;
          // Pause briefly near actual user waypoints in realistic mode (not every geometry segment)
          if (realisticMode && pauseAtWaypointSec > 0 && seg < routePoints.length - 1) {
            const pausePt = routePoints[seg];
            const wpIdx = waypointsRef.current.findIndex((w, wi) => wi > 0 && wi < waypointsRef.current.length - 1 && haversine(w, pausePt) < 30);
            if (wpIdx !== -1 && wpIdx !== lastPauseIdxRef.current) {
              lastPauseIdxRef.current = wpIdx;
              segRef.current = seg;
              segProgressRef.current = 0;
              pauseUntilRef.current = ts + pauseAtWaypointSec * 1000;
              pushPoint(pausePt, 8, 0);
              rafRef.current = requestAnimationFrame(step);
              return;
            }
          }
        }
      }

      if (seg >= routePoints.length - 1) {
        const end = routePoints[routePoints.length - 1];
        pushPoint(end, 8, 0);
        if (loop && routePoints.length > 1) {
          segRef.current = 0;
          segProgressRef.current = 0;
          lastPauseIdxRef.current = -1;
          lastTsRef.current = ts;
          rafRef.current = requestAnimationFrame(step);
        } else {
          segRef.current = routePoints.length - 1;
          segProgressRef.current = 0;
          setRunning(false);
          notify('Mock Lokasi Selesai', 'Simulasi sudah mencapai titik tujuan.');
        }
        return;
      }

      segRef.current = seg;
      segProgressRef.current = prog;
      const a = routePoints[seg];
      const b = routePoints[Math.min(seg + 1, routePoints.length - 1)];
      const p = interp(a, b, prog);
      const noise = (Math.sin(ts / 900) + Math.cos(ts / 1400)) * 0.8;
      pushPoint(p, 8 + Math.abs(noise), currentSpeed + noise);
      rafRef.current = requestAnimationFrame(step);
    };
    lastTsRef.current = null;
    rafRef.current = requestAnimationFrame(step);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); rafRef.current = null; };
  }, [mode, running, routePoints, loop, nativeActive, realisticMode, pauseAtWaypointSec]);

  // Real GPS mode
  useEffect(() => {
    if (mode !== 'gps') return;
    setGpsError(null);
    if (!navigator.geolocation) { setGpsError('Geolocation tidak didukung.'); return; }
    const id = navigator.geolocation.watchPosition(
      (g) => {
        const p: Pt = { lat: g.coords.latitude, lng: g.coords.longitude };
        const spd = g.coords.speed != null && !Number.isNaN(g.coords.speed) ? g.coords.speed * 3.6 : null;
        pushPoint(p, g.coords.accuracy, spd);
      },
      (err) => setGpsError(err.message || 'Gagal mendapatkan lokasi.'),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [mode]);

  const resetSim = () => {
    segRef.current = 0;
    segProgressRef.current = 0;
    lastTsRef.current = null;
    pauseUntilRef.current = 0;
    lastPauseIdxRef.current = -1;
    const start = routePoints[0] || waypoints[0] || DEFAULT_CENTER;
    setPos(start);
    setTrail([start]);
    trailRef.current = [start];
    setDistanceM(0);
    setHeading(0);
    setSpeedKmhDisplay(0);
    headingRef.current = 0;
    lastPosRef.current = start;
    markerRef.current?.setLngLat([start.lng, start.lat]);
    const inner = markerRef.current?.getElement().querySelector('div') as HTMLDivElement | null;
    if (inner) inner.style.transform = 'rotate(0deg)';
    setSourceData('trail', lineFromPts([start]));
    setSourceData('accuracy', circleGeoJSON(start, 8));
    mapRef.current?.easeTo({ center: [start.lng, start.lat], zoom: Math.max(mapRef.current?.getZoom() ?? 15, 15) });
    setRunning(false);
  };

  const stopAll = () => {
    setRunning(false);
    pauseUntilRef.current = 0;
    if (isNativeAndroid() && nativeActive) {
      stopMockLocationNative();
      setNativeActive(false);
      notifyMockLocationStopped();
    }
  };

  const center = () => mapRef.current?.easeTo({ center: [pos.lng, pos.lat], zoom: Math.max(mapRef.current?.getZoom() ?? 15, 16) });
  const fitRoute = () => {
    if (!mapRef.current || routePoints.length < 2) return;
    let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
    for (const p of routePoints) { if (p.lng < minLng) minLng = p.lng; if (p.lat < minLat) minLat = p.lat; if (p.lng > maxLng) maxLng = p.lng; if (p.lat > maxLat) maxLat = p.lat; }
    mapRef.current.fitBounds([[minLng, minLat], [maxLng, maxLat]], { padding: 50, duration: 600 });
  };

  const copyCoords = async () => {
    const text = `${pos.lat.toFixed(6)}, ${pos.lng.toFixed(6)}`;
    try { await navigator.clipboard.writeText(text); } catch {}
  };

  const exportGpx = () => {
    const pts = routePoints.length > 1 ? routePoints : trail;
    const gpx = buildGpx(pts, 'Mandala Mock Route');
    const blob = new Blob([gpx], { type: 'application/gpx+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'mandala-route.gpx'; a.click();
    URL.revokeObjectURL(url);
  };

  const importGpx = async (file: File) => {
    const text = await file.text();
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const trkpts = Array.from(doc.querySelectorAll('trkpt'));
    let pts: Pt[] = trkpts.map(n => ({ lat: parseFloat(n.getAttribute('lat') || '0'), lng: parseFloat(n.getAttribute('lon') || '0') }))
      .filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (pts.length < 2) {
      const wpts = Array.from(doc.querySelectorAll('rtept, wpt'));
      pts = wpts.map(n => ({ lat: parseFloat(n.getAttribute('lat') || '0'), lng: parseFloat(n.getAttribute('lon') || '0') }))
        .filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    }
    if (pts.length < 2) return;
    const step = Math.max(1, Math.floor(pts.length / 10));
    const sampled: Waypoint[] = [];
    for (let i = 0; i < pts.length; i += step) sampled.push({ ...pts[i], id: uid(), label: `WP${sampled.length + 1}` });
    const last = pts[pts.length - 1];
    if (haversine(sampled[sampled.length - 1], last) > 20) sampled.push({ ...last, id: uid(), label: `WP${sampled.length + 1}` });
    setWaypoints(sampled.slice(0, 12));
    setRoutePoints(pts);
    setTimeout(fitRoute, 300);
  };

  const clearWaypoints = () => {
    setWaypoints([{ id: uid(), lat: pos.lat, lng: pos.lng, label: 'Start' }]);
    setRoutePoints([]);
    resetSim();
  };

  const reverseRoute = () => {
    setWaypoints(prev => [...prev].reverse().map((p, i) => ({ ...p, label: i === 0 ? 'A' : i === prev.length - 1 ? 'B' : `WP${i}` })));
    resetSim();
  };

  const doSearch = async () => {
    if (!searchQ.trim()) return;
    setSearching(true);
    try {
      const res = await searchPlace(searchQ.trim());
      setSearchResults(res);
    } finally { setSearching(false); }
  };

  const jumpTo = (r: { lat: number; lng: number; name?: string }) => {
    mapRef.current?.easeTo({ center: [r.lng, r.lat], zoom: 16 });
    setSearchResults([]);
    setSearchQ(r.name?.split(',')[0] || searchQ);
  };

  const useAsStart = (r: { lat: number; lng: number; name?: string }) => {
    setWaypoints(prev => {
      const next = [...prev];
      if (next.length === 0) next.push({ id: uid(), lat: r.lat, lng: r.lng, label: 'Start' });
      else next[0] = { ...next[0], lat: r.lat, lng: r.lng, label: r.name?.split(',')[0]?.slice(0, 18) || 'Start' };
      return next;
    });
    jumpTo(r);
  };

  const addAsWaypoint = (r: { lat: number; lng: number; name?: string }) => {
    setWaypoints(prev => [...prev, { id: uid(), lat: r.lat, lng: r.lng, label: r.name?.split(',')[0]?.slice(0, 18) || `WP${prev.length + 1}` }]);
    jumpTo(r);
  };

  const clearTrail = () => {
    setTrail([pos]);
    trailRef.current = [pos];
    setSourceData('trail', lineFromPts([pos]));
    setDistanceM(0);
  };

  const goToCoordInput = () => {
    const m = coordInput.trim().match(/(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)/);
    if (!m) { showAlert('Format koordinat: lat, lng (contoh: -6.175392, 106.827153)', { title: 'Format Koordinat' }); return; }
    const lat = parseFloat(m[1]); const lng = parseFloat(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) { showAlert('Koordinat tidak valid.', { title: 'Koordinat Tidak Valid' }); return; }
    mapRef.current?.easeTo({ center: [lng, lat], zoom: 16 });
    setPos({ lat, lng });
    markerRef.current?.setLngLat([lng, lat]);
    setSourceData('accuracy', circleGeoJSON({ lat, lng }, accuracy || 10));
  };

  const addWaypointFromCoordInput = () => {
    const m = coordInput.trim().match(/(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)/);
    if (!m) { showAlert('Format koordinat: lat, lng (contoh: -6.175392, 106.827153)', { title: 'Format Koordinat' }); return; }
    const lat = parseFloat(m[1]); const lng = parseFloat(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) { showAlert('Koordinat tidak valid.', { title: 'Koordinat Tidak Valid' }); return; }
    setWaypoints(prev => [...prev, { id: uid(), lat, lng, label: `WP${prev.length + 1}` }]);
    mapRef.current?.easeTo({ center: [lng, lat], zoom: 16 });
  };

  const openInGoogleMaps = () => {
    const url = `https://www.google.com/maps/search/?api=1&query=${pos.lat.toFixed(6)},${pos.lng.toFixed(6)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const buildRouteGoogleMapsUrl = () => {
    if (waypoints.length < 2) return `https://www.google.com/maps/search/?api=1&query=${pos.lat.toFixed(6)},${pos.lng.toFixed(6)}`;
    const origin = `${waypoints[0].lat.toFixed(6)},${waypoints[0].lng.toFixed(6)}`;
    const dest = `${waypoints[waypoints.length - 1].lat.toFixed(6)},${waypoints[waypoints.length - 1].lng.toFixed(6)}`;
    const middle = waypoints.slice(1, -1).slice(0, 8).map(w => `${w.lat.toFixed(6)},${w.lng.toFixed(6)}`).join('|');
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}${middle ? `&waypoints=${encodeURIComponent(middle)}` : ''}&travelmode=driving`;
  };

  const openRouteInGoogleMaps = () => {
    window.open(buildRouteGoogleMapsUrl(), '_blank', 'noopener,noreferrer');
  };

  const copyRouteLink = async () => {
    const url = buildRouteGoogleMapsUrl();
    try { await navigator.clipboard.writeText(url); setNotice('Link rute Google Maps disalin.'); window.setTimeout(() => setNotice(null), 2200); } catch { showAlert(url, { title: 'Link Rute' }); }
  };

  const setAsMockPointNow = () => {
    const p = { lat: pos.lat, lng: pos.lng };
    setRunning(false);
    segRef.current = 0; segProgressRef.current = 0; lastTsRef.current = null;
    setWaypoints([{ id: uid(), lat: p.lat, lng: p.lng, label: 'Mock Point' }]);
    setRoutePoints([]);
    setTrail([p]);
    trailRef.current = [p];
    setDistanceM(0);
    setHeading(0);
    setSpeedKmhDisplay(0);
    lastPosRef.current = p;
    markerRef.current?.setLngLat([p.lng, p.lat]);
    const inner = markerRef.current?.getElement().querySelector('div') as HTMLDivElement | null;
    if (inner) inner.style.transform = 'rotate(0deg)';
    setSourceData('trail', lineFromPts([p]));
    setSourceData('accuracy', circleGeoJSON(p, 8));
    mapRef.current?.easeTo({ center: [p.lng, p.lat] });
    if (isNativeAndroid() && nativeActive) {
      updateMockLocationNative(p.lat, p.lng, 0, 0);
    }
  };

  const saveCurrentRoute = () => {
    if (waypoints.length < 2) return;
    const name = (routeName.trim() || `Rute ${new Date().toLocaleString('id-ID')}`).slice(0, 40);
    const entry: SavedRoute = { id: uid(), name, waypoints: waypoints.map(w => ({ ...w })), savedAt: Date.now() };
    setSavedRoutes(prev => [entry, ...prev.filter(r => r.name !== name)].slice(0, 30));
    setSelectedSavedRoute(entry.id);
    setRouteName('');
    setNotice(`Rute "${name}" disimpan.`);
    window.setTimeout(() => setNotice(null), 2200);
  };

  const loadSavedRoute = (id: string) => {
    setSelectedSavedRoute(id);
    const r = savedRoutes.find(x => x.id === id);
    if (!r) return;
    const wps = r.waypoints.map(w => ({ ...w, id: uid() }));
    setWaypoints(wps);
    setRunning(false);
    segRef.current = 0; segProgressRef.current = 0; lastTsRef.current = null;
    const start = wps[0] || DEFAULT_CENTER;
    setPos(start);
    setTrail([start]);
    trailRef.current = [start];
    setDistanceM(0);
    setHeading(0);
    setSpeedKmhDisplay(0);
    lastPosRef.current = start;
    markerRef.current?.setLngLat([start.lng, start.lat]);
    setSourceData('trail', lineFromPts([start]));
    setTimeout(() => fitRoute(), 700);
  };

  const deleteSavedRoute = () => {
    if (!selectedSavedRoute) return;
    setSavedRoutes(prev => prev.filter(r => r.id !== selectedSavedRoute));
    setSelectedSavedRoute('');
  };

  const loadDemoRoute = (name: string) => {
    const r = DEMO_ROUTES.find(x => x.name === name);
    if (!r) return;
    const wps = r.waypoints.map(w => ({ ...w, id: uid() }));
    setWaypoints(wps);
    setRunning(false);
    segRef.current = 0; segProgressRef.current = 0; lastTsRef.current = null;
    const start = wps[0] || DEFAULT_CENTER;
    setPos(start); setTrail([start]); trailRef.current = [start]; setDistanceM(0); setHeading(0); setSpeedKmhDisplay(0);
    lastPosRef.current = start;
    markerRef.current?.setLngLat([start.lng, start.lat]);
    setSourceData('trail', lineFromPts([start]));
    setTimeout(() => fitRoute(), 700);
  };

  const useMyLocationAsStart = () => {
    if (!navigator.geolocation) { showAlert('Geolocation tidak tersedia.', { title: 'Lokasi Tidak Tersedia' }); return; }
    navigator.geolocation.getCurrentPosition((g) => {
      const p = { lat: g.coords.latitude, lng: g.coords.longitude };
      setWaypoints(prev => {
        if (prev.length === 0) return [{ id: uid(), lat: p.lat, lng: p.lng, label: 'Lokasi Saya' }];
        const next = [...prev];
        next[0] = { ...next[0], lat: p.lat, lng: p.lng, label: 'Lokasi Saya' };
        return next;
      });
      mapRef.current?.easeTo({ center: [p.lng, p.lat], zoom: 16 });
    }, (e) => showAlert(e.message || 'Gagal mendapatkan lokasi.', { title: 'Gagal Lokasi' }), { enableHighAccuracy: true, timeout: 10000 });
  };

  const addWaypointFromCurrent = () => {
    setWaypoints(prev => [...prev, { id: uid(), lat: pos.lat, lng: pos.lng, label: `WP${prev.length + 1}` }]);
  };

  const removeWaypoint = (id: string) => {
    setWaypoints(prev => prev.length <= 2 ? prev : prev.filter(w => w.id !== id));
  };

  const moveWaypoint = (id: string, dir: -1 | 1) => {
    setWaypoints(prev => {
      const idx = prev.findIndex(w => w.id === id);
      if (idx < 0) return prev;
      const j = idx + dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(j, 0, item);
      return next.map((w, i) => ({ ...w, label: i === 0 ? 'Start' : i === next.length - 1 ? 'Finish' : (w.label?.startsWith('WP') || w.label === 'Start' || w.label === 'Finish' ? `WP${i}` : w.label) }));
    });
  };

  const optimizeWaypointsNearest = () => {
    setWaypoints(prev => {
      if (prev.length <= 3) return prev;
      const remaining = prev.slice(1);
      const ordered: Waypoint[] = [prev[0]];
      let cur = prev[0];
      while (remaining.length > 0) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < remaining.length; i++) {
          const d = haversine(cur, remaining[i]);
          if (d < bestDist) { bestDist = d; bestIdx = i; }
        }
        const [next] = remaining.splice(bestIdx, 1);
        ordered.push(next);
        cur = next;
      }
      return ordered.map((w, i) => ({ ...w, label: i === 0 ? 'Start' : i === ordered.length - 1 ? 'Finish' : `WP${i}` }));
    });
  };

  const toggleNativeMock = async () => {
    if (!isNativeAndroid()) {
      showAlert('Mock lokasi native hanya tersedia di build Android Mandala Net. Di browser/desktop, simulasi visual tetap bisa dipakai.', { title: 'Khusus Android' });
      return;
    }
    if (nativeActive) {
      stopMockLocationNative();
      setNativeActive(false);
      notifyMockLocationStopped();
    } else {
      try { requestLocationPermission(); } catch {}
      try { requestNotificationPermission(); } catch {}
      const start = pos;
      const ok = startMockLocationNative(start.lat, start.lng, speedKmh);
      if (ok) {
        setNativeActive(true);
        notifyMockLocationStarted(`${start.lat.toFixed(5)}, ${start.lng.toFixed(5)}`);
      } else {
        showAlert('Gagal memulai mock location native. Pastikan izin "Mock location app" di Developer Options mengarah ke Mandala Net.', { title: 'Mock Location Gagal' });
      }
    }
  };

  // When native active, keep updating
  useEffect(() => {
    if (!nativeActive) return;
    updateMockLocationNative(pos.lat, pos.lng, speedKmh, heading);
  }, [nativeActive]);

  // Push route to native service when route changes while active
  useEffect(() => {
    if (!nativeActive) return;
    if (routePoints.length >= 2) {
      const step = Math.max(1, Math.floor(routePoints.length / 400));
      const pts = routePoints.filter((_, i) => i % step === 0 || i === routePoints.length - 1).map(p => ({ lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) }));
      setMockRouteNative(pts, speedKmh, loop);
    } else {
      updateMockLocationNative(pos.lat, pos.lng, speedKmh, heading);
    }
  }, [nativeActive, routePoints, speedKmh, loop]);

  // Poll native status (Android) and mirror native position to map when active.
  useEffect(() => {
    if (!isNativeAndroid()) return;
    const read = () => {
      const st = getMockLocationStatusNative();
      if (!st) return;
      setNativeActive(!!st.isRunning);
      setNativeError(st.error || null);
      if (st.isRunning && typeof st.lat === 'number' && typeof st.lng === 'number') {
        const p = { lat: st.lat, lng: st.lng };
        const hdg = typeof st.bearing === 'number' ? st.bearing : headingRef.current;
        headingRef.current = hdg;
        setHeading(hdg);
        setPos(p);
        lastPosRef.current = p;
        if (typeof st.speedKmh === 'number') setSpeedKmhDisplay(st.speedKmh);
        const marker = markerRef.current;
        if (marker) {
          marker.setLngLat([p.lng, p.lat]);
          const inner = marker.getElement().querySelector('div') as HTMLDivElement | null;
          if (inner) inner.style.transform = `rotate(${hdg}deg)`;
          const svg = marker.getElement().querySelector('svg') as SVGElement | null;
          if (svg) svg.setAttribute('fill', '#22c55e');
        }
        const nextTrail = [...trailRef.current, p];
        trailRef.current = nextTrail.length > 800 ? nextTrail.slice(-800) : nextTrail;
        setSourceData('trail', lineFromPts(trailRef.current));
        if (followRef.current) mapRef.current?.easeTo({ center: [p.lng, p.lat], duration: 350 });
        setTrail([...trailRef.current]);
      }
    };
    read();
    const t = window.setInterval(read, 1000);
    return () => window.clearInterval(t);
  }, []);

  const progress = useMemo(() => {
    if (routePoints.length < 2 || totalRouteDist <= 0) return 0;
    let done = 0;
    for (let i = 0; i < segRef.current && i < routePoints.length - 1; i++) done += haversine(routePoints[i], routePoints[i + 1]);
    if (segRef.current < routePoints.length - 1) {
      const a = routePoints[segRef.current];
      const b = routePoints[segRef.current + 1];
      done += haversine(a, b) * segProgressRef.current;
    }
    return Math.max(0, Math.min(100, (done / totalRouteDist) * 100));
  }, [pos, routePoints, totalRouteDist]);

  const etaSeconds = totalRouteDist > 0 ? (totalRouteDist * (1 - progress / 100)) / Math.max(1, speedKmh / 3.6) : 0;

  const statusLabel = mode === 'gps'
    ? (gpsError ? 'GPS Error' : 'GPS Aktif')
    : (running ? (nativeActive ? 'Simulasi + Native Aktif' : 'Simulasi Berjalan') : (nativeActive ? 'Native Aktif (Diam)' : 'Siap'));
  const statusTone = mode === 'gps'
    ? (gpsError ? 'var(--bad)' : 'var(--good)')
    : (running ? 'var(--good)' : (nativeActive ? 'var(--accent)' : 'var(--warn)'));

  return (
    <SectionCard
      title="Mock Lokasi / Rute (Road-Following)"
      icon={<MapPin size={16} />}
      right={<Chip tone={statusTone}>{statusLabel}</Chip>}
    >
      <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 200px', position: 'relative' }}>
          <input
            className="input"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') doSearch(); }}
            placeholder="Cari lokasi (Nominatim / OSM)..."
            style={{ width: '100%', paddingRight: 36 }}
          />
          <button onClick={doSearch} disabled={searching} className="btn-ghost" style={{ position: 'absolute', right: 4, top: 4, padding: '6px 8px' }} aria-label="Cari">
            <Search size={14} />
          </button>
        </div>
        <button className={`btn-ghost ${mode === 'mock' ? 'active' : ''}`} onClick={() => setMode('mock')} style={{ padding: '8px 10px', color: mode === 'mock' ? 'var(--accent)' : undefined, borderColor: mode === 'mock' ? 'var(--accent)' : undefined }}>
          <Route size={14} /> Mock Route
        </button>
        <button className={`btn-ghost ${mode === 'gps' ? 'active' : ''}`} onClick={() => setMode('gps')} style={{ padding: '8px 10px', color: mode === 'gps' ? 'var(--accent)' : undefined, borderColor: mode === 'gps' ? 'var(--accent)' : undefined }}>
          <LocateFixed size={14} /> GPS Nyata
        </button>
      </div>

      {searchResults.length > 0 && (
        <div className="card-soft" style={{ marginBottom: 10, padding: 8, maxHeight: 200, overflowY: 'auto', display: 'grid', gap: 6 }}>
          {searchResults.map((r, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '6px 4px', borderBottom: i < searchResults.length - 1 ? '1px solid var(--border)' : 'none' }}>
              <MapPinned size={14} style={{ marginTop: 2, color: 'var(--accent)', flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, color: 'var(--text)', lineHeight: 1.4 }}>{r.name}</div>
                <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{r.lat.toFixed(5)}, {r.lng.toFixed(5)}</div>
              </div>
              <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                <button className="btn-ghost" style={{ padding: '4px 6px', fontSize: 10 }} onClick={() => useAsStart(r)}>Start</button>
                <button className="btn-ghost" style={{ padding: '4px 6px', fontSize: 10 }} onClick={() => addAsWaypoint(r)}>+WP</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        {mode === 'mock' && (
          <>
            <button className="btn-primary" onClick={() => {
              if (!running) {
                // if at end and not looping, restart
                if (routePoints.length > 1 && segRef.current >= routePoints.length - 1) {
                  segRef.current = 0; segProgressRef.current = 0; lastTsRef.current = null;
                  const start = routePoints[0];
                  setPos(start); setTrail([start]); trailRef.current = [start]; setDistanceM(0); setSpeedKmhDisplay(0);
                  lastPosRef.current = start;
                  markerRef.current?.setLngLat([start.lng, start.lat]);
                  setSourceData('trail', lineFromPts([start]));
                }
                setRunning(true);
              } else {
                setRunning(false);
              }
            }} style={{ padding: '8px 12px', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {running ? <Pause size={14} /> : <Play size={14} />} {running ? 'Pause' : 'Mulai'}
            </button>
            <button className="btn-ghost" onClick={resetSim} style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <RotateCcw size={14} /> Reset
            </button>
            <button className="btn-ghost" onClick={stopAll} style={{ padding: '8px 10px', display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--bad)' }}>
              <span style={{ width: 10, height: 10, background: 'currentColor', borderRadius: 2, display: 'inline-block' }} /> Stop Semua
            </button>
            <button className="btn-ghost" onClick={() => setLoop(l => !l)} style={{ padding: '8px 10px', color: loop ? 'var(--accent)' : undefined, borderColor: loop ? 'var(--accent)' : undefined }}>
              <Repeat size={14} /> Loop {loop ? 'ON' : 'OFF'}
            </button>
          </>
        )}
        <button className="btn-ghost" onClick={() => setFollow(f => !f)} style={{ padding: '8px 10px', color: follow ? 'var(--accent)' : undefined }}>
          <Navigation size={14} /> Follow {follow ? 'ON' : 'OFF'}
        </button>
        <button className="btn-ghost" onClick={center} style={{ padding: '8px 10px' }}><Crosshair size={14} /> Center</button>
        <button className="btn-ghost" onClick={fitRoute} style={{ padding: '8px 10px' }}><Route size={14} /> Fit Rute</button>
        <button className="btn-ghost" onClick={clearTrail} style={{ padding: '8px 10px' }}>Bersihkan Trail</button>
        <button className="btn-ghost" onClick={openInGoogleMaps} style={{ padding: '8px 10px' }}>Buka di Google Maps</button>
        <button className="btn-ghost" onClick={openRouteInGoogleMaps} style={{ padding: '8px 10px' }}>Buka Rute di GMaps</button>
        <button className="btn-ghost" onClick={copyRouteLink} style={{ padding: '8px 10px' }}>Salin Link Rute</button>
        <button className="btn-ghost" onClick={async () => { try { await navigator.clipboard.writeText(`${pos.lat.toFixed(6)}, ${pos.lng.toFixed(6)}`); setNotice('Koordinat disalin.'); window.setTimeout(() => setNotice(null), 2000); } catch { showAlert(`${pos.lat.toFixed(6)}, ${pos.lng.toFixed(6)}`, { title: 'Koordinat' }); } }} style={{ padding: '8px 10px' }}>Salin Koordinat</button>
        <button className="btn-ghost" onClick={() => setMapStyleMode(m => m === 'vector' ? 'raster' : 'vector')} style={{ padding: '8px 10px', color: 'var(--accent)' }}>
          Peta: {mapStyleMode === 'vector' ? 'Bersih (Vector)' : 'OSM Raster'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        <input className="input" value={coordInput} onChange={(e) => setCoordInput(e.target.value)} placeholder="Koordinat lat, lng (contoh: -6.175392, 106.827153)" style={{ flex: '1 1 260px', minWidth: 200 }} />
        <button className="btn-ghost" onClick={goToCoordInput} style={{ padding: '8px 10px' }}>Lompat</button>
        <button className="btn-ghost" onClick={addWaypointFromCoordInput} style={{ padding: '8px 10px' }}>Tambah WP</button>
      </div>

      {mode === 'mock' && routePoints.length < 2 && (
        <div style={{ marginBottom: 10, fontSize: 11.5, color: 'var(--warn)' }}>
          Tambahkan minimal 2 waypoint untuk simulasi rute. Klik peta atau gunakan pencarian/preset rute.
        </div>
      )}

      {mode === 'mock' && (
        <div className="card-soft" style={{ padding: 12, marginBottom: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              Kecepatan: <b style={{ color: 'var(--text)' }}>{speedKmh.toFixed(0)} km/h</b>
              <span style={{ marginLeft: 8, color: 'var(--muted2)' }}>({(speedKmh / 3.6).toFixed(1)} m/s)</span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {SPEED_PRESETS.map(p => (
                <button key={p.label} className="btn-ghost" onClick={() => setSpeedKmh(p.kmh)} style={{ padding: '4px 8px', fontSize: 10.5, color: speedKmh === p.kmh ? 'var(--accent)' : undefined, borderColor: speedKmh === p.kmh ? 'var(--accent)' : undefined }}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <input type="range" min={1} max={140} value={speedKmh} onChange={(e) => setSpeedKmh(Number(e.target.value))} style={{ width: '100%' }} />

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10, alignItems: 'center' }}>
            <button className="btn-ghost" onClick={() => setRealisticMode(v => !v)} style={{ padding: '7px 10px', fontSize: 11, color: realisticMode ? 'var(--accent)' : undefined, borderColor: realisticMode ? 'var(--accent)' : undefined }}>
              Mode Realistis {realisticMode ? 'ON' : 'OFF'}
            </button>
            {realisticMode && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--muted)' }}>
                Jeda waypoint (detik)
                <input className="input" type="number" min={0} max={30} value={pauseAtWaypointSec} onChange={(e) => setPauseAtWaypointSec(Math.max(0, Math.min(30, Number(e.target.value || 0))))} style={{ width: 84, padding: '7px 8px' }} />
              </label>
            )}
            <span style={{ fontSize: 10.5, color: 'var(--muted2)' }}>Variasi kecepatan otomatis + jeda di titik rute.</span>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10, alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', marginRight: 4 }}>Profil:</span>
            <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 10.5 }} onClick={() => { setSpeedKmh(5); setRealisticMode(true); setPauseAtWaypointSec(1); }}>Jalan Kaki</button>
            <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 10.5 }} onClick={() => { setSpeedKmh(25); setRealisticMode(true); setPauseAtWaypointSec(3); }}>Kota/Macet</button>
            <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 10.5 }} onClick={() => { setSpeedKmh(60); setRealisticMode(true); setPauseAtWaypointSec(1); }}>Mobil</button>
            <button className="btn-ghost" style={{ padding: '5px 8px', fontSize: 10.5 }} onClick={() => { setSpeedKmh(100); setRealisticMode(false); setPauseAtWaypointSec(0); }}>Tol</button>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            <button className="btn-ghost" onClick={reverseRoute} style={{ padding: '6px 10px', fontSize: 11 }}><Repeat size={12} /> Balik Rute</button>
            <button className="btn-ghost" onClick={clearWaypoints} style={{ padding: '6px 10px', fontSize: 11, color: 'var(--bad)' }}><Trash2 size={12} /> Hapus Waypoint</button>
            <button className="btn-ghost" onClick={exportGpx} style={{ padding: '6px 10px', fontSize: 11 }}><Download size={12} /> Export GPX</button>
            <label className="btn-ghost" style={{ padding: '6px 10px', fontSize: 11, cursor: 'pointer' }}>
              <Upload size={12} /> Import GPX
              <input type="file" accept=".gpx,.xml" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) importGpx(f); e.currentTarget.value = ''; }} />
            </label>
            <button className="btn-ghost" onClick={copyCoords} style={{ padding: '6px 10px', fontSize: 11 }}><Copy size={12} /> Copy Koordinat</button>
            <button className="btn-ghost" onClick={useMyLocationAsStart} style={{ padding: '6px 10px', fontSize: 11 }}><LocateFixed size={12} /> Pakai Lokasi Saya</button>
            <button className="btn-ghost" onClick={addWaypointFromCurrent} style={{ padding: '6px 10px', fontSize: 11 }}><MapPinned size={12} /> WP dari Posisi</button>
            <button className="btn-ghost" onClick={setAsMockPointNow} style={{ padding: '6px 10px', fontSize: 11 }}><Crosshair size={12} /> Set Mock Point</button>
          </div>

          <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text)', marginBottom: 8 }}>Rute Tersimpan / Preset</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              <CustomSelect
                value=""
                onChange={(v) => { if (v) loadDemoRoute(v); }}
                placeholder="Muat rute demo..."
                options={DEMO_ROUTES.map(r => ({ value: r.name, label: r.name }))}
                style={{ flex: '1 1 220px', minWidth: 160 }}
              />
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text)', marginBottom: 8 }}>Simpan Rute Sendiri</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input className="input" value={routeName} onChange={(e) => setRouteName(e.target.value)} placeholder="Nama rute..." style={{ flex: '1 1 160px', minWidth: 140, padding: '8px 10px', fontSize: 12 }} />
              <button className="btn-ghost" onClick={saveCurrentRoute} style={{ padding: '7px 10px', fontSize: 11 }}>Simpan Rute</button>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <CustomSelect
                value={selectedSavedRoute}
                onChange={(v) => loadSavedRoute(v)}
                placeholder="Pilih rute tersimpan..."
                options={savedRoutes.map(r => ({ value: r.id, label: `${r.name} (${r.waypoints.length} WP)` }))}
                style={{ flex: '1 1 220px', minWidth: 160 }}
              />
              <button className="btn-ghost" onClick={deleteSavedRoute} disabled={!selectedSavedRoute} style={{ padding: '7px 10px', fontSize: 11, color: 'var(--bad)' }}>Hapus</button>
            </div>
            {notice && <div style={{ marginTop: 8, fontSize: 11, color: 'var(--good)' }}>{notice}</div>}
          </div>
        </div>
      )}

      {mode === 'mock' && (
        <div className="card-soft" style={{ padding: 12, marginBottom: 10, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', borderColor: nativeActive ? 'rgba(34,197,94,0.35)' : undefined }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Smartphone size={14} color="var(--accent)" /> Mock Location Android (Native)
            </div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4, lineHeight: 1.6 }}>
              {isNativeAndroid()
                ? 'Injeksi lokasi palsu ke sistem Android lewat service native. Pilih Mandala Net sebagai "Mock location app" di Developer Options.'
                : 'Mode web/desktop: simulasi visual saja. Build Android untuk injeksi lokasi sistem.'}
            </div>
            {nativeError && (
              <div style={{ marginTop: 8, fontSize: 11, color: 'var(--bad)', lineHeight: 1.6 }}>
                Status native: {nativeError}
              </div>
            )}
            {isNativeAndroid() && !nativeError && (
              <div style={{ marginTop: 8, fontSize: 10.5, color: nativeActive ? 'var(--good)' : 'var(--muted2)' }}>
                Status service: {nativeActive ? 'AKTIF (native)' : 'Siap / tidak aktif'}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {isNativeAndroid() && (
              <button className="btn-ghost" onClick={openMockLocationSettingsNative} style={{ padding: '7px 10px', fontSize: 11 }}>Developer Options</button>
            )}
            {isNativeAndroid() && (
              <button className="btn-ghost" onClick={() => { try { openAppSettings(); } catch {} }} style={{ padding: '7px 10px', fontSize: 11 }}>Pengaturan App</button>
            )}
            <button className={nativeActive ? 'btn-danger' : 'btn-primary'} onClick={toggleNativeMock} style={{ padding: '8px 12px', fontSize: 12 }}>
              {nativeActive ? 'Stop Native Mock' : 'Aktifkan Native Mock'}
            </button>
          </div>
        </div>
      )}

      {routeError && <div style={{ marginBottom: 10, fontSize: 11.5, color: 'var(--warn)' }}>{routeError}</div>}
      {gpsError && mode === 'gps' && (
        <div style={{ marginBottom: 10, padding: 10, borderRadius: 10, background: 'color-mix(in srgb, var(--bad) 12%, transparent)', border: '1px solid var(--bad)', color: 'var(--bad)', fontSize: 12 }}>
          {gpsError}
        </div>
      )}

      <div style={{ position: 'relative' }}>
        <div ref={elRef} style={{ width: '100%', height: 380, borderRadius: 14, overflow: 'hidden', border: '1px solid var(--border)', background: 'var(--surface2)' }} />
        {routing && (
          <div style={{ position: 'absolute', top: 10, right: 10, background: 'rgba(0,0,0,0.62)', color: 'white', padding: '6px 10px', borderRadius: 8, fontSize: 11, fontWeight: 700, backdropFilter: 'blur(4px)' }}>
            Menghitung rute OSRM...
          </div>
        )}
        <div style={{ position: 'absolute', left: 10, bottom: 10, background: 'rgba(0,0,0,0.55)', color: 'white', padding: '5px 8px', borderRadius: 8, fontSize: 10.5, backdropFilter: 'blur(4px)' }}>
          {running || mode !== 'mock' ? 'Mode edit waypoint dikunci saat simulasi/GPS aktif.' : 'Klik peta untuk tambah waypoint • Drag pin untuk pindah • Klik kanan pin untuk hapus'}
        </div>
      </div>

      <div className="card-soft" style={{ marginTop: 12, padding: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
          <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text)' }}>Waypoint ({waypoints.length})</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="btn-ghost" onClick={optimizeWaypointsNearest} style={{ padding: '5px 8px', fontSize: 10.5 }}>Rapikan Urutan</button>
          </div>
        </div>
        <div style={{ display: 'grid', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
          {waypoints.map((wp, idx) => (
            <div key={wp.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '7px 8px', borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--border-subtle)' }}>
              <button onClick={() => mapRef.current?.easeTo({ center: [wp.lng, wp.lat], zoom: Math.max(mapRef.current?.getZoom() ?? 15, 16) })} style={{ width: 22, height: 22, borderRadius: 999, background: idx === 0 ? '#22c55e' : idx === waypoints.length - 1 ? '#ef4444' : '#f59e0b', color: 'white', fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: 'none', cursor: 'pointer' }} title="Fokus ke waypoint">
                {idx === 0 ? 'A' : idx === waypoints.length - 1 ? 'B' : idx}
              </button>
              <div style={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => mapRef.current?.easeTo({ center: [wp.lng, wp.lat], zoom: Math.max(mapRef.current?.getZoom() ?? 15, 16) })}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{wp.label || `WP${idx + 1}`}</div>
                <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{wp.lat.toFixed(5)}, {wp.lng.toFixed(5)}</div>
              </div>
              <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                <button className="btn-ghost" onClick={() => moveWaypoint(wp.id, -1)} style={{ padding: '4px 6px', fontSize: 10 }}>↑</button>
                <button className="btn-ghost" onClick={() => moveWaypoint(wp.id, 1)} style={{ padding: '4px 6px', fontSize: 10 }}>↓</button>
                <button className="btn-ghost" onClick={() => removeWaypoint(wp.id)} style={{ padding: '4px 6px', fontSize: 10, color: 'var(--bad)' }} disabled={waypoints.length <= 2}>Hapus</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {mode === 'mock' && routePoints.length > 1 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--muted)', marginBottom: 6 }}>
            <span>Progress rute</span>
            <span>{progress.toFixed(1)}% • ETA {fmtEta(etaSeconds)}</span>
          </div>
          <div style={{ width: '100%', height: 8, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
            <div style={{ width: `${progress}%`, height: '100%', background: 'linear-gradient(90deg, var(--accent), #22c55e)', transition: 'width 0.25s linear' }} />
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12, marginTop: 14 }}>
        <Metric label="Latitude" value={<span style={{ fontSize: 15 }}>{pos.lat.toFixed(6)}</span>} sub={mode === 'gps' ? 'GPS/Geolocation' : 'Mock GPS'} />
        <Metric label="Longitude" value={<span style={{ fontSize: 15 }}>{pos.lng.toFixed(6)}</span>} sub={mode === 'gps' ? 'GPS/Geolocation' : 'Mock GPS'} />
        <Metric label="Kecepatan" value={`${speedDisplay.toFixed(1)} km/h`} sub={mode === 'gps' ? 'Dari sensor (jika ada)' : 'Simulasi'} tone="var(--accent2)" />
        <Metric label="Heading" value={`${heading.toFixed(0)}°`} sub="Arah pergerakan" tone="#a78bfa" />
        <Metric label="Akurasi" value={accuracy != null ? `±${accuracy.toFixed(0)} m` : '-'} sub="Estimasi akurasi" />
        <Metric label="Jarak Tempuh" value={fmtDist(distanceM)} sub={`Trail ${trail.length} titik`} tone="#22c55e" />
        <Metric label="Jarak Rute" value={fmtDist(totalRouteDist)} sub={`${waypoints.length} waypoint • ${routePoints.length} titik rute`} tone="var(--accent)" />
        <Metric label="Mode Rute" value={routePoints.length > 2 ? 'Road-following' : 'Garis lurus'} sub={routePoints.length > 2 ? 'OSRM / jalan nyata' : 'Tambah waypoint'} />
      </div>
    </SectionCard>
  );
}
