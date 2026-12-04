import { getApp, getApps, initializeApp } from '@firebase/app';
import { getAuth, signInAnonymously } from '@firebase/auth';
import { getDatabase, onDisconnect, onValue, ref, remove, set } from '@firebase/database';
import { firebaseConfig, isFirebaseTrackingConfigured } from './trackingConfig';

export type TrackingRole = 'driver' | 'customer';

export interface LivePosition {
  lat: number;
  lng: number;
  accuracyMeters: number;
  speedKmh: number | null;
  updatedAt: number;
}

export interface TripPositions {
  driver?: LivePosition;
  customer?: LivePosition;
}

const tokenPattern = /^[a-f0-9]{64}$/;

function getConfiguredApp() {
  if (!isFirebaseTrackingConfigured()) {
    throw new Error('Thiếu cấu hình Firebase. Hãy điền các biến VITE_FIREBASE_* trong tệp .env.local.');
  }
  return getApps().length ? getApp() : initializeApp(firebaseConfig);
}

async function getTrackingDatabase() {
  const app = getConfiguredApp();
  const auth = getAuth(app);
  if (!auth.currentUser) {
    await signInAnonymously(auth);
  }
  return getDatabase(app);
}

function validateToken(token: string) {
  if (!tokenPattern.test(token)) {
    throw new Error('Mã chia sẻ vị trí không hợp lệ.');
  }
}

function parsePositions(value: unknown): TripPositions {
  if (value === null || typeof value !== 'object') return {};
  const record = value as Record<string, unknown>;
  const result: TripPositions = {};

  (['driver', 'customer'] as const).forEach((role) => {
    const position = record[role];
    if (position === undefined || position === null) return;
    if (typeof position !== 'object') {
      throw new Error(`Dữ liệu GPS ${role} không hợp lệ.`);
    }
    const candidate = position as Record<string, unknown>;
    const speedKmh = candidate.speedKmh;
    if (
      typeof candidate.lat !== 'number' ||
      typeof candidate.lng !== 'number' ||
      Math.abs(candidate.lat) > 90 ||
      Math.abs(candidate.lng) > 180 ||
      typeof candidate.accuracyMeters !== 'number' ||
      typeof candidate.updatedAt !== 'number' ||
      (speedKmh != null && typeof speedKmh !== 'number')
    ) {
      throw new Error(`Dữ liệu GPS ${role} không hợp lệ.`);
    }
    result[role] = {
      lat: candidate.lat,
      lng: candidate.lng,
      accuracyMeters: candidate.accuracyMeters,
      speedKmh: typeof speedKmh === 'number' ? speedKmh : null,
      updatedAt: candidate.updatedAt,
    };
  });
  return result;
}

export function subscribeToTripPositions(
  token: string,
  onPositions: (positions: TripPositions) => void,
  onError: (error: Error) => void
) {
  validateToken(token);
  let unsubscribe: (() => void) | undefined;
  let cancelled = false;

  getTrackingDatabase()
    .then((database) => {
      if (cancelled) return;
      unsubscribe = onValue(
        ref(database, `tripTracking/${token}`),
        (snapshot) => {
          try {
            onPositions(parsePositions(snapshot.val()));
          } catch (error) {
            onError(error instanceof Error ? error : new Error('Không đọc được dữ liệu GPS.'));
          }
        },
        (error) => onError(new Error(`Không thể đọc vị trí trực tiếp: ${error.message}`))
      );
    })
    .catch((error: unknown) => {
      if (!cancelled) {
        onError(error instanceof Error ? error : new Error('Không thể kết nối Firebase.'));
      }
    });

  return () => {
    cancelled = true;
    if (unsubscribe) unsubscribe();
  };
}

export async function publishTripPosition(token: string, role: TrackingRole, position: LivePosition) {
  validateToken(token);
  if (
    !Number.isFinite(position.lat) ||
    !Number.isFinite(position.lng) ||
    Math.abs(position.lat) > 90 ||
    Math.abs(position.lng) > 180 ||
    !Number.isFinite(position.accuracyMeters) ||
    (position.speedKmh !== null && !Number.isFinite(position.speedKmh))
  ) {
    throw new Error('Tọa độ GPS không hợp lệ.');
  }
  const database = await getTrackingDatabase();
  await set(ref(database, `tripTracking/${token}/${role}`), position);
}

export async function stopPublishingTripPosition(token: string, role: TrackingRole) {
  validateToken(token);
  const database = await getTrackingDatabase();
  await remove(ref(database, `tripTracking/${token}/${role}`));
}

export async function removeTripPositionOnDisconnect(token: string, role: TrackingRole) {
  validateToken(token);
  const database = await getTrackingDatabase();
  await onDisconnect(ref(database, `tripTracking/${token}/${role}`)).remove();
}
