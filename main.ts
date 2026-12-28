// A friendly robot trying to bake bread — drawn procedurally, pixel by pixel.
// Pure Node, no dependencies: we rasterise the scene ourselves (supersampled
// 2x for smooth edges) and hand-encode the PNG with zlib.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const SS = 2; // supersample factor
const RW = W * SS;
type RGBA = [number, number, number, number];
const buf = new Uint8ClampedArray(RW * RW * 4);

const hex = (h: string, a = 255): RGBA => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
  a,
];
const mix = (c1: RGBA, c2: RGBA, t: number): RGBA => [
  c1[0] + (c2[0] - c1[0]) * t,
  c1[1] + (c2[1] - c1[1]) * t,
  c1[2] + (c2[2] - c1[2]) * t,
  255,
];

function plot(x: number, y: number, c: RGBA): void {
  if (x < 0 || y < 0 || x >= RW || y >= RW) return;
  const i = (y * RW + x) * 4;
  const a = c[3] / 255;
  buf[i] = c[0] * a + buf[i] * (1 - a);
  buf[i + 1] = c[1] * a + buf[i + 1] * (1 - a);
  buf[i + 2] = c[2] * a + buf[i + 2] * (1 - a);
  buf[i + 3] = 255;
}

// Fill every pixel in a bounding box whose centre passes `inside`.
function fill(
  x0: number, y0: number, x1: number, y1: number,
  inside: (x: number, y: number) => boolean,
  color: RGBA | ((x: number, y: number) => RGBA),
): void {
  const xa = Math.max(0, Math.floor(x0 * SS));
  const xb = Math.min(RW - 1, Math.ceil(x1 * SS));
  const ya = Math.max(0, Math.floor(y0 * SS));
  const yb = Math.min(RW - 1, Math.ceil(y1 * SS));
  for (let py = ya; py <= yb; py++) {
    for (let px = xa; px <= xb; px++) {
      const x = px / SS;
      const y = py / SS;
      if (inside(x, y)) plot(px, py, typeof color === "function" ? color(x, y) : color);
    }
  }
}

const ellipse = (cx: number, cy: number, rx: number, ry: number, c: RGBA | ((x: number, y: number) => RGBA)) =>
  fill(cx - rx, cy - ry, cx + rx, cy + ry,
    (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c);
const circle = (cx: number, cy: number, r: number, c: RGBA) => ellipse(cx, cy, r, r, c);

function rrect(x: number, y: number, w: number, h: number, r: number,
  c: RGBA | ((x: number, y: number) => RGBA)): void {
  fill(x, y, x + w, y + h, (px, py) => {
    const dx = Math.max(x + r - px, 0, px - (x + w - r));
    const dy = Math.max(y + r - py, 0, py - (y + h - r));
    return dx * dx + dy * dy <= r * r;
  }, c);
}
const rect = (x: number, y: number, w: number, h: number, c: RGBA) => rrect(x, y, w, h, 0.01, c);

function seg(x1: number, y1: number, x2: number, y2: number, w: number, c: RGBA): void {
  const r = w / 2;
  fill(Math.min(x1, x2) - r, Math.min(y1, y2) - r, Math.max(x1, x2) + r, Math.max(y1, y2) + r,
    (x, y) => {
      const vx = x2 - x1, vy = y2 - y1;
      const t = Math.max(0, Math.min(1, ((x - x1) * vx + (y - y1) * vy) / (vx * vx + vy * vy)));
      return (x - (x1 + t * vx)) ** 2 + (y - (y1 + t * vy)) ** 2 <= r * r;
    }, c);
}

function poly(pts: [number, number][], c: RGBA | ((x: number, y: number) => RGBA)): void {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  fill(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }, c);
}

// Deterministic pseudo-random for flour specks (same picture every run).
let seed = 20261228;
const rand = (): number => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

const INK = hex("#4a2c20");
const CREAM = hex("#fff6e8");

// ---------- kitchen backdrop ----------
fill(0, 0, W, W, () => true, (_x, y) =>
  y < 760 ? mix(hex("#ffe3b8"), hex("#ffc98f"), y / 760)
          : mix(hex("#b5764a"), hex("#8a5636"), (y - 760) / 264));
// wall tiles
for (let ty = 40; ty < 740; ty += 92)
  for (let tx = -40; tx < W; tx += 138)
    rrect(tx + ((ty / 92) % 2) * 69, ty, 128, 82, 14, hex("#ffd9a8", 110));
// floor boards
for (let fx = 0; fx < W; fx += 170) seg(fx, 768, fx - 60, 1024, 5, hex("#7c4c2e", 160));
// window with morning light, top-left
rrect(56, 56, 252, 300, 26, hex("#8a5636"));
rrect(72, 72, 220, 268, 18, (_x, y) => mix(hex("#bfe8ff"), hex("#fff3c4"), (y - 72) / 268));
circle(238, 140, 40, hex("#ffd94d"));
circle(238, 140, 58, hex("#ffd94d", 70));
ellipse(140, 150, 52, 22, hex("#ffffff", 220));
ellipse(185, 138, 40, 20, hex("#ffffff", 220));
rect(174, 72, 14, 268, hex("#8a5636"));
rect(72, 198, 220, 14, hex("#8a5636"));
// hanging pans, top-right
seg(700, 0, 700, 70, 6, INK); circle(700, 118, 52, hex("#7f8c99")); circle(700, 118, 38, hex("#aeb9c4"));
seg(828, 0, 828, 52, 6, INK); circle(828, 94, 42, hex("#c96f4a")); circle(828, 94, 30, hex("#e08a5f"));
// bunting
for (let i = 0; i < 7; i++) {
  const bx = 350 + i * 62;
  const by = 58 + Math.sin(i * 0.9) * 14;
  poly([[bx, by], [bx + 44, by + 6], [bx + 22, by + 52]],
    [hex("#e4572e"), hex("#f2a03d"), hex("#4fae8a"), hex("#e88ca0")][i % 4]);
}

// ---------- counter ----------
rrect(30, 742, 964, 40, 16, hex("#7c4c2e"));
rrect(30, 742, 964, 16, 8, hex("#96603c"));
ellipse(512, 972, 430, 34, hex("#000000", 45)); // soft ground shadow

// ---------- oven (right) ----------
rrect(690, 470, 290, 300, 30, hex("#5b6770"));
rrect(690, 470, 290, 300, 30, (_x, y) => hex("#000000", y > 720 ? 50 : 0));
rrect(712, 492, 246, 46, 14, hex("#46525b"));
for (let i = 0; i < 4; i++) {
  circle(748 + i * 58, 515, 17, hex("#2e383f"));
  seg(748 + i * 58, 515, 748 + i * 58 + (i === 1 ? 10 : -6), 503, 5, hex("#ffd94d"));
}
rrect(716, 556, 238, 168, 22, hex("#2e2118")); // oven window
rrect(728, 568, 214, 144, 16, (_x, y) => mix(hex("#ffb347"), hex("#e4572e"), (y - 568) / 144));
// a loaf rising inside the oven
ellipse(835, 672, 74, 40, hex("#d98e4a"));
ellipse(835, 656, 62, 34, hex("#eda85e"));
for (let i = -1; i <= 1; i++) seg(835 + i * 34 - 12, 646, 835 + i * 34 + 12, 632, 7, hex("#c47a38"));
// heat shimmer + glow spilling out
ellipse(835, 640, 150, 110, hex("#ffb347", 42));
seg(724, 548, 946, 548, 12, hex("#39434b")); // handle

// ---------- the robot ----------
// legs / feet
rrect(352, 820, 52, 92, 22, hex("#7f8c99"));
rrect(492, 820, 52, 92, 22, hex("#7f8c99"));
ellipse(372, 926, 58, 24, hex("#e4572e"));
ellipse(520, 926, 58, 24, hex("#e4572e"));
// body: rounded tin torso with a warm gradient
rrect(318, 540, 262, 310, 90, (x, y) =>
  mix(hex("#fdfdf8"), hex("#c9d6dd"), Math.min(1, Math.max(0, (y - 540) / 340 + (x - 449) / 900))));
// belly panel + heart light
rrect(384, 640, 130, 110, 30, hex("#e8f1f4"));
const heart = (cx: number, cy: number, s: number, c: RGBA): void => {
  circle(cx - s * 0.42, cy - s * 0.25, s * 0.5, c);
  circle(cx + s * 0.42, cy - s * 0.25, s * 0.5, c);
  poly([[cx - s * 0.88, cy - s * 0.05], [cx + s * 0.88, cy - s * 0.05], [cx, cy + s]], c);
};
heart(449, 692, 34, hex("#e4572e"));
heart(449, 692, 34, hex("#ffffff", 0)); // (kept flat; glow comes from the panel)
// apron: bib, skirt, straps, pocket with a wheat sprig
poly([[392, 566], [506, 566], [524, 700], [374, 700]], hex("#4fae8a"));
poly([[374, 700], [524, 700], [548, 846], [350, 846]], (x, y) =>
  mix(hex("#5cbc97"), hex("#3d9673"), (y - 700) / 146));
seg(398, 566, 372, 512, 16, hex("#3d9673"));
seg(500, 566, 526, 512, 16, hex("#3d9673"));
rrect(404, 752, 92, 70, 14, hex("#fff6e8"));
rrect(404, 752, 92, 16, 8, hex("#e8dcc4"));
seg(449, 806, 449, 762, 5, hex("#c99a3c"));
for (let i = 0; i < 4; i++) {
  ellipse(436, 792 - i * 11, 13, 6, hex("#e3b34e"));
  ellipse(462, 792 - i * 11, 13, 6, hex("#e3b34e"));
}
// flour handprints on the apron
for (const [hx, hy] of [[386, 730], [512, 806]] as [number, number][]) {
  ellipse(hx, hy, 17, 20, hex("#ffffff", 190));
  for (let f = -1; f <= 1; f++) ellipse(hx + f * 13, hy - 24, 6, 12, hex("#ffffff", 190));
}

// left arm raised, waving an oven mitt; right arm holding a tray of bread
seg(332, 596, 238, 500, 46, hex("#aeb9c4"));
seg(332, 596, 238, 500, 46, hex("#000000", 0));
circle(238, 500, 30, hex("#7f8c99"));
ellipse(214, 452, 44, 56, hex("#e4572e"));           // mitt
ellipse(252, 478, 22, 30, hex("#e4572e"));           // mitt thumb
ellipse(214, 452, 44, 56, hex("#ffffff", 0));
for (let i = 0; i < 3; i++) seg(190, 428 + i * 22, 238, 428 + i * 22, 6, hex("#fff6e8", 200));
seg(566, 600, 668, 668, 46, hex("#aeb9c4"));
circle(668, 668, 28, hex("#7f8c99"));
// tray + the proud, slightly lopsided loaf
ellipse(676, 646, 118, 22, hex("#5b6770"));
ellipse(676, 640, 118, 20, hex("#93a3ae"));
ellipse(676, 606, 92, 52, hex("#c47a38"));
ellipse(676, 592, 84, 48, hex("#eda85e"));
ellipse(648, 572, 44, 22, hex("#f7c47e"));           // golden highlight
for (let i = -1; i <= 1; i++) seg(676 + i * 42 - 15, 574, 676 + i * 42 + 15, 556, 9, hex("#b96f30"));
// steam curls rising off the loaf
for (const sx of [628, 676, 724]) {
  for (let t = 0; t <= 1.001; t += 0.08) {
    const sy = 548 - t * 92;
    const px = sx + Math.sin(t * 5.2 + sx) * 16;
    circle(px, sy, 7 + t * 8, hex("#ffffff", Math.round(150 * (1 - t * 0.75))));
  }
}

// neck + round head
rrect(416, 500, 66, 48, 14, hex("#7f8c99"));
ellipse(449, 382, 168, 152, (x, y) =>
  mix(hex("#ffffff"), hex("#ccd9df"), Math.min(1, Math.max(0, (y - 250) / 300 + (x - 449) / 1100))));
// ear knobs
circle(282, 392, 30, hex("#e4572e"));
circle(282, 392, 15, hex("#f2a03d"));
circle(616, 392, 30, hex("#e4572e"));
circle(616, 392, 15, hex("#f2a03d"));
// face screen
rrect(322, 292, 254, 188, 84, (_x, y) => mix(hex("#33414d"), hex("#22303b"), (y - 292) / 188));
// eyes glancing proudly toward the loaf
for (const ex of [398, 500]) {
  ellipse(ex, 378, 30, 40, hex("#ffffff"));
  circle(ex + 11, 384, 17, hex("#22303b"));
  circle(ex + 17, 376, 6, hex("#ffffff"));
}
// raised happy brows
seg(368, 322, 424, 308, 11, hex("#ffd94d"));
seg(474, 308, 530, 322, 11, hex("#ffd94d"));
// open delighted smile with a little tongue
fill(404, 414, 494, 478, (x, y) =>
  ((x - 449) / 45) ** 2 + ((y - 414) / 58) ** 2 <= 1 && y >= 414, hex("#7a3524"));
ellipse(449, 462, 26, 13, hex("#e88ca0"));
rrect(412, 414, 74, 15, 7, hex("#ffffff")); // top teeth
// rosy cheeks + a smudge of flour on the screen
ellipse(352, 432, 26, 15, hex("#f2a0a0", 200));
ellipse(546, 432, 26, 15, hex("#f2a0a0", 200));
ellipse(548, 322, 30, 16, hex("#ffffff", 170));
ellipse(528, 334, 18, 10, hex("#ffffff", 150));
// antenna with a glowing tip
seg(449, 238, 449, 196, 10, hex("#7f8c99"));
circle(449, 184, 17, hex("#ffd94d"));
circle(449, 184, 30, hex("#ffd94d", 70));
// chef hat, worn at a hopeful tilt
ellipse(449, 252, 118, 34, hex("#e8e2d4"));
ellipse(392, 208, 62, 54, CREAM);
ellipse(506, 208, 62, 54, CREAM);
ellipse(449, 182, 70, 60, CREAM);
ellipse(449, 196, 96, 40, hex("#000000", 18));
rrect(356, 232, 186, 40, 16, hex("#fffdf6"));
rrect(356, 258, 186, 14, 7, hex("#e0d7c2"));

// ---------- counter props ----------
// mixing bowl with dough, left
ellipse(150, 716, 96, 26, hex("#46525b"));
poly([[58, 700], [242, 700], [214, 772], [86, 772]], hex("#e4572e"));
poly([[58, 700], [242, 700], [232, 726], [68, 726]], hex("#c94a26"));
ellipse(150, 694, 82, 30, hex("#f7e3bc")); // dough
ellipse(122, 682, 34, 16, hex("#fdf0d2"));
seg(196, 688, 262, 622, 15, hex("#c99a6b")); // wooden spoon
ellipse(268, 614, 20, 27, hex("#dbb183"));
// rolling pin + flattened dough sheet
ellipse(272, 800, 92, 30, hex("#f7e3bc"));
seg(196, 782, 348, 782, 34, hex("#dbb183"));
seg(176, 782, 198, 782, 16, hex("#b98a58"));
seg(346, 782, 368, 782, 16, hex("#b98a58"));
// flour sack
poly([[84, 884], [96, 800], [176, 800], [188, 884]], hex("#e8dcc4"));
ellipse(136, 800, 44, 15, hex("#ffffff"));
seg(136, 862, 136, 822, 5, hex("#c99a3c"));
for (let i = 0; i < 3; i++) {
  ellipse(124, 852 - i * 10, 11, 5, hex("#e3b34e"));
  ellipse(148, 852 - i * 10, 11, 5, hex("#e3b34e"));
}
// jar of jam + eggs near the oven
rrect(612, 856, 54, 66, 12, hex("#c73e5a"));
rrect(606, 840, 66, 22, 8, hex("#f2a03d"));
ellipse(630, 880, 12, 20, hex("#ffffff", 90));
for (const [ex, ey] of [[584, 912], [616, 920], [600, 892]] as [number, number][])
  ellipse(ex, ey, 19, 24, hex("#fdf3e0"));

// ---------- flour cloud: the happy mess of trying ----------
for (const [cx, cy, r, a] of [
  [300, 640, 46, 120], [252, 596, 34, 100], [588, 540, 38, 95],
  [628, 492, 26, 80], [180, 540, 30, 80], [356, 700, 30, 90],
] as [number, number, number, number][]) {
  circle(cx, cy, r, hex("#ffffff", a));
  circle(cx + r * 0.7, cy + r * 0.25, r * 0.66, hex("#ffffff", a));
  circle(cx - r * 0.7, cy + r * 0.3, r * 0.58, hex("#ffffff", a));
}
for (let i = 0; i < 260; i++) {
  const x = 60 + rand() * 900;
  const y = 420 + rand() * 520;
  circle(x, y, 1.6 + rand() * 3.4, hex("#ffffff", 90 + Math.round(rand() * 130)));
}
// flour absolutely everywhere on the little robot: hat, head, shoulders, apron
for (const [fx, fy, fr] of [
  [408, 176, 34], [492, 196, 26], [330, 330, 30], [566, 420, 28],
  [352, 560, 34], [540, 588, 30], [420, 724, 38], [498, 792, 30],
  [262, 512, 22], [640, 640, 20], [449, 262, 40],
] as [number, number, number][]) {
  ellipse(fx, fy, fr, fr * 0.62, hex("#ffffff", 205));
  ellipse(fx + fr * 0.55, fy + fr * 0.3, fr * 0.55, fr * 0.36, hex("#ffffff", 180));
}
// make the sourdough proudly lopsided: one shoulder slumps, one ear pops up
ellipse(612, 600, 46, 40, hex("#eda85e"));
ellipse(742, 616, 40, 30, hex("#d98e4a"));
ellipse(738, 562, 34, 22, hex("#f7c47e"));
seg(720, 566, 752, 548, 8, hex("#b96f30"));
// a few hopeful hearts drifting up
heart(300, 300, 20, hex("#e88ca0", 220));
heart(640, 330, 15, hex("#e4572e", 200));
heart(596, 262, 11, hex("#e88ca0", 190));

// ---------- downsample 2x -> 1024 and encode PNG ----------
const out = Buffer.alloc(W * W * 4);
for (let y = 0; y < W; y++) {
  for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    for (let ch = 0; ch < 4; ch++) {
      let sum = 0;
      for (let dy = 0; dy < SS; dy++)
        for (let dx = 0; dx < SS; dx++)
          sum += buf[((y * SS + dy) * RW + x * SS + dx) * 4 + ch];
      out[o + ch] = Math.round(sum / (SS * SS));
    }
  }
}

const crcTable = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (const byte of b) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(W, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
const raw = Buffer.alloc(W * (W * 4 + 1));
for (let y = 0; y < W; y++) {
  raw[y * (W * 4 + 1)] = 0; // filter: none
  out.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
// The bounty kit reads /output/entry.png; fall back to ./entry.png only
// where /output is not writable (local runs).
function writeEntry(bytes: Buffer): string {
  try {
    mkdirSync("/output", { recursive: true });
    writeFileSync("/output/entry.png", bytes);
    return "/output/entry.png";
  } catch {
    writeFileSync("entry.png", bytes);
    return "entry.png";
  }
}
console.log(writeEntry(png));
