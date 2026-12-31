import { Point, clamp, dist, angle, rand } from "./catalog";

// Keep the old arena's coordinates at the origin so existing saves retain their positions.
export const home = { x: 640, y: 360 };
export const bounds = { left: -4160, right: 5440, top: -3240, bottom: 3960 };
export const names = ["坠星台", "月桂森径", "碎晶峡谷", "暮钟遗迹", "静月水庭"];
export const shrines = [
  { x: -2390, y: 360 },
  { x: 3670, y: 360 },
  { x: 640, y: -1890 },
  { x: 640, y: 2610 },
];
// Along the open avenues, away from the four healing springs.
export const chests = [
  { x: home.x - 245, y: home.y + 54 },
  ...shrines.flatMap((s) =>
    [0.48, 1.33].map((f) => ({
      x: Math.round(home.x + (s.x - home.x) * f),
      y: Math.round(home.y + (s.y - home.y) * f),
    })),
  ),
];
export function region(x: number, y: number) {
  const dx = x - home.x,
    dy = y - home.y;
  if (Math.hypot(dx, dy) < 920) return 0;
  return Math.abs(dx) > Math.abs(dy) * 1.31 ? (dx < 0 ? 1 : 2) : dy < 0 ? 3 : 4;
}
export function view(p: Point) {
  return {
    x: Math.round(clamp(p.x - 640, bounds.left - 94, bounds.right - 1280 + 94)),
    y: Math.round(
      clamp(p.y - 360, bounds.top - 122, bounds.bottom - 720 + 122),
    ),
  };
}
export function random(seed: number) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export type Kind = "wall" | "pillar" | "pine" | "crystal" | "water";
export type Terrain = Point & {
  kind: Kind;
  w: number;
  h: number;
  seed: number;
};
export const terrain: Terrain[] = [];
const cells = new Map<number, Terrain[]>();
const cell = (x: number, y: number) => (x >> 8) + 128 * (y >> 8);
const empty: Terrain[] = [];
function place(kind: Kind, dx: number, dy: number, w: number, h: number) {
  const x = home.x + dx,
    y = home.y + dy;
  if (
    x - w < bounds.left + 90 ||
    x + w > bounds.right - 90 ||
    y - h < bounds.top + 90 ||
    y + h > bounds.bottom - 90
  )
    return;
  if (
    shrines.some(
      (s) => Math.abs(s.x - x) < w + 150 && Math.abs(s.y - y) < h + 145,
    )
  )
    return;
  if (
    terrain.some(
      (s) =>
        Math.abs(s.x - x) < w + s.w + 110 && Math.abs(s.y - y) < h + s.h + 110,
    )
  )
    return;
  const block = { kind, x, y, w, h, seed: terrain.length * 15331 + 269 };
  terrain.push(block);
  for (let i = (x - w - 200) >> 8; i <= (x + w + 200) >> 8; i++)
    for (let j = (y - h - 200) >> 8; j <= (y + h + 200) >> 8; j++) {
      const id = i + 128 * j;
      if (!cells.has(id)) cells.set(id, []);
      cells.get(id)!.push(block);
    }
}
for (const sign of [-1, 1]) {
  place("wall", sign * 420, -155, 91, 24);
  place("pillar", sign * 349, 216, 30, 28);
  place(sign < 0 ? "pine" : "crystal", sign * 560, 115, 46, 34);
  place("water", sign * 235, 493, 144, 85);
  place("pillar", sign * 162, -420, 32, 31);
  place("wall", sign * 854, sign * 195, 25, 108);
  // Give each spring a distinct approach while leaving a clear central avenue.
  for (const row of [-1, 1]) {
    place("pine", -3030 + sign * 255, row * 158, 48, 35);
    place("pine", -3030 + sign * 496, row * 228, 46, 34);
    place("crystal", 3030 + sign * 262, row * 155, 45, 32);
    place("crystal", 3030 + sign * 501, row * 211, 52, 38);
    place("pillar", sign * 220, -2250 + row * 158, 30, 28);
    place("wall", sign * 480, -2250 + row * 166, 104, 23);
    place("water", sign * 325, 2250 + row * 187, 130, 82);
  }
}
const next = random(17121);
for (let j = -10; j <= 10; j++)
  for (let i = -11; i <= 11; i++) {
    const dx = Math.round((i * 414 + next() * 174 - 87) / 2) * 2,
      dy = Math.round((j * 337 + next() * 130 - 65) / 2) * 2;
    if (Math.hypot(dx, dy) < 715 || next() < 0.14) continue;
    const zone = region(home.x + dx, home.y + dy);
    const choices: Kind[][] = [
      ["pillar", "wall", "pine", "crystal", "water"],
      ["pine", "pine", "pine", "wall", "water"],
      ["crystal", "crystal", "crystal", "wall", "pillar"],
      ["wall", "pillar", "wall", "pine", "pillar"],
      ["water", "water", "water", "pine", "crystal"],
    ];
    const kind = choices[zone][Math.floor(next() * 5)];
    const size = Math.floor(next() * 37),
      vertical = next() < 0.4;
    let w =
        kind === "wall"
          ? 100 + size
          : kind === "water"
            ? 120 + size
            : kind === "pillar"
              ? 29
              : 36 + size / 2,
      h =
        kind === "wall"
          ? 24
          : kind === "water"
            ? 78 + size
            : kind === "pillar"
              ? 28
              : 34;
    if (vertical && kind === "wall") [w, h] = [h, w];
    // The four main avenues lead from the observatory to the springs.
    if (Math.abs(dx) > w + 78 && Math.abs(dy) > h + 73)
      place(kind, dx, dy, w, h);
  }
export function nearby(p: Point) {
  return cells.get(cell(p.x, p.y)) ?? empty;
}
export function poolAt(p: Point) {
  return nearby(p).find(
    (b) =>
      b.kind === "water" &&
      ((p.x - b.x) / b.w) ** 2 + ((p.y - b.y) / b.h) ** 2 < 1,
  );
}
export function shallow(p: Point) {
  return !!poolAt(p);
}
export function blocked(p: Point, r = 0) {
  return (
    p.x < bounds.left + r ||
    p.x > bounds.right - r ||
    p.y < bounds.top + r ||
    p.y > bounds.bottom - r ||
    nearby(p).some(
      (b) =>
        b.kind !== "water" &&
        Math.abs(p.x - b.x) < b.w + r &&
        Math.abs(p.y - b.y) < b.h + r,
    )
  );
}
// Bodies slide along the minimum penetration axis. All impulses use this resolver too.
export function resolve(p: Point, r: number) {
  p.x = clamp(p.x, bounds.left + r, bounds.right - r);
  p.y = clamp(p.y, bounds.top + r, bounds.bottom - r);
  for (const b of nearby(p)) {
    if (b.kind === "water") continue;
    const dx = p.x - b.x,
      dy = p.y - b.y,
      ox = b.w + r - Math.abs(dx),
      oy = b.h + r - Math.abs(dy);
    if (ox <= 0 || oy <= 0) continue;
    if (ox < oy) p.x = b.x + (dx < 0 ? -1 : 1) * (b.w + r);
    else p.y = b.y + (dy < 0 ? -1 : 1) * (b.h + r);
  }
}
// Slab intersection along the line of travel, with a little clearance at corners.
function cuts(a: Point, p: Point, b: Terrain, r: number) {
  const dx = p.x - a.x || 1e-8,
    dy = p.y - a.y || 1e-8;
  const l = (b.x - b.w - r - a.x) / dx,
    h = (b.x + b.w + r - a.x) / dx;
  const t = (b.y - b.h - r - a.y) / dy,
    d = (b.y + b.h + r - a.y) / dy;
  return (
    Math.max(0, Math.min(l, h), Math.min(t, d)) <
    Math.min(1, Math.max(l, h), Math.max(t, d))
  );
}
export function route(a: Point, p: Point, r: number) {
  const direct = angle(a, p);
  for (const b of nearby(a)) {
    if (
      b.kind === "water" ||
      Math.abs(a.x - b.x) > b.w + 125 ||
      Math.abs(a.y - b.y) > b.h + 125 ||
      !cuts(a, p, b, r - 0.5)
    )
      continue;
    const x = b.w + r + 7,
      y = b.h + r + 7;
    let best = Infinity,
      dir = direct;
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const q = { x: b.x + sx * x, y: b.y + sy * y };
        if (cuts(a, q, b, r - 0.5) || dist(a, q) < 4) continue;
        // Prefer a visible exit corner. If one more turn is needed, aim at its neighbour.
        let cost = dist(a, q) + dist(q, p);
        if (cuts(q, p, b, r - 0.5)) {
          const u = { x: b.x - sx * x, y: q.y },
            v = { x: q.x, y: b.y - sy * y };
          cost =
            dist(a, q) +
            Math.min(
              cuts(u, p, b, r - 0.5) ? Infinity : 2 * x + dist(u, p),
              cuts(v, p, b, r - 0.5) ? Infinity : 2 * y + dist(v, p),
            );
        }
        if (cost < best) {
          best = cost;
          dir = angle(a, q);
        }
      }
    return dir;
  }
  return direct;
}
export function lineClear(from: Point, to: Point) {
  // Each terrain bucket includes a 200 px skirt, so consecutive samples share blockers.
  const n = Math.max(1, Math.ceil(dist(from, to) / 180));
  for (let i = 0; i < n; i++) {
    const p = {
      x: from.x + ((to.x - from.x) * i) / n,
      y: from.y + ((to.y - from.y) * i) / n,
    };
    for (const b of nearby(p))
      if (b.kind !== "water" && cuts(from, to, b, 3)) return false;
  }
  return true;
}
export function entry(p: Point, side = -1) {
  const v = view(p);
  for (let n = 0; n < 32; n++) {
    const edge = n < 8 && side >= 0 ? side : Math.floor(rand(4));
    const q = {
      x: v.x + (edge < 2 ? (edge ? 1344 : -64) : rand(1280)),
      y: v.y + (edge < 2 ? 90 + rand(540) : edge === 2 ? -24 : 744),
    };
    if (!blocked(q, 44) && dist(p, q) > 330 && dist(p, q) < 1110) return q;
  }
  // A clear fallback beyond the vertical viewport, including from a map corner.
  const q = { x: p.x, y: v.y + (p.y < home.y ? 810 : -90) };
  resolve(q, 44);
  if (q.y > v.y - 15 && q.y < v.y + 735) {
    const row = terrain.find(
      (b) =>
        b.kind !== "water" &&
        Math.abs(b.x - q.x) <= b.w + 44 &&
        Math.abs(b.y - q.y) <= b.h + 44,
    );
    if (row) q.y = row.y + (p.y < home.y ? 1 : -1) * (row.h + 44);
  }
  return q;
}
