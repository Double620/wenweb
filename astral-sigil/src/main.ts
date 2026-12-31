import { atlas } from "./atlas";
import { Game, idle } from "./combat";
import {
  defaults,
  skills,
  relics,
  attacks,
  upgrades,
  clock,
  pad,
  clamp,
  arena,
} from "./catalog";
import { LoadingScreen } from "./loading";
import { Camera } from "./camera";
import { ambient } from "./ambient";
import { draw, bones } from "./render";
import { sketch } from "./manuscript";
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const field = $<HTMLCanvasElement>("field"),
  ctx = field.getContext("2d")!,
  scene = $("scene"),
  ui = $("ui");
const prefix = "astral-sigil.v1.";
function read(key: string) {
  try {
    return localStorage.getItem(prefix + key);
  } catch {
    return null;
  }
}
function put(key: string, val: unknown) {
  try {
    if (val === null) localStorage.removeItem(prefix + key);
    else localStorage.setItem(prefix + key, JSON.stringify(val));
    return true;
  } catch {
    return false;
  }
}
function obj(key: string) {
  try {
    return JSON.parse(read(key) || "{}");
  } catch {
    return {};
  }
}
const opt = { ...defaults, ...obj("settings") },
  cam = new Camera(
    () => opt.confirm,
    () => opt.reversed,
  );
const loader = new LoadingScreen(cam);
const poses = ["张掌", "握拳"];
type Page =
  | "home"
  | "cal"
  | "play"
  | "pick"
  | "pause"
  | "settings"
  | "build"
  | "map"
  | "lesson"
  | "report";
let page: Page = "home",
  back: Page = "home",
  game = new Game(true),
  input = idle(),
  keys = new Set<string>(),
  savedAt = 0;
let cal = 0,
  manualHand = false,
  hold = 0,
  lesson = 1,
  trial = 0,
  menuIndex = 0,
  storageOK = true;
function save() {
  if (!game.practice && ["play", "pick"].includes(game.status))
    storageOK = put("save", game);
}
function resetInput() {
  manualHand = false;
  keys.clear();
  input = idle();
  game.cancel();
}
function screen(name: Page, html: string) {
  const keepMovement =
    (page === "play" && name === "pick") ||
    (page === "pick" && name === "play");
  const movement = keepMovement ? new Set(keys) : new Set<string>();

  const aim = input.aim;
  page = name;
  scene.hidden =
    !["home", "cal", "lesson"].includes(name) &&
    !(name === "settings" && back === "home");
  field.hidden = !scene.hidden;
  ui.innerHTML = html;
  resetInput();
  keys = movement;
  input.aim = aim;

  const menu = ui.querySelectorAll<HTMLElement>(".menu>*");
  menu.forEach((b, i) => {
    b.onpointerenter = b.onfocus = () => select(i);
  });
  select(0);
}
function select(i: number) {
  const buttons = ui.querySelectorAll(".menu>*");
  if (!buttons.length) return;
  menuIndex = (i + buttons.length) % buttons.length;
  buttons.forEach((b, j) => b.classList.toggle("on", menuIndex === j));
}
const btn = (id: string, label: string, cls = "") =>
  '<button data-do="' + id + '" class="' + cls + '">' + label + "</button>";
const header = (title: string, action = "home", label = "返回") =>
  "<header><h2>" + title + "</h2>" + btn(action, label) + "</header>";
const startBtn = () => btn("start", "开始游戏");
const ornament =
  '<svg class="ornament" viewBox="0 0 320 20" fill="none" stroke="#c5a46d"><path d="M0 10H131L140 7L149 10L140 13L131 10 M171 10L180 7L189 10L180 13L171 10H320"/><path fill="#c5a46d" stroke="none" d="M160 0L162 8L171 10L162 12L160 20L158 12L149 10L158 8Z"/><circle cx="160" cy="10" r="6"/></svg>';
function home() {
  cam.stop();
  screen(
    "home",
    '<section class="home"><h1>ASTRAL<span>SIGIL</span></h1>' +
      ornament +
      '<nav class="menu">' +
      (read("save") ? btn("continue", "继续游戏") : "") +
      startBtn() +
      btn("lesson", "操作教学") +
      btn("settings", "游戏设置") +
      '<a href="../#home">返回主页</a></nav></section><small class="version">v 2.3.0</small>',
  );
}
function calibration() {
  cal = hold = 0;
  screen(
    "cal",
    '<section class="sheet cal">' +
      header("手势校准", "home", "返回主菜单") +
      '<div class="split"><figure><canvas id="camera" width="720" height="540"></canvas><div class="row"><span id="note" aria-live="polite"></span>' +
      btn("mirror", "切换镜像") +
      btn("camera", "开启摄像头", "action") +
      '</div></figure><div><em id="steps"></em><h3 id="ask"></h3><p id="tip"></p><div class="track"><i id="progress"></i></div><div class="row">识别手势<b id="pose">—</b></div><div class="row">确认进度<b id="stable">—</b></div><div class="row">识别帧率与耗时<b id="stats">—</b></div><div class="row">手掌位置<b id="coords">—</b></div><footer>' +
      btn("enter", "校准完成，进入战斗", "action") +
      btn("direct", "跳过校准，使用手势", "action") +
      btn("skip", "使用鼠标和键盘") +
      "</footer><small>WASD 移动，按 H 让魔法之手自动护航。按 1 开盾，按住 2 聚怪，松开引爆。</small></div></div></section>",
  );
  ui.querySelector<HTMLButtonElement>("[data-do=enter]")!.hidden = true;
}
function monitor(dt: number) {
  const rec = cam.rec,
    points = rec.points;
  const camera = ui.querySelector<HTMLButtonElement>("[data-do=camera]")!;
  camera.textContent = cam.active ? "关闭摄像头" : "开启摄像头";
  $("note").textContent = points.length
    ? (rec.tracking ? rec.stable || "正在识别" : "重新追踪") +
      " · 确认进度 " +
      Math.floor(rec.progress * 100) +
      "%"
    : cam.note;
  if (page !== "cal") return;
  ui.querySelector<HTMLButtonElement>("[data-do=direct]")!.hidden =
    !cam.ready || cal === poses.length;
  const mirror = ui.querySelector<HTMLButtonElement>("[data-do=mirror]")!;
  mirror.hidden = !cam.authorized;
  mirror.textContent = opt.reversed ? "恢复镜像" : "切换镜像";
  const c = $<HTMLCanvasElement>("camera").getContext("2d")!;
  c.clearRect(0, 0, 720, 540);
  if (cam.authorized && cam.video.readyState >= 2) {
    const w = Math.min(
        720,
        (540 * cam.video.videoWidth) / cam.video.videoHeight,
      ),
      h = (w * cam.video.videoHeight) / cam.video.videoWidth;
    c.save();
    c.filter = "grayscale(1) brightness(.78)";
    c.translate(360, 270);
    c.scale(opt.reversed ? 1 : -1, 1);
    c.drawImage(cam.video, -w / 2, -h / 2, w, h);
    c.restore();
    bones(c, points, { x: 360, y: 270 }, w, h);
  } else {
    c.textAlign = "center";
    c.fillStyle = "#c5a46d";
    c.font = '24px "Noto Sans SC"';
    c.fillText("右手识别区", 360, 267);
    c.font = '17px "Noto Sans SC"';
    c.fillStyle = "#aaa6af";
    c.fillText("开启摄像头后，右手掌心朝向镜头", 360, 312);
  }
  if (
    cal < poses.length &&
    rec.stable === poses[cal] &&
    rec.candidate === rec.stable
  ) {
    if (rec.tracking) hold += dt;
  } else hold = 0;
  if (hold >= 0.4) {
    cal++;
    hold = 0;
  }
  $("steps").textContent = "校准进度   " + cal + " / 2";
  $("ask").textContent = ["请张开五指", "请握拳", "校准完成"][cal];
  $("tip").textContent = [
    "保持张掌片刻，屏障会跟随掌心移动，拦截敌弹并推开普通敌人。",
    "握拳聚拢敌人，松开引爆。张掌松拳不会同时开盾，放松手指后可再次张掌。",
    "请先放松右手。挥动整只手扫过敌人，指尖伤害更高。人物会自动向近敌发射星弹。",
  ][cal];
  $("progress").style.width = (cal + hold / 0.4) * 50 + "%";
  $("pose").textContent = !rec.tracking ? "—" : rec.stable || "正在确认";
  $("stats").textContent = cam.ready ? cam.stats : "—";
  $("stable").textContent = rec.tracking
    ? Math.floor(rec.progress * 100) + "%"
    : "—";
  $("coords").textContent = points.length
    ? Math.round(rec.pos.x) + " , " + Math.round(rec.pos.y)
    : "—";
  ui.querySelector<HTMLButtonElement>("[data-do=enter]")!.hidden =
    cal !== poses.length || !cam.ready;
}
function run(g: Game) {
  game = g;
  savedAt = g.time;
  draw(ctx, g, cam, opt);
  if (g.status === "pick") return pick();
  screen(
    "play",
    '<button id="escort" data-do="escort" aria-pressed="' +
      g.escort +
      '">护航　H</button><button id="showMap" data-do="map">地图　M</button><button id="pause" data-do="pause" aria-label="暂停游戏">暂停</button>',
  );
  save();
}
function toggleMap() {
  if (page === "map") {
    $("atlas").remove();
    page = "play";
    ui.querySelectorAll("button").forEach((b) => (b.hidden = false));
    return;
  }
  if (page !== "play" || game.status !== "play") return;
  keys.clear();
  input.pressed.clear();
  input.interact = false;
  save();
  page = "map";
  ui.querySelectorAll("button").forEach((b) => (b.hidden = true));
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  canvas.id = "atlas";
  canvas.dataset.do = "map";
  canvas.setAttribute("aria-label", "观星台全图，点击或按 M 返回战斗");
  ui.appendChild(canvas);
  atlas(canvas, game);
}
function pause() {
  if (game.status !== "play") return;
  screen(
    "pause",
    '<section class="sheet veil side"><section><em>第 ' +
      game.wave +
      " 波　 /　" +
      clock(game.time) +
      '</em><h2>战斗暂停</h2><nav class="menu">' +
      btn("resume", "继续游戏") +
      btn("build", "查看当前构筑") +
      btn("settings", "游戏设置") +
      btn("restart", "重新开始") +
      btn("home", "返回主菜单") +
      '</nav><p id="saveNote"></p></section></section>',
  );
  save();
  $("saveNote").textContent = storageOK
    ? "已保存当前进度"
    : "本地存储不可用，离开将丢失进度";
}
function pick() {
  const g = game;
  const evolution =
    !g.reward && g.choices.length === 2 && [24, 26, 30].includes(g.choices[0]);
  const describe = (id: number) => {
    if (g.reward) return relics[id].desc;
    if (id === 9)
      return (
        "每轮 " +
        g.volleySize +
        " → " +
        (g.volleySize + 1) +
        " 发，分射近敌或集火单体。升满可进化"
      );
    if (id === 28)
      return "单发基础伤害 " + g.starDamage + " → " + (g.starDamage + 6);
    if (id === 29)
      return "首次命中对周围其他敌人造成 " + (g.up[id] + 1) * 50 + "% 溅射伤害";
    return upgrades[id][1];
  };
  screen(
    "pick",
    '<section class="sheet pick"><header><h2>' +
      (g.reward
        ? "选择遗物"
        : evolution
          ? g.choices[0] === 30
            ? "选择星弹进化"
            : "选择技能进化"
          : "选择强化") +
      "</h2><em>等级 " +
      pad(g.level) +
      "　 /　 第 " +
      pad(g.wave) +
      " 波</em></header>" +
      g.choices
        .map((id, i) => {
          const u = upgrades[id],
            a = relics[id];
          return (
            '<button class="choice" data-do="pick' +
            i +
            '"><b>' +
            pad(i + 1) +
            "</b><span>" +
            (g.reward ? a.name : u[0]) +
            "</span><p>" +
            describe(id) +
            "</p><small>" +
            (g.reward
              ? "独有"
              : evolution
                ? "二选一"
                : g.up[id] + " → " + (g.up[id] + 1) + " / " + u[2]) +
            "</small></button>"
          );
        })
        .join("") +
      "<footer><small>星弹每轮 " +
      g.volleySize +
      " 发　 /　 间隔 " +
      g.starInterval.toFixed(2) +
      " 秒　 /　 按数字键或点击选择</small></footer></section>",
  );
  save();
}
function settings() {
  const rows = [
    ["shake", "屏幕震动"],
    ["damage", "伤害数字"],
    ["bones", "手部骨骼"],
    ["hand", "用摄像头控制手部"],
    ["reversed", "摄像头已镜像"],
  ];
  screen(
    "settings",
    '<section class="sheet side"><section>' +
      header("游戏设置", "back") +
      rows
        .map(([key, label]) =>
          btn(
            "toggle" + key,
            label + "<b>" + (opt[key] ? "开" : "关") + "</b>",
            "row",
          ),
        )
        .join("") +
      '<label class="row">手势确认时间<input id="delay" type="range" min="80" max="400" step="10" value="' +
      opt.confirm +
      '"><b id="ms">' +
      opt.confirm +
      " 毫秒</b></label>" +
      btn(
        "full",
        "全屏模式<b>" + (document.fullscreenElement ? "退出" : "进入") + "</b>",
        "row",
      ) +
      (back === "pause"
        ? btn(
            "camera",
            "摄像头<b>" + (cam.active ? "关闭" : "开启") + "</b>",
            "row",
          )
        : "") +
      "<footer><small>若右手被持续认作左手，请切换「摄像头已镜像」。</small></footer></section></section>",
  );
  $("delay").oninput = (e) => {
    opt.confirm = Number((e.target as HTMLInputElement).value);
    $("ms").textContent = opt.confirm + " 毫秒";
    put("settings", opt);
  };
}
function tutorial() {
  game = new Game(true);
  lesson = 1;
  trial = 0;
  screen(
    "lesson",
    '<section class="sheet">' +
      header("术士手稿", "home", "返回主菜单") +
      '<div class="lesson"><div class="lessonList"><h3>魔法之手</h3><p>用右手、鼠标或方向键扫过敌人。掌心和五指都能攻击，指尖伤害更高。战斗时放下手可自动护航，抬手接管。按 H 锁定护航，再按一次解除。</p>' +
      skills
        .map((s, i) =>
          btn(
            "try" + (i + 1),
            "<em>" +
              pad(i + 1) +
              "</em>" +
              sketch(i + 3) +
              "<span>" +
              s[0] +
              "　·　" +
              s[1] +
              "<small>" +
              s[2] +
              "</small></span>",
          ),
        )
        .join("") +
      '</div><section><h3>试炼场</h3><canvas id="demo" width="1280" height="720"></canvas><p>WASD 移动，靠近青色碎片拾取经验。战斗中按 E 开箱、引爆晶簇或冻结浅水，按 M 查看全图。</p><p>点击左页试法，或按 1 开盾、按住 2 聚怪。手势施法后放松手指再做下一次动作。两项技能各强化三次后可选择进化。</p><footer>' +
      btn("camera", "开启摄像头", "action") +
      '<small id="note"></small></footer></section></div></section>',
  );
}
function report(final: boolean) {
  const g = game,
    won = g.status === "won",
    best = obj("best");
  if (final) {
    cam.stop();
    put("save", null);
    best.wave = Math.max(best.wave || 0, g.cleared);
    best.time = Math.max(best.time || 0, g.time);
    best.kills = Math.max(best.kills || 0, g.kills);
    put("best", best);
  }
  const result =
    final && !won
      ? g.boss
        ? "观星者剩余 " + Math.ceil((g.boss.hp * 100) / g.boss.max) + "% 生命"
        : "第 " + pad(g.wave) + " 波还剩 " + Math.ceil(g.remaining) + " 秒"
      : "已通过 " + pad(g.cleared) + " 波";
  const title = final ? (won ? "观星台守住了" : "星火熄灭") : "当前构筑";
  screen(
    final ? "report" : "build",
    '<section class="sheet report"><header><h2>' +
      title +
      "</h2><em>等级 " +
      pad(g.level) +
      "　 /　 " +
      result +
      '</em></header><div class="record"><div><small>存活时间</small><div class="big">' +
      clock(g.time) +
      '</div><div class="stats">' +
      ["击杀", "总伤害", "最高连杀"]
        .map(
          (s, i) =>
            "<div>" +
            s +
            "<strong>" +
            [g.kills, g.total, g.best][i] +
            "</strong></div>",
        )
        .join("") +
      "</div>" +
      "<p>拦截　" +
      g.blocks +
      " 枚　 /　 反射　" +
      g.reflects +
      " 枚</p><h3>伤害来源</h3>" +
      attacks
        .map(
          (s, i) =>
            '<div class="dist">' +
            s +
            '<i style="width:' +
            (100 * g.damage[i]) / Math.max(1, ...g.damage) +
            '%"></i><b>' +
            g.damage[i] +
            "</b></div>",
        )
        .join("") +
      "</div><div><h3>星弹　" +
      g.volleySize +
      " 发 × " +
      Math.round(g.starDamage * (1 + 0.15 * g.up[0])) +
      " 点　 /　 " +
      g.starInterval.toFixed(2) +
      ' 秒</h3><div class="build">' +
      (g.up
        .map((v, i) => (v ? upgrades[i][0] + " × " + v : ""))
        .filter(Boolean)
        .join("　 /　 ") || "尚未获得强化") +
      "</div><h3>遗物</h3>" +
      (g.artifacts
        .map(
          (i) =>
            '<div class="row"><b>' +
            relics[i].name +
            "</b><small>" +
            relics[i].desc +
            "</small></div>",
        )
        .join("") || "<small>通过偶数波次后选择遗物</small>") +
      "<h3>历史最佳</h3><p>" +
      pad(best.wave || 0) +
      " 波　 /　" +
      clock(best.time || 0) +
      "　 /　" +
      (best.kills || 0) +
      " 次击杀</p></div></div><footer>" +
      (final
        ? btn("restart", "再来一局", "action") + btn("home", "返回主菜单")
        : btn("pause", "返回暂停菜单", "action") + btn("resume", "继续游戏")) +
      "</footer></section>",
  );
}
function action(id: string) {
  if (loader.open) return;
  if (id === "start" || id === "continue" || (id === "camera" && !cam.active)) {
    loader.prepare(
      () => proceed(id),
      id === "camera"
        ? undefined
        : () => proceed(id === "start" ? "skip" : "continue"),
    );
    return;
  }
  proceed(id);
}
function proceed(id: string) {
  if (id === "map") toggleMap();
  if (id === "escort" && page === "play" && game.status === "play") {
    game.escort = !game.escort;
    $("escort").setAttribute("aria-pressed", String(game.escort));
    manualHand = !game.escort && !cam.rec.tracking;
    game.cancel();
    input.held.clear();
    input.pressed.clear();
    save();
  }
  if (id === "home") home();
  if (id === "start") calibration();
  if (id === "lesson") tutorial();
  if (id === "mirror") {
    opt.reversed = !opt.reversed;
    cam.rec.lost();
    hold = 0;
    put("settings", opt);
  }
  if (id === "camera") {
    if (cam.active) {
      cam.stop();
      cal = hold = 0;
    } else void cam.start();
    if (page === "settings") settings();
  }
  if (id === "continue") {
    try {
      run(Game.restore(read("save")!));
    } catch {
      put("save", null);
      home();
    }
  }
  if (
    id === "skip" ||
    (id === "enter" && cam.ready && cal === poses.length) ||
    id === "restart" ||
    (id === "direct" && cam.ready)
  ) {
    if (id === "skip") cam.stop();
    if (id === "direct" || id === "enter") {
      opt.hand = true;
      put("settings", opt);
    }
    run(new Game());
  }
  if (id === "pause") pause();
  if (id === "resume") run(game);
  if (id === "build") report(false);
  if (id === "settings") {
    back = page;
    settings();
  }
  if (id === "back") back === "pause" ? pause() : home();
  if (id === "full") {
    void (
      document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
    ).catch(() => {});
  }
  if (id.startsWith("toggle")) {
    const key = id.slice(6);
    opt[key] = !opt[key];
    if (key === "reversed") cam.rec.lost();
    put("settings", opt);
    settings();
  }
  if (id.startsWith("pick") && page === "pick") {
    game.choose(+id[4]);
    run(game);
  }
  if (id.startsWith("try")) {
    input.held.clear();
    lesson = +id[3];
    game.cd[lesson - 1] = 0;
    input.aim = { x: 800, y: 355 };
    trial = lesson === 2 ? 1.25 : 0.4;
    game.hand.reset();
    game.charge = -1;
    input.held.add(lesson);
    input.pressed.add(lesson);
  }
}
ui.onclick = (e) => {
  const id = (e.target as Element).closest<HTMLElement>("[data-do]")?.dataset
    .do;
  if (id) action(id);
};
document.onfullscreenchange = () => {
  if (page === "settings") settings();
};
window.onkeydown = (e) => {
  if (loader.open) return;
  if (
    !e.repeat &&
    ((e.code === "KeyM" && (page === "play" || page === "map")) ||
      (e.key === "Escape" && page === "map"))
  ) {
    e.preventDefault();
    toggleMap();
    return;
  }
  if (e.key === "Escape" && !e.repeat) {
    if (page === "play") pause();
    else if (page === "pause") run(game);
    else if (page === "build") pause();
    else if (page === "settings") action("back");
    else if (["cal", "lesson", "report"].includes(page)) home();
    return;
  }
  if (page === "home" || page === "pause") {
    if (["ArrowUp", "ArrowDown", "w", "s"].includes(e.key)) {
      e.preventDefault();
      select(menuIndex + (["w", "ArrowUp"].includes(e.key) ? -1 : 1));
    }
    if (e.key === "Enter" && !e.repeat) {
      e.preventDefault();
      ui.querySelector<HTMLElement>(".on")?.click();
    }
    return;
  }
  const k = Number(e.key);
  if (page === "pick" && k >= 1 && k <= 3 && !e.repeat) {
    action("pick" + (k - 1));
    return;
  }
  if (!["play", "lesson"].includes(page) || e.repeat) return;
  if (page === "play" && e.code === "KeyH") return action("escort");
  if (page === "play" && e.code === "KeyE") {
    input.interact = true;
    return;
  }
  if (page === "play" && e.code === "KeyP") {
    pause();
    return;
  }
  if (e.code.startsWith("Arrow")) e.preventDefault();
  if (
    e.code.startsWith("Arrow") ||
    (!game.hand.assisting && (k === 1 || k === 2))
  )
    manualHand = true;
  keys.add(e.code);
  if (k >= 1 && k <= 2) {
    input.held.add(k);
    input.pressed.add(k);
    if (page === "lesson") {
      if (trial > 0 && lesson !== k) input.held.delete(lesson);
      lesson = k;
      trial = 0;
      game.cd[k - 1] = 0;
    }
  }
};
window.onkeyup = (e) => {
  keys.delete(e.code);
  input.held.delete(+e.key);
};
window.onpointermove = (e) => {
  if (!["play", "lesson"].includes(page)) return;
  if ((e.target as Element)?.closest?.("button")) return;
  const r = (page === "lesson" ? $("demo") : field).getBoundingClientRect();
  if (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  )
    return;
  input.aim.x = ((e.clientX - r.left) * 1280) / r.width;
  manualHand = true;
  input.aim.y = ((e.clientY - r.top) * 720) / r.height;
  arena(input.aim);
};
window.onblur = () => {
  if (page === "play") pause();
  else resetInput();
};
window.onpagehide = () => {
  loader.cancel();
  save();
  cam.stop();
};
document.onvisibilitychange = () => {
  if (document.hidden && page === "play") pause();
};
let last = performance.now(),
  acc = 0,
  wind = 0;
function frame(now: number) {
  const dt = clamp((now - last) / 1000, 0, 0.075);
  last = now;
  cam.rec.check(now);
  if (page === "home" && now - wind >= 48) {
    ambient(now / 1000);
    wind = now;
  }
  if (page === "cal" || page === "lesson") monitor(dt);
  if (page === "settings" && back === "pause") {
    const toggle = ui.querySelector<HTMLElement>("[data-do=camera] b");
    const message = cam.active
      ? "关闭"
      : cam.note === "摄像头未开启"
        ? "开启"
        : cam.note;
    if (toggle && toggle.textContent !== message) toggle.textContent = message;
  }
  if (!loader.open && (page === "play" || page === "lesson")) {
    input.dx = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
    input.dy = Number(keys.has("KeyS")) - Number(keys.has("KeyW"));
    input.gesture = cam.rec.stable;
    input.points = cam.rec.points;
    input.aspect = cam.rec.aspect;
    const ax = +keys.has("ArrowRight") - +keys.has("ArrowLeft"),
      ay = +keys.has("ArrowDown") - +keys.has("ArrowUp");
    const move = (dt * 620) / (Math.hypot(ax, ay) || 1);
    input.aim.x += ax * move;
    input.aim.y += ay * move;
    arena(input.aim);
    input.trackingGap = !cam.rec.tracking && !!cam.rec.points.length;
    input.palm = cam.rec.pos;
    input.velocity = cam.rec.vel;
    if (cam.rec.points.length) manualHand = false;
    input.magic = cam.ready && opt.hand && !manualHand;
    if (page === "lesson") {
      if (trial > 0 && (trial -= dt) <= 0) input.held.clear();
      ui.querySelectorAll(".lessonList button").forEach((el, i) =>
        el.classList.toggle("active", i + 1 === lesson),
      );
    }
    acc += dt;
    while (acc >= 1 / 60) {
      game.step(1 / 60, input);
      acc -= 1 / 60;
    }
    if (page === "lesson")
      draw($<HTMLCanvasElement>("demo").getContext("2d")!, game, cam, opt);
    else {
      draw(ctx, game, cam, opt);
      if (game.status === "dying") {
        if (read("save")) put("save", null);
      } else if (game.status === "pick") pick();
      else if (game.status === "lost" || game.status === "won") report(true);
      else if (game.time - savedAt >= 4) {
        save();
        savedAt = game.time;
      }
    }
  }
  requestAnimationFrame(frame);
}
home();
requestAnimationFrame(frame);
if (new URLSearchParams(location.search).get("dev") === "1")
  Object.assign(window, {
    lab: {
      get game() {
        return game;
      },
      get page() {
        return page;
      },
      get input() {
        return input;
      },
      cam,
      run,
      action,
    },
  });
