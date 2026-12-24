import {
  skills,
  monsters,
  upgrades,
  relics,
  Point,
  angle,
  dist,
  arena,
  clamp,
  rand,
  tau,
} from "./catalog";
import { think, wave, zones } from "./waves";
import { AstralHand } from "./hand";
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
  thrown: number;
  attack: number;
  seen: number[];
};
type Shot = Body & {
  life: number;
  k: number;
  dmg: number;
  left: number;
  split: boolean;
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
  cells = Array.from({ length: 22 * 14 }, () => [] as Enemy[]);
  fill(enemies: Enemy[]) {
    for (const c of this.cells) c.length = 0;
    for (const e of enemies) this.cells[(e.x >> 6) + 22 * (e.y >> 6)]?.push(e);
  }
  near(p: Point, cb: (e: Enemy) => void) {
    const i = (p.x >> 6) + 22 * (p.y >> 6);
    for (let y = i - 22; y <= i + 22; y += 22)
      for (let x = y - 1; x <= y + 1; x++) {
        const list = this.cells[x];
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
  magic: boolean;
  gesture: string;
  trackingGap?: boolean;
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
  damage = Array(8).fill(0) as number[];
  cd = [0, 0, 0, 0, 0];
  delays = [0, 0, 0, 0, 0];
  auto = 0;
  charge = -1;
  source = "";
  switchBuff = 0;
  history: number[] = [];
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
  sigils: number[] = [];
  sigilUntil = 0;
  combos = 0;
  ward = 0;
  reflects = 0;
  guard = 0;
  guardPoint = { x: 0, y: 0 };
  get guardActive() {
    return this.guard > 0 && this.hand.prev === "张掌";
  }
  attune(k: number, at: Point) {
    if (this.time >= this.sigilUntil) this.sigils = [];
    if (this.sigils.includes(k)) return;
    if (!this.sigils.length) this.sigilUntil = this.time + 6;
    this.sigils.push(k);
    if (this.sigils.length === 3) {
      this.combos++;
      this.ward = 1.6;
      this.sigils = [];
      this.sigilUntil = 0;
      this.zone("meteor", this.nearest(at, 190) ?? at, 0.32, 172, 175, 7);
      this.alert("三印共鸣 · 星陨护体");
    }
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
  death = 0;
  message = "";
  banner = 0;
  practice = false;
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
    Object.assign(g, d);
    g.grid.fill(g.enemies.items);
    g.cancel();
    return g;
  }
  version = 1;
  get need() {
    return Math.round(26 + 16 * this.level + 0.45 * this.level * this.level);
  }
  get maxCharge() {
    return 2 * (1 - 0.2 * this.up[16]);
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
    this.guard = 0;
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
    this.nextChoice = Math.max(
      this.nextChoice,
      this.time + (this.reward ? 8 : 15),
    );
    this.choices = [];
    this.reward = false;
    this.status = "play";
    this.p.inv = Math.max(this.p.inv, 0.65);
  }
  offer(reward = false, magic = true) {
    const bag = reward
      ? relics
          .map((_, i) => i)
          .filter(
            (i) =>
              !this.artifacts.includes(i) &&
              relics[i].min <= this.cleared &&
              (magic || i !== 6),
          )
      : this.up
          .map((_, i) => i)
          .filter(
            (i) =>
              this.up[i] < upgrades[i][2] &&
              (i !== 4 || this.p.hp < this.p.max) &&
              (magic || i < 20 || i > 21),
          );
    if (!bag.length) return;
    this.choices = [];
    while (bag.length && this.choices.length < 3)
      this.choices.push(bag.splice(Math.floor(rand(bag.length)), 1)[0]);
    this.status = "pick";
    this.reward = reward;
    this.cancel();
  }
  spawn(k: number, x?: number, y?: number) {
    const m = monsters[k],
      p = this.p;
    if (x === undefined || y === undefined) {
      do {
        const side = Math.floor(rand(4));
        x = side < 2 ? 82 + side * 1116 : 90 + rand(1100);
        y = side >= 2 ? 95 + (side - 2) * 524 : 100 + rand(510);
      } while (Math.hypot(p.x - x, p.y - y) < 305);
    }
    const hp = Math.round(m.hp * (k === 5 ? 1 : 1 + (this.wave - 1) * 0.085));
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
      thrown: 0,
      attack: 0,
      seen: [],
    });
  }
  nearest(p: Point, r = 2000, exclude?: number[], ordinary = false) {
    let found: Enemy | undefined;
    for (const e of this.enemies.items) {
      if (e.hp <= 0 || exclude?.includes(e.id) || (ordinary && e.k >= 4))
        continue;
      const d = dist(p, e);
      if (d < r) {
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
    split = false,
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
      split,
      track,
      life: k < 0 ? 6 : 1.8,
      seen: [],
    });
  }
  hurt(amount: number) {
    const p = this.p;
    if (p.inv > 0 || this.practice || this.status !== "play") return;
    if (this.ward > 0 && amount < 999) {
      this.ward = 0;
      p.inv = 0.48;
      this.effect("ring", p, 0.26, 62);
      return;
    }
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
    const factor =
      e.k === 5 && k === 1 && this.up[9] ? 1 / (1 + 0.65 * this.up[9]) : 1;
    const val = Math.round(
      factor *
        base *
        (1 + this.up[0] * 0.15) *
        (crit ? 1.65 + 0.25 * this.up[7] : 1) *
        (this.switchBuff > 0 ? 1 + this.up[22] * 0.2 : 1),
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
    if (crit) this.stop = 0.028;
    this.debris(e, 3);
    if (e.hp > 0) return;
    this.debris(e, 14, 155);
    this.kills++;
    this.streak = this.time - this.lastKill < 2 ? this.streak + 1 : 1;
    this.lastKill = this.time;
    this.best = Math.max(this.best, this.streak);
    if (e.k !== 5) this.drops.add({ x: e.x, y: e.y, xp: monsters[e.k].xp });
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
  spell(k: number, target: Point, q = 0, guided = false) {
    const p = this.p;
    let e = (guided ? this.nearest(target, 155) : undefined) ?? this.nearest(p);
    if (k === 1) {
      const n = 1 + this.up[9],
        a = e ? angle(p, e) : angle(p, target);
      for (let j = 0; j < n; j++)
        this.shot(
          p,
          a + (j - (n - 1) / 2) * 0.115,
          1,
          23,
          740,
          3 + 2 * this.up[10],
          !!this.up[11],
        );
    } else if (k === 2) {
      let from: Point = p;
      const seen: number[] = [];
      for (let i = 0; e && i < 5 + 3 * this.up[12]; i++) {
        seen.push(e.id);
        this.effect("bolt", from, 0.22, 0, e.x - from.x, e.y - from.y);
        this.hit(e, guided ? 52 : 41, 2);
        if (this.up[13] && e.k !== 5) e.stun = 1;
        from = e;
        e = this.nearest(e, 380, seen);
      }
    } else if (k === 3) {
      const r = 154 * (1 + 0.25 * this.up[14]);
      this.pulse(p, r, 38, 3);
      if (this.up[15]) this.zone("echo", p, 0.45, r, 38, 3);
    } else if (k === 4) {
      const r = 104 + q * 172,
        d = 42 + q * 128;
      this.pulse(p, r, d, 4);
      if (guided && q >= 0.75)
        this.zone("meteor", target, 0.28, 126, d * 0.75, 4);
      this.shake = 0.12;
      if (this.up[17]) this.zone("echo", p, 0.38, r, d * 0.6, 4);
    } else if (k === 5)
      this.zone(
        "well",
        target,
        3 + this.up[18],
        185 * (1 + 0.3 * this.up[19]),
        116,
        5,
      );
  }
  cast(k: number, target: Point, q = 0, guided = false, inscribe = true) {
    if (this.cd[k - 1] > 0 || ((k === 1 || k === 2) && !this.nearest(this.p)))
      return false;
    if (k !== this.lastSkill && this.lastSkill) {
      if (this.time - this.lastCast <= 3) this.switchBuff = 3;
      const cut = this.relic("switch");
      for (let i = 0; i < 5; i++)
        if (i !== k - 1) this.cd[i] = Math.max(0, this.cd[i] - cut);
    }
    this.lastCast = this.time;
    this.lastSkill = k;
    this.delays[k - 1] = this.cd[k - 1] =
      skills[k - 1][3] * (1 - 0.1 * this.up[8]) * this.relic("cooldown", 1);
    this.p.cast = 0.24;
    if (guided) {
      if (inscribe) this.attune(k, target);
      if (k === 3) this.guard = 1.6;
    }
    this.spell(k, target, q, guided);
    if (Math.random() < this.relic("cast"))
      this.zone("twin", target, 0.18, 0, q, k);
    this.history.push(k);
    if (this.history.length > 3) this.history.shift();
    if (this.relic("combo") && new Set(this.history).size === 3) {
      this.history = [];
      this.zone(
        "meteor",
        this.nearest(this.p) ?? this.p,
        0.42,
        175,
        this.relic("combo"),
        7,
      );
    }
    return true;
  }
  control(input: Input, dt: number) {
    const p = this.p,
      mag = Math.hypot(input.dx, input.dy) || 1,
      acc = 1 - Math.exp(-dt * 18),
      speed = 193 * (1 + 0.1 * this.up[2]);
    p.vx += ((input.dx / mag) * speed - p.vx) * acc;
    p.vy += ((input.dy / mag) * speed - p.vy) * acc;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    arena(p, 8);
    if (Math.abs(p.vx) > 10) p.face = Math.sign(p.vx);
    if (Math.hypot(p.vx, p.vy) > 10) p.walk += dt * 11;
    const e = this.nearest(p);
    if (this.auto <= 0 && e && !this.practice) {
      this.shot(p, angle(p, e), 0, 16, 575);
      this.auto = 0.54 / (1 + 0.12 * this.up[1]);
      if (!input.dx) p.face = Math.sign(e.x - p.x) || 1;
    }
    this.hand.update(this, input, dt);
    if (input.held.has(1) || input.pressed.has(1)) this.cast(1, input.aim);
    for (const k of [2, 3, 5])
      if (input.pressed.has(k)) this.cast(k, input.aim);
    if (
      this.charge < 0 &&
      this.cd[3] <= 0 &&
      (input.held.has(4) || input.pressed.has(4))
    ) {
      this.charge = 0;
      this.source = "key";
    }
    if (this.charge >= 0) {
      this.charge = clamp(this.charge + dt / this.maxCharge);
      if (this.source === "key" && !input.held.has(4)) {
        this.cast(4, p, this.charge);
        this.charge = -1;
      }
    }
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
      if (s.x < 25 || s.y < 30 || s.x > 1255 || s.y > 680) s.life = 0;
      if (s.life <= 0) continue;
      if (s.k < 0) {
        if (this.guardActive && dist(s, this.guardPoint) < 90) {
          this.reflects++;
          const e = this.nearest(s);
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
        if (s.left <= 0 || s.seen.includes(e.id) || dist(s, e) > e.r + 5)
          return;
        s.seen.push(e.id);
        const a = Math.atan2(s.vy, s.vx);
        this.hit(e, s.dmg, s.k, 65, a);
        if (s.split) {
          s.split = false;
          for (const off of [-0.55, 0.55]) {
            const shard = this.shot(s, a + off, 1, 13, 520);
            shard.life = 0.48;
            shard.seen.push(e.id);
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
    this.switchBuff -= dt;
    this.ward -= dt;
    this.guard -= dt;
    if (this.time >= this.sigilUntil && this.sigils.length) this.sigils = [];
    this.banner -= dt;
    for (let i = 0; i < 5; i++) this.cd[i] = Math.max(0, this.cd[i] - dt);
    if (this.practice) {
      if (this.enemies.items.length < 8)
        this.spawn(
          this.serial % 4,
          640 + Math.cos(this.serial * 2.4) * 190,
          350 + Math.sin(this.serial * 2.4) * 145,
        );
    } else {
      wave(this, dt, input.magic);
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
        this.xp += d.xp;
        d.xp = 0;
        this.effect("spark", d, 0.22, 10);
      } else if (r < radius) {
        const f = Math.min(1, (dt * (245 + 320 * (1 - r / radius))) / r);
        d.x += (this.p.x - d.x) * f;
        d.y += (this.p.y - d.y) * f;
      }
    }
    this.drops.prune((d) => !d.xp);
    for (const f of this.fx.items) {
      f.life -= dt;
      if (f.kind !== "bolt") {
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
      this.offer(false, input.magic);
    }
  }
}
