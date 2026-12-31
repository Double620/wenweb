import type { Game, Input } from "./combat";
import { clamp, dist, angle, arena, Point } from "./catalog";
import type { Landmark } from "./hand";

export const palmOutline = [0, 1, 2, 5, 9, 13, 17];
export const digits = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
];
export type Shape = { at: Point; pts: Point[]; unit: number };
// A relaxed right hand for mouse and arrow control. Offsets are in arena pixels.
const rest = [
  [0, 42],
  [-28, 28],
  [-46, 16],
  [-61, 1],
  [-73, -17],
  [-32, -31],
  [-39, -59],
  [-42, -79],
  [-42, -95],
  [-9, -43],
  [-12, -76],
  [-11, -99],
  [-10, -118],
  [15, -40],
  [19, -69],
  [22, -90],
  [24, -105],
  [35, -26],
  [44, -48],
  [49, -62],
  [53, -75],
];
function project(
  at: Point,
  factor: number,
  points: Landmark[] | undefined,
  aspect: number,
  closed: boolean,
): Shape {
  let unit = factor,
    pts: Point[];
  if (points?.length === 21) {
    const origin = { x: 0, y: 0 };
    for (const i of [0, 5, 9, 17]) {
      origin.x += points[i].x / 4;
      origin.y += points[i].y / 4;
    }
    const size = Math.max(
      0.035,
      Math.hypot(
        (points[9].x - points[0].x) * aspect,
        points[9].y - points[0].y,
      ),
      aspect * dist(points[5], points[17]) * 0.88,
    );
    unit *= clamp(size / 0.21, 0.82, 1.18);
    const scale = (unit * 84) / size;
    pts = points.map((p) => ({
      x: at.x + (p.x - origin.x) * scale * aspect,
      y: at.y + (p.y - origin.y) * scale,
    }));
  } else {
    pts = rest.map(([x, y], i) => {
      if (closed && i > 0) {
        if (i <= 4) {
          x = [0, -32, -44, -26, 5][i];
          y = [0, 25, 4, -9, -13][i];
        } else {
          x = rest[i - ((i - 1) % 4)][0];
          y = [-35, -49, -30, -10][(i - 1) % 4];
        }
      }
      return { x: at.x + x * unit, y: at.y + y * unit };
    });
  }
  return { pts, at: { ...at }, unit };
}
function nearSegment(p: Point, a: Point, b: Point, r: number) {
  const x = b.x - a.x,
    y = b.y - a.y;
  const f = clamp(((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1));
  return (p.x - a.x - f * x) ** 2 + (p.y - a.y - f * y) ** 2 <= r * r;
}
// Match the filled palm polygon, finger capsules and five tips used by the renderer.
export function contact(s: Shape, e: Point & { r: number }) {
  const { pts, unit } = s;
  for (const d of digits)
    if (
      dist(e, pts[d[3]]) <= e.r + 9 * unit &&
      dist(pts[d[3]], s.at) > 43 * unit
    )
      return 2;
  for (const d of digits)
    for (let j = 1; j < 4; j++)
      if (nearSegment(e, pts[d[j - 1]], pts[d[j]], e.r + 8 * unit)) return 1;
  let inside = false;
  for (let i = 0; i < palmOutline.length; i++) {
    const a = pts[palmOutline[i]],
      b = pts[palmOutline[(i + 1) % palmOutline.length]];
    if (nearSegment(e, a, b, e.r + 8 * unit)) return 1;
    if (
      a.y > e.y !== b.y > e.y &&
      e.x < ((b.x - a.x) * (e.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside ? 1 : 0;
}
function swept(prev: Shape | undefined, next: Shape) {
  const path = [next];
  if (!prev) return path;
  let distance = 0;
  for (let i = 0; i < 21; i++)
    distance = Math.max(distance, dist(prev.pts[i], next.pts[i]));
  const n = Math.min(56, Math.ceil(distance / 24));
  for (let j = 1; j < n; j++) {
    const lerp = (p: Point, q: Point) => ({
      x: p.x + ((q.x - p.x) * j) / n,
      y: p.y + ((q.y - p.y) * j) / n,
    });
    path.push({
      at: lerp(prev.at, next.at),
      unit: next.unit,
      pts: prev.pts.map((p, i) => lerp(p, next.pts[i])),
    });
  }
  return path;
}

export class AstralHand {
  shape?: Shape;
  ghost?: Shape;
  private queue: { t: number; shape: Shape }[] = [];
  private lastGesture = "";
  private hold = 0;
  private released = false;
  private trailAt = 0;
  private arcAt = 0;
  guided = false;
  assisting = false;
  private missing = 0;
  private grip = false;
  private speed = 0;
  private lastScreen = { x: 0, y: 0 };
  toJSON() {
    return undefined;
  }
  reset() {
    this.shape = this.ghost = undefined;
    this.queue.length = 0;
    this.lastGesture = "";
    this.missing = this.hold = this.speed = 0;
    this.released = this.grip = false;
  }
  private strike(
    g: Game,
    prev: Shape | undefined,
    shape: Shape,
    ghost = false,
  ) {
    const path = swept(prev, shape);
    const speed = prev ? clamp((this.speed - 140) / 1000) : 0;
    const power =
      (1 + speed * (1.0 + 0.4 * g.up[20])) * (g.relic("sweep") ? 1.2 : 1);
    const heading = prev ? angle(prev.at, shape.at) : 0;
    if (g.core && path.some((s) => contact(s, g.core!)) && !ghost)
      g.breakCore();
    for (const e of g.enemies.items) {
      if (
        e.hp <= 0 ||
        (ghost ? e.nextGhost : e.nextTouch) > g.time ||
        (e.k === 1 && e.dash > 0)
      )
        continue;
      let type = 0;
      for (const s of path) {
        if (dist(e, s.at) > 205 * s.unit + e.r) continue;
        type = Math.max(type, contact(s, e));
        if (type === 2) break;
      }
      if (!type) continue;
      if (ghost) e.nextGhost = g.time + 0.24;
      else e.nextTouch = g.time + 0.24;
      const hit = type === 2 ? 11 * (1 + 0.4 * g.up[22]) : 7;
      g.hit(
        e,
        hit * power * (ghost ? 0.4 : 1),
        ghost ? 6 : type,
        speed * 245 * g.relic("sweep", 1),
        heading,
      );
      if (g.up[13] && e.k !== 4 && e.k !== 5) e.chill = g.time + 1;
      if (!ghost && g.up[12] && g.time >= this.arcAt) {
        this.arcAt = g.time + 0.55;
        let from = e;
        const seen = [e.id];
        for (let j = 0; j < g.up[12]; j++) {
          const dest = g.nearest(from, 220, seen);
          if (!dest) break;
          g.effect("bolt", from, 0.18, 0, dest.x - from.x, dest.y - from.y);
          g.hit(dest, 25, 5);
          seen.push(dest.id);
          from = dest;
        }
      }
    }
  }
  update(g: Game, input: Input, dt: number) {
    // Wait beyond the recognizer's short dropout window. Keep a keyboard
    // charge under player control if the camera reacquires a hand mid-cast.
    const absent = input.magic && !input.points?.length && !g.practice;
    this.missing = absent ? this.missing + dt : 0;
    const assist =
      g.escort ||
      (absent && (this.assisting || this.missing >= 0.55)) ||
      (this.assisting && g.charge >= 0 && g.source === "key");
    const guided = input.magic && !assist;
    if (guided !== this.guided || assist !== this.assisting) {
      this.reset();
      this.guided = guided;
      this.assisting = assist;
      g.charge = -1;
    }
    if (guided && (!input.points?.length || input.trackingGap)) {
      this.shape = this.ghost = undefined;
      this.queue.length = 0;
      if (!input.trackingGap) {
        this.grip = this.released = false;
        this.hold = this.speed = 0;
        this.lastGesture = "";
        g.charge = -1;
      }
      return;
    }
    const view = g.view;
    const screen = { ...(guided ? input.palm : input.aim) };
    if (assist) {
      const shielding = g.guardActive || input.pressed.has(1);
      const target = shielding
        ? g.p
        : (g.nearest(g.p, 190) ?? { x: g.p.x + 76, y: g.p.y + 28 });
      // Limit travel speed and follow the player even at the world boundary.
      const from = this.shape?.at ?? g.p;
      const f = Math.min(1, (dt * 490) / (dist(from, target) || 1));
      screen.x = from.x + (target.x - from.x) * f - view.x;
      screen.y = from.y + (target.y - from.y) * f - view.y;
    }
    arena(screen);
    const at = { x: screen.x + view.x, y: screen.y + view.y };
    const s = guided ? input.gesture : "";
    if (s !== this.lastGesture) {
      this.lastGesture = s;
      this.hold = 0;
    }
    this.hold += dt;
    if (
      s !== "张掌" &&
      s !== "握拳" &&
      this.hold > 0.12 &&
      g.time - g.lastCast > 0.5
    )
      this.released = false;
    const fist = s === "握拳",
      key = input.held.has(2) || input.pressed.has(2);
    const prev = this.shape;
    this.shape = project(
      at,
      1 + 0.15 * g.up[21],
      guided ? input.points : undefined,
      input.aspect || 4 / 3,
      key || g.charge >= 0,
    );
    this.speed = prev
      ? Math.min(
          1150,
          guided
            ? Math.hypot(input.velocity.x, input.velocity.y)
            : dist(screen, this.lastScreen) / dt,
        )
      : 0;
    this.lastScreen = screen;
    if (!guided && prev && this.speed > 40)
      g.effect("trace", prev.at, 0.15, 0, at.x - prev.at.x, at.y - prev.at.y);
    this.strike(g, prev, this.shape);
    if (g.up[18]) {
      this.queue.push({ t: g.time, shape: this.shape });
      while (this.queue.length && this.queue[0].t <= g.time - 0.4) {
        const next = this.queue.shift()!.shape;
        this.strike(g, this.ghost, next, true);
        this.ghost = next;
      }
    }
    if (g.up[11] && this.speed > 250 && g.time >= this.trailAt) {
      this.trailAt = g.time + 0.09;
      g.zone("trail", at, 0.9, 43, 9, 5);
    }
    g.guardPoint = { ...at };
    const grip = fist || key;
    if (grip && !this.grip && g.charge < 0 && g.cd[1] <= 0) {
      g.charge = 0;
      g.source = key ? "key" : "hand";
      g.pullAt = g.time;
    }
    this.grip = grip;
    if (g.charge >= 0) {
      g.charge = clamp(g.charge + dt / g.maxCharge);
      g.pull(at, g.pullRadius, dt);
      if (g.charge >= 1 || (g.source === "key" ? !input.held.has(2) : !fist)) {
        g.cast(2, at, g.charge);
        g.charge = -1;
        this.released = true;
      }
    } else if (
      input.pressed.has(1) ||
      (s === "张掌" && this.hold >= 0.16 && !this.released)
    ) {
      this.released = true;
      g.cast(1, at);
    }
  }
}
