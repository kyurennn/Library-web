/** Posisi dianggap aktif bila diperbarui dalam rentang ini. */
export const ACTIVE_WINDOW_MS = 5 * 60 * 1000;

interface Point {
  latitude: number;
  longitude: number;
}

/** Jarak dua titik di permukaan bumi (meter), rumus Haversine. */
export function distanceMeters(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** Zona terdekat; undefined bila daftar zona kosong. */
export function nearestZone<T extends Point>(point: Point, zones: T[]): T | undefined {
  return zones.reduce<T | undefined>(
    (best, zone) => (!best || distanceMeters(point, zone) < distanceMeters(point, best) ? zone : best),
    undefined,
  );
}
