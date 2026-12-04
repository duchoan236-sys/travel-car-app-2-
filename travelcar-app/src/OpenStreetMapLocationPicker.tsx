import { useEffect, useRef, useState, type FormEvent } from 'react';
import L from 'leaflet';
import { LocateFixed } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import { parseSharedCoordinates } from './coordinateParser';
import { searchOpenStreetMapAddress, type LocationSearchResult } from './locationSearch';

export interface SelectedMapLocation {
  name: string;
  lat: number;
  lng: number;
}

interface OpenStreetMapLocationPickerProps {
  title: string;
  initialLocation: SelectedMapLocation;
  onCancel: () => void;
  onSelect: (location: SelectedMapLocation) => void;
}

export default function OpenStreetMapLocationPicker({
  title,
  initialLocation,
  onCancel,
  onSelect,
}: OpenStreetMapLocationPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const searchControllerRef = useRef<AbortController | null>(null);
  const componentMountedRef = useRef(true);
  const [selectedLocation, setSelectedLocation] = useState(initialLocation);
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState<LocationSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [mapError, setMapError] = useState('');
  const [tileError, setTileError] = useState('');
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');

  useEffect(() => {
    componentMountedRef.current = true;
    return () => {
      componentMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!mapContainerRef.current) return undefined;
    let map: L.Map | null = null;
    let invalidateTimer: number | undefined;
    try {
      map = L.map(mapContainerRef.current, {
        zoomControl: true,
        attributionControl: true,
        scrollWheelZoom: true,
      }).setView([initialLocation.lat, initialLocation.lng], 14);
      mapRef.current = map;
      const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
      }).addTo(map);
      tileLayer.on('tileerror', () => {
        setTileError('Bản đồ nền không tải được; bạn vẫn có thể chọn kết quả tìm kiếm.');
      });
      const marker = L.circleMarker([initialLocation.lat, initialLocation.lng], {
        radius: 9,
        color: '#ffffff',
        weight: 3,
        fillColor: '#0284c7',
        fillOpacity: 1,
      }).addTo(map);
      marker.bindTooltip(initialLocation.name);
      setMapError('');
      setTileError('');

      const handleMapClick = (event: L.LeafletMouseEvent) => {
        const { lat, lng } = event.latlng;
        const name = `Tọa độ ${lat.toFixed(6)}, ${lng.toFixed(6)}`;
        marker.setLatLng([lat, lng]);
        marker.setTooltipContent(name);
        setSelectedLocation({ name, lat, lng });
        setSearchResults([]);
        setSearchError('');
        setLocationError('');
      };
      map.on('click', handleMapClick);
      markerRef.current = marker;
      invalidateTimer = window.setTimeout(() => map?.invalidateSize(), 0);

      return () => {
        if (invalidateTimer !== undefined) window.clearTimeout(invalidateTimer);
        searchControllerRef.current?.abort();
        map?.off('click', handleMapClick);
        map?.remove();
        mapRef.current = null;
        markerRef.current = null;
      };
    } catch (error) {
      map?.remove();
      mapRef.current = null;
      setMapError(error instanceof Error ? error.message : 'Không thể khởi tạo bản đồ.');
      return undefined;
    }
  }, [initialLocation.lat, initialLocation.lng, initialLocation.name]);

  const selectLocation = (location: SelectedMapLocation, zoom = 16) => {
    markerRef.current?.setLatLng([location.lat, location.lng]);
    markerRef.current?.setTooltipContent(location.name);
    mapRef.current?.setView([location.lat, location.lng], zoom);
    setSelectedLocation(location);
    setSearchResults([]);
    setSearchError('');
    setLocationError('');
  };

  const locateCurrentPosition = () => {
    setLocationError('');
    if (!navigator.geolocation) {
      setLocationError('Trình duyệt này không hỗ trợ định vị.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!componentMountedRef.current) return;
        const { latitude: lat, longitude: lng } = coords;
        if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
          setLocationError('Thiết bị trả về tọa độ không hợp lệ.');
          setLocating(false);
          return;
        }
        selectLocation({ name: 'Vị trí hiện tại của khách', lat, lng }, 17);
        setLocating(false);
      },
      (error) => {
        if (!componentMountedRef.current) return;
        if (error.code === error.PERMISSION_DENIED) {
          setLocationError('Bạn chưa cấp quyền vị trí. Hãy cho phép trình duyệt truy cập vị trí rồi thử lại.');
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

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = searchText.trim();
    if (!query) {
      setSearchError('Nhập tên địa điểm hoặc địa chỉ cần tìm.');
      return;
    }

    const coordinates = parseSharedCoordinates(query);
    if (coordinates) {
      selectLocation(
        {
          name: `Tọa độ ${coordinates.lat.toFixed(6)}, ${coordinates.lng.toFixed(6)}`,
          ...coordinates,
        },
        17
      );
      return;
    }

    if (/(?:maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(query)) {
      setSearchResults([]);
      setSearchError('Link Google Maps rút gọn không chứa tọa độ để đọc. Hãy mở link trên Google Maps rồi sao chép tọa độ hoặc dùng link đầy đủ.');
      return;
    }

    searchControllerRef.current?.abort();
    const controller = new AbortController();
    searchControllerRef.current = controller;
    setSearching(true);
    setSearchError('');
    setSearchResults([]);

    try {
      const results = await searchOpenStreetMapAddress(query, controller.signal);
      if (controller.signal.aborted) return;
      setSearchResults(results);
      if (!results.length) setSearchError('Không tìm thấy địa điểm. Thử nhập thêm tên phường, quận hoặc tỉnh.');
    } catch (error) {
      if (!controller.signal.aborted) {
        setSearchError(error instanceof Error ? error.message : 'Không thể tìm địa điểm lúc này.');
      }
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 sm:items-center">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="osm-location-picker-title"
        className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div>
            <h2 id="osm-location-picker-title" className="text-base font-black text-slate-900">
              {title}
            </h2>
            <p className="text-[11px] text-slate-500">Tìm địa chỉ, dán tọa độ/link Google Maps, chạm bản đồ hoặc dùng GPS.</p>
          </div>
          <button type="button" onClick={onCancel} className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700">
            Đóng
          </button>
        </div>

        <div className="space-y-2 overflow-y-auto p-3">
          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="search"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Địa chỉ, 21.0285, 105.8542 hoặc link Google Maps..."
              aria-label="Tìm địa điểm trên OpenStreetMap"
              className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={searching}
              className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50"
            >
              {searching ? 'Đang tìm...' : 'Tìm'}
            </button>
          </form>

          {searchError && <p className="text-xs font-semibold text-amber-800" role="status">{searchError}</p>}
          {searchResults.length > 0 && (
            <div className="max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
              {searchResults.map((result) => (
                <button
                  type="button"
                  key={result.place_id}
                  onClick={() => {
                    const lat = Number(result.lat);
                    const lng = Number(result.lon);
                    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
                      setSearchError('Kết quả tìm kiếm có tọa độ không hợp lệ.');
                      return;
                    }
                    selectLocation({ name: result.display_name, lat, lng }, result.zoom);
                  }}
                  className="w-full px-3 py-2.5 text-left text-xs font-medium text-slate-800 hover:bg-sky-50"
                >
                  {result.display_name}
                </button>
              ))}
            </div>
          )}

          <div className="relative h-[38vh] min-h-64 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
            <div ref={mapContainerRef} className="absolute inset-0" aria-label="Bản đồ OpenStreetMap chọn điểm đón hoặc điểm trả" />
            {mapError && (
              <div className="absolute inset-0 flex items-center justify-center bg-amber-50 p-5 text-center text-sm font-semibold text-amber-900" role="alert">
                {mapError}
              </div>
            )}
            {locationError && (
              <p className="absolute bottom-14 left-2 right-2 z-[500] rounded-lg bg-white/95 px-3 py-2 text-xs font-semibold text-amber-900 shadow" role="alert">
                {locationError}
              </p>
            )}
            <button
              type="button"
              onClick={locateCurrentPosition}
              disabled={locating}
              aria-label="Cập nhật vị trí hiện tại của khách"
              title="Yêu cầu vị trí hiện tại của thiết bị"
              className="absolute bottom-3 left-3 z-[500] inline-flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-xs font-black text-sky-800 shadow-lg ring-1 ring-slate-200 hover:bg-sky-50 disabled:cursor-wait disabled:opacity-70"
            >
              <LocateFixed className="h-4 w-4" />
              {locating ? 'Đang định vị...' : 'Vị trí hiện tại'}
            </button>
          </div>
          {tileError && <p className="text-xs font-semibold text-amber-800" role="status">{tileError}</p>}
          <div className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900" aria-live="polite">
            <span className="font-bold">{selectedLocation.name}</span>
            <span className="ml-1 text-sky-700">
              ({selectedLocation.lat.toFixed(6)}, {selectedLocation.lng.toFixed(6)})
            </span>
          </div>
          <p className="text-[10px] text-slate-500">
            Bản đồ © OpenStreetMap contributors • Tìm kiếm miễn phí qua Nominatim, vui lòng tìm thủ công và tối đa 1 lần/giây.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-slate-200 p-3">
          <button type="button" onClick={onCancel} className="rounded-xl bg-slate-100 py-3 text-sm font-black text-slate-700">
            Hủy
          </button>
          <button
            type="button"
            onClick={() => onSelect(selectedLocation)}
            className="rounded-xl bg-sky-600 py-3 text-sm font-black text-white"
          >
            Chọn vị trí này
          </button>
        </div>
      </section>
    </div>
  );
}
