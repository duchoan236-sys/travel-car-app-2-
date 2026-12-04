export interface OsrmRoute {
  distance: number;
  coordinates: [number, number][];
}

export function parseOsrmRoute(payload: unknown): OsrmRoute | null {
  if (!payload || typeof payload !== 'object' || !('routes' in payload)) return null;
  const routes = payload.routes;
  if (!Array.isArray(routes) || !routes.length) return null;
  const firstRoute = routes[0];
  if (!firstRoute || typeof firstRoute !== 'object') return null;
  if (!('distance' in firstRoute) || typeof firstRoute.distance !== 'number' || !Number.isFinite(firstRoute.distance)) {
    return null;
  }
  if (!('geometry' in firstRoute) || !firstRoute.geometry || typeof firstRoute.geometry !== 'object') return null;
  if (!('coordinates' in firstRoute.geometry) || !Array.isArray(firstRoute.geometry.coordinates)) return null;

  const coordinates: [number, number][] = [];
  for (const coordinate of firstRoute.geometry.coordinates) {
    if (
      !Array.isArray(coordinate) ||
      typeof coordinate[0] !== 'number' ||
      typeof coordinate[1] !== 'number' ||
      !Number.isFinite(coordinate[0]) ||
      !Number.isFinite(coordinate[1])
    ) {
      return null;
    }
    coordinates.push([coordinate[0], coordinate[1]]);
  }
  return coordinates.length ? { distance: firstRoute.distance, coordinates } : null;
}
