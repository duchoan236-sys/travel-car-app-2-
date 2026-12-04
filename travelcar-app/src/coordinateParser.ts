export interface ParsedCoordinates {
  lat: number;
  lng: number;
}

function parseCoordinatePair(latValue: string | number, lngValue: string | number): ParsedCoordinates | null {
  const lat = Number(latValue);
  const lng = Number(lngValue);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }
  return { lat, lng };
}

function parseCoordinatePairText(value: string | null): ParsedCoordinates | null {
  const match = String(value || '').match(/([+-]?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*([+-]?\d{1,3}(?:\.\d+)?)/);
  return match ? parseCoordinatePair(match[1], match[2]) : null;
}

export function parseSharedCoordinates(raw: unknown): ParsedCoordinates | null {
  let decoded = String(raw ?? '').trim();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const next = decodeURIComponent(decoded.replace(/\+/g, ' '));
      if (next === decoded) break;
      decoded = next;
    } catch {
      break;
    }
  }

  const googleMapsPair = decoded.match(/@([+-]?\d{1,2}(?:\.\d+)?),\s*([+-]?\d{1,3}(?:\.\d+)?)/);
  if (googleMapsPair) {
    const coordinates = parseCoordinatePair(googleMapsPair[1], googleMapsPair[2]);
    if (coordinates) return coordinates;
  }

  const googleDataPair = decoded.match(/!3d([+-]?\d{1,2}(?:\.\d+)?)!4d([+-]?\d{1,3}(?:\.\d+)?)/);
  if (googleDataPair) {
    const coordinates = parseCoordinatePair(googleDataPair[1], googleDataPair[2]);
    if (coordinates) return coordinates;
  }

  const geoUriPair = decoded.match(/geo:([+-]?\d{1,2}(?:\.\d+)?),\s*([+-]?\d{1,3}(?:\.\d+)?)/i);
  if (geoUriPair) {
    const coordinates = parseCoordinatePair(geoUriPair[1], geoUriPair[2]);
    if (coordinates) return coordinates;
  }

  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(decoded) ? decoded : `https://${decoded}`);
    const params = url.searchParams;
    for (const key of ['q', 'query', 'll', 'center', 'destination', 'daddr']) {
      const coordinates = parseCoordinatePairText(params.get(key));
      if (coordinates) return coordinates;
    }
    const lat = params.get('lat') || params.get('latitude');
    const lng = params.get('lng') || params.get('lon') || params.get('longitude');
    if (lat !== null && lng !== null) {
      const coordinates = parseCoordinatePair(lat, lng);
      if (coordinates) return coordinates;
    }
  } catch {
    // The input may be plain coordinates or text rather than a URL.
  }

  return parseCoordinatePairText(decoded);
}
