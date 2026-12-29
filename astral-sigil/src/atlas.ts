import { Game } from "./combat";
import { bounds, terrain, names, region, shrines, home } from "./world";
import { Point, tau } from "./catalog";

export function atlas(canvas: HTMLCanvasElement, g: Game) {
  const c = canvas.getContext("2d")!;
  const mapX = 80,
    mapY = 92,
    scale = 0.078;
  const x = (v: number) => mapX + (v - bounds.left) * scale,
    y = (v: number) => mapY + (v - bounds.top) * scale;
  const w = (bounds.right - bounds.left) * scale,
    h = (bounds.bottom - bounds.top) * scale;
  function label(
    s: string,
    a: number,
    b: number,
    size = 16,
    col = "#d9d4cb",
    center = false,
  ) {
    c.fillStyle = col;
    c.font = size + 'px "Noto Sans SC"';
    c.textAlign = center ? "center" : "left";
    c.fillText(s, a, b);
  }
  function marker(p: Point, color: string, size: number) {
    c.save();
    c.translate(x(p.x), y(p.y));
    c.rotate(Math.PI / 4);
    c.fillStyle = color;
    c.fillRect(-size, -size, size * 2, size * 2);
    c.restore();
  }
  const gold = "#dfbd80",
    white = "#fff5d8";
  c.fillStyle = "#0e0e17f7";
  c.fillRect(0, 0, 1280, 720);
  label("观 星 台 全 图", mapX, 62, 26, white);
  label("战斗已暂停", 720, 59, 17, gold);
  c.fillStyle = "#1f1e2a";
  c.fillRect(mapX, mapY, w, h);
  c.strokeStyle = "#968162";
  c.strokeRect(mapX, mapY, w, h);
  for (let j = 1; j < 16; j++) {
    c.fillStyle = "#8d879024";
    c.fillRect(mapX + (w * j) / 16, mapY, 1, h);
    if (j < 12) c.fillRect(mapX, mapY + (h * j) / 12, w, 1);
  }
  for (const b of terrain) {
    if (b.kind === "water") {
      c.fillStyle = "#49687e";
      c.beginPath();
      c.ellipse(x(b.x), y(b.y), b.w * scale, b.h * scale, 0, 0, tau);
      c.fill();
    } else {
      c.fillStyle =
        b.kind === "pine"
          ? "#44665d"
          : b.kind === "crystal"
            ? "#817194"
            : "#736974";
      c.fillRect(x(b.x - b.w), y(b.y - b.h), b.w * 2 * scale, b.h * 2 * scale);
    }
  }
  for (const s of shrines) {
    c.strokeStyle = "#ac9466";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(x(home.x), y(home.y));
    c.lineTo(x(s.x), y(s.y));
    c.stroke();
  }
  const places = [home, ...shrines];
  places.forEach((p, i) => {
    const spent = g.fountains.includes(i - 1);
    const xx = x(p.x),
      yy = y(p.y);
    c.fillStyle = "#11111cf5";
    c.fillRect(xx - 53, yy - 47, 106, 28);
    label(names[i], xx, yy - 26, 18, i ? gold : white, true);
    if (i) marker(p, spent ? "#777483" : gold, 6);
  });
  const view = g.view;
  c.strokeStyle = "#fff1c69c";
  c.lineWidth = 1;
  c.strokeRect(x(view.x), y(view.y + 61), 1280 * scale, 593 * scale);
  for (const e of g.enemies.items) marker(e, "#d37d62", e.k === 5 ? 5 : 2);
  if (g.core) marker(g.core, "#9adeee", 5);
  c.beginPath();
  c.arc(x(g.p.x), y(g.p.y), 5, 0, tau);
  c.fillStyle = white;
  c.fill();
  c.strokeStyle = "#12101c";
  c.stroke();
  label("当前区域", 890, 150, 16, gold);
  label(names[region(g.p.x, g.p.y)], 890, 203, 35, white);
  label("星泉剩余　" + (4 - g.fountains.length) + " / 4", 890, 251, 17);
  c.fillStyle = "#8a7352";
  c.fillRect(890, 285, 295, 1);
  const rows = [
    ["#fff5d8", "人物与当前视野"],
    ["#d37d62", "附近的敌人"],
    [gold, "星泉 · 靠近恢复 30 生命"],
    ["#877d85", "地形 · 阻挡移动与弹幕"],
    ["#6394b6", "浅水 · 双方移动减速 28%"],
  ];
  rows.forEach(([col, s], i) => {
    const v = 338 + i * 43;
    c.fillStyle = col;
    c.fillRect(892, v - 11, 10, 10);
    label(s, 921, v);
  });
  label("魔法之手可以越过障碍。", 890, 574, 17, gold);
  label("按 M、Esc 或点击地图返回战斗", 890, 628, 16);
}
