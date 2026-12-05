import { useEffect, useRef, useState } from 'react';
import { Map, NavigationControl, type Map as MapLibreMap, type Marker } from 'maplibre-gl';
import { LocateFixed } from 'lucide-react';
import type { LivePosition } from './firebaseTracking';
import { parseOsrmRoute } from './osrm';
import { OSM_RASTER_STYLE, createMapMarker, fitMapBounds } from './mapLibre';

export interface MapStop {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

interface OpenStreetMapLiveMapProps {
  stops: MapStop[];
  driverPosition: LivePosition;
  customerPosition?: LivePosition | null;
  showCustomerLocator?: boolean;
  showDriverMarker?: boolean;
}

function isValidLocation(lat: number, lng: number) {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

export default function OpenStreetMapLiveMap({
  stops,
  driverPosition,
  customerPosition,
  showCustomerLocator = false,
  showDriverMarker = true,
}: OpenStreetMapLiveMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef(new Map<string, Marker>());
  const componentMountedRef = useRef(true);
  const [loading, setLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');
  const [tileError, setTileError] = useState('');
  const [routeError, setRouteError] = useState('');
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [locationMessage, setLocationMessage] = useState('');
  const [currentCustomerPosition, setCurrentCustomerPosition] = useState<LivePosition | null>(null);
  const displayedCustomerPosition =
    currentCustomerPosition && (!customerPosition || currentCustomerPosition.updatedAt > customerPosition.updatedAt)
      ? currentCustomerPosition
      : customerPosition;

  useEffect(() => {
    componentMountedRef.current = true;
    return () => {
      componentMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!containerRef.current) return undefined;
    let map: MapLibreMap | null = null;
    let invalidateTimer: number | undefined;
    try {
      map = new Map({
        container: containerRef.current,
        style: OSM_RASTER_STYLE,
        center: [driverPosition.lng, driverPosition.lat],
        zoom: 10,
        attributionControl: true,
      });
      mapRef.current = map;
      map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
      map.on('error', () => {
        setTileError('Không thể tải một số ô bản đồ nền OpenStreetMap.');
      });
      setMapError('');
      setTileError('');
      setMapReady(true);
      setLoading(false);
      invalidateTimer = window.setTimeout(() => map?.resize(), 0);
    } catch (error) {
      map?.remove();
      mapRef.current = null;
      setMapError(error instanceof Error ? error.message : 'Không thể khởi tạo bản đồ.');
      setLoading(false);
    }

    return () => {
      if (invalidateTimer !== undefined) window.clearTimeout(invalidateTimer);
      map?.remove();
      mapRef.current = null;
      markersRef.current.clear();
    };
  }, []);

  const locateCustomer = () => {
    setLocationError('');
    setLocationMessage('');
    if (!navigator.geolocation) {
      setLocationError('Trình duyệt này không hỗ trợ định vị.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!componentMountedRef.current) return;
        const { latitude: lat, longitude: lng } = coords;
        if (!isValidLocation(lat, lng)) {
          setLocationError('Thiết bị trả về tọa độ GPS không hợp lệ.');
          setLocating(false);
          return;
        }
        const position: LivePosition = {
          lat,
          lng,
          accuracyMeters: coords.accuracy,
          speedKmh: coords.speed === null ? null : Math.max(0, coords.speed * 3.6),
          updatedAt: Date.now(),
        };
        setCurrentCustomerPosition(position);
        mapRef.current?.flyTo({ center: [lng, lat], zoom: 16 });
        setLocationMessage('Đã cập nhật vị trí trên bản đồ này. Bấm “Chia sẻ GPS của tôi” phía trên để người khác thấy.');
        setLocating(false);
      },
      (error) => {
        if (!componentMountedRef.current) return;
        if (error.code === error.PERMISSION_DENIED) {
          setLocationError('Bạn chưa cấp quyền vị trí. Hãy cho phép trình duyệt truy cập GPS rồi thử lại.');
        } else if (error.code === error.TIMEOUT) {
          setLocationError('Định vị quá thời gian chờ. Hãy thử lại ở nơi có tín hiệu GPS tốt hơn.');
        } else {
          setLocationError('Không đọc được vị trí hiện tại. Kiểm tra dịch vụ vị trí của thiết bị rồi thử lại.');
        }
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return undefined;
    let cancelled = false;

    if (map.getLayer('route-line')) map.removeLayer('route-line');
    if (map.getSource('route-source')) map.removeSource('route-source');
    setRouteError('');

    if (stops.length < 2) {
      setRouteError('Cần ít nhất hai điểm để hiển thị tuyến đường.');
      return undefined;
    }
    if (stops.some((stop) => !isValidLocation(stop.lat, stop.lng))) {
      setRouteError('Tọa độ của một điểm trên lộ trình không hợp lệ.');
      return undefined;
    }

    const straightCoordinates = stops.map((stop) => [stop.lng, stop.lat]);
    const setRouteLine = (coordinates: number[][], dashed = false) => {
      if (map.getLayer('route-line')) map.removeLayer('route-line');
      if (map.getSource('route-source')) map.removeSource('route-source');
      map.addSource('route-source', {
        type: 'geojson',
        data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } },
      });
      map.addLayer({
        id: 'route-line',
        type: 'line',
        source: 'route-source',
        paint: {
          'line-color': '#0284c7',
          'line-width': dashed ? 4 : 5,
          'line-opacity': 0.9,
          ...(dashed ? { 'line-dasharray': [2, 2] } : {}),
        },
      });
    };
    setRouteLine(straightCoordinates, true);
    fitMapBounds(map, stops.map((stop) => [stop.lng, stop.lat] as [number, number]));

    const coordinates = stops.map((stop) => `${stop.lng},${stop.lat}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson&steps=false`;
    const controller = new AbortController();
    const loadRoute = async () => {
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`Tuyến đường không khả dụng (HTTP ${response.status}).`);
        const route = parseOsrmRoute(await response.json());
        if (!route) throw new Error('Dịch vụ định tuyến không trả về tuyến đường hợp lệ.');
        if (cancelled) return;
        setRouteLine(route.coordinates.map(([lng, lat]) => [lng, lat]));
        fitMapBounds(map, route.coordinates.map(([lng, lat]) => [lng, lat] as [number, number]));
        setRouteError('');
      } catch (error) {
        if (!cancelled && !controller.signal.aborted) {
          setRouteError(
            `${error instanceof Error ? error.message : 'Không thể tải tuyến đường.'} Đường nét đứt là đường thẳng tham khảo.`
          );
        }
      }
    };
    void loadRoute();

    return () => {
      cancelled = true;
      controller.abort();
      if (map.getLayer('route-line')) map.removeLayer('route-line');
      if (map.getSource('route-source')) map.removeSource('route-source');
    };
  }, [mapReady, stops]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const activeKeys = new Set<string>();
    const addOrMoveMarker = (key: string, lat: number, lng: number, title: string, color: string) => {
      if (!isValidLocation(lat, lng)) return;
      activeKeys.add(key);
      let marker = markersRef.current.get(key);
      if (!marker) {
        marker = createMapMarker(map, lng, lat, title, color);
        markersRef.current.set(key, marker);
      } else {
        marker.setLngLat([lng, lat]);
        marker.getPopup()?.setText(title);
      }
    };

    stops.forEach((stop, index) => {
      addOrMoveMarker(`stop:${stop.id}`, stop.lat, stop.lng, `${index + 1}. ${stop.label}`, '#0284c7');
    });
    if (showDriverMarker) {
      addOrMoveMarker('driver', driverPosition.lat, driverPosition.lng, 'Vị trí xe', '#16a34a');
    }
    if (displayedCustomerPosition) {
      addOrMoveMarker('customer', displayedCustomerPosition.lat, displayedCustomerPosition.lng, 'Vị trí khách hàng', '#ea580c');
    }

    markersRef.current.forEach((marker, key) => {
      if (!activeKeys.has(key)) {
        marker.remove();
        markersRef.current.delete(key);
      }
    });
  }, [mapReady, stops, driverPosition, displayedCustomerPosition, showDriverMarker]);

  return (
    <div className="relative min-h-[288px]">
      <div ref={containerRef} className="absolute inset-0" aria-label="Bản đồ OpenStreetMap theo dõi lộ trình" />
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-900 text-xs font-bold text-sky-300" role="status">
          Đang tải bản đồ OpenStreetMap...
        </div>
      )}
      {mapError && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-900 p-4 text-center text-xs font-semibold text-amber-200" role="alert">
          {mapError}
        </div>
      )}
      {tileError && !mapError && !loading && (
        <div className="absolute left-2 right-2 top-2 rounded-lg bg-amber-100 px-3 py-2 text-[11px] font-semibold text-amber-900 shadow" role="status">
          {tileError}
        </div>
      )}
      {routeError && !mapError && !loading && (
        <div className={`absolute left-2 right-2 rounded-lg bg-amber-100 px-3 py-2 text-[11px] font-semibold text-amber-900 shadow ${tileError ? 'top-12' : 'top-2'}`} role="status">
          {routeError}
        </div>
      )}
      {showCustomerLocator && !mapError && !loading && (
        <>
          {(locationError || locationMessage) && (
            <div
              className="absolute bottom-14 left-2 right-2 z-[500] rounded-lg bg-white/95 px-3 py-2 text-[11px] font-semibold text-slate-800 shadow"
              role={locationError ? 'alert' : 'status'}
            >
              {locationError || locationMessage}
            </div>
          )}
          <button
            type="button"
            onClick={locateCustomer}
            disabled={locating}
            aria-label="Cập nhật vị trí hiện tại của khách"
            title="Lấy GPS hiện tại của khách"
            className="absolute bottom-3 left-3 z-[500] inline-flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-xs font-black text-sky-800 shadow-lg ring-1 ring-slate-200 hover:bg-sky-50 disabled:cursor-wait disabled:opacity-70"
          >
            <LocateFixed className="h-4 w-4" />
            {locating ? 'Đang định vị...' : 'Cập nhật vị trí'}
          </button>
        </>
      )}
    </div>
  );
}
