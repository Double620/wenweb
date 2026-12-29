import type { Game, Enemy } from "./combat";
type C = CanvasRenderingContext2D;
const palette: Record<string, string> = {
  a: "#111115",
  b: "#201e30",
  c: "#393451",
  d: "#55506d",
  e: "#837d99",
  f: "#b2abbb",
  g: "#c5a46d",
  h: "#f2d6a1",
  i: "#f8f4e9",
  j: "#896e50",
  k: "#51404a",
};
function sprite(rows: string) {
  const lines = rows.split("/"),
    w = Math.max(...lines.map((l) => l.length)),
    h = lines.length;
  const frames = [false, true].map((white) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext("2d")!;
    lines.forEach((line, y) =>
      [...line].forEach((s, x) => {
        if (s !== ".") {
          c.fillStyle = white ? "#fff9ea" : palette[s];
          c.fillRect(x, y, 1, 1);
        }
      }),
    );
    return canvas;
  });
  return (c: C, x: number, y: number, flash = false) =>
    c.drawImage(frames[+flash], Math.round(x - w / 2), Math.round(y - h / 2));
}
const hair = sprite(
  "......affffa/....afiiiiifa/...afiiiiiiifa/..afiifiiiifii/..aiifiiifiifi/.afifififhffha/.afififhhahhha/afiiffihhahhga/.affefighhhhja/aefefifjjjgja/ae.afefffafa/a..ae.aef.a",
);
const robe = sprite(
  ".....agjjga/...adfchghda/..agcdbgijgca/..ajdcagjajdga/.adgdbajbacdgga/.aggbajgaaabija/.aabbggggjbaaa/..acccgjjdca/..adbcbgajdca/.acdbcagabjca/.agccccgabbga/agjjggghggjjga/aaabbbbbbbbaaa/..aaa...aaaa",
);
const cape = sprite(
  ".........egda/........egdca/.......edccca/.....aedcdcca/....adccdccba/...addcdccbba/..adccdcbbaca/.accdcbbbacga/agccbbcccgga/.agccggggba/..aggaa..a",
);
const staff = sprite(
  "...h/.g.i.g/j.hih.j/j.iih.j/.gjhjg/..ghg/...j/...g/...g/...j/...g/...g/...j/...g/...g/...j/...g/...g/...j/...j/...g/...j",
);
const book = sprite(
  "ghh...hhg/jiiighiij/jfhfghfhj/jfffgfffj/jghfgfhgj/gggjgjggg/...aga",
);
const enemy = [
  sprite(
    "....eddd/..aedffeda/..adeffedda/.adcefgfeca/.acbaaaabca/.abaighhgaba/..abaaaaaba/..aebbbbea/.adgeddegda/aeeabffbaeea/affaacdaaffa/egaadbbdaage/j..adccda..j/...acbbca/..acdaabca/..aaa..aaa",
  ),
  sprite(
    ".....e....f/....ef...ef/...efda.efd/..afdddedda/..aeccbcbca/..adcaaaaba/.adbahhgaaa/.adbaaaaba.e/aecegffgdee/aeccdddcca/eaccccccea/.acdbbcea/.edbbcea/edbbcea/dbcea/cea/e",
  ),
  sprite(
    "e.............e/ed....ggg....de/def..jgagj..fed/.ddeejjcjjeedd/.acdeffeffedca/..adghhhhhgda/.adhiiiaiiihda/.aghiiaaaiihga/..aghiiagihga/..adgghhhggda/.accdfegefdcca/.deacddgddcaed/ed..acegeca..de/d....adaea....d/.....e...e",
  ),
  sprite(
    "...g........g/...jg..ee..gj/...ajgefde gja/....adededda/...ageedddcga/...ajcccccbja/....ahhhggga/..aeacccbcbaeea/.agfgedccdegffga/agddcjggggjcddgga/ajcccbcdgdcbbccja/.abbeccbgcbceeba/e.eggjggggjjgge.e/f.adgjccccbjgda.f/f.accjgccbgjcca.f/f.ajccjgggjccja.f/hajcjccgjccjcjahh/gagccjdjjdjccgajg/g.ajgeddddegja.g/.aadcga..agcdaa/..aaa.....aaa".replace(
      " ",
      "c",
    ),
  ),
  sprite(
    ".........h/......g..g..g/....g.jg.h.gj.g/....jg.gghgg.gj/.....jgfiiifgj/......aedfdea/.....adecaceda/....adcahhhacda/..aadgccahaccgdaa/.aggjdcegggecdjgga/agdeeejcihcjeeedga/ajcbbbcjgijcbbbcja/.abagcbbghgbbcgaba/.e..agecjjjcega..e/fgf.acgjccbjgca.fgf/gig.adcgggggcda.gig/.g.acdccejcccdca.g/...ajccegggeccja/..adccegjajgeccda/..agcegjabajgecga/.agdgjab...bajgdga/.ggj..ab...ba..jgg/.g....a.....a....g",
  ),
  sprite(
    "...........g/.......g...h...g/....g..j..gig..j..g/....jg.jg.hih.gj.gj/.....jggghgigghggj/......agffegeffga/.....aedfedcdefdea/.....adccbaaabccda/....aedcbahihabcdea/...agfdcbaahaabcd fga/..agggecbaaaaabceggga/.ajccdjgcefgfecgjdccja/ageddccjgjhhhjgjccddega/jgefcbbbgghi hggbbbcfegj/ajgcccaabaghgabaacccgja/.agcaa.acbjgjbca.aacga/.eeea..acgeiegca..aeee/afifa.adceghgecda.afifa/ahgha.aecbchcbcea.ahgha/.ggg.adcecgigce cda.ggg/....agcdccghgccdcga/....ajcdccghgccdcja/...agcbdcbjgjbcdbcga/...ajbcdcgghggcdcbja/..agcbdcgjghgjgcdbcga/..gjbcgjbcegecbjgcbjg/.ggcgjbbcegggecbbjgcgg/.jgj..bcegjajgecb..jgj/.g....begj...jgeb....g/......gj.......jg".replaceAll(
      " ",
      "c",
    ),
  ),
];
export const icons = [
  sprite(
    ".............h/..........ghhi/..........gih/.........gihj/......h.gihj/......ggih/...g..hihggg/.....hih..g/....hihg/...hih..g/..hih...g/.ghh/.gj/g",
  ),
  sprite(
    "........hhhg/.......hihg/......hihg/..g..hihg/....hih....g/...hihgggg/..giiiiihg/..ggggihg/.....hih....g/....hih/.g..hg/...hg/...g/..g",
  ),
  sprite(
    "......g/....ggigg/..gh..h..hg/.gh...g...hg/.h....g....h/g...g.h.g...g/hhggghihggghh/g...g.h.g...g/.h....g....h/.gh...g...hg/..gh..h..hg/....ggigg/......g",
  ),
  sprite(
    "......h/..g...i...g/...g..i..g/....ghihg/.g..hiiih..g/...hii iiih/hiiiiihiiiiih/...hiiiiih/.g..hiiih..g/....ghihg/...g..i..g/..g...i...g/......h".replace(
      " ",
      "i",
    ),
  ),
  sprite(
    ".....ggggg/..gghiii..g/.ghhi....g.g/.hi..gggg..g/gi..gh...g.h/gh..hg...h.h/g..gig...g.ig/g..h.g...g.h/h..g..ggg.ih/.g..gg...ihg/..g....iihg/...ghhhggg/.....gg",
  ),
];
export function player(c: C, g: Game) {
  const p = g.p,
    walk = Math.hypot(p.vx, p.vy) > 12,
    t = g.time,
    bob = Math.round(walk ? Math.sin(p.walk) : Math.sin(t * 3) * 0.6),
    flash = p.inv > 0 && Math.floor(t * 13) % 2 === 0;
  c.save();
  c.translate(Math.round(p.x), Math.round(p.y) + 13);
  c.scale(p.face * 2, 2);
  if (g.status === "dying") {
    c.rotate((g.death - 0.85) * 1.6);
    c.globalAlpha = g.death / 0.85;
  }
  cape(c, walk ? -9 : -7, -8 + bob, flash);
  c.fillStyle = palette.a;
  c.fillRect(-5, -3, 4, 4 + bob);
  c.fillRect(2, -3, 4, 4 - bob);
  robe(c, 0, -7 + bob, flash);
  hair(c, 0, -17 + bob, flash);
  book(c, -13, -13 + Math.sin(t * 4) * 2);
  c.translate(9, -10 + bob);
  if (p.cast > 0) c.rotate((0.55 * p.cast) / 0.24);
  staff(c, 0, 0, flash);
  c.restore();
}
export function creature(c: C, e: Enemy, t: number) {
  const s = e.k === 5 ? 3 : 2,
    hover = [1, 2, 4, 5].includes(e.k);
  c.save();
  c.translate(Math.round(e.x), Math.round(e.y));
  c.scale(e.vx < 0 ? -s : s, s);
  if (e.dash > 0) c.rotate(0.35);
  if (e.k === 6 || e.k === 7) {
    if (e.k === 6) {
      c.fillStyle = "#e28976";
      c.fillRect(-6, -4, 12, 8);
      c.fillRect(-4, -6, 8, 12);
      c.fillStyle = "#532537";
      c.fillRect(-5, -3, 10, 6);
      c.fillRect(-3, -5, 6, 10);
      c.fillStyle = e.flash > 0 ? "#fff" : "#ffad71";
      c.fillRect(-3, -2, 6, 4);
      c.fillRect(-1, -3, 2, 6);
      c.fillStyle = "#381724";
      c.fillRect(-1, -2, 2, 4);
      for (const side of [-1, 1]) {
        c.fillStyle = "#ed7859";
        c.fillRect(side * 5 - 1, -7, 2, 4);
        c.fillRect(side * 6 - 1, -8, 2, 2);
        c.fillRect(side * 6 - 1, 3, 2, 3);
        c.fillRect(side * 3 - 1, 6, 2, 2);
      }
      c.fillRect(-1, -8 - Math.floor(Math.sin(t * 10)), 2, 2);
    } else {
      for (const s of [-1, 1]) {
        c.save();
        c.translate(s * 4, -s * 2);
        c.scale(0.76, 0.8);
        enemy[0](c, 0, 0, e.flash > 0);
        c.restore();
      }
    }
    c.restore();
    return;
  }
  if (e.k === 1 && e.dash > 0) c.globalAlpha = 0.45;
  enemy[e.k](
    c,
    0,
    (hover ? 2 : 1) * Math.sin(t * (hover ? 4 : 8) + e.id) -
      (e.k === 5 ? 5 : 2),
    e.flash > 0.015,
  );
  c.restore();
}
