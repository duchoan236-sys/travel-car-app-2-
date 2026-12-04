export interface RoutePoint {
  id?: string;
  lat: number;
  lng: number;
  routeOrder?: number;
}

export interface AddonRouteBase {
  origin: RoutePoint;
  fixedStops: RoutePoint[];
  existingAddons: RoutePoint[];
  destination: RoutePoint;
}

export interface AddonInsertionPlan {
  detourKm: number;
  routeOrder: number;
}

export async function calculateAddonInsertionPlan(
  base: AddonRouteBase,
  addon: RoutePoint,
  signal?: AbortSignal
): Promise<AddonInsertionPlan> {
  const points = [base.origin, ...base.fixedStops, ...base.existingAddons, addon, base.destination];
  if (
    points.some(
      ({ lat, lng }) =>
        !Number.isFinite(lat) ||
        lat < -90 ||
        lat > 90 ||
        !Number.isFinite(lng) ||
        lng < -180 ||
        lng > 180
    )
  ) {
    throw new Error('Không thể tính tuyến vì tọa độ của một điểm không hợp lệ.');
  }
  const coordinates = points.map(({ lat, lng }) => `${lng},${lat}`).join(';');
  const response = await fetch(
    `https://router.project-osrm.org/table/v1/driving/${coordinates}?annotations=distance`,
    { signal }
  );
  if (!response.ok) throw new Error(`Không thể tính cự ly phát sinh (HTTP ${response.status}).`);

  const payload: unknown = await response.json();
  if (!payload || typeof payload !== 'object' || !('distances' in payload) || !Array.isArray(payload.distances)) {
    throw new Error('Dịch vụ định tuyến trả về ma trận khoảng cách không hợp lệ.');
  }
  const distances = payload.distances;
  if (
    distances.length !== points.length ||
    distances.some(
      (row) =>
        !Array.isArray(row) ||
        row.length !== points.length ||
        row.some((distance) => distance !== null && (typeof distance !== 'number' || !Number.isFinite(distance)))
    )
  ) {
    throw new Error('Dịch vụ định tuyến thiếu khoảng cách giữa một số điểm.');
  }

  const pickupEndIndex = base.fixedStops.length;
  const addonStartIndex = pickupEndIndex + 1;
  const addonEndIndex = addonStartIndex + base.existingAddons.length;
  const addonIndex = addonEndIndex;
  const destinationIndex = points.length - 1;
  const getDistance = (fromIndex: number, toIndex: number) => {
    const distance = distances[fromIndex][toIndex];
    if (typeof distance !== 'number') throw new Error('Không tìm được đường lái xe giữa các điểm trong hành trình.');
    return distance;
  };

  let bestOrder = 0;
  let bestDetourMeters = Number.POSITIVE_INFINITY;
  for (let routeOrder = 0; routeOrder <= base.existingAddons.length; routeOrder += 1) {
    const previousIndex =
      routeOrder === 0 ? pickupEndIndex : addonStartIndex + routeOrder - 1;
    const nextIndex =
      routeOrder === base.existingAddons.length ? destinationIndex : addonStartIndex + routeOrder;
    const detourMeters =
      getDistance(previousIndex, addonIndex) +
      getDistance(addonIndex, nextIndex) -
      getDistance(previousIndex, nextIndex);
    if (detourMeters < bestDetourMeters) {
      bestDetourMeters = detourMeters;
      bestOrder = routeOrder;
    }
  }

  return {
    detourKm: Math.round((Math.max(0, bestDetourMeters) / 1000) * 10) / 10,
    routeOrder: bestOrder,
  };
}
