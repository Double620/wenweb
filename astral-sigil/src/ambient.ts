import { tau } from "./catalog";
const canvas = document.querySelector<HTMLCanvasElement>("#wind")!,
  c = canvas.getContext("2d")!;
const ivory = "#e8e4da",
  gold = "#c5a46d";
function trace(points: number[], color: string, w = 1) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.stroke();
}
// An armillary sphere, suspended starlight and separate animated pixel strands.
export function ambient(t: number) {
  c.clearRect(0, 0, 1672, 941);
  c.save();
  c.translate(912, 258);
  c.rotate(t * 0.065);
  for (let j = 0; j < 3; j++) {
    c.strokeStyle = gold;
    c.globalAlpha = 0.82;
    c.lineWidth = 1.4;
    c.beginPath();
    c.ellipse(0, 0, 44, 12 + 10 * Math.sin(t * 0.23 + j), j * 1.04, 0, tau);
    c.stroke();
  }
  for (let j = 0; j < 36; j++) {
    c.rotate(tau / 36);
    trace([47, 0, j % 3 ? 49 : 53, 0], gold);
  }
  c.restore();
  for (let j = 0; j < 44; j++) {
    const x = 360 + ((j * 127.8 + t * ((j % 4) + 1) * 0.66) % 753),
      y = (j * 197) % 658;
    if (x < 656 && y > 175) continue;
    c.globalAlpha = 0.4 + 0.33 * Math.sin(j * 1.37 + t * 0.87);
    c.fillStyle = j % 2 ? ivory : gold;
    c.fillRect(Math.round(x), Math.round(y), 2, 2);
    if (!(j % 7)) {
      c.fillRect(x - 3, y, 8, 1);
      c.fillRect(x, y - 4, 1, 9);
    }
  }
  c.globalAlpha = 0.82;
  for (let j = 0; j < 8; j++) {
    const a = t * 1.65 + j * 0.81;
    let y = 0;
    for (let x = 0; x < 92 + j * 3; x += 2) {
      const f = x / 110;
      y =
        445 + j * 3 + x * (0.09 + j * 0.048) + Math.sin(a - x * 0.076) * f * 7;
      c.fillStyle = j % 3 === 1 ? "#ada1ae" : ivory;
      c.fillRect(1160 + x, Math.round(y), 2, 2);
    }
  }
  for (let j = 0; j < 4; j++) {
    for (let x = 0; x < 195 + j * 13; x += 2) {
      const f = x / 230;
      const y =
        523 +
        j * 8 +
        Math.sin(x * 0.023 + j * 0.14) * 13 +
        Math.sin(t * 1.5 - x * 0.056) * f * 7;
      c.fillStyle = ["#736882", "#393451", "#29263d", "#201e30"][j];
      c.fillRect(1208 + x, Math.round(y), 2, j + 1);
    }
  }
  c.globalAlpha = 0.5 + 0.34 * Math.sin(t * 2);
  trace([1053, 419, 1082, 419], ivory, 1.5);
  trace([1068, 403, 1068, 435], ivory, 1.5);
  c.globalAlpha = 1;
}
