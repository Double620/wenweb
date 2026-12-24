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
} from "./catalog";
import { Game } from "./combat";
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
  c.drawImage(bg, 0, 0);
  for (let i = 0; i < 26; i++) {
    const y = (i * 313 + t * 4 - p.y * 0.015 + 720) % 720;
    star(
      c,
      i % 2
        ? 15 + ((i * 13) % 40) - p.x * 0.007
        : 1231 + ((i * 19) % 42) - p.x * 0.007,
      y,
      i % 4 ? 0 : 1,
      smoke,
    );
  }
  for (const z of g.areas) {
    const q = 1 - z.t / z.max;
    if (z.kind === "well") {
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
      c.fillStyle = "#c5a46d26";
      c.beginPath();
      c.arc(z.x, z.y, r, 0, tau);
      c.fill();
      ring(c, z, r, light, 2);
      ring(c, z, r * (1 - q), paper, 2);
      dial(c, z, r, t);
      star(c, z.x, z.y, 9);
    }
  }
  for (const d of g.drops.items) {
    c.fillStyle = "#775d40";
    c.fillRect(d.x - 4, d.y - 3, 8, 7);
    c.fillStyle = gold;
    c.fillRect(d.x - 2, d.y - 6, 4, 12);
    star(c, d.x, d.y, 2, paper);
  }
  for (const e of g.enemies.items) {
    if (e.wind > 0) {
      if (e.k === 1 || (e.k === 5 && e.phase === 3 && e.attack % 2 === 0)) {
        const l = e.k === 1 ? 260 : 325;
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
    if (e.id === g.hand.grab) ring(c, e, e.r + 6, light, 2);
  }
  if (g.charge >= 0) {
    ring(c, p, 52, smoke);
    ring(c, p, 57, light, 2, g.charge);
    dial(c, p, 67, t, g.charge, 48, light);
    dial(c, p, 46, -t, g.charge);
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
      const l = s.k ? 39 : 14;
      c.fillStyle = "#c5a46d75";
      c.fillRect(-l - 15, -1, l, 2);
      c.fillStyle = gold;
      c.fillRect(-l, -2, l, 4);
      c.fillStyle = light;
      c.fillRect(-l * 0.6, -1, l * 0.6 + 6, 2);
      star(c, 0, 0, s.k ? 4 : 2, paper);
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
  if (opt.hand && rec.points.length) {
    const points = rec.points;
    const center = { x: 0, y: 0 };
    for (const i of [0, 5, 9, 17]) {
      center.x += points[i].x / 4;
      center.y += points[i].y / 4;
    }
    if (opt.bones)
      bones(c, points, rec.pos, 400 * rec.aspect, 400, center, 0.45);
    if (g.guardActive) {
      ring(c, rec.pos, 90, light, 2, g.guard / 1.6);
      dial(c, rec.pos, 94, t, 1, 36);
    }
    if (rec.stable === "单指" || rec.stable === "双指") {
      const marked = g.nearest(rec.pos, 155);
      if (marked) {
        ring(c, marked, marked.r + 7, light, 1.3);
        dial(c, marked, marked.r + 12, t, 1, 8);
      }
    }
    if (g.source === "hand" && g.charge >= 0.75)
      dial(c, rec.pos, 126, t, 1, 32);
    ring(c, rec.pos, 14);
    star(c, rec.pos.x, rec.pos.y, 3);
  }
  if (g.ward > 0) {
    ring(c, p, 36, light, 2, g.ward / 1.6);
    dial(c, p, 39, -t, 1, 18);
  }
  c.restore();
  if (camera.ready && opt.hand) {
    const progress = g.sigils.length;
    text(
      c,
      919,
      680,
      g.ward > 0
        ? "护体 " + g.ward.toFixed(1) + " 秒"
        : "星印 " + progress + " / 3",
      14,
      light,
    );
    text(
      c,
      919,
      704,
      g.guardActive
        ? "反弹中"
        : progress
          ? Math.max(0, g.sigilUntil - t).toFixed(1) + " 秒"
          : "六秒集齐",
      13,
      smoke,
    );
  }
  if (g.practice) return;
  text(c, 35, 26, "生命   " + p.hp + " / " + p.max, 15);
  text(c, 274, 26, "等级 " + pad(g.level), 14, light, "right");
  line(c, 35, 38, 274, 38, "#4b4756", 6);
  line(c, 35, 38, 35 + (239 * p.hp) / p.max, 38, gold, 6);
  line(c, 35, 48, 274, 48, "#4b4756", 2);
  line(c, 35, 48, 35 + 239 * clamp(g.xp / g.need), 48, paper, 2);
  text(c, 635, 34, "第 " + pad(g.wave) + " 波   /   10", 17, light, "right");
  text(c, 658, 35, clock(Math.ceil(g.remaining)), 23);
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
  if (g.switchBuff > 0 && g.up[22])
    text(c, 302, 39, "轮转  +" + g.up[22] * 20 + "%", 14, light);
  if (g.banner > 0) {
    c.globalAlpha = clamp(g.banner * 2);
    text(c, 640, 148, g.message, 25, light, "center");
    c.globalAlpha = 1;
  }
  for (let i = 0; i < 5; i++) {
    const x = 442 + i * 99,
      left = g.cd[i];
    c.save();
    c.translate(x, 673);
    c.scale(2, 2);
    c.globalAlpha = left > 0 ? 0.28 : 1;
    icons[i](c, 0, 0);
    c.restore();
    if (left > 0.05) text(c, x, 681, left.toFixed(1), 16, paper, "center");
    line(c, x - 31, 691, x + 31, 691, "#4b4756");
    line(
      c,
      x - 31,
      691,
      x - 31 + 62 * (1 - left / (g.delays[i] || 1)),
      691,
      gold,
      1.5,
    );
    text(
      c,
      x,
      710,
      i + 1 + "  " + skills[i][0],
      13,
      left ? smoke : paper,
      "center",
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
    camera.ready
      ? rec.tracking
        ? rec.stable || "正在识别"
        : "等待右手"
      : camera.active
        ? "手势加载中"
        : "键盘模式",
    16,
    light,
    "right",
  );
  text(
    c,
    1246,
    706,
    camera.ready
      ? rec.tracking
        ? camera.stats
        : "追踪暂停"
      : camera.active
        ? camera.note
        : "WASD 移动   /   ESC 暂停",
    13,
    smoke,
    "right",
  );
  if (camera.ready && opt.bones)
    bones(c, rec.points, { x: 1062, y: 683 }, 105, 76);
}
