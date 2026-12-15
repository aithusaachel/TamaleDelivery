/* Geometry on [lng, lat] pairs. */
const R = 6371.0088;
const rad = (d) => (d * Math.PI) / 180;

export function distanceKm(a, b) {
  const dLat = rad(b[1] - a[1]), dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function bearing(a, b) {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
export function lineLengthKm(coords) {
  let d = 0; for (let i = 1; i < coords.length; i++) d += distanceKm(coords[i - 1], coords[i]); return d;
}
/* point and heading at a distance along a line */
export function along(coords, km) {
  if (coords.length < 2) return { point: coords[0], heading: 0, done: true };
  let left = km;
  for (let i = 1; i < coords.length; i++) {
    const seg = distanceKm(coords[i - 1], coords[i]);
    if (left <= seg || i === coords.length - 1) {
      const t = seg ? Math.min(1, left / seg) : 1;
      const a = coords[i - 1], b = coords[i];
      return { point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], heading: bearing(a, b), done: left >= seg && i === coords.length - 1, index: i };
    }
    left -= seg;
  }
  return { point: coords[coords.length - 1], heading: 0, done: true };
}
/* the remaining part of a line from the point nearest to p */
export function remaining(coords, p) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < coords.length; i++) { const d = distanceKm(coords[i], p); if (d < bestD) { bestD = d; best = i; } }
  return [p, ...coords.slice(best + 1)];
}
export function bbox(points) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
}
export const inBounds = (p, b) => p[0] > b[0][0] && p[0] < b[1][0] && p[1] > b[0][1] && p[1] < b[1][1];
