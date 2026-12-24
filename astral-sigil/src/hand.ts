import { arena, clamp, dist, Point } from "./catalog";
import type { Game, Input } from "./combat";
import { describeHand } from "./measure.js";
export type Landmark = Point & { z: number };
type Detection = {
  landmarks: Landmark[][];
  labels: string[];
  scores: number[];
};
function valid(points: Landmark[]) {
  return (
    points.length === 21 &&
    points.every(
      (p) =>
        Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z),
    ) &&
    dist(points[0], points[9]) > 0.028
  );
}
function center(points: Landmark[]) {
  return {
    x: (points[0].x + points[5].x + points[9].x + points[17].x) / 4,
    y: (points[0].y + points[5].y + points[9].y + points[17].y) / 4,
  };
}
// Scores are handedness probabilities, not landmark confidence. An isolated
// uncertain label can keep a nearby track, but must not acquire a new one.
export function selectHand(d: Detection, rec: Recognition, reverse = false) {
  const prev = rec.points.length ? center(rec.points) : null;
  const label = reverse ? "Left" : "Right";
  let best = -Infinity,
    selected: Landmark[] | undefined;
  for (let i = 0; i < d.landmarks.length; i++) {
    const pts = d.landmarks[i];
    if (!valid(pts)) continue;
    const p = center(pts);
    if (!reverse) p.x = 1 - p.x;
    const delta = prev ? dist(prev, p) : 0;
    const side = d.labels[i] === label;
    const score = d.scores[i] ?? 0.5;
    const nearby = prev && delta < 0.11;
    if (!side && (!nearby || score > 0.7 || d.landmarks.length > 1)) continue;
    if (!nearby && (!side || score < 0.58)) continue;
    const rank = (side ? score : 1 - score) - 1.5 * delta;
    if (rank > best) {
      best = rank;
      selected = pts;
    }
  }
  if (!selected) return;
  return reverse
    ? selected
    : selected.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z }));
}
const fingers = [8, 12, 16, 20];
export function classify(points: Landmark[], aspect: number, previous = "") {
  const { open, palm, scale } = describeHand(points, aspect);
  const d = (i: number, j: number) => {
    const p = points[i],
      q = points[j];
    return Math.hypot(
      (p.x - q.x) * aspect,
      p.y - q.y,
      (p.z - q.z) * aspect * 0.52,
    );
  };
  const size = Math.max(0.015, scale, d(5, 17) * 0.94);
  const cos = (a: number, b: number, c: number) => {
    const u = d(a, b),
      v = d(b, c);
    return (u * u + v * v - d(a, c) ** 2) / Math.max(0.00001, 2 * u * v);
  };
  const ext = fingers.map((t, i) => {
    const wasUp =
      previous === "张掌" ||
      (previous === "双指" && i < 2) ||
      (previous === "单指" && i === 0);
    // Use distinct enter and exit thresholds for curled fingers.
    const extension = Math.max(
      open[i],
      clamp((d(t, 0) / Math.max(d(t - 2, 0), 0.01) - 0.89) / 0.57),
    );
    return (
      extension > (wasUp ? 0.32 : 0.42) &&
      cos(t - 3, t - 2, t) < (wasUp ? -0.4 : -0.55)
    );
  });
  const [idx, mid, ring, pinky] = ext;
  const span =
    (Math.abs(
      (points[5].x - points[0].x) * (points[17].y - points[0].y) -
        (points[17].x - points[0].x) * (points[5].y - points[0].y),
    ) *
      aspect) /
    (size * size);
  const thumb = d(4, 5) / size,
    reach = d(4, 17) / size,
    tipGap = d(4, 8) / size;
  const spread = previous === "张掌";
  let kind = "过渡";
  if (
    tipGap < (previous === "捏合" ? 0.385 : 0.285) &&
    [mid, ring, pinky].filter(Boolean).length >= 2 &&
    d(4, 0) > size * 0.84
  )
    kind = "捏合";
  else if (
    !idx &&
    !mid &&
    !ring &&
    !pinky &&
    !(thumb > 0.6 && reach > 1.12) &&
    fingers.every((t) => d(t, 0) < size * 1.38)
  )
    kind = "握拳";
  else if (
    idx &&
    mid &&
    ring &&
    pinky &&
    thumb > (spread ? 0.35 : 0.46) &&
    reach > (spread ? 0.86 : 0.97) &&
    span > 0.105
  )
    kind = "张掌";
  else if (
    idx &&
    mid &&
    !ring &&
    !pinky &&
    d(8, 12) > (previous === "双指" ? 0.245 : 0.305) * size
  )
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
  private vote: { kind: string; time: number }[] = [];
  private jump?: Point;
  private missed = false;
  private supportedAt = -1e5;
  private receivedAt = -1e5;
  private gapLimit = 110;
  get tracking() {
    return this.points.length > 0 && !this.missed;
  }
  lost() {
    this.points = [];
    this.stable = this.candidate = "";
    this.vote.length = 0;
    this.jump = undefined;
    this.missed = false;
    this.frames = this.progress = 0;
    this.vel.x = this.vel.y = 0;
    this.last = -1e5;
    this.receivedAt = -1e5;
    this.gapLimit = 110;
  }
  check(now: number) {
    if (!this.points.length) return;
    if (now - this.receivedAt > 220) this.lost();
    else if (now - this.receivedAt > this.gapLimit) {
      this.vel.x = this.vel.y = 0;
      this.missed = true;
    }
  }
  feed(
    raw: Landmark[],
    time: number,
    confirm: number,
    aspect = 4 / 3,
    receivedAt = time,
  ) {
    if (time <= this.last) return;
    this.check(receivedAt);
    if (!valid(raw)) {
      this.missed = true;
      this.vel.x = this.vel.y = 0;
      return;
    }
    const dt = Math.max(0.012, (time - this.last) / 1000);
    const palm = center(raw);
    if (this.points.length) {
      const shift = dist(palm, center(this.points));
      if (shift > Math.max(0.23, dt * 4.2)) {
        // Reject a one-frame teleport instead of interpreting it as a throw.
        if (!this.jump || dist(this.jump, palm) > 0.11) {
          this.jump = palm;
          this.missed = true;
          this.vel.x = this.vel.y = 0;
          return;
        }
        this.lost();
      }
    }
    const fresh = !this.points.length;
    // Measure silence from delivery. Inference can itself take a frame on slow devices.
    const resuming = this.missed || dt * 1000 > this.gapLimit;
    this.receivedAt = receivedAt;
    if (!fresh) this.gapLimit = Math.min(180, Math.max(110, dt * 1350));
    if (dt > 0.175) {
      this.vote.length = 0;
      this.candidate = "";
      this.progress = 0;
    }
    this.jump = undefined;
    this.missed = false;
    this.aspect = aspect;
    this.last = time;
    const size = Math.max(
      0.05,
      dist(raw[0], raw[9]),
      dist(raw[5], raw[17]) * aspect * 0.94,
    );
    // Track fine stationary jitter softly but follow decisive movements quickly.
    // Use elapsed time and palm-relative displacement so frame rate and depth
    // do not change the strength of the filter.
    this.points = raw.map((p, i) => {
      const old = this.points[i] ?? p;
      const delta = Math.hypot((p.x - old.x) * aspect, p.y - old.y) / size;
      const speed = clamp((delta - 0.028) / 0.19);
      const blend = 1 - Math.exp(-dt * (9 + 65 * speed));
      return {
        x: old.x + (p.x - old.x) * blend,
        y: old.y + (p.y - old.y) * blend,
        z: old.z + (p.z - old.z) * blend,
      };
    });
    const { kind, palm: filtered } = classify(this.points, aspect, this.stable);
    const next = {
      x: 78 + 1124 * clamp((filtered.x - 0.13) / 0.74),
      y: 91 + 532 * clamp((filtered.y - 0.16) / 0.68),
    };
    if (!fresh && !resuming) {
      const a = 1 - Math.exp(-dt * 24);
      this.vel.x += a * ((next.x - this.pos.x) / dt - this.vel.x);
      this.vel.y += a * ((next.y - this.pos.y) / dt - this.vel.y);
    } else this.vel.x = this.vel.y = 0;
    this.pos = next;
    const threshold = kind === "过渡" ? Math.max(confirm, 145) : confirm;
    this.vote.push({ kind, time });
    while (
      this.vote.length &&
      time - this.vote[0].time >
        Math.max(threshold + Math.max(65, dt * 1100), dt * 2100)
    )
      this.vote.shift();
    const n = this.vote.length;
    // Keep one noisy sample from restarting an otherwise consistent hold.
    let first = time,
      agree = 0,
      skips = 0;
    for (let j = n - 1; j >= 0; j--) {
      const v = this.vote[j];
      if (v.kind !== kind) {
        if (++skips > 1) break;
        continue;
      }
      first = v.time;
      agree++;
    }
    this.frames = agree;
    if (agree >= 2 || !this.candidate) {
      this.candidate = kind;
      this.since = first;
      this.progress =
        clamp((time - first) / threshold) * Math.min(1, agree / 3);
    }
    if (
      agree >= 3 &&
      time - first >= threshold - 0.5 &&
      this.vote[n - 2]?.kind === kind
    ) {
      this.stable = kind;
      this.progress = 1;
      this.supportedAt = time;
    } else if (
      this.stable &&
      time - this.supportedAt > Math.max(220, confirm + 85)
    ) {
      // A long, contradictory stream must not keep a previous spell active.
      this.stable = "过渡";
    }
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
    if (input.trackingGap) {
      this.vx = this.vy = 0;
      return;
    }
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
