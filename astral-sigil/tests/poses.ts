import type { Landmark } from "../src/hand";
export function pose(name: string, scale = 1, offset = 0): Landmark[] {
  const pts = [
    [50, 84],
    [40, 78],
    [31, 69],
    [24, 60],
    [15, 51],
  ];
  if (name === "握拳") pts.splice(1, 4, [42, 78], [37, 69], [39, 61], [56, 56]);
  for (let i = 0; i < 4; i++) {
    const x = 34 + i * 11,
      y = i === 3 ? 54 : 49;
    const up =
      name === "张掌" ||
      name === "捏合" ||
      (name === "单指" && i === 0) ||
      (name === "双指" && i < 2);
    const dx = i === 0 ? -2 : i === 1 ? 0 : i;
    pts.push(
      [x, y],
      ...(up
        ? [
            [x + dx, y - 14],
            [x + dx * 2, y - 24],
            [x + dx * 3, y - 33],
          ]
        : [
            [x, y - 6],
            [x + 1, y + 4],
            [x + 2, y + 12],
          ]),
    );
  }
  if (name === "捏合") {
    pts[4] = [24, 45];
    pts[7] = [25, 37];
    pts[8] = [25, 45];
  }
  return pts.map(([x, y]) => ({
    x: ((x - 50) * scale) / 100 + 0.5 + offset,
    y: ((y - 50) * scale) / 100 + 0.5,
    z: 0,
  }));
}
