import {
  Point,
  Options,
  clamp,
  tau,
  clock,
  pad,
  skills,
  relics,
  rand,
  dist,
  upgrades,
  drainHits,
} from "./catalog";
import { Game } from "./combat";
import { landscape } from "./landscape";
import { region, names, poolAt } from "./world";
import { digits, palmOutline, Shape } from "./gauntlet";
import { player, creature, icons } from "./sprites";
import type { Camera } from "./camera";
import type { Landmark } from "./hand";
type C = CanvasRenderingContext2D;
const gold = "#c5a46d",
  paper = "#e8e4da",
  light = "#f5dda8",
  dark = "#111115",
  smoke = "#aaa5bb";
const arena = new Image();
arena.fetchPriority = "low";
arena.src = "./art/arena.webp";
function line(
  c: C,
  x: number,
  y: number,
  u: number,
  v: number,
  col = gold,
  width = 1,
) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.lineWidth = width;
  c.strokeStyle = col;
  c.stroke();
}
function ring(c: C, p: Point, r: number, color = gold, w = 1, n = 1) {
  c.beginPath();
  c.arc(p.x, p.y, Math.max(0, r), -Math.PI / 2, tau * n - Math.PI / 2);
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
}
function dial(
  c: C,
  p: Point,
  r: number,
  t: number,
  n = 1,
  count = 36,
  col = gold,
) {
  for (let i = 0; i < count * n; i++) {
    const a = (i * tau) / count + t,
      x = Math.cos(a),
      y = Math.sin(a),
      b = r - (i % 3 === 0 ? 8 : 3);
    line(c, p.x + x * b, p.y + y * b, p.x + x * r, p.y + y * r, col, 1.5);
  }
}
function text(
  c: C,
  x: number,
  y: number,
  s: string,
  size = 16,
  col = paper,
  align: CanvasTextAlign = "left",
) {
  c.font = size + 'px "Noto Sans SC",sans-serif';
  c.textAlign = align;
  c.fillStyle = col;
  c.fillText(s, x, y);
}
function star(c: C, x: number, y: number, r: number, col = light) {
  c.fillStyle = col;
  c.fillRect(Math.round(x - r), Math.round(y), 2 * r + 1, 1);
  c.fillRect(Math.round(x), Math.round(y - r * 1.5), 1, Math.round(3 * r) + 1);
  if (r > 2) c.fillRect(x - 1, y - 1, 3, 3);
}
export function bones(
  c: C,
  pts: Landmark[],
  at: Point,
  w: number,
  h: number,
  origin: Point = { x: 0.5, y: 0.5 },
  alpha = 0.75,
) {
  if (!pts.length) return;
  c.save();
  c.globalAlpha = alpha;
  const xy = pts.map((p) => ({
    x: at.x + (p.x - origin.x) * w,
    y: at.y + (p.y - origin.y) * h,
  }));
  const size = Math.hypot(xy[9].x - xy[0].x, xy[9].y - xy[0].y);
  for (const chain of [
    [0, 1, 2, 3, 4],
    [0, 5, 6, 7, 8],
    [5, 9, 10, 11, 12],
    [9, 13, 14, 15, 16],
    [13, 17, 18, 19, 20],
    [0, 17],
  ]) {
    for (let j = 1; j < chain.length; j++) {
      const a = xy[chain[j - 1]],
        b = xy[chain[j]],
        r = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
      const d = clamp(size * 0.048 * (1 - pts[chain[j]].z), 0.7, 6);
      for (const k of [-1, 1])
        line(
          c,
          a.x + Math.cos(r) * d * k,
          a.y + Math.sin(r) * d * k,
          b.x + Math.cos(r) * d * 0.72 * k,
          b.y + Math.sin(r) * d * 0.72 * k,
          paper,
          0.9,
        );
    }
  }
  xy.forEach((p, i) =>
    ring(c, p, clamp(size * (i % 4 === 0 ? 0.063 : 0.041), 1, 6), gold, 1.4),
  );
  if (size > 25) {
    const p = xy[0],
      q = xy[9];
    ring(c, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, size * 0.23);
    line(c, p.x, p.y, q.x, q.y, gold);
  }
  c.restore();
}
// Composite overlapping finger strokes once so the player remains visible underneath.
const layer = document.createElement("canvas");
layer.width = layer.height = 640;
const ink = layer.getContext("2d")!;
function drawHand(c: C, s: Shape, g: Game, bonesOn: boolean, ghost = false) {
  const { at, pts, unit } = s;
  const col = ghost
    ? "#bba8f7"
    : g.charge >= 0
      ? "#edb6ff"
      : g.guardActive
        ? "#95e4ff"
        : "#f3d395";
  ink.clearRect(0, 0, 640, 640);
  ink.save();
  ink.translate(320 - at.x, 320 - at.y);
  const palm = new Path2D(),
    fingers = new Path2D();
  for (const i of palmOutline) palm.lineTo(pts[i].x, pts[i].y);
  palm.closePath();
  for (const d of digits) {
    fingers.moveTo(pts[d[0]].x, pts[d[0]].y);
    for (const i of d.slice(1)) fingers.lineTo(pts[i].x, pts[i].y);
  }
  ink.lineJoin = ink.lineCap = "round";
  const shade = ink.createLinearGradient(
    at.x,
    at.y - 108 * unit,
    at.x,
    at.y + 50 * unit,
  );
  shade.addColorStop(0, "#665486");
  shade.addColorStop(1, "#1e1b35");
  for (const edge of [true, false]) {
    ink.strokeStyle = ink.fillStyle = edge ? col : shade;
    ink.lineWidth = (edge ? 17 : 13) * unit;
    ink.fill(palm);
    ink.stroke(palm);
    ink.stroke(fingers);
  }
  if (bonesOn) {
    ink.lineWidth = 1;
    ink.strokeStyle = col;
    ink.globalAlpha = 0.58;
    ink.stroke(fingers);
    for (const i of [0, 2, 5, 9, 13, 17])
      line(ink, at.x, at.y, pts[i].x, pts[i].y, col);
    pts.forEach((p, i) => {
      if (i % 4) ring(ink, p, 2.8 * unit, col, 1.2);
    });
  }
  ink.globalAlpha = 1;
  for (const d of digits) {
    const p = pts[d[3]];
    ring(ink, p, 7.6 * unit, col, 1.5);
    star(ink, p.x, p.y, 4, col);
  }
  ring(ink, at, 16 * unit, col, 1.5);
  dial(ink, at, 22 * unit, g.time, 1, 12, col);
  star(ink, at.x, at.y, 7, col);
  ink.restore();
  c.save();
  c.globalAlpha = ghost ? 0.29 : dist(at, g.p) < 100 * unit ? 0.46 : 0.83;
  c.drawImage(layer, Math.round(at.x - 320), Math.round(at.y - 320));
  c.restore();
}
const bg = document.createElement("canvas");
bg.width = 1280;
bg.height = 720;
arena.onload = () => {
  const c = bg.getContext("2d")!;
  c.drawImage(arena, 0, 0, 1280, 720);
  c.fillStyle = "#111115b0";
  c.fillRect(0, 0, 1280, 61);
  c.fillRect(0, 654, 1280, 66);
};
const mint = "#73ffcd";
function shard(c: C, x: number, y: number, xp: number, t: number) {
  const r = xp >= 10 ? 11 : xp >= 5 ? 9 : 7;
  const wave = Math.sin(t * 3.5 + x * 0.06);
  y += wave * 2;
  ring(c, { x, y }, r + 5 + wave, "#57ffc746", 3);
  c.beginPath();
  c.moveTo(x, y - r - 3);
  c.lineTo(x + r, y - 1);
  c.lineTo(x, y + r + 3);
  c.lineTo(x - r, y - 1);
  c.closePath();
  c.fillStyle = "#18b797";
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = "#071922";
  c.stroke();
  c.lineWidth = 1.6;
  c.strokeStyle = mint;
  c.stroke();
  c.fillStyle = "#a0ffce";
  c.beginPath();
  c.moveTo(x, y - r - 2);
  c.lineTo(x, y + 3);
  c.lineTo(x - r + 1, y - 1);
  c.fill();
  star(c, x, y - 3, 3, "#edfff8");
  if (xp >= 5) {
    text(c, x + 1, y - r - 7, xp + " XP", 13, dark, "center");
    text(c, x, y - r - 8, xp + " XP", 13, mint, "center");
  }
}
function interactionHint(c: C, g: Game) {
  const target = g.interaction;
  if (!target) return;
  let color = light;
  let message = "开启宝箱  ·  经验 +8 并收取全部碎片";
  let cd = 0;
  if (target.kind !== "chest") {
    const b = target.block;
    cd = Math.ceil(g.cooldown(b));
    if (b.kind === "crystal") {
      color = "#e1b5ff";
      message = cd
        ? "晶簇  ·  冷却 " + cd + " 秒"
        : "引爆晶簇  ·  对附近敌人造成 80 点伤害";
    } else {
      color = "#aeeaff";
      const ice = Math.ceil(g.iceTime(b));
      const slow = poolAt(g.p) ? "浅水减速 28%" : "冻结浅水";
      if (ice) message = "冰面 " + ice + " 秒  ·  人物加速 30%，敌人减速 65%";
      else if (cd) message = slow + "  ·  冷却 " + cd + " 秒";
      else message = slow + "  ·  冻结 8 秒，加速并减慢敌人";
    }
  }
  c.font = '16px "Noto Sans SC"';
  const width = Math.ceil(c.measureText(message).width) + (cd ? 36 : 72);
  const left = 640 - width / 2;
  const y = g.p.y - g.view.y > 555 ? 106 : 612;
  c.fillStyle = "#0e0d19f0";
  c.fillRect(left, y - 20, width, 40);
  line(c, left, y - 20, left + width, y - 20, color + "99");
  line(c, left, y + 20, left + width, y + 20, color + "99");
  if (!cd) {
    c.fillStyle = color;
    c.fillRect(left + 12, y - 12, 24, 24);
    text(c, left + 24, y + 6, "E", 16, dark, "center");
  }
  text(c, left + (cd ? 18 : 50), y + 6, message, 16, color);
}
export function draw(c: C, g: Game, camera: Camera, opt: Options) {
  const t = g.time,
    p = g.p,
    rec = camera.rec;
  c.imageSmoothingEnabled = false;
  c.save();
  if (g.shake > 0 && opt.shake)
    c.translate(Math.round(rand(7) - 3), Math.round(rand(7) - 3));
  c.fillStyle = dark;
  c.fillRect(-5, -5, 1290, 730);
  const view = g.view;
  c.translate(-view.x, -view.y);
  if (g.practice) c.drawImage(bg, 0, 0);
  else landscape(c, g, view);
  for (const z of g.areas) {
    const q = 1 - z.t / z.max;
    if (z.kind === "trail") {
      ring(c, z, z.r * (1 - q * 0.5), "#a0a0ec77");
      star(c, z.x, z.y, 4 * (1 - q));
    } else if (z.kind === "well") {
      c.save();
      c.globalAlpha = 0.66;
      c.fillStyle = dark;
      c.beginPath();
      c.arc(z.x, z.y, 35 + Math.sin(8 * t) * 5, 0, tau);
      c.fill();
      ring(c, z, 38, paper, 1.4);
      ring(c, z, z.r, "#c5a46d70");
      for (let i = 0; i < 65; i++) {
        const f = (q * 3 + i / 65) % 1,
          a = f * 4 + t * 3 + ((i % 3) * tau) / 3,
          r = (1 - f) * (z.r - 24) + 22;
        c.fillStyle = i % 4 ? smoke : light;
        c.fillRect(
          Math.round(z.x + Math.cos(a) * r),
          Math.round(z.y + Math.sin(a) * r),
          (i % 3) + 2,
          3,
        );
      }
      c.restore();
    } else if (
      z.kind === "fall" ||
      z.kind === "gravity" ||
      z.kind === "meteor"
    ) {
      const r = z.kind === "gravity" ? 86 : z.r;
      if (z.kind === "gravity") {
        ring(c, z, z.r, smoke);
        dial(c, z, z.r, t * 1.8, 1, 64, smoke);
      }
      const danger = z.kind !== "meteor";
      c.fillStyle = danger ? "#ec594830" : "#c5a46d26";
      c.beginPath();
      c.arc(z.x, z.y, r, 0, tau);
      c.fill();
      ring(c, z, r, danger ? "#ff7567" : light, 2);
      ring(c, z, r * (1 - q), danger ? "#ffb099" : paper, 2);
      dial(c, z, r, t);
      star(c, z.x, z.y, 9);
    }
  }
  for (const d of g.drops.items) {
    if (
      Math.abs(d.x - view.x - 640) < 680 &&
      Math.abs(d.y - view.y - 360) < 390
    )
      shard(c, d.x, d.y, d.xp, t);
  }
  for (const e of g.enemies.items) {
    if (
      Math.abs(e.x - view.x - 640) > 700 ||
      Math.abs(e.y - view.y - 360) > 410
    )
      continue;
    if (e.wind > 0) {
      if (e.k === 1 || (e.k === 5 && e.phase === 3 && e.attack % 2 === 0)) {
        const l = e.k === 1 ? 294 : 325;
        c.save();
        c.translate(e.x, e.y);
        c.rotate(e.dir);
        c.fillStyle = "#c5a46d35";
        c.fillRect(0, -e.r, l, e.r * 2);
        for (const k of [-1, 1]) line(c, 0, k * e.r, l, k * e.r, light);
        c.restore();
      } else if (e.k === 2) {
        for (const a of [e.dir - 0.22, e.dir, e.dir + 0.22])
          line(
            c,
            e.x,
            e.y,
            e.x + Math.cos(a) * 96,
            e.y + Math.sin(a) * 96,
            gold,
          );
      } else {
        const r = e.k === 0 ? 38 : e.k === 3 ? 69 : e.r + 16;
        ring(c, e, r, light, 1.5);
        dial(c, e, r, t, 1, 16);
      }
    }
    c.fillStyle = "#111115a8";
    c.beginPath();
    c.ellipse(e.x, e.y + e.r * 0.8, e.r, 5, 0, 0, tau);
    c.fill();
    creature(c, e, t);
    if (e.hp < e.max && e.k !== 5) {
      line(c, e.x - e.r, e.y - e.r - 10, e.x + e.r, e.y - e.r - 10, dark, 3);
      line(
        c,
        e.x - e.r,
        e.y - e.r - 10,
        e.x - e.r + (2 * e.r * e.hp) / e.max,
        e.y - e.r - 10,
        gold,
        2,
      );
    }
    if (e.chill > t) ring(c, e, e.r + 2, "#88c7ed");
  }
  if (g.core && g.boss) {
    const core = g.core;
    line(c, core.x, core.y, g.boss.x, g.boss.y, "#98dfff96", 2);
    ring(c, g.boss, 55, "#95e4ff", 3);
    ring(c, core, core.r, "#a9e9ff", 3);
    dial(c, core, 35, t * 2, 1, 16, "#95e4ff");
    star(c, core.x, core.y, 12, "#ddeeff");
    text(c, core.x, core.y + 55, "触碰核心", 15, paper, "center");
  }
  if (g.guardActive) {
    const a = g.guardPoint,
      r = g.guardRadius;
    c.fillStyle = "#69bdff1e";
    c.beginPath();
    c.arc(a.x, a.y, r, 0, tau);
    c.fill();
    ring(c, a, r, "#9cdaf7", 2);
    ring(c, a, r - 5, "#deffff", 3, g.guard / g.guardDuration);
    dial(c, a, r + 6, t * 0.7, 1, 42, "#8ccee9");
  }
  if (g.charge >= 0 && g.hand.shape) {
    const a = g.hand.shape.at;
    ring(c, a, g.pullRadius, "#d8b3ecaa", 1.4);
    ring(c, a, 68, "#efc3ff", 3, g.charge);
    dial(c, a, 79, -t * 1.8, g.charge, 42, "#e5c3ff");
    for (let j = 0; j < 42; j++) {
      const f = (j / 42 + t * 0.95) % 1,
        theta = f * 3 + t * 2 + (tau * (j % 3)) / 3;
      const r = g.pullRadius * (1 - f);
      star(
        c,
        a.x + Math.cos(theta) * r,
        a.y + Math.sin(theta) * r,
        1 + (j % 3),
        "#d8b0ff",
      );
    }
  }
  ring(c, p, 24, "#c5a46d85");
  player(c, g);
  for (const s of g.shots.items) {
    c.save();
    c.translate(Math.round(s.x), Math.round(s.y));
    c.rotate(Math.atan2(s.vy, s.vx));
    if (s.k < 0) {
      c.fillStyle = dark;
      c.fillRect(-7, -7, 14, 14);
      c.fillStyle = paper;
      c.fillRect(-5, -5, 10, 10);
      c.fillStyle = "#514765";
      c.fillRect(-3, -3, 6, 6);
      star(c, 0, 0, 2);
    } else {
      const l = s.charged ? 52 : s.k ? 39 : 22;
      c.fillStyle = "#c5a46d75";
      c.fillRect(-l - 15, -1, l, 2);
      c.fillStyle = s.charged ? "#96edff" : gold;
      c.fillRect(-l, s.charged ? -4 : -2, l, s.charged ? 8 : 4);
      c.fillStyle = light;
      c.fillRect(-l * 0.6, -1, l * 0.6 + 6, 2);
      star(c, 0, 0, s.charged ? 7 : s.k ? 4 : 3, paper);
    }
    c.restore();
  }
  for (const f of g.fx.items) {
    const q = 1 - f.life / f.max;
    c.globalAlpha = clamp((1 - q) * 1.6);
    if (f.kind === "number" || f.kind === "crit") {
      if (opt.damage) {
        const size = f.kind === "crit" ? 21 : 14;
        text(c, f.x + 1, f.y - 16, f.label, size, dark, "center");
        text(
          c,
          f.x,
          f.y - 17,
          f.label,
          size,
          size > 15 ? light : paper,
          "center",
        );
      }
    } else if (f.kind === "drop" || f.kind === "ice") {
      ring(c, f, 8 + q * f.r, f.kind === "drop" ? mint : "#aeecff", 2);
    } else if (f.kind === "collect") {
      const x = f.x + (p.x - f.x) * q,
        y = f.y + (p.y - f.y) * q;
      line(c, x, y, x + (p.x - x) * 0.18, y + (p.y - y) * 0.18, mint, 2);
      star(c, x, y, 6, mint);
    } else if (f.kind === "trace") {
      line(c, f.x, f.y, f.x + f.vx, f.y + f.vy, "#f4db9866", 3);
    } else if (f.kind === "dust") {
      c.fillStyle = f.r > 3 ? gold : smoke;
      c.fillRect(Math.round(f.x), Math.round(f.y), f.r, f.r);
    } else if (f.kind === "spark") star(c, f.x, f.y, 5);
    else if (f.kind === "bolt") {
      let x = f.x,
        y = f.y;
      for (let j = 1; j <= 12; j++) {
        const u = f.x + (f.vx * j) / 12 + (j === 12 ? 0 : rand(16) - 8),
          v = f.y + (f.vy * j) / 12 + (j === 12 ? 0 : rand(18) - 9);
        line(c, x, y, u, v, gold, 4);
        line(c, x, y, u, v, paper, 2);
        x = u;
        y = v;
      }
    } else {
      const r = f.r * (1 - (1 - q) ** 3);
      ring(c, f, r, light, 2);
      ring(c, f, r * 0.9, smoke);
      dial(c, f, r, t, 1, 32);
      if (f.kind === "burst")
        for (let j = 0; j < 12; j++) {
          const a = (j * tau) / 12;
          line(
            c,
            f.x + Math.cos(a) * r * 0.4,
            f.y + Math.sin(a) * r * 0.4,
            f.x + Math.cos(a) * r,
            f.y + Math.sin(a) * r,
            paper,
            2,
          );
        }
    }
    c.globalAlpha = 1;
  }
  c.save();
  c.beginPath();
  c.rect(view.x, view.y + 61, 1280, 593);
  c.clip();
  if (g.hand.ghost) drawHand(c, g.hand.ghost, g, opt.bones, true);
  if (g.hand.shape) drawHand(c, g.hand.shape, g, opt.bones);
  c.restore();
  c.restore();
  if (g.practice) return;
  c.fillStyle = "#101019ec";
  c.fillRect(0, 0, 1280, 61);
  c.fillRect(0, 654, 1280, 66);
  line(c, 0, 60, 1280, 60, "#73624885");
  line(c, 0, 654, 1280, 654, "#73624885");
  interactionHint(c, g);
  text(c, 446, 35, names[region(p.x, p.y)], 16, light, "center");
  text(c, 295, 35, "经验 " + g.xp + " / " + g.need, 15, mint);
  const age = t - g.lastPickup;
  if (age < 0.95) {
    const x = p.x - view.x,
      y = p.y - view.y + (p.y - view.y < 155 ? 62 : -48) - age * 23;
    c.globalAlpha = clamp((0.95 - age) * 3);
    const msg = "+" + g.pickupXP + " XP";
    c.font = 'bold 18px "Noto Sans SC"';
    c.textAlign = "center";
    c.lineWidth = 4;
    c.strokeStyle = "#081424";
    c.strokeText(msg, x, y);
    c.fillStyle = mint;
    c.fillText(msg, x, y);
    c.globalAlpha = 1;
  }
  // Point to off-screen threats even after the player has left the boss arena.
  const target = g.core ?? g.boss;
  if (target) {
    const dx = target.x - view.x - 640,
      dy = target.y - view.y - 360;
    const f = Math.max(Math.abs(dx) / 585, Math.abs(dy) / 254);
    if (f > 1) {
      const x = 640 + dx / f,
        y = 360 + dy / f;
      c.save();
      c.translate(x, y);
      c.rotate(Math.atan2(dy, dx));
      c.fillStyle = g.core ? "#9adeee" : light;
      c.beginPath();
      c.moveTo(14, 0);
      c.lineTo(-4, 8);
      c.lineTo(-1, 0);
      c.lineTo(-4, -8);
      c.fill();
      c.restore();
      text(c, x, y + 23, g.core ? "核心" : "首领", 13, paper, "center");
    }
  }
  text(c, 35, 26, "生命   " + p.hp + " / " + p.max, 15);
  text(c, 274, 26, "等级 " + pad(g.level), 14, light, "right");
  line(c, 35, 38, 274, 38, "#4b4756", 6);
  line(c, 35, 38, 35 + (239 * p.hp) / p.max, 38, gold, 6);
  line(c, 35, 48, 274, 48, "#314854", 4);
  line(c, 35, 48, 35 + 239 * clamp(g.xp / g.need), 48, mint, 4);
  text(c, 635, 34, "第 " + pad(g.wave) + " 波   /   10", 17, light, "right");
  text(c, 658, 35, clock(Math.ceil(g.remaining)), 23);
  const cannon = g.up[30] > 0,
    drain = g.up[31] > 0;
  text(
    c,
    816,
    32,
    (cannon ? "贯星炮" : drain ? "汲星" : "星弹") + " × " + g.volleySize,
    16,
    cannon ? "#96edff" : light,
    "center",
  );
  const progress = cannon
    ? ((g.starRounds % 3) + 1) / 3
    : drain
      ? g.starHits / drainHits
      : clamp(1 - g.auto / g.starInterval);
  line(c, 775, 42, 857, 42, "#4b4756", 3);
  line(c, 775, 42, 775 + 82 * progress, 42, cannon ? "#96edff" : gold, 3);
  text(c, 1163, 35, "击杀   " + g.kills, 17, paper, "right");
  if (g.streak >= 4 && t - g.lastKill < 2)
    text(c, 1163, 57, g.streak + " 连杀", 13, gold, "right");
  const boss = g.boss;
  if (boss) {
    line(c, 450, 54, 830, 54, "#4b4756", 5);
    line(c, 450, 54, 450 + (380 * boss.hp) / boss.max, 54, gold, 5);
    text(
      c,
      640,
      77,
      "观星者   /   " + ["", "Ⅰ", "Ⅱ", "Ⅲ"][boss.phase],
      15,
      light,
      "center",
    );
  }
  if (g.banner > 0) {
    c.globalAlpha = clamp(g.banner * 2);
    text(c, 640, 148, g.message, 25, light, "center");
    c.globalAlpha = 1;
  }
  for (let i = 0; i < 2; i++) {
    const x = 404 + i * 268,
      left = g.cd[i],
      defense = i === 0;
    const active = defense ? g.guardActive : g.charge >= 0;
    const hue = defense ? "#9dddf1" : "#ddb6ff";
    const branch = defense ? 24 : 26;
    const rank = g.up[defense ? 14 : 19];
    const name = g.up[branch]
      ? upgrades[branch][0]
      : g.up[branch + 1]
        ? upgrades[branch + 1][0]
        : skills[i][0];
    c.save();
    c.translate(x, 685);
    c.scale(2.4, 2.4);
    c.globalAlpha = left && !active ? 0.45 : 1;
    icons[defense ? 2 : 4](c, 0, 0);
    c.restore();
    text(c, x + 25, 680, name + "  " + rank + "/3", 16, active ? hue : paper);
    text(
      c,
      x + 225,
      680,
      active
        ? defense
          ? g.guard.toFixed(1) + " 秒"
          : Math.round(g.charge * 100) + "%"
        : left
          ? left.toFixed(1) + " 秒"
          : "就绪",
      14,
      left && !active ? smoke : hue,
      "right",
    );
    line(c, x + 25, 690, x + 225, 690, "#4b4756", 2);
    const frac = active
      ? defense
        ? g.guard / g.guardDuration
        : g.charge
      : 1 - left / (g.delays[i] || 1);
    line(c, x + 25, 690, x + 25 + 200 * frac, 690, hue, 2);
    text(
      c,
      x + 25,
      710,
      defense
        ? (g.hand.assisting ? "" : "张掌  /  ") + "1  ·  拦截敌弹"
        : (g.hand.assisting ? "" : "握拳  /  ") + "按住 2  ·  松开引爆",
      13,
      smoke,
    );
  }
  text(c, 36, 677, "遗物   " + pad(g.artifacts.length), 14, gold);
  g.artifacts.forEach((id, i) =>
    text(
      c,
      36 + (i % 2) * 147,
      696 + Math.floor(i / 2) * 18,
      relics[id].name + (id === 5 && g.bell ? " · 已用" : ""),
      13,
    ),
  );
  text(
    c,
    1246,
    684,
    g.hand.assisting
      ? g.escort
        ? "护航已锁定"
        : "自动护航"
      : camera.ready && opt.hand && g.hand.guided
        ? rec.tracking
          ? rec.stable || "正在识别"
          : "等待右手"
        : "鼠标或方向键控手",
    16,
    light,
    "right",
  );
  text(
    c,
    1246,
    706,
    g.hand.assisting
      ? g.escort
        ? "按 H 解除  /  1 开盾  2 聚怪"
        : "抬手接管  /  按 H 锁定"
      : camera.ready && opt.hand && g.hand.guided
        ? rec.tracking
          ? camera.stats
          : "追踪暂停"
        : "WASD 移动   /   ESC 暂停",
    13,
    smoke,
    "right",
  );
  if (camera.ready && opt.hand && opt.bones && g.hand.guided)
    bones(c, rec.points, { x: 1062, y: 683 }, 105, 76);
}
