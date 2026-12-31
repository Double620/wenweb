import {
  skills,
  monsters,
  upgrades,
  drainHits,
  relics,
  Point,
  angle,
  dist,
  arena,
  clamp,
  rand,
  tau,
} from "./catalog";
import {
  view,
  resolve,
  entry,
  blocked,
  poolAt,
  nearby,
  chests,
  Terrain,
  shrines,
  lineClear,
} from "./world";
import { think, wave, zones } from "./waves";
import { AstralHand } from "./gauntlet";
import type { Landmark } from "./hand";
type Body = Point & { vx: number; vy: number };
export type Enemy = Body & {
  id: number;
  k: number;
  hp: number;
  max: number;
  r: number;
  flash: number;
  stun: number;
  timer: number;
  wind: number;
  dash: number;
  dir: number;
  phase: number;
  nextTouch: number;
  nextGhost: number;
  chill: number;
  trailHit: number;
  attack: number;
  seen: number[];
};
type Shot = Body & {
  life: number;
  k: number;
  dmg: number;
  left: number;
  charged: boolean;
  seen: number[];
  track: number;
};
export type Effect = Body & {
  life: number;
  max: number;
  kind: string;
  r: number;
  label: string;
};
export type Zone = Point & {
  kind: string;
  t: number;
  max: number;
  r: number;
  dmg: number;
  k: number;
};
export class Pool<T extends object> {
  items: T[] = [];
  free: T[] = [];
  add(data: T) {
    const o = this.free.pop();
    const item = o ? Object.assign(o, data) : data;
    this.items.push(item);
    return item;
  }
  prune(dead: (o: T) => boolean) {
    let n = 0;
    for (const item of this.items)
      if (dead(item)) this.free.push(item);
      else this.items[n++] = item;
    this.items.length = n;
  }
  clear() {
    this.free.push(...this.items);
    this.items.length = 0;
  }
  toJSON() {
    return this.items;
  }
}
// 64 px cells. Rebuilt after movement so piercing shots see a consistent frame.
class Grid {
  cells = new Map<number, Enemy[]>();
  private pool: Enemy[][] = [];
  private index(p: Point) {
    return (p.x >> 6) + 256 * (p.y >> 6);
  }
  fill(enemies: Enemy[]) {
    for (const list of this.cells.values()) {
      list.length = 0;
      this.pool.push(list);
    }
    this.cells.clear();
    for (const e of enemies) {
      const id = this.index(e);
      let list = this.cells.get(id);
      if (!list) this.cells.set(id, (list = this.pool.pop() ?? []));
      list.push(e);
    }
  }
  near(p: Point, cb: (e: Enemy) => void) {
    const i = this.index(p);
    for (let y = i - 256; y <= i + 256; y += 256)
      for (let x = y - 1; x <= y + 1; x++) {
        const list = this.cells.get(x);
        if (list) for (const e of list) if (e.hp > 0) cb(e);
      }
  }
  toJSON() {
    return undefined;
  }
}
export type Input = {
  dx: number;
  dy: number;
  aim: Point;
  held: Set<number>;
  pressed: Set<number>;
  interact: boolean;
  magic: boolean;
  gesture: string;
  trackingGap?: boolean;
  points?: Landmark[];
  aspect?: number;
  palm: Point;
  velocity: Point;
};
export function idle(): Input {
  return {
    dx: 0,
    dy: 0,
    aim: { x: 640, y: 350 },
    held: new Set(),
    pressed: new Set(),
    interact: false,
    magic: false,
    gesture: "",
    palm: { x: 640, y: 350 },
    velocity: { x: 0, y: 0 },
  };
}
export class Game {
  p = {
    x: 640,
    y: 360,
    vx: 0,
    vy: 0,
    face: 1,
    hp: 100,
    max: 100,
    inv: 0,
    cast: 0,
    walk: 0,
  };
  enemies = new Pool<Enemy>();
  shots = new Pool<Shot>();
  drops = new Pool<Point & { xp: number }>();
  fx = new Pool<Effect>();
  grid = new Grid();
  hand = new AstralHand();
  areas: Zone[] = [];
  up = upgrades.map(() => 0);
  artifacts: number[] = [];
  damage = Array(9).fill(0) as number[];
  cd = [0, 0];
  delays = [0, 0];
  auto = 0;
  starRounds = 0;
  starHits = 0;
  charge = -1;
  source = "";
  lastSkill = 0;
  lastCast = -10;
  status: "play" | "pick" | "lost" | "won" | "dying" = "play";
  choices: number[] = [];
  reward = false;
  level = 1;
  xp = 0;
  time = 0;
  wave = 1;
  remaining = 54;
  nextChoice = 0;
  nextRaid = 21;
  raid = 0;
  blocks = 0;
  reflects = 0;
  guard = 0;
  guardPoint = { x: 0, y: 0 };
  pullAt = 0;
  core?: Point & { r: number };
  coreTime = 0;
  heal = 0;
  get guardActive() {
    return this.guard > 0;
  }
  get guardRadius() {
    return 100 * (1 + 0.15 * this.up[14]) * (this.up[25] ? 1.25 : 1);
  }
  get guardDuration() {
    return 2.5 + 0.4 * this.up[14];
  }
  get pullRadius() {
    return 165 * (1 + 0.15 * this.up[19]);
  }
  breakCore() {
    if (!this.core) return;
    this.effect("burst", this.core, 0.36, 85);
    this.debris(this.core, 18);
    this.core = undefined;
    this.alert("护盾核心已击碎");
  }
  spawnIn = 0.8;
  serial = 0;
  kills = 0;
  streak = 0;
  best = 0;
  lastKill = -10;
  bell = false;
  freeze = 0;
  shake = 0;
  stop = 0;
  lastFreeze = -1;
  death = 0;
  message = "";
  banner = 0;
  practice = false;
  fountains: number[] = [];
  escort = false;
  opened: number[] = [];
  readyAt: Record<number, number> = {};
  lastPickup = -10;
  pickupXP = 0;
  gainXP(amount: number) {
    if (!amount) return;
    this.xp += amount;
    this.pickupXP =
      (this.time - this.lastPickup < 0.55 ? this.pickupXP : 0) + amount;
    this.lastPickup = this.time;
  }
  cooldown(b: Terrain) {
    return Math.max(0, (this.readyAt[b.seed] ?? 0) - this.time);
  }
  iceTime(b: Terrain) {
    return Math.max(0, this.cooldown(b) - 12);
  }
  terrainSpeed(p: Point) {
    const pool = poolAt(p);
    if (!pool) return 1;
    if (!this.iceTime(pool)) return 0.72;
    return p === this.p ? 1.3 : 0.35;
  }
  get interaction() {
    if (this.practice) return;
    const p = this.p;
    const index = chests.findIndex(
      (s, i) => !this.opened.includes(i) && dist(p, s) <= 94,
    );
    if (index >= 0) return { kind: "chest" as const, index };
    const block = nearby(p).find((b) =>
      b.kind === "crystal"
        ? Math.hypot(
            Math.max(0, Math.abs(p.x - b.x) - b.w),
            Math.max(0, Math.abs(p.y - b.y) - b.h),
          ) < 80
        : b.kind === "water" &&
          ((p.x - b.x) / (b.w + 44)) ** 2 + ((p.y - b.y) / (b.h + 44)) ** 2 <=
            1,
    );
    if (block) return { kind: block.kind, block };
  }
  private interact() {
    const target = this.interaction;
    if (!target) return;
    if (target.kind === "chest") {
      this.opened.push(target.index);
      let xp = 8;
      for (const d of this.drops.items) {
        xp += d.xp;
        if (dist(d, this.p) < 720) this.effect("collect", d, 0.38);
      }
      this.drops.clear();
      this.gainXP(xp);
      this.effect("ring", chests[target.index], 0.5, 100);
      return;
    }
    const b = target.block;
    if (this.cooldown(b)) return;
    if (b.kind === "water") {
      this.readyAt[b.seed] = this.time + 20;
      this.effect("ice", b, 0.5, b.w);
    } else {
      this.readyAt[b.seed] = this.time + 15;
      this.pulse(b, 245, 80, 8);
    }
  }
  get view() {
    return this.practice ? { x: 0, y: 0 } : view(this.p);
  }
  confine(p: Point, r: number) {
    if (this.practice) arena(p, r);
    else resolve(p, r);
  }
  cleared = 0;
  constructor(practice = false) {
    this.practice = practice;
    if (!practice) {
      this.alert("第 1 波");
      for (let i = 0; i < 7; i++) this.spawn(0);
    }
  }
  static restore(data: string) {
    const d = JSON.parse(data);
    if (d.version !== 1) throw Error("save");
    const g = new Game(true);
    for (const key of ["enemies", "drops", "shots", "fx"] as const) {
      g[key].items = d[key];
      delete d[key];
    }
    delete d.hand;
    if (!d.handCombat) {
      // Preserve old runs, mapping retired skills into equivalent upgrade slots.
      d.cd = [0, 0];
      d.guard = 0;
      d.damage = [
        d.damage[0] + d.damage[1],
        d.damage[6],
        0,
        d.damage[3],
        d.damage[4] + d.damage[5],
        d.damage[2],
        0,
        d.damage[7],
      ];
      d.areas = d.areas.filter((z: Zone) =>
        ["fall", "gravity", "spiral"].includes(z.kind),
      );
      g.shots.prune((s) => s.k > 0);
      g.enemies.items.forEach((e) => {
        e.nextGhost = e.nextTouch = e.chill = e.trailHit = 0;
      });
      d.handCombat = true;
      d.lastSkill = 0;
      d.delays = [0, 0];
    }
    d.up = upgrades.map((u, i) => Math.min(d.up[i] || 0, u[2]));
    d.damage[8] ??= 0;
    Object.assign(g, d);
    if (g.status === "play") g.evolution();
    g.confine(g.p, 12);
    for (const e of g.enemies.items) g.confine(e, e.r);
    for (const d of g.drops.items) g.confine(d, 3);
    if (g.core) g.confine(g.core, 26);
    g.grid.fill(g.enemies.items);
    g.cancel();
    return g;
  }
  version = 1;
  handCombat = true;
  get volleySize() {
    return 1 + this.up[9];
  }
  get starDamage() {
    return 24 + 6 * this.up[28];
  }
  get starInterval() {
    return 0.9 / (1 + 0.18 * this.up[1]);
  }
  get need() {
    return Math.round(26 + 16 * this.level + 0.45 * this.level * this.level);
  }
  get maxCharge() {
    return 1.5 * (1 - 0.2 * this.up[16]);
  }
  get total() {
    return Math.round(this.damage.reduce((a, b) => a + b, 0));
  }
  get boss() {
    return this.enemies.items.find((e) => e.k === 5 && e.hp > 0);
  }
  relic(event: string, base = 0) {
    for (const i of this.artifacts)
      if (relics[i].event === event) return relics[i].factor;
    return base;
  }
  alert(text: string) {
    this.message = text;
    this.banner = 2;
  }
  cancel() {
    this.charge = -1;
    this.source = "";
    this.hand.reset();
  }
  // Older saves may already have multiple ranks at the cap.
  private evolution() {
    for (const [rank, first] of [
      [14, 24],
      [19, 26],
      [9, 30],
    ]) {
      if (
        this.up[rank] >= upgrades[rank][2] &&
        !this.up[first] &&
        !this.up[first + 1]
      ) {
        this.choices = [first, first + 1];
        this.reward = false;
        this.status = "pick";
        return true;
      }
    }
    return false;
  }
  choose(i: number) {
    if (this.status !== "pick" || this.choices[i] === undefined) return;
    const id = this.choices[i];
    if (this.reward) this.artifacts.push(id);
    else {
      this.up[id]++;
      if (id === 3) {
        this.p.max += 20;
        this.p.hp += 20;
      }
      if (id === 4) this.p.hp = Math.min(this.p.max, this.p.hp + 40);
    }
    if (this.evolution()) return;
    this.nextChoice = Math.max(
      this.nextChoice,
      this.time + (this.reward ? 8 : 15),
    );
    this.choices = [];
    this.reward = false;
    this.status = "play";
    this.p.inv = Math.max(this.p.inv, 0.65);
  }
  offer(reward = false) {
    const bag = reward
      ? relics
          .map((_, i) => i)
          .filter(
            (i) => !this.artifacts.includes(i) && relics[i].min <= this.cleared,
          )
      : this.up
          .map((_, i) => i)
          .filter(
            (i) =>
              (i < 24 || i === 28 || i === 29) &&
              this.up[i] < upgrades[i][2] &&
              (i !== 4 || this.p.hp < this.p.max),
          );
    if (!bag.length) return;
    this.choices = [];
    if (!reward) {
      const weapons = [1, 9, 10, 28, 29],
        spells = [14, 19];
      // Keep a weapon and a spell available without displacing all utility picks.
      const reserve = (ids: number[]) => {
        const pool = ids.filter((id) => bag.includes(id));
        if (!pool.length) return;
        const id = pool[Math.floor(rand(pool.length))];
        this.choices.push(id);
        bag.splice(bag.indexOf(id), 1);
      };
      reserve(
        (this.level === 2 || this.level === 5) && bag.includes(9)
          ? [9]
          : weapons,
      );
      reserve(spells);
      reserve(
        bag.filter((id) => !weapons.includes(id) && !spells.includes(id)),
      );
    }
    while (bag.length && this.choices.length < 3)
      this.choices.push(bag.splice(Math.floor(rand(bag.length)), 1)[0]);
    this.status = "pick";
    this.reward = reward;
    this.cancel();
  }
  spawn(k: number, x?: number, y?: number) {
    const m = monsters[k],
      p = this.p;
    const pt = x === undefined || y === undefined ? entry(p) : { x, y };
    this.confine(pt, m.r);
    x = pt.x;
    y = pt.y;
    const hp = Math.round(m.hp * (k === 5 ? 1 : 1 + (this.wave - 1) * 0.115));
    return this.enemies.add({
      x,
      y,
      vx: 0,
      vy: 0,
      hp,
      max: hp,
      k,
      id: ++this.serial,
      r: m.r,
      flash: 0,
      stun: 0,
      timer: 1 + rand(1.6),
      wind: 0,
      dash: 0,
      dir: 0,
      phase: 1,
      nextTouch: 0,
      nextGhost: 0,
      chill: 0,
      trailHit: 0,
      attack: 0,
      seen: [],
    });
  }
  nearest(
    p: Point,
    r = 2000,
    exclude?: number[],
    ordinary = false,
    sight = false,
  ) {
    let found: Enemy | undefined;
    for (const e of this.enemies.items) {
      if (e.hp <= 0 || exclude?.includes(e.id) || (ordinary && e.k >= 4))
        continue;
      const d = dist(p, e);
      if (d < r && (!sight || this.practice || lineClear(p, e))) {
        r = d;
        found = e;
      }
    }
    return found;
  }
  effect(
    kind: string,
    p: Point,
    life: number,
    r = 0,
    vx = 0,
    vy = 0,
    label = "",
  ) {
    if (this.fx.items.length < 650)
      this.fx.add({ kind, x: p.x, y: p.y, r, life, max: life, vx, vy, label });
  }
  debris(p: Point, n: number, speed = 100) {
    for (let i = 0; i < n; i++) {
      const a = rand(tau),
        v = rand(speed);
      this.effect(
        "dust",
        p,
        0.14 + rand(0.31),
        1 + rand(4),
        Math.cos(a) * v,
        Math.sin(a) * v,
      );
    }
  }
  zone(kind: string, p: Point, t: number, r: number, dmg: number, k = 0) {
    this.areas.push({ kind, x: p.x, y: p.y, t, max: t, r, dmg, k });
  }
  shot(
    p: Point,
    a: number,
    k: number,
    dmg: number,
    speed: number,
    left = 1,
    charged = false,
    track = 0,
  ) {
    return this.shots.add({
      x: p.x,
      y: p.y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      k,
      dmg,
      left,
      charged,
      track,
      life: k < 0 ? 6 : 1.8,
      seen: [],
    });
  }
  hurt(amount: number) {
    const p = this.p;
    if (p.inv > 0 || this.practice || this.status !== "play") return;
    p.hp = Math.max(0, p.hp - amount);
    p.inv = 0.86;
    this.shake = 0.19;
    this.debris(p, 14, 160);
    if (!p.hp) {
      if (!this.bell && this.relic("fatal")) {
        this.bell = true;
        p.hp = 20;
        p.inv = this.freeze = this.relic("fatal");
        this.alert("最后的晚钟");
      } else {
        this.status = "dying";
        this.cancel();
        this.death = 0.85;
      }
    }
  }
  hit(e: Enemy, base: number, k: number, kb = 0, a = 0) {
    if (e.hp <= 0) return;
    const crit = Math.random() < 0.08 + 0.08 * this.up[6];
    if (e.k === 5 && this.core) return;
    const val = Math.round(
      base * (1 + this.up[0] * 0.15) * (crit ? 1.65 + 0.25 * this.up[7] : 1),
    );
    this.damage[k] += Math.min(val, e.hp);
    e.hp -= val;
    e.flash = 0.095;
    const resist = e.k === 5 ? 0.04 : e.k >= 3 ? 0.38 : 1;
    e.vx += Math.cos(a) * kb * resist;
    e.vy += Math.sin(a) * kb * resist;
    if (e.k < 4 && !e.dash && !e.wind)
      e.stun = Math.max(e.stun, 0.065 * resist);
    this.effect(
      crit ? "crit" : "number",
      e,
      0.52,
      0,
      rand(45) - 22,
      -54,
      String(val),
    );
    if (crit && this.time - this.lastFreeze > 0.24) {
      this.stop = 0.018;
      this.lastFreeze = this.time;
    }
    this.debris(e, 3);
    if (e.hp > 0) return;
    this.debris(e, 14, 155);
    this.kills++;
    if (e.k === 6) this.zone("fall", e, 0.9, 78, 14);
    if (e.k === 7 && this.enemies.items.length < 96)
      this.zone("split", e, 0.18, 30, 0);
    this.streak = this.time - this.lastKill < 2 ? this.streak + 1 : 1;
    this.lastKill = this.time;
    this.best = Math.max(this.best, this.streak);
    if (e.k !== 5) {
      this.drops.add({ x: e.x, y: e.y, xp: monsters[e.k].xp });
      this.effect("drop", e, 0.4, 28);
    }
    if (Math.random() < this.up[23] * 0.05)
      this.p.hp = Math.min(this.p.max, this.p.hp + 3);
    if (e.k === 5 && this.status === "play") {
      this.status = "won";
      this.cleared = 10;
    }
  }
  pulse(p: Point, r: number, dmg: number, k: number) {
    this.effect(k === 3 ? "ring" : "burst", p, 0.4, r);
    this.debris(p, 18, 300);
    for (const e of this.enemies.items)
      if (dist(p, e) < r + e.r)
        this.hit(e, dmg, k, k === 3 ? 720 : 185, angle(p, e));
  }
  pull(at: Point, r: number, dt: number) {
    const tick = this.time >= this.pullAt;
    if (tick) this.pullAt = this.time + 0.2;
    for (const e of this.enemies.items) {
      const d = dist(e, at);
      if (d > r + e.r || e.hp <= 0) continue;
      const f = clamp(
        (dt * (e.k === 5 ? 0 : e.k === 4 ? 65 : e.k === 3 ? 150 : 340)) /
          Math.max(d, 1),
      );
      e.x += (at.x - e.x) * f;
      e.y += (at.y - e.y) * f;
      this.confine(e, e.r);
      if (tick) this.hit(e, 8, 4);
    }
  }
  barrier(dt: number) {
    if (!this.guardActive) return;
    const p = this.guardPoint,
      r = this.guardRadius;
    for (const e of this.enemies.items) {
      // While charging, keep blocking shots without pushing targets out of the well.
      if (this.charge >= 0 || e.hp <= 0 || e.k === 4 || e.k === 5) continue;
      const d = dist(e, p),
        gap = r + e.r - d;
      if (gap <= 0) continue;
      const a = angle(p, e);
      const push = Math.min(gap, dt * (e.k === 3 ? 210 : 750));
      e.x += Math.cos(a) * push;
      e.y += Math.sin(a) * push;
      this.confine(e, e.r);
      e.dash = 0;
      if (e.k !== 3) {
        e.wind = 0;
        e.stun = Math.max(0.04, e.stun);
      }
    }
    if (this.up[25] && dist(this.p, p) <= r) {
      this.heal += dt * 4;
      if (this.heal >= 1) {
        this.heal--;
        this.p.hp = Math.min(this.p.max, this.p.hp + 1);
      }
    }
    this.guard -= dt;
    if (this.guard <= 0 && this.up[15]) this.pulse(p, r + 35, 76, 3);
  }
  cast(k: number, target: Point, q = 0) {
    if ((k !== 1 && k !== 2) || this.cd[k - 1] > 0) return false;
    if (k !== this.lastSkill && this.lastSkill) {
      const other = 2 - k;
      this.cd[other] = Math.max(0, this.cd[other] - this.relic("switch"));
      if (this.relic("combo"))
        this.zone(
          "meteor",
          this.nearest(target) ?? target,
          0.42,
          175,
          this.relic("combo"),
          7,
        );
    }
    this.lastSkill = k;
    this.lastCast = this.time;
    this.delays[k - 1] = this.cd[k - 1] =
      skills[k - 1][3] * (1 - 0.1 * this.up[8]) * this.relic("cooldown", 1);
    if (k === 1) {
      this.guard = this.guardDuration;
      this.guardPoint = { ...target };
      this.effect("ring", target, 0.3, this.guardRadius);
    } else {
      const r =
        (95 + 95 * q) * (1 + 0.15 * this.up[19]) * (this.up[27] ? 1.45 : 1);
      const damage =
        (50 + 145 * q) * (1 + 0.3 * this.up[19]) * (this.up[27] ? 1.65 : 1);
      this.pulse(target, r, damage, 4);
      this.shake = 0.12;
      if (this.up[17]) this.zone("echo", target, 0.38, r, damage * 0.5, 4);
      if (this.relic("collapse"))
        this.zone("echo", target, 0.68, r, damage * this.relic("collapse"), 4);
      if (this.up[26])
        this.zone("well", target, 3, this.pullRadius, damage * 0.85, 4);
    }
    if (Math.random() < this.relic("cast"))
      this.zone("meteor", target, 0.3, 155, 150, 7);
    return true;
  }
  control(input: Input, dt: number) {
    if (input.interact) this.interact();
    input.interact = false;
    const p = this.p,
      mag = Math.hypot(input.dx, input.dy) || 1,
      acc = 1 - Math.exp(-dt * 18),
      speed =
        193 *
        (1 + 0.1 * this.up[2]) *
        (this.practice ? 1 : this.terrainSpeed(p));
    p.vx += ((input.dx / mag) * speed - p.vx) * acc;
    p.vy += ((input.dy / mag) * speed - p.vy) * acc;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    this.confine(p, 12);
    if (!this.practice && p.hp < p.max)
      shrines.forEach((s, i) => {
        if (!this.fountains.includes(i) && dist(p, s) < 50) {
          this.fountains.push(i);
          p.hp = Math.min(p.max, p.hp + 30);
          this.effect("ring", p, 0.65, 120);
          this.alert("星泉 · 生命恢复");
        }
      });
    if (Math.abs(p.vx) > 10) p.face = Math.sign(p.vx);
    if (Math.hypot(p.vx, p.vy) > 10) p.walk += dt * 11;
    const e =
      this.auto <= 0 && !this.practice
        ? this.nearest(p, 1020, undefined, false, true)
        : undefined;
    if (this.auto <= 0 && e && !this.practice) {
      const charged = !!this.up[30] && ++this.starRounds % 3 === 0;
      const locked: number[] = [];
      for (let j = 0; j < this.volleySize; j++) {
        const target =
          j === 0 ? e : (this.nearest(p, 1020, locked, false, true) ?? e);
        locked.push(target.id);
        const a = angle(p, target),
          offset = (j - (this.volleySize - 1) / 2) * 10;
        const muzzle = {
          x: p.x - Math.sin(a) * offset,
          y: p.y + Math.cos(a) * offset,
        };
        const from =
          offset && !blocked(muzzle, 3) && lineClear(muzzle, target)
            ? muzzle
            : p;
        this.shot(
          from,
          angle(from, target),
          0,
          this.starDamage * (charged ? 2 : 1),
          700,
          1 + this.up[10] + (charged ? 2 : 0),
          charged,
        );
      }
      this.auto = this.starInterval;
      p.cast = 0.24;
      if (!input.dx) p.face = Math.sign(e.x - p.x) || 1;
    }
    this.hand.update(this, input, dt);
    this.barrier(dt);
    input.pressed.clear();
  }
  projectiles(dt: number) {
    for (const s of this.shots.items) {
      if (s.k < 0 && this.freeze > 0) continue;
      s.life -= dt;
      if (s.track > 0) {
        s.track -= dt;
        const a = angle(s, this.p);
        s.vx += (Math.cos(a) * 142 - s.vx) * dt * 2;
        s.vy += (Math.sin(a) * 142 - s.vy) * dt * 2;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (
        this.practice
          ? s.x < 25 || s.y < 30 || s.x > 1255 || s.y > 680
          : blocked(s, 3)
      ) {
        s.life = 0;
        this.effect("spark", s, 0.13, 4);
      }
      if (s.life <= 0) continue;
      if (s.k < 0) {
        if (this.guardActive && dist(s, this.guardPoint) <= this.guardRadius) {
          this.blocks++;
          if (!this.up[24]) {
            this.effect("spark", s, 0.25, 8);
            s.life = 0;
            continue;
          }
          this.reflects++;
          const e = this.nearest(s, 1020, undefined, false, true);
          const a = e ? angle(s, e) : Math.atan2(-s.vy, -s.vx);
          s.k = 3;
          s.vx = Math.cos(a) * 560;
          s.vy = Math.sin(a) * 560;
          s.dmg = 58;
          s.track = 0;
          s.life = 1.8;
          this.effect("spark", s, 0.24, 9);
          continue;
        }
        if (dist(s, this.p) < 15) {
          this.hurt(s.dmg);
          s.life = 0;
        }
        continue;
      }
      this.grid.near(s, (e) => {
        if (
          e.hp <= 0 ||
          s.left <= 0 ||
          s.seen.includes(e.id) ||
          dist(s, e) > e.r + 5
        )
          return;
        s.seen.push(e.id);
        const a = Math.atan2(s.vy, s.vx);
        if (
          s.k === 0 &&
          this.up[31] &&
          !(e.k === 5 && this.core) &&
          ++this.starHits >= drainHits
        ) {
          this.starHits = 0;
          if (this.p.hp > 0 && this.p.hp < this.p.max) {
            this.p.hp = Math.min(this.p.max, this.p.hp + 2);
            this.effect("ring", this.p, 0.3, 32);
          }
        }
        this.hit(e, s.dmg, s.k, 65, a);
        if (s.k === 0 && this.up[29] && s.seen.length === 1) {
          const radius = 88;
          this.effect("ring", s, 0.2, radius);
          for (const other of this.enemies.items) {
            if (
              other !== e &&
              other.hp > 0 &&
              dist(s, other) < radius + other.r &&
              lineClear(s, other)
            )
              this.hit(other, s.dmg * 0.5 * this.up[29], 0);
          }
        }
        if (!--s.left) s.life = 0;
      });
    }
    this.shots.prune((s) => s.life <= 0);
  }
  step(dt: number, input: Input) {
    if (this.status === "dying") {
      this.death -= dt;
      if (this.death <= 0) this.status = "lost";
      return;
    }
    if (this.status !== "play") return;
    if (this.stop > 0) {
      this.stop -= dt;
      return;
    }
    this.time += dt;
    this.freeze -= dt;
    this.auto -= dt;
    this.shake -= dt;
    this.p.cast -= dt;
    this.p.inv -= dt;
    if (this.core && (this.coreTime -= dt) <= 0) this.breakCore();
    this.banner -= dt;
    for (let i = 0; i < 2; i++) this.cd[i] = Math.max(0, this.cd[i] - dt);
    if (this.practice) {
      if (this.enemies.items.length < 8)
        this.spawn(
          this.serial % 4,
          640 + Math.cos(this.serial * 2.4) * 190,
          350 + Math.sin(this.serial * 2.4) * 145,
        );
    } else {
      wave(this, dt);
      if (this.status !== "play") return;
    }
    this.control(input, dt);
    if (!this.practice && this.freeze <= 0)
      for (const e of this.enemies.items) if (e.hp > 0) think(this, e, dt);
    this.grid.fill(this.enemies.items);
    zones(this, dt);
    this.projectiles(dt);
    this.enemies.prune((e) => e.hp <= 0);
    const radius = (99 + 30 * this.up[5]) * this.relic("collect", 1);
    for (const d of this.drops.items) {
      const r = dist(d, this.p);
      if (r < 19) {
        this.gainXP(d.xp);
        d.xp = 0;
        this.effect("collect", d, 0.22);
      } else if (r < radius) {
        const f = Math.min(1, (dt * (245 + 320 * (1 - r / radius))) / r);
        d.x += (this.p.x - d.x) * f;
        d.y += (this.p.y - d.y) * f;
      }
    }
    this.drops.prune((d) => !d.xp);
    for (const f of this.fx.items) {
      f.life -= dt;
      if (f.kind !== "bolt" && f.kind !== "trace") {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
      }
    }
    this.fx.prune((f) => f.life <= 0);
    if (
      !this.practice &&
      this.status === "play" &&
      this.time >= this.nextChoice &&
      this.xp >= this.need
    ) {
      this.xp -= this.need;
      this.level++;
      this.offer(false);
    }
  }
}
