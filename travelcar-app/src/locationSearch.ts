export interface LocationSearchResult {
  display_name: string;
  lat: string;
  lon: string;
  place_id: number;
  zoom?: number;
}

const NOMINATIM_ENDPOINT = 'https://nominatim.openstreetmap.org/search';
const nominatimCache = new Map<string, LocationSearchResult[]>();
let lastNominatimRequestAt = 0;

const ARCHIPELAGO_SEARCHES = [
  {
    name: 'Quần đảo Hoàng Sa (tâm vùng tham khảo)',
    lat: 16.3211814,
    lng: 111.9789227,
    terms: ['hoang sa', 'quan dao hoang sa', 'paracel islands', 'paracel islands vietnam'],
  },
  {
    name: 'Quần đảo Trường Sa (tâm vùng tham khảo)',
    lat: 8.7879356,
    lng: 112.2642141,
    terms: ['truong sa', 'quan dao truong sa', 'spratly islands', 'spratly islands vietnam'],
  },
];

function normalizeSearchQuery(query: string) {
  return query
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('vi')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function searchOpenStreetMapAddress(
  query: string,
  signal?: AbortSignal
): Promise<LocationSearchResult[]> {
  const searchText = query.trim();
  if (!searchText) throw new Error('Nhập địa chỉ hoặc tên địa điểm cần tìm.');

  const cacheKey = searchText.toLocaleLowerCase('vi');
  const cachedResults = nominatimCache.get(cacheKey);
  if (cachedResults) return cachedResults;

  const normalizedQuery = normalizeSearchQuery(searchText);
  const archipelago = ARCHIPELAGO_SEARCHES.find(({ terms }) => terms.includes(normalizedQuery));
  if (archipelago) {
    const result: LocationSearchResult = {
      display_name: archipelago.name,
      lat: String(archipelago.lat),
      lon: String(archipelago.lng),
      place_id: -1,
      zoom: 7,
    };
    nominatimCache.set(cacheKey, [result]);
    return [result];
  }

  const delayMs = 1000 - (Date.now() - lastNominatimRequestAt);
  if (delayMs > 0) {
    throw new Error(`Để tôn trọng giới hạn tìm kiếm miễn phí, vui lòng đợi ${Math.ceil(delayMs / 1000)} giây rồi thử lại.`);
  }

  lastNominatimRequestAt = Date.now();
  const url = new URL(NOMINATIM_ENDPOINT);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('addressdetails', '0');
  url.searchParams.set('limit', '5');
  url.searchParams.set('countrycodes', 'vn');
  url.searchParams.set('accept-language', 'vi');
  url.searchParams.set('q', searchText);

  const response = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!response.ok) throw new Error(`Tìm kiếm địa điểm thất bại (HTTP ${response.status}).`);

  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) throw new Error('Dịch vụ tìm kiếm trả về dữ liệu không hợp lệ.');
  const results = payload.filter((result): result is LocationSearchResult => {
    if (!result || typeof result !== 'object') return false;
    return (
      'display_name' in result &&
      typeof result.display_name === 'string' &&
      'lat' in result &&
      typeof result.lat === 'string' &&
      'lon' in result &&
      typeof result.lon === 'string' &&
      'place_id' in result &&
      typeof result.place_id === 'number'
    );
  });
  nominatimCache.set(cacheKey, results);
  return results;
}
