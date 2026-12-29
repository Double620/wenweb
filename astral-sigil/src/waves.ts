import type { Game, Enemy } from "./combat";
import { angle, arena, clamp, dist, monsters, rand, tau } from "./catalog";
export function wave(g: Game, dt: number) {
  g.remaining -= dt;
  if (g.remaining <= 0) {
    if (g.wave === 10) {
      g.remaining = 0;
      g.hurt(999);
      if (g.status === "play") g.remaining = 5;
      return;
    }
    g.cleared = g.wave++;
    g.remaining = g.wave === 10 ? 150 : 54;
    g.spawnIn = 1;
    // Recover only a fraction of missed drops. Keep XP above the threshold
    // banked until the next choice window instead of chaining menus.
    let missed = 0;
    for (const d of g.drops.items) missed += d.xp;
    g.xp += Math.floor(missed * 0.4);
    g.nextRaid = 21;
    g.drops.clear();
    g.enemies.clear();
    g.areas = [];
    g.shots.clear();
    g.cancel();
    g.guard = 0;
    g.p.hp = Math.min(g.p.max, g.p.hp + 7);
    g.alert(g.wave === 10 ? "观星者 · 降临" : "第 " + g.wave + " 波");
    if (g.wave === 10) {
      g.spawn(5);
      g.p.hp = Math.max(g.p.hp, Math.ceil(g.p.max * 0.65));
    } else if (g.wave % 2 === 0) g.spawn(4);
    if (g.cleared % 2 === 0) g.offer(true);
  }
  if (g.wave === 10) return;
  if (g.wave >= 3 && (g.nextRaid -= dt) <= 0 && g.enemies.items.length < 76) {
    // Two flanks close in together. The far-side ranged enemy forces a route change.
    g.nextRaid = 22;
    const row = 155 + rand(395);
    for (const x of [90, 1190]) {
      if (Math.abs(x - g.p.x) < 240) continue;
      g.spawn(1, x, row);
      g.spawn(g.wave >= 6 ? 3 : 0, x, row + 42);
      g.spawn(0, x, row - 42);
    }
    g.spawn(2);
    if (g.wave >= 7) g.spawn(4);
    g.alert("两翼来袭");
  }
  g.spawnIn -= dt;
  if (g.spawnIn <= 0 && g.enemies.items.length < 92) {
    g.spawnIn = 1.42 - g.wave * 0.083;
    for (let j = 0; j < (g.wave >= 6 ? 3 : 2); j++) {
      const n = rand(1);
      if (g.wave >= 4 && n < 0.09) {
        g.spawn(6);
        continue;
      }
      if (g.wave >= 5 && n < 0.16) {
        g.spawn(7);
        continue;
      }
      g.spawn(
        n < 0.46 || g.wave === 1
          ? 0
          : n < 0.68 || g.wave === 2
            ? 1
            : n < 0.87 || g.wave === 3
              ? 2
              : 3,
      );
    }
  }
}
function volley(
  g: Game,
  e: Enemy,
  n: number,
  a: number,
  step: number,
  speed: number,
  track = 0,
) {
  for (let j = 0; j < n; j++)
    g.shot(
      e,
      a + step * (j - (n - 1) / 2),
      -1,
      e.k === 5 ? 12 : 8,
      speed,
      1,
      false,
      track,
    );
}
function boss(g: Game, e: Enemy, dt: number) {
  const phase = e.hp > (e.max * 2) / 3 ? 1 : e.hp > e.max / 3 ? 2 : 3;
  if (phase !== e.phase) {
    e.phase = phase;
    e.timer = 1.3;
    e.wind = e.dash = e.attack = 0;
    g.core = {
      x: e.x + (e.x > 640 ? -155 : 155),
      y: e.y + (e.y > 355 ? -85 : 85),
      r: 25,
    };
    g.coreTime = 12;
    g.alert("用手击碎护盾核心");
    g.effect("ring", e, 0.65, 175);
  }
  if (e.timer <= 0 && e.wind <= 0 && e.dash <= 0) {
    e.wind = 0.8;
    e.dir = angle(e, g.p);
    e.attack++;
    if (phase === 1 || phase === 2)
      g.zone("fall", g.p, 1.28, phase === 1 ? 76 : 96, 21);
    if (phase === 3 && e.attack % 3 === 1) g.zone("gravity", g.p, 3.6, 202, 23);
  }
  if (e.wind > 0) {
    e.wind -= dt;
    if (e.wind <= 0) {
      e.timer = phase === 1 ? 1.9 : phase === 2 ? 1.5 : 1.15;
      if (phase === 1) volley(g, e, 5, e.dir, 0.28, 146, 1);
      if (phase === 2) {
        if (e.attack % 2) for (let i = 0; i < 3; i++) g.spawn(i === 2 ? 1 : 0);
        for (let i = 0; i < 5; i++)
          g.zone("spiral", e, 0.05 + i * 0.16, e.attack + i * 0.17, 11);
      }
      if (phase === 3) {
        volley(g, e, 14, e.attack * 0.57, tau / 14, 178);
        if (e.attack % 2 === 0) e.dash = 0.39;
      }
    }
  }
}
export function think(g: Game, e: Enemy, dt: number) {
  const p = g.p,
    m = monsters[e.k],
    r = dist(e, p),
    a = angle(e, p),
    k = e.k;
  e.flash -= dt;
  e.stun -= dt;
  const drag = Math.exp(-dt * 6);
  e.x += e.vx * dt;
  e.y += e.vy * dt;
  e.vx *= drag;
  e.vy *= drag;
  arena(e);
  if (e.stun > 0) return;
  e.timer -= dt;
  let speed = m.speed * (1.06 + g.wave * 0.031);
  if (e.chill > g.time) speed *= 0.6;
  if (k === 6 && r < e.r + 20) {
    e.hp = 0;
    g.zone("fall", e, 0.85, 82, 14);
    return;
  }
  if (k === 5) boss(g, e, dt);
  else if (e.wind > 0) {
    e.wind -= dt;
    if (e.wind <= 0) {
      if (k === 0 || k === 3 || k === 7) {
        if (r < e.r + (k !== 3 ? 25 : 48)) g.hurt(m.hit);
        g.effect("ring", e, 0.22, k !== 3 ? 35 : 68);
        e.timer = k !== 3 ? 0.8 : 1.5;
      }
      if (k === 1) {
        e.dash = 0.42;
        e.timer = 2.5;
      }
      if (k === 2) {
        volley(g, e, 3, e.dir, 0.22, 174);
        e.timer = 2.55 + rand(0.65);
      }
      if (k === 4) {
        volley(g, e, 10, e.dir, tau / 10, 128);
        g.zone("fall", p, 1.1, 96, 18);
        e.timer = 3.1;
      }
    }
  } else if (
    k !== 6 &&
    (k === 0 || k === 3 || k === 7
      ? r < e.r + (k !== 3 ? 16 : 35) && e.timer <= 0
      : e.timer <= 0 && (k !== 1 || r < 365))
  ) {
    e.dir = a;
    e.wind = k === 0 || k === 7 ? 0.26 : k === 3 ? 0.68 : k === 1 ? 0.57 : 0.72;
  }
  if (k === 2) speed *= r > 300 ? 1 : r < 220 ? -0.8 : 0;
  if (k === 5 && r < 170) speed = 0;
  if (k === 0 || k === 3 || k === 7) {
    if (r < e.r + 9) speed = 0;
    if (r < e.r + 9 && e.timer > 0) e.timer = Math.min(e.timer, 0.26);
  }
  if (e.wind > 0) speed = 0;
  if (e.dash > 0) {
    e.dash -= dt;
    speed = k === 5 ? 830 : 612;
    if (r < e.r + 11) g.hurt(m.hit);
  }
  const dir = e.dash > 0 ? e.dir : a;
  e.x += Math.cos(dir) * speed * dt;
  e.y += Math.sin(dir) * speed * dt;
  if (!e.dash)
    g.grid.near(e, (b) => {
      if (e === b) return;
      const d = dist(b, e),
        over = (e.r + b.r) * 0.82 - d;
      if (over > 0 && d > 0.01) {
        const f = (over * dt * 5) / d;
        e.x += (e.x - b.x) * f;
        e.y += (e.y - b.y) * f;
      }
    });
  arena(e);
}
export function zones(g: Game, dt: number) {
  for (let i = g.areas.length - 1; i >= 0; i--) {
    const z = g.areas[i],
      kind = z.kind;
    if (g.freeze > 0 && ["fall", "gravity", "spiral"].includes(kind)) continue;
    z.t -= dt;
    if (kind === "trail")
      for (const e of g.enemies.items) {
        if (e.hp > 0 && e.trailHit <= g.time && dist(e, z) < z.r + e.r) {
          e.trailHit = g.time + 0.25;
          g.hit(e, z.dmg, 5);
        }
      }
    if (kind === "well")
      for (const e of g.enemies.items) {
        const r = dist(e, z);
        if (r > z.r || e.k === 5) continue;
        const f = clamp(
          (dt * (e.k === 5 ? 18 : e.k >= 3 ? 106 : 235)) / Math.max(1, r),
        );
        e.x += (z.x - e.x) * f;
        e.y += (z.y - e.y) * f;
        arena(e);
      }
    if (kind === "gravity" && z.t < 2.8 && dist(z, g.p) < z.r) {
      g.p.x += (z.x - g.p.x) * dt * 0.9;
      g.p.y += (z.y - g.p.y) * dt * 0.9;
      arena(g.p, 8);
    }
    if (z.t > 0) continue;
    g.areas.splice(i, 1);
    if (kind === "well" || kind === "echo" || kind === "meteor") {
      g.pulse(z, z.r, z.dmg, z.k);
    } else if (kind === "fall" || kind === "gravity") {
      const radius = kind === "gravity" ? 86 : z.r;
      if (dist(z, g.p) < radius + 7) g.hurt(z.dmg);
      g.effect("burst", z, 0.36, radius);
      g.debris(z, 16);
    } else if (kind === "spiral") {
      for (let j = 0; j < 6; j++)
        g.shot(z, z.r + (j * tau) / 6, -1, z.dmg, 165);
    } else if (kind === "split" && g.enemies.items.length < 95) {
      for (const sign of [-1, 1]) {
        const child = g.spawn(0, z.x + sign * 19, z.y);
        arena(child);
        child.hp = child.max = Math.ceil(child.max * 0.65);
      }
    }
  }
}
