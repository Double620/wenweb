import { arena, clamp, dist, Point } from "./catalog";
import type { Game, Input } from "./combat";
import { describeHand } from "./measure.js";
export type Landmark = Point & { z: number };
export function classify(points: Landmark[], aspect: number) {
  const { open, palm, scale } = describeHand(points, aspect);
  const flat = points.map((p) => ({
    x: p.x * aspect,
    y: p.y,
    z: p.z * aspect,
  }));
  const d = (i: number, j: number) =>
    Math.hypot(
      flat[i].x - flat[j].x,
      flat[i].y - flat[j].y,
      (flat[i].z - flat[j].z) * 0.52,
    );
  const size = Math.max(0.015, scale, d(5, 17) * 0.94);
  const cos = (a: number, b: number, c: number) =>
    (d(a, b) ** 2 + d(b, c) ** 2 - d(a, c) ** 2) /
    Math.max(0.00001, 2 * d(a, b) * d(b, c));
  const [idx, mid, ring, pinky] = [8, 12, 16, 20].map(
    (t, i) => open[i] > 0.39 && cos(t - 3, t - 2, t) < -0.55,
  );
  const span =
    Math.abs(
      (flat[5].x - flat[0].x) * (flat[17].y - flat[0].y) -
        (flat[17].x - flat[0].x) * (flat[5].y - flat[0].y),
    ) /
    (size * size);
  const thumb = d(4, 5) / size > 0.55 && d(4, 17) / size > 1.05;
  let kind = "过渡";
  if (d(4, 8) < size * 0.31 && (mid || ring || pinky) && d(4, 0) > size * 0.87)
    kind = "捏合";
  else if (
    !idx &&
    !mid &&
    !ring &&
    !pinky &&
    [8, 12, 16, 20].every((t) => d(t, 0) < size * 1.38)
  )
    kind = "握拳";
  else if (idx && mid && ring && pinky && thumb && span > 0.13) kind = "张掌";
  else if (idx && mid && !ring && !pinky && d(8, 12) > 0.31 * size)
    kind = "双指";
  else if (idx && !mid && !ring && !pinky) kind = "单指";
  return { kind, palm };
}
export class Recognition {
  points: Landmark[] = [];
  last = -1e5;
  candidate = "";
  stable = "";
  since = 0;
  frames = 0;
  progress = 0;
  pos = { x: 640, y: 350 };
  vel = { x: 0, y: 0 };
  aspect = 4 / 3;
  lost() {
    this.points = [];
    this.stable = this.candidate = "";
    this.frames = this.progress = 0;
    this.vel.x = this.vel.y = 0;
    this.last = -1e5;
  }
  check(now: number) {
    if (now - this.last > 220 && this.points.length) this.lost();
  }
  feed(raw: Landmark[], time: number, confirm: number, aspect = 4 / 3) {
    this.check(time);
    this.aspect = aspect;
    if (raw.length !== 21) return;
    const dt = Math.max(0.015, (time - this.last) / 1000),
      fresh = !this.points.length;
    this.last = time;
    const f = 1 - Math.exp(-dt * 24);
    this.points = raw.map((q, i) => {
      const old = this.points[i] ?? q;
      return {
        x: old.x + (q.x - old.x) * f,
        y: old.y + (q.y - old.y) * f,
        z: old.z + (q.z - old.z) * f,
      };
    });
    const { kind, palm } = classify(this.points, aspect);
    const next = {
      x: 78 + 1124 * clamp((palm.x - 0.13) / 0.74),
      y: 91 + 532 * clamp((palm.y - 0.16) / 0.68),
    };
    if (!fresh) {
      this.vel.x = 0.48 * this.vel.x + (0.52 * (next.x - this.pos.x)) / dt;
      this.vel.y = 0.48 * this.vel.y + (0.52 * (next.y - this.pos.y)) / dt;
    }
    this.pos = next;
    if (this.candidate !== kind) {
      this.since = time;
      this.frames = 0;
      this.candidate = kind;
    }
    this.frames++;
    this.progress = clamp(
      (time - this.since) /
        (kind === "过渡" ? Math.max(confirm, 230) : confirm),
    );
    if (this.frames >= 3 && this.progress >= 1) this.stable = kind;
  }
}
export class AstralHand {
  prev = "";
  grab = 0;
  pinch = 0;
  spent = false;
  grace = 0;
  vx = 0;
  vy = 0;
  lanceUntil = 0;
  reset() {
    this.lanceUntil = 0;
    this.prev = "";
    this.grab = 0;
    this.spent = false;
    this.pinch = this.grace = this.vx = this.vy = 0;
  }
  update(g: Game, input: Input, dt: number) {
    const { gesture: s, palm: p, velocity: v } = input;
    const enter = this.prev !== s;
    const cast = (k: number, q = 0) =>
      g.cast(k, p, q, input.magic, k !== 1 || s === "单指");
    if (input.magic && s === "张掌") {
      g.guardPoint.x = p.x;
      g.guardPoint.y = p.y;
    } else g.guard = 0;
    if (!s) {
      if (g.source === "hand") {
        g.source = "";
        g.charge = -1;
      }
      this.reset();
      return;
    }
    if (input.magic && s === "单指") this.lanceUntil = g.time + 2.3;
    if (s === "单指" || (input.magic && g.time < this.lanceUntil)) cast(1);
    if (s === "双指" && enter) cast(2);
    if (s === "握拳") {
      this.grace = 0.5;
      if (enter && g.cd[3] <= 0 && g.charge < 0) {
        g.charge = 0;
        g.source = "hand";
      }
    } else if (s === "张掌" && enter) {
      if (this.grace > 0 || g.source === "hand") {
        if (g.source === "hand" && g.charge >= 0) {
          cast(4, g.charge);
          g.charge = -1;
          g.source = "";
        }
        this.grace = 0;
      } else if (this.prev !== "捏合") cast(3);
    } else if ((this.grace -= dt) <= 0 && g.source === "hand") {
      g.source = "";
      g.charge = -1;
    }
    if (s === "捏合") {
      if (enter) {
        this.pinch = 0;
        this.spent = false;
        if (input.magic) {
          const reach = 58 * (1 + 0.25 * g.up[21]);
          const e = g.nearest(p, reach, undefined, true);
          if (e) {
            this.grab = e.id;
            this.spent = true;
            e.wind = e.dash = e.thrown = 0;
            e.vx = e.vy = 0;
          } else {
            const elite = g.enemies.items.find(
              (e) => e.k === 4 && dist(e, p) < reach,
            );
            if (elite) {
              this.grab = elite.id;
              this.spent = true;
            }
          }
        }
      }
      this.pinch += dt;
      if (this.grab) {
        const e = g.enemies.items.find((e) => e.id === this.grab);
        if (e) {
          const rate =
            e.k === 4
              ? Math.min(1, (65 * dt) / Math.max(1, dist(e, p)))
              : 1 - Math.exp(-dt * 28);
          e.x += (p.x - e.x) * rate;
          e.y += (p.y - e.y) * rate;
          arena(e);
          if (e.k === 4 && this.pinch > 0.65) this.grab = 0;
        }
        const fade = Math.exp(-dt * 4);
        if (Math.hypot(v.x, v.y) > Math.hypot(this.vx, this.vy) * fade) {
          this.vx = v.x;
          this.vy = v.y;
        } else {
          this.vx *= fade;
          this.vy *= fade;
        }
      } else if (!this.spent && this.pinch >= 0.36) {
        this.spent = true;
        cast(5);
      }
    } else if (this.prev === "捏合") {
      const e = g.enemies.items.find((e) => e.id === this.grab);
      const speed = Math.hypot(this.vx, this.vy);
      if (e && e.k < 4 && speed > 365) {
        e.thrown = 0.52;
        g.attune(6, e);
        e.seen = [];
        const factor = Math.min(1000, speed * 1.3) / speed;
        e.vx = this.vx * factor;
        e.vy = this.vy * factor;
      }
      this.grab = this.vx = this.vy = 0;
    }
    this.prev = s;
  }
}
