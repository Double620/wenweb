import { Point, dist, tau } from "./catalog";
import {
  Terrain,
  terrain,
  home,
  region,
  random,
  bounds,
  shrines,
  chests,
} from "./world";
import type { Game } from "./combat";

type C = CanvasRenderingContext2D;
const stone = [
  "#191823",
  "#292735",
  "#413c4d",
  "#5a5260",
  "#79707a",
  "#ada091",
];
const brass = ["#503d36", "#836345", "#b4905b", "#e2c78c", "#ffefc1"];
function canvas(w: number, h: number) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  return el.getContext("2d")!;
}
function box(c: C, x: number, y: number, w: number, h: number, col: string) {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h));
}
function oval(c: C, x: number, y: number, w: number, h: number, col: string) {
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, tau);
  c.fill();
}
function path(
  c: C,
  points: number[],
  color: string,
  width = 1,
  filled = false,
) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  if (filled) {
    c.fillStyle = color;
    c.fill();
  } else {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
}
function circle(c: C, x: number, y: number, r: number, col: string, width = 1) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.strokeStyle = col;
  c.lineWidth = width;
  c.stroke();
}
function spark(c: C, x: number, y: number, r: number, color: string) {
  path(
    c,
    [
      x,
      y - r * 1.5,
      x + r * 0.22,
      y - r * 0.22,
      x + r,
      y,
      x + r * 0.22,
      y + r * 0.22,
      x,
      y + r * 1.5,
      x - r * 0.22,
      y + r * 0.22,
      x - r,
      y,
      x - r * 0.22,
      y - r * 0.22,
    ],
    color,
    1,
    true,
  );
}
function dial(c: C, x: number, y: number, r: number) {
  const col = "#98805a91";
  for (const d of [1, 0.97, 0.87, 0.59, 0.34, 0.17])
    circle(c, x, y, r * d, col, d === 0.97 ? 1.5 : 0.75);
  for (let i = 0; i < 120; i++) {
    const a = (i * tau) / 120,
      dx = Math.cos(a),
      dy = Math.sin(a);
    const u = r * (i % 10 === 0 ? 0.59 : i % 5 === 0 ? 0.88 : 0.935);
    path(
      c,
      [x + dx * u, y + dy * u, x + dx * r * 0.97, y + dy * r * 0.97],
      col,
      i % 10 === 0 ? 1.3 : 0.7,
    );
    if (i % 10 === 0) {
      const xx = x + dx * r * 0.73,
        yy = y + dy * r * 0.73;
      circle(c, xx, yy, r * 0.072, col);
      spark(c, xx, yy, r * 0.05, "#c89f6688");
    }
    if (i % 15 === 0) {
      const polar = (da: number, k: number) => [
        x + Math.cos(a + da) * r * k,
        y + Math.sin(a + da) * r * k,
      ];
      path(
        c,
        [
          ...polar(-0.42, 0.22),
          ...polar(0, 0.86),
          ...polar(0.42, 0.22),
          ...polar(-0.42, 0.22),
        ],
        col,
      );
    }
  }
  spark(c, x, y, r * 0.2, col);
}
// Static terrain is built in small pixel-art chunks. Only a moving window stays resident.
const tiles = new Map<number, HTMLCanvasElement>();
const floors = [
  ["#282632", "#302d38", "#34313c", "#393541"],
  ["#1d292c", "#242f31", "#293437", "#2a3939"],
  ["#25243a", "#2c2b42", "#343048", "#37334e"],
  ["#2d2730", "#342d34", "#393039", "#3b3238"],
  ["#1e2535", "#242d3c", "#293242", "#303949"],
];
function floor(i: number, j: number) {
  const key = i + j * 256;
  const known = tiles.get(key);
  if (known) {
    tiles.delete(key);
    tiles.set(key, known);
    return known;
  }
  const c = canvas(256, 256),
    x = i * 256,
    y = j * 256;
  c.translate(-x, -y);
  const rng = random(key * 35171 + 383);
  box(c, x, y, 256, 256, "#201e29");
  for (let row = y; row < y + 256; row += 16) {
    const roll = random(row * 72371 + 157);
    for (let col = -2304 + Math.floor(roll() * 16); col < x + 256;) {
      const w = 18 + Math.floor(roll() * 19);
      if (col + w >= x) {
        const worldX = col * 2,
          worldY = row * 2;
        const d = Math.min(Math.abs(worldX - 640), Math.abs(worldY - 360));
        const road = d < 67 && dist({ x: worldX, y: worldY }, home) > 315;
        const zone = region(
          worldX + Math.sin(worldY * 0.013) * 80,
          worldY + Math.cos(worldX * 0.02) * 65,
        );
        const pal = floors[road ? 0 : zone];
        const f = roll(),
          tone = f < 0.16 ? 0 : f < 0.65 ? 1 : f < 0.93 ? 2 : 3;
        box(c, col, row, w, 16, "#181723");
        box(c, col + 1, row + 1, w - 1, 15, pal[tone]);
        box(c, col + 1, row + 1, w - 2, 1, "#c4bcd21c");
        box(c, col + 1, row + 2, 1, 12, "#cec1cc0e");
        box(c, col + w - 2, row + 4, 2, 11, "#1010173a");
        box(c, col + 3, row + 14, w - 4, 2, "#1010183b");
        if (f < 0.13)
          path(
            c,
            [
              col + 5,
              row,
              col + 10,
              row + 4,
              col + 8,
              row + 8,
              col + 15,
              row + 14,
            ],
            "#14121b99",
          );
        if (f > 0.92) box(c, col, row, 4, 3, "#201e29");
      } else roll();
      col += w;
    }
  }
  for (let n = 0; n < 2300; n++)
    box(
      c,
      x + rng() * 256,
      y + rng() * 256,
      1 + rng() * 2,
      1,
      rng() < 0.65 ? "#100f1c27" : "#a7a0bc12",
    );
  // Clumps of weathered moss, leaf litter and loose stones.
  for (let n = 0; n < 105; n++) {
    const u = x + rng() * 256,
      v = y + rng() * 256,
      z = region(u * 2, v * 2);
    if (
      Math.abs(u - 320) < 35 ||
      Math.abs(v - 180) < 35 ||
      dist({ x: u, y: v }, { x: 320, y: 180 }) < 126
    )
      continue;
    const leaf =
      z === 1
        ? "#64858088"
        : z === 3
          ? "#9c755d93"
          : z === 4
            ? "#57779599"
            : "#82789977";
    for (let k = 0; k < (z === 1 ? 18 : 9); k++) {
      const a = u + rng() * 20,
        b = v + rng() * 10;
      box(c, a, b, 2 + rng() * 3, 2, "#14192183");
      box(c, a, b - 1, 1 + rng() * 2, 1, rng() < 0.7 ? leaf : "#aba6bd38");
    }
    if (n % 5 === 0)
      for (let k = 0; k < 6; k++)
        box(c, u + rng() * 7, v - rng() * 3, 1, 2 + rng() * 4, leaf);
  }
  // Paired inlaid guides along the four main roads.
  for (const s of [-1, 1]) {
    const col = "#9d805457";
    for (const offset of [32, 35]) {
      box(c, 320 + s * offset, y, 1, 256, col);
      box(c, x, 180 + s * offset, 256, 1, col);
    }
    for (let n = 0; n < 4; n++) {
      spark(c, 320 + s * 33.5, y + n * 64 + 20, 3, "#cca460af");
      spark(c, x + n * 64 + 20, 180 + s * 33.5, 3, "#cca460af");
    }
  }
  if (x < 495 && x + 256 > 145 && y < 355 && y + 256 > 5) {
    oval(c, 320, 180, 152, 152, "#28242ee0");
    dial(c, 320, 180, 149);
    for (let n = 0; n < 13; n++) {
      const a = n * 2.38,
        tx = Math.cos(a),
        ty = Math.sin(a);
      path(
        c,
        [
          320 + tx * 161,
          180 + ty * 161,
          320 + tx * 132 + 6,
          180 + ty * 132,
          320 + tx * 120,
          180 + ty * 116,
          320 + tx * 105,
          180 + ty * 105,
        ],
        "#17162099",
        1,
      );
    }
  }
  tiles.set(key, c.canvas);
  if (tiles.size > 40) tiles.delete(tiles.keys().next().value!);
  return c.canvas;
}
function pillar(c: C, x: number, y: number, h: number, broken: boolean) {
  const band = (v: number, w: number, col: string) => {
    box(c, x - w, v, 2 * w, 3, stone[0]);
    box(c, x - w + 1, v, 2 * w - 2, 2, col);
    box(c, x - w + 1, v, 2 * w - 3, 1, "#efded14e");
    box(c, x + w * 0.35, v, w * 0.65, 2, "#17152166");
  };
  box(c, x - 14, y - 5, 28, 12, stone[0]);
  band(y + 3, 14, stone[2]);
  band(y, 15, stone[3]);
  band(y - 3, 13, stone[2]);
  band(y - 6, 11, brass[1]);
  box(c, x - 9, y - h, 18, h - 6, stone[0]);
  for (let i = -8; i <= 7; i++)
    box(
      c,
      x + i,
      y - h,
      1,
      h - 6,
      stone[[3, 4, 2, 2, 3, 4, 3, 2, 3, 3, 2, 2, 3, 1, 2, 1][i + 8]],
    );
  band(y - 10, 10, stone[3]);
  band(y - h, 10, brass[1]);
  if (broken) {
    for (let k = 0; k < 6; k++)
      box(c, x - 9 + k * 3, y - h - ((k * 3) % 5), 3, 4, stone[(k % 3) + 2]);
  } else {
    band(y - h - 3, 12, stone[3]);
    band(y - h - 6, 13, stone[2]);
    band(y - h - 9, 14, stone[4]);
    box(c, x - 9, y - h - 11, 18, 3, stone[1]);
    band(y - h - 13, 10, brass[1]);
    spark(c, x, y - h + 7, 3, brass[3]);
  }
}
function pine(c: C, x: number, y: number, h: number, rng: () => number) {
  box(c, x - 4, y - h * 0.6, 9, h * 0.65, "#17181f");
  box(c, x - 2, y - h * 0.6, 2, h * 0.64, "#5b4a4a");
  for (let row = 0; row < 5; row++) {
    const base = y - 5 - row * h * 0.155,
      w = h * (0.36 - 0.045 * row);
    for (let k = 0; k < 2 * w; k++) {
      const dx = k - w,
        v = Math.abs(dx) / w;
      const b = base + v * 4 - rng() * 5,
        top = base - (1 - v) * h * 0.37 - rng() * 3;
      box(c, x + dx, top, 1, b - top + 2, "#0f171f");
      box(c, x + dx, top, 1, (b - top) * 0.8, "#203335");
      box(c, x + dx, top, 1, (b - top) * 0.38, dx < 0 ? "#36504d" : "#2b4043");
      if (rng() < 0.54)
        box(c, x + dx, top, 1, 2, dx < 0 ? "#63817a" : "#445f60");
      if (rng() < 0.25) box(c, x + dx, top + 5, 1, 2, "#718577");
    }
  }
}
function crystal(c: C, x: number, y: number, h: number, s: number) {
  const w = h * 0.21,
    u = x + s * h,
    v = y - h;
  path(
    c,
    [
      x - w,
      y - 3,
      u - w * 0.72,
      v + 9,
      u,
      v,
      u + w,
      v + 10,
      x + w,
      y - 2,
      x,
      y + 3,
    ],
    "#211e35",
    1,
    true,
  );
  path(
    c,
    [
      x - w + 1,
      y - 3,
      u - w * 0.72 + 1,
      v + 9,
      u,
      v + 1,
      u + w - 1,
      v + 10,
      x + w - 1,
      y - 3,
      x,
      y + 2,
    ],
    "#565087",
    1,
    true,
  );
  path(
    c,
    [u, v + 1, u + w - 1, v + 10, u + 1, v + 14, u - w * 0.72 + 1, v + 9],
    "#aaa1da",
    1,
    true,
  );
  path(
    c,
    [u + 1, v + 14, x, y + 2, x - w + 1, y - 3, u - w * 0.72 + 1, v + 9],
    "#7971a9",
    1,
    true,
  );
  path(c, [u, v + 1, u - w * 0.72 + 1, v + 9, x - w + 1, y - 3], "#d0c8f9");
}
const scenery = new Map<number, HTMLCanvasElement>();
function build(b: Terrain) {
  const cache = scenery.get(b.seed);
  if (cache) return cache;
  const rng = random(b.seed),
    w = Math.round(b.w / 2),
    h = Math.round(b.h / 2);
  const c = canvas(w * 2 + 92, h * 2 + 160);
  c.translate(w + 46, h + 120);
  oval(c, 4, 2, w * 1.14, h * 1.18, "#0908135a");
  if (b.kind === "water") {
    for (let n = 0; n < 500; n++) {
      const a = tau * rng(),
        u = Math.cos(a) * w,
        v = Math.sin(a) * h;
      box(c, u, v, 4 + rng() * 5, 4, stone[0]);
      box(c, u, v - 1, 4 + rng() * 4, 3, stone[2 + Math.floor(rng() * 2)]);
    }
    oval(c, 0, 0, w + 1, h + 1, "#698293");
    oval(c, 0, 0, w, h, "#304963");
    oval(c, 0, 1, w - 3, h - 3, "#253951");
    oval(c, 0, 0, w * 0.86, h * 0.8, "#1d2c47");
    for (let k = 0; k < 270; k++) {
      const a = tau * rng(),
        f = 0.98 * Math.sqrt(rng()),
        u = w * Math.cos(a) * f,
        v = h * Math.sin(a) * f;
      box(c, u, v, 1 + rng() * 6, 1, k % 4 ? "#788eb434" : "#141c3470");
      if (k % 33 === 0) spark(c, u, v, 2, "#b8c8ddbb");
    }
  } else {
    for (let k = 0; k < 85; k++) {
      const a = tau * rng(),
        u = Math.cos(a) * (w + 18 * rng()),
        v = Math.sin(a) * (h + 10 * rng());
      box(c, u, v, 2 + rng() * 4, 3, stone[0]);
      box(c, u, v - 1, 1 + rng() * 4, 2, stone[1 + Math.floor(rng() * 3)]);
    }
    if (b.kind === "pine") {
      if (rng() < 0.5) c.scale(-1, 1);
      pine(c, 9, -7, 42 + rng() * 22, rng);
      pine(c, -8, 6, 59 + rng() * 24, rng);
      pine(c, 15, 11, 29 + rng() * 15, rng);
    } else if (b.kind === "crystal") {
      if (rng() < 0.5) c.scale(-1, 1);
      crystal(c, 6, -5, 26 + rng() * 20, 0.42);
      crystal(c, -7, 4, 20 + rng() * 20, -0.55);
      crystal(c, -2, 6, 38 + rng() * 22, rng() * 0.34 - 0.17);
      crystal(c, 10, 10, 26, 0.4);
      crystal(c, -10, 12, 16, 0.13);
    } else if (b.kind === "pillar") {
      pillar(c, 0, 3, 50, false);
    } else {
      const vertical = h > w;
      for (let row = -h; row < h; row += 9) {
        const ht = vertical ? 17 : Math.floor(11 + rng() * 6);
        for (let x = -w; x < w;) {
          const span = Math.min(w - x, 11 + Math.floor(rng() * 10));
          const rem = Math.max(1, Math.min(9, h - row));
          for (let n = 0; n < ht; n += 5) {
            box(c, x, row - n, span, rem + 2, stone[0]);
            box(
              c,
              x + 1,
              row - n,
              span - 1,
              rem,
              stone[1 + Math.floor(rng() * 2)],
            );
          }
          box(c, x, row - ht, span, rem, stone[0]);
          box(c, x + 1, row - ht + 1, span - 1, rem - 1, stone[3]);
          box(c, x + 1, row - ht + 1, span - 1, 1, stone[4]);
          box(c, x + 2, row - ht + 2, span / 2, 1, "#dfc9ba3a");
          x += span;
        }
      }
      for (const s of [-1, 1])
        pillar(
          c,
          vertical ? 0 : s * (w - 10),
          vertical ? s * (h - 9) : 5,
          s < 0 ? 39 : 25,
          true,
        );
    }
  }
  if (scenery.size >= 72) scenery.delete(scenery.keys().next().value!);
  scenery.set(b.seed, c.canvas);
  return c.canvas;
}
function glow(c: C, p: Point, r: number, color: string) {
  const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "transparent");
  c.fillStyle = g;
  c.fillRect(p.x - r, p.y - r, 2 * r, 2 * r);
}
function chest(c: C, s: Point, opened: boolean, t: number) {
  c.save();
  c.translate(s.x, s.y);
  const trim = opened ? brass[1] : brass[3];
  oval(c, 0, 7, 37, 10, "#0c0d17af");
  if (!opened) {
    glow(c, { x: 0, y: -10 }, 64, "#edaa5388");
    spark(c, 0, -47 + 4 * Math.sin(t * 3), 8, brass[4]);
  }
  c.scale(2, 2);
  box(c, -13, -11, 26, 15, stone[0]);
  box(c, -12, -9, 24, 12, brass[0]);
  box(c, -11, -7, 22, 9, "#733c32");
  box(c, -12, -6, 24, 2, trim);
  box(c, -12, 1, 24, 1, brass[1]);
  for (const x of [-10, 8]) box(c, x, -10, 2, 13, trim);
  const lid = opened ? -19 : -13;
  box(c, -11, lid, 22, 2, trim);
  box(c, -13, lid + 2, 26, 5, brass[1]);
  box(c, -10, lid + 2, 20, 4, opened ? stone[1] : "#a45c38");
  for (const x of [-10, 8]) box(c, x, lid + 1, 2, 5, trim);
  if (opened) box(c, -12, -12, 24, 6, stone[0]);
  else {
    box(c, -3, -7, 6, 6, brass[0]);
    spark(c, 0, -4, 3, brass[4]);
  }
  c.restore();
}
function ice(c: C, b: Terrain) {
  c.save();
  c.translate(b.x, b.y);
  c.scale(b.w, b.h);
  oval(c, 0, 0, 1, 1, "#84eaff68");
  circle(c, 0, 0, 1, "#b4faff", 0.013);
  for (let i = 0; i < 6; i++) {
    c.rotate(tau / 6);
    path(c, [0, 0, 0, 0.84], "#dcffffb5", 0.018);
    path(c, [-0.16, 0.65, 0, 0.46, 0.16, 0.65], "#dcffffb5", 0.018);
  }
  c.restore();
}
export function landscape(c: C, g: Game, v: Point) {
  const { left, right, top, bottom } = bounds,
    t = g.time;
  c.fillStyle = "#0d0c18";
  c.fillRect(v.x - 10, v.y - 10, 1300, 740);
  if (v.x < left || v.y < top || v.x + 1280 > right || v.y + 720 > bottom) {
    for (let n = 0; n < 690; n++) {
      const x = v.x + ((((n * 367 - v.x * 0.36) % 1300) + 1300) % 1300),
        y = v.y + ((((n * 173 - v.y * 0.33) % 730) + 730) % 730);
      box(c, x, y, 1 + (n % 2), 1 + (n % 2), n % 4 ? "#716c8c" : "#d3bf9f");
    }
  }
  c.save();
  c.beginPath();
  c.rect(left, top, right - left, bottom - top);
  c.clip();
  for (
    let j = Math.floor((v.y - 6) / 512);
    j <= Math.floor((v.y + 726) / 512);
    j++
  )
    for (
      let i = Math.floor((v.x - 6) / 512);
      i <= Math.floor((v.x + 1286) / 512);
      i++
    )
      c.drawImage(floor(i, j), i * 512, j * 512, 512, 512);
  c.restore();
  if (
    v.x < left + 15 ||
    v.y < top + 15 ||
    v.x + 1295 > right ||
    v.y + 735 > bottom
  ) {
    // Broken masonry rim between the walkable floor and the star field.
    for (const vertical of [true, false])
      for (const sign of [-1, 1]) {
        const start = vertical ? top : left,
          length = vertical ? bottom - top : right - left;
        const along = vertical ? v.y : v.x;
        c.save();
        if (vertical) c.transform(0, 1, sign, 0, sign < 0 ? left : right, 0);
        else c.transform(1, 0, 0, sign, 0, sign < 0 ? top : bottom);
        for (
          let n = Math.max(0, Math.floor((along - start - 35) / 48));
          n < length / 48 && n * 48 + start < along + 1310;
          n++
        ) {
          const u = n * 48 + start,
            d = 14 + ((n * 53) % 17);
          box(c, u, 0, 48, d + 4, stone[0]);
          box(c, u, 0, 46, d, stone[1]);
          box(c, u + 2, -6, 44, 14, stone[3]);
          box(c, u + 2, -6, 44, 2, stone[4]);
          if (n % 5 === 0) {
            box(c, u + 13, -8, 22, 23, stone[0]);
            box(c, u + 14, -7, 20, 20, brass[0]);
            spark(c, u + 24, 3, 6, brass[3]);
          }
        }
        box(c, start, -10, length, 2, brass[1]);
        c.restore();
      }
  }
  for (const b of terrain) {
    if (
      Math.abs(b.x - v.x - 640) > b.w + 743 ||
      b.y - b.h > v.y + 850 ||
      b.y + b.h < v.y - 115
    )
      continue;
    const el = build(b);
    c.drawImage(
      el,
      b.x - el.width,
      b.y - b.h - 240,
      el.width * 2,
      el.height * 2,
    );
    if (b.kind === "crystal" || b.kind === "water") {
      const water = b.kind === "water";
      const y = water ? b.y : b.y - 110;
      const cd = g.cooldown(b);
      const active = water && g.iceTime(b);
      if (active) ice(c, b);
      if (!cd) {
        const hue = water ? "#9ad9ff" : "#dfb4ff";
        glow(c, { x: b.x, y }, 35, hue + "75");
        spark(c, b.x, y + 3 * Math.sin(t * 3), 7, hue);
      } else {
        c.textAlign = "center";
        c.font = '14px "Noto Sans SC"';
        box(c, b.x - 31, y - 15, 62, 24, "#10101dd9");
        c.fillStyle = active ? "#b4faff" : "#ccc1d9";
        c.fillText(
          (active ? "冻结 " : "冷却 ") + Math.ceil(active || cd),
          b.x,
          y + 3,
        );
      }
    }
    if (b.kind === "water") {
      for (let k = 0; k < 6; k++) {
        const f = (t * 0.45 + k * 0.31) % 1;
        const x = b.x + Math.sin(b.seed + k * 42) * b.w * 0.62,
          y = b.y + Math.cos(k * 57) * b.h * 0.52;
        c.globalAlpha = (1 - f) * 0.7;
        path(c, [x - f * 16, y, x + f * 16, y], "#aecee8", 2);
      }
      c.globalAlpha = 1;
    }
    if (b.kind === "pillar") {
      const y = b.y - 120;
      glow(c, { x: b.x, y }, 57, "#efa94f65");
      const h = 14 + 3 * Math.sin(t * 9 + b.x);
      path(
        c,
        [
          b.x - 8,
          y,
          b.x - 4,
          y - h,
          b.x,
          y - h - 8,
          b.x + 7,
          y - 4,
          b.x + 3,
          y + 3,
        ],
        brass[2],
        1,
        true,
      );
      spark(c, b.x, y - 4, 7, brass[4]);
    }
  }
  chests.forEach((s, i) => {
    if (Math.abs(s.x - v.x - 640) < 715 && Math.abs(s.y - v.y - 360) < 445)
      chest(c, s, g.opened.includes(i), t);
  });
  shrines.forEach((s, i) => {
    if (Math.abs(s.x - v.x - 640) > 820 || Math.abs(s.y - v.y - 360) > 540)
      return;
    dial(c, s.x, s.y, 97);
    const live = !g.fountains.includes(i);
    if (live) {
      glow(c, s, 95, "#edc98466");
      circle(c, s.x, s.y, 50, "#dbb77f", 2);
      spark(c, s.x, s.y + Math.sin(t * 3) * 5, 19, "#f6e6b4");
    }
    c.fillStyle = live ? "#ffe4ac" : "#a09aad";
    c.textAlign = "center";
    c.font = '15px "Noto Sans SC"';
    c.fillText(live ? "星泉  +30" : "星泉已用", s.x, s.y + 72);
  });
}
