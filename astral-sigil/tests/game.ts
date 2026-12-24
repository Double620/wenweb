import assert from "node:assert/strict";
import { Game, idle } from "../src/combat";
import { Recognition, classify } from "../src/hand";
import { wave, think, zones } from "../src/waves";
import { pose } from "./poses";
import { dist } from "../src/catalog";
const dt = 1 / 60;
let seed = 301;
Math.random = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
for (const name of ["张掌", "握拳", "单指", "双指", "捏合"]) {
  const r = new Recognition();
  for (const size of [0.52, 1, 1.1])
    assert.equal(classify(pose(name, size), 4 / 3).kind, name);
  for (let i = 0; i <= 4; i++) {
    r.feed(pose(name), i * 40, 150);
    assert.equal(r.stable, i < 4 ? "" : name);
  }
  r.check(381);
  assert.equal(r.stable, "");
}
const input = idle();
input.magic = true;
function hand(g: Game, s: string, t: number) {
  input.gesture = s;
  for (let i = 0; i < t; i++) g.hand.update(g, input, dt);
}
{
  const g = new Game(true);
  hand(g, "握拳", 35);
  hand(g, "张掌", 50);
  assert.equal(g.cd[2], 0);
  assert(g.cd[3] > 0);
  hand(g, "", 1);
  hand(g, "张掌", 5);
  assert(g.cd[2] > 0);
  const e = g.spawn(0, 640, 350);
  hand(g, "捏合", 50);
  assert.equal(g.hand.grab, e.id);
  assert.equal(g.cd[4], 0);
  input.palm.x = 670;
  input.velocity.x = 900;
  hand(g, "捏合", 6);
  assert(e.x > 660);
  hand(g, "张掌", 1);
  assert(e.thrown > 0);
  const victim = g.spawn(1, 702, 350);
  think(g, e, dt);
  assert(victim.hp <= 0);
  const b = g.spawn(5, 670, 350);
  hand(g, "捏合", 30);
  assert(!g.hand.grab && g.cd[4] > 0);
  assert(!b.thrown);
}
{
  const g = new Game();
  const i = idle();
  i.dx = i.dy = 1;
  for (let n = 0; n < 30; n++) g.step(dt, i);
  assert(Math.abs(Math.hypot(g.p.vx, g.p.vy) - 193) < 1);
  for (let n = 0; n < 200; n++) g.step(dt, i);
  assert(g.p.x <= 1194 && g.p.y <= 615);
  g.offer(false, false);
  assert.equal(new Set(g.choices).size, 3);
  const before = g.time;
  g.step(dt, i);
  assert.equal(g.time, before);
  const saved = Game.restore(JSON.stringify(g));
  assert.deepEqual(saved.choices, g.choices);
  const id = saved.choices[0];
  saved.choose(0);
  assert.equal(saved.up[id], 1);
  saved.p.inv = 0;
  saved.hurt(500);
  for (let n = 0; n < 60; n++) saved.step(dt, i);
  assert.equal(saved.status, "lost");
}
{
  const g = new Game();
  g.artifacts = [0, 1, 2, 3, 4, 5, 6, 7];
  const old = Math.random;
  Math.random = () => 0.1;
  g.cast(5, g.p);
  assert.equal(g.cd[4], 6.8);
  assert(g.areas.some((z) => z.kind === "twin"));
  g.cast(1, g.p);
  assert(g.cd[4] < 6.3);
  g.cast(3, g.p);
  assert(g.areas.some((z) => z.kind === "meteor"));
  zones(g, 3.1);
  assert(g.areas.some((z) => z.kind === "echo"));
  g.hurt(500);
  assert(g.bell && g.p.hp === 20 && g.freeze === 4);
  assert(g.relic("throw") === 2 && g.relic("collect") === 1.65);
  Math.random = old;
}
for (let k = 0; k < 6; k++) {
  const g = new Game();
  g.enemies.clear();
  const e = g.spawn(k, 653, 361);
  e.timer = 0;
  think(g, e, dt);
  assert(e.wind > 0);
  for (let j = 0; j < 47; j++) think(g, e, dt);
  if (k === 0 || k === 3) assert(g.p.hp < 100);
  if (k === 1) assert(e.dash > 0);
  if (k === 2) assert(g.shots.items.length === 3);
  if (k === 4) assert(g.areas.some((z) => z.kind === "fall"));
  if (k === 5) {
    assert(g.shots.items.some((s) => s.track > 0));
    e.hp = e.max * 0.6;
    for (let j = 0; j < 145; j++) think(g, e, dt);
    assert(g.areas.some((z) => z.kind === "spiral"));
    assert(g.enemies.items.length > 1);
    e.hp = e.max * 0.2;
    for (let j = 0; j < 145; j++) think(g, e, dt);
    assert(g.areas.some((z) => z.kind === "gravity"));
  }
}
console.log(
  "Gestures, motion, collision, choices, save/restore, relics, death and enemy attacks OK",
);
function simulate(useSkills: boolean) {
  const g = new Game(),
    i = idle(),
    phases = new Set<number>(),
    waves = new Set<number>();
  if (useSkills) i.held.add(1);
  for (let frame = 0; frame < 50000; frame++) {
    if (g.status === "won" || g.status === "lost") break;
    if (g.status === "pick") {
      const pref = g.reward
        ? [2, 5, 0, 1, 7, 3, 4]
        : [0, 9, 23, 6, 1, 7, 3, 4, 8, 12, 15];
      let j = 0;
      for (const id of pref)
        if (g.choices.includes(id)) {
          j = g.choices.indexOf(id);
          break;
        }
      g.choose(j);
      continue;
    }
    waves.add(g.wave);
    if (g.boss) phases.add(g.boss.phase);
    const a = g.time * 0.63;
    i.dx = Math.sign(Math.round((640 + 350 * Math.cos(a) - g.p.x) / 12));
    i.dy = Math.sign(Math.round((355 + 190 * Math.sin(a) - g.p.y) / 12));
    if (useSkills) {
      if (frame % 12 === 0) {
        i.pressed.add(2);
        i.pressed.add(3);
        i.pressed.add(5);
        i.aim = { ...(g.boss ?? g.p) };
      }
      if (frame % 420 < 130) i.held.add(4);
      else i.held.delete(4);
    }
    g.step(dt, i);
  }
  console.log(
    "Simulated run",
    useSkills,
    g.status,
    Math.floor(g.time),
    g.kills,
    g.level,
    g.p.hp,
    "waves",
    waves.size,
    "boss phases",
    phases.size,
  );
  return g;
}
const finish = simulate(true);
assert.equal(finish.status, "won");
assert(finish.level >= 13 && finish.level <= 19);
assert(simulate(false).wave < 5);
{
  const g = new Game();
  g.enemies.clear();
  g.spawnIn = 90;
  const i = idle();
  i.magic = true;
  const close = g.spawn(3, 695, 360),
    far = g.spawn(3, 310, 360);
  i.palm = { x: 310, y: 350 };
  i.gesture = "单指";
  g.hand.update(g, i, dt);
  assert(g.shots.items[0].vx < 0 && close.hp === close.max);
  i.gesture = "双指";
  g.hand.update(g, i, dt);
  assert(far.hp < far.max);
  i.gesture = "张掌";
  g.hand.update(g, i, dt);
  assert.equal(g.combos, 1);
  assert(g.guardActive && g.areas.some((z) => z.kind === "meteor"));
  const enemyShot = g.shot(i.palm, 0, -1, 9, 110);
  g.projectiles(dt);
  assert.equal(enemyShot.k, 3);
  assert.equal(g.reflects, 1);
  g.hurt(30);
  assert.equal(g.p.hp, 100);
  assert.equal(g.ward, 0);
  i.gesture = "";
  g.hand.update(g, i, dt);
  assert(!g.guardActive && g.hand.lanceUntil === 0);
}
{
  const g = new Game();
  g.enemies.clear();
  g.spawnIn = 90;
  g.drops.add({ x: 100, y: 100, xp: 100 });
  g.remaining = 0.01;
  g.step(dt, idle());
  assert.equal(g.xp, 40);
  assert.equal(g.level, 1);
  g.enemies.clear();
  g.spawnIn = 90;
  g.xp = 500;
  g.step(dt, idle());
  assert.equal(g.level, 2);
  g.choose(0);
  const restored = Game.restore(JSON.stringify(g));
  for (let t = 0; t < 840; t++) restored.step(dt, idle());
  assert.equal(restored.level, 2);
  for (let t = 0; t < 70; t++) restored.step(dt, idle());
  assert.equal(restored.level, 3);
}
{
  const g = new Game(true);
  const i = idle();
  g.spawn(3, 780, 400);
  i.gesture = "单指";
  g.hand.update(g, i, dt);
  i.gesture = "双指";
  g.hand.update(g, i, dt);
  i.gesture = "张掌";
  g.hand.update(g, i, dt);
  assert(!g.combos && !g.guardActive);
}
console.log("Targeting, parry, ward, upgrade spacing and hand toggle OK");
