import assert from "node:assert/strict";
import {
  entry,
  blocked,
  resolve,
  bounds,
  home,
  view,
  terrain,
  shallow,
  shrines,
  route,
} from "../src/world";
import { Game, idle } from "../src/combat";
import { Recognition, classify, selectHand } from "../src/hand";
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
{
  const r = new Recognition();
  const raw = pose("单指", 1, 0.08);
  const detect = (side: string, score: number, reverse = false) =>
    selectHand(
      { landmarks: [raw], labels: [side], scores: [score] },
      r,
      reverse,
    );
  assert.equal(detect("Left", 0.99), undefined);
  assert.equal(detect("Right", 0.51), undefined);
  assert.equal(detect("Left", 0.98, true)?.[0].x, raw[0].x);
  const hand = detect("Right", 0.99)!;
  assert.equal(hand[0].x, 1 - raw[0].x);
  for (let i = 0; i < 4; i++) r.feed(hand, (i * 1000) / 30, 100);
  assert.equal(r.stable, "单指");
  assert(detect("Left", 0.56));
  assert.equal(detect("Left", 0.97), undefined);
  r.feed([], 60, 100);
  assert(r.tracking);
  r.feed(pose("握拳", 1, 0.34), 133, 100);
  assert(!r.tracking);
  r.feed(hand, 166, 100);
  assert(r.tracking);
  assert.equal(r.vel.x, 0);
  r.feed([], 200, 100);
  assert(!r.tracking);
  assert.equal(r.stable, "单指");
  r.check(387);
  assert.equal(r.stable, "");
  for (let t = 0; t <= 375; t += 125) r.feed(raw, t, 100, 4 / 3, t + 107);
  r.check(600);
  assert(r.tracking);
  assert.equal(r.stable, "单指");
}
{
  const r = new Recognition();
  const thumb = pose("握拳");
  thumb[4] = { x: 0.1, y: 0.15, z: 0 };
  assert.equal(classify(thumb, 4 / 3).kind, "过渡");
  for (let j = 0; j < 5; j++)
    r.feed(pose(j === 2 ? "张掌" : "握拳"), j * 33, 100);
  assert.equal(r.stable, "握拳");
  for (let j = 5; j < 20; j++)
    r.feed(pose(j % 2 ? "张掌" : "握拳"), j * 33, 100);
  assert.equal(r.stable, "过渡");
  const bad = pose("张掌");
  bad[7].x = NaN;
  r.feed(bad, 660, 100);
  assert(!r.tracking);
}
{
  const g = new Game(true),
    i = idle();
  i.magic = true;
  i.palm = { x: 330, y: 360 };
  const poseFor = (s: string, n: number) => {
    i.gesture = s;
    i.points = pose(s);
    for (let j = 0; j < n; j++) {
      g.time += dt;
      g.cd = g.cd.map((x) => Math.max(0, x - dt));
      g.control(i, dt);
    }
  };
  poseFor("单指", 1);
  const tip = g.hand.shape!.pts[8];
  const near = g.spawn(3, tip.x, tip.y),
    middle = g.spawn(3, 330, 360),
    far = g.spawn(0, 640, 360);
  poseFor("单指", 1);
  assert(g.damage[2] > 0 && g.damage[1] > 0 && far.hp === far.max);
  const total = g.total;
  poseFor("双指", 4);
  assert.equal(g.total, total);
  assert(near.hp < near.max && middle.hp < middle.max);
  const sweep = g.spawn(3, 500, 360);
  i.palm.x = 700;
  i.velocity.x = 920;
  poseFor("双指", 1);
  assert(sweep.vx > 0 && sweep.hp < sweep.max);
  assert.equal(g.p.x, 640);
  assert.deepEqual(g.cd, [0, 0]);
  i.velocity.x = 0;
  poseFor("握拳", 30);
  assert(g.charge > 0.3);
  poseFor("张掌", 45);
  assert(g.cd[1] > 0 && g.cd[0] === 0 && !g.guardActive);
  poseFor("单指", 12);
  poseFor("张掌", 15);
  assert(g.guardActive);
  i.palm.x = 760;
  poseFor("张掌", 1);
  assert.equal(g.guardPoint.x, 760);
  g.shot(i.palm, 0, -1, 14, 120);
  g.projectiles(dt);
  assert(g.blocks === 1 && g.shots.items.length === 0);
  g.up[24] = 1;
  const reflected = g.shot(i.palm, 0, -1, 14, 120);
  g.projectiles(dt);
  assert(g.reflects === 1 && reflected.k === 3);
  poseFor("张掌", 550);
  assert(!g.guardActive && g.cd[0] === 0);
  poseFor("握拳", 10);
  i.trackingGap = true;
  const q = g.charge;
  poseFor("", 4);
  assert.equal(g.charge, q);
  assert(!g.hand.shape);
  i.trackingGap = false;
  i.points = [];
  g.control(i, dt);
  assert(g.charge < 0 && g.cd[1] === 0);
}
{
  const g = new Game(true),
    i = idle();
  i.aim = { x: 280, y: 350 };
  const e = g.spawn(3, 425, 350);
  i.held.add(2);
  for (let j = 0; j < 10; j++) {
    g.time += dt;
    g.control(i, dt);
  }
  assert(e.x < 425 && e.hp < e.max);
  i.held.clear();
  g.control(i, dt);
  assert(g.cd[1] > 5 && g.damage[4] > 0);
  g.up[14] = 2;
  g.choices = [14];
  g.status = "pick";
  g.choose(0);
  assert.deepEqual(g.choices, [24, 25]);
  const saved = Game.restore(JSON.stringify(g));
  saved.choose(1);
  assert(saved.up[25] === 1 && saved.up[24] === 0 && saved.status === "play");
  saved.up[19] = 2;
  saved.choices = [19];
  saved.status = "pick";
  saved.choose(0);
  assert.deepEqual(saved.choices, [26, 27]);
  saved.choose(0);
  saved.cd[1] = 0;
  saved.cast(2, i.aim, 1);
  assert(saved.areas.some((z) => z.kind === "well"));
}
{
  const g = new Game();
  const i = idle();
  i.dx = i.dy = 1;
  for (let n = 0; n < 30; n++) g.step(dt, i);
  assert(Math.abs(Math.hypot(g.p.vx, g.p.vy) - 193) < 1);
  for (let n = 0; n < 200; n++) g.step(dt, i);
  assert(g.p.x > 1194 || g.p.y > 615);
  assert(!blocked(g.p, 12));
  g.offer(false);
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
  g.cast(2, g.p, 1);
  assert.equal(g.cd[1], 5.1);
  assert(g.areas.some((z) => z.kind === "echo"));
  g.cast(1, g.p);
  assert(g.cd[1] < 4.6 && g.areas.some((z) => z.kind === "meteor"));
  zones(g, 3.1);
  g.hurt(500);
  assert(g.bell && g.p.hp === 20 && g.freeze === 4);
  assert(g.relic("sweep") === 2 && g.relic("collect") === 1.65);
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
{
  const g = new Game(),
    i = idle();
  i.magic = true;
  g.enemies.clear();
  g.level = 2;
  g.offer();
  assert.equal(g.choices[0], 9);
  assert([14, 19].includes(g.choices[1]));
  g.choose(0);
  const right = g.spawn(3, 820, 360),
    left = g.spawn(3, 460, 360);
  g.grid.fill(g.enemies.items);
  g.control(i, dt);
  assert.equal(g.shots.items.length, 2);
  assert(g.shots.items.every((s) => s.dmg === 24));
  assert.equal(g.auto, 0.9);
  for (let n = 0; n < 22; n++) g.projectiles(dt);
  assert(right.hp < right.max && left.hp < left.max);
  g.enemies.clear();
  const solo = g.spawn(3, 640, 96);
  g.grid.fill(g.enemies.items);
  g.auto = 0;
  g.control(i, dt);
  assert.notEqual(g.shots.items[0].x, g.shots.items[1].x);
  for (let n = 0; n < 32; n++) g.projectiles(dt);
  assert(solo.max - solo.hp >= 48, "both shots converge on a distant target");
  g.level = 5;
  g.offer();
  g.choose(g.choices.indexOf(9));
  assert.deepEqual(g.choices, [30, 31]);
  const saved = JSON.parse(JSON.stringify(g));
  saved.up = saved.up.slice(0, 28);
  saved.status = "play";
  saved.choices = [];
  delete saved.starHits;
  delete saved.starRounds;
  const restored = Game.restore(JSON.stringify(saved));
  assert.deepEqual(restored.choices, [30, 31]);
  restored.choose(0);
  assert.equal(restored.volleySize, 3);
  assert.equal(restored.starDamage, 24);
  restored.up[28] = 1;
  for (let n = 1; n <= 3; n++) {
    restored.shots.clear();
    restored.auto = 0;
    restored.control(i, dt);
    assert.equal(restored.shots.items.length, 3);
    assert(
      restored.shots.items.every(
        (s) => s.dmg === (n === 3 ? 60 : 30) && s.left === (n === 3 ? 3 : 1),
      ),
    );
  }
  g.choose(1);
  g.p.hp = 45;
  g.starHits = 15;
  g.up[29] = 1;
  const adjacent = g.spawn(3, solo.x + 60, solo.y);
  g.grid.fill(g.enemies.items);
  g.shot(solo, 0, 0, 24, 100);
  g.projectiles(dt);
  assert.equal(g.p.hp, 47);
  assert.equal(g.starHits, 0, "splash damage must not grant extra healing");
  assert(adjacent.hp < adjacent.max);
  for (let n = 0; n < 50; n++) {
    g.offer();
    assert(
      !g.choices.some((id) => (id >= 24 && id <= 27) || id >= 30 || id === 9),
    );
    assert.equal(new Set(g.choices).size, 3);
  }
}
{
  const g = new Game();
  g.wave = 6;
  g.spawnIn = 10;
  for (let n = 0; n < 15; n++) {
    g.enemies.clear();
    const last = g.raid;
    g.nextRaid = 0;
    wave(g, dt);
    assert(g.raid !== last && g.raid >= 1 && g.raid <= 3);
    if (g.raid === 2)
      assert(g.areas.some((z) => z.kind === "fall" && z.t >= 1));
  }
  g.enemies.clear();
  const dash = g.spawn(1, 840, 360);
  g.p.vy = 180;
  dash.timer = 0;
  think(g, dash, dt);
  const aim = dash.dir;
  g.p.vy = -180;
  think(g, dash, dt);
  assert(
    Math.sin(aim) > 0 && dash.dir === aim,
    "dash keeps its telegraphed heading",
  );
}
console.log(
  "Volley targeting, evolutions, 2.1 saves, splash, healing and raids OK",
);
function simulate(useSkills: boolean) {
  seed = 301;
  const g = new Game(),
    i = idle(),
    phases = new Set<number>(),
    waves = new Set<number>();
  for (let frame = 0; frame < 50000; frame++) {
    if (g.status === "won" || g.status === "lost") break;
    if (g.status === "pick") {
      const pref = g.reward
        ? [2, 5, 0, 1, 7, 3, 4]
        : [0, 19, 27, 14, 25, 23, 22, 11, 3, 4, 8, 20, 12, 15];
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
        if (g.cd[0] === 0 && g.charge < 0) i.pressed.add(1);
        const aim = g.core ?? g.boss ?? g.nearest(g.p) ?? g.p;
        i.aim = { x: aim.x - g.view.x, y: aim.y + 30 - g.view.y };
      }
      if (g.cd[1] === 0) i.held.add(2);
      else i.held.delete(2);
    } else {
      i.magic = true;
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
{
  const old = new Game();
  old.shot(old.p, 0, 1, 23, 700);
  old.shot(old.p, 0, -1, 12, 100);
  const data = JSON.parse(JSON.stringify(old));
  delete data.handCombat;
  data.up = data.up.slice(0, 24);
  data.up[14] = data.up[19] = 3;
  const g = Game.restore(JSON.stringify(data));
  assert.equal(g.shots.items.length, 1);
  assert.equal(g.shots.items[0].k, -1);
  assert.equal(g.enemies.items[0].nextTouch, 0);
  assert.deepEqual(g.choices, [24, 25]);
  g.choose(0);
  assert.deepEqual(g.choices, [26, 27]);
  g.choose(1);
  assert.equal(g.status, "play");
}
{
  const wall = terrain.find((o) => o.kind === "wall")!;
  const from = { x: wall.x, y: wall.y - wall.h - 80 },
    goal = { x: wall.x, y: wall.y + wall.h + 80 };
  for (let n = 0; n < 700 && dist(from, goal) > 3; n++) {
    const a = route(from, goal, 14);
    from.x += Math.cos(a) * 1.35;
    from.y += Math.sin(a) * 1.35;
    resolve(from, 14);
    assert(!blocked(from, 14));
  }
  assert(dist(from, goal) < 4);
  const g = new Game(),
    i = idle();
  g.enemies.clear();
  g.p.x = wall.x;
  g.p.y = wall.y - wall.h - 18;
  i.dy = 1;
  for (let n = 0; n < 60; n++) g.control(i, dt);
  assert.equal(g.p.y, wall.y - wall.h - 12);
  g.shot(g.p, Math.PI / 2, 0, 12, 575);
  g.shot(goal, -Math.PI / 2, -1, 12, 300);
  for (let n = 0; n < 35; n++) g.projectiles(dt);
  assert(!g.shots.items.length && g.p.hp === 100);
  const e = g.spawn(0, goal.x, goal.y);
  i.aim = { x: e.x - g.view.x, y: e.y - g.view.y };
  g.control(i, dt);
  assert(e.hp < e.max, "the hand reaches across walls");
}
{
  const g = new Game(),
    i = idle();
  g.enemies.clear();
  const pool = terrain.find((b) => b.kind === "water")!;
  assert(shallow(pool));
  g.p.x = pool.x;
  g.p.y = pool.y;
  i.dx = 1;
  for (let n = 0; n < 24; n++) g.control(i, dt);
  assert(g.p.vx < 140 && g.p.vx > 135);
  i.dx = 0;
  for (const s of shrines) {
    for (let f = 0; f <= 1; f += 0.01)
      assert(
        !blocked(
          { x: home.x + (s.x - home.x) * f, y: home.y + (s.y - home.y) * f },
          12,
        ),
      );
    g.p.x = s.x;
    g.p.y = s.y;
    g.p.hp = 42;
    g.control(i, dt);
    g.control(i, dt);
    assert.equal(g.p.hp, 72);
  }
  const after = Game.restore(JSON.stringify(g));
  after.control(i, dt);
  assert.equal(after.p.hp, 72);
  assert.equal(after.fountains.length, 4);
}
{
  const g = new Game(),
    i = idle();
  g.enemies.clear();
  g.p.x = -2300;
  g.p.y = 360;
  i.dx = -1;
  i.magic = true;
  i.points = pose("单指");
  i.palm = { x: 930, y: 360 };
  for (let j = 0; j < 120; j++) g.control(i, dt);
  assert.equal(g.hand.shape!.at.x - g.view.x, i.palm.x);
  assert(!g.areas.length);
  const enemy = g.spawn(3, g.p.x - 110, g.p.y);
  g.grid.fill(g.enemies.items);
  g.shot(g.p, Math.PI, 0, 20, 575);
  for (let n = 0; n < 15; n++) g.projectiles(dt);
  assert(enemy.hp < enemy.max, "projectile hits in negative world coordinates");
  for (const x of [bounds.left, bounds.right, 640])
    for (const y of [bounds.top, bounds.bottom, 360]) {
      const p = { x, y };
      resolve(p, 12);
      const v = view(p);
      for (let n = 0; n < 80; n++) {
        const e = entry(p);
        assert(!blocked(e, 34) && dist(p, e) > 320);
        assert(e.x < v.x || e.x > v.x + 1280 || e.y < v.y || e.y > v.y + 720);
      }
    }
}
console.log(
  "Terrain collision, detours, water, hand, camera, springs, projectile grid and edge spawns OK",
);
const finish = simulate(true);
const passive = simulate(false);
assert(passive.wave < 5);
assert.equal(finish.status, "won");
assert(finish.level >= 12 && finish.level <= 20);
