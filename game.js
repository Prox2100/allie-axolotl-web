'use strict';
/* =====================================================================
   ALLIE AXOLOTL'S YELLOWSTONE ADVENTURES
   A side-scrolling platformer through 7 areas of Yellowstone Park,
   plus a final showdown with Axel the Evil Axolotl to rescue
   Park Ranger Aria.
   ===================================================================== */

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const T = 40, ROWS = 14, VW = 960, VH = 560;
// render at native resolution so text and art stay crisp on retina screens
const DPR = Math.min(2.5, window.devicePixelRatio || 1);
cv.width = VW * DPR; cv.height = VH * DPR;

/* ------------------------------ INPUT ------------------------------ */
const keys = {}, pressed = {};
addEventListener('keydown', e => {
  if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code)) e.preventDefault();
  if (!keys[e.code]) pressed[e.code] = true;
  keys[e.code] = true;
  initAudio();
});
addEventListener('keyup', e => { keys[e.code] = false; });
// virtual key injection for touch controls (index.html buttons call this)
window.VKEY = (code, down) => {
  if (down && !keys[code]) pressed[code] = true;
  keys[code] = down;
  if (down) initAudio();
};
// direct pointer picks on the level-select cards (mouse AND touch)
cv.addEventListener('pointerdown', e => {
  if (state !== 'select') return;
  const r = cv.getBoundingClientRect();
  const gx = (e.clientX - r.left) * (VW / r.width);
  const gy = (e.clientY - r.top) * (VH / r.height);
  for (let i = 0; i < 8; i++) {
    const c = selectCardRect(i);
    if (gx >= c.x && gx <= c.x + c.w && gy >= c.y && gy <= c.y + c.h) {
      selIdx = i;
      if (levelUnlocked(i)) { initAudio(); startRun(i); }
      else sfx.hurt();
      return;
    }
  }
});
// platform-aware UI text (iOS app / tablets get touch wording, desktop gets keys)
const IS_TOUCH = 'ontouchstart' in window || navigator.maxTouchPoints > 0 ||
                 location.search.indexOf('touch=1') >= 0;
const PROMPT = IS_TOUCH ? 'Tap the screen' : 'Press ENTER';
// in menus, any main button (or the screen itself) advances
const tapAdvance = () => pressed.Enter || pressed.Space || pressed.KeyX;
const heldL = () => keys.ArrowLeft || keys.KeyA;
const heldR = () => keys.ArrowRight || keys.KeyD;
const heldU = () => keys.ArrowUp || keys.KeyW || keys.Space;
const tapJump = () => pressed.ArrowUp || pressed.KeyW || pressed.Space;
const tapFire = () => pressed.KeyX || pressed.KeyF;

/* ------------------------------ AUDIO ------------------------------ */
let AC = null, muted = false;
function initAudio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (AC && AC.state === 'suspended') AC.resume();
}
function tone(f, dur, type = 'square', vol = 0.04, slide = 0) {
  if (!AC || muted) return;
  const o = AC.createOscillator(), g = AC.createGain(), t0 = AC.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (slide) o.frequency.linearRampToValueAtTime(Math.max(20, f + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(AC.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
const sfx = {
  jump:   () => tone(280, 0.18, 'square', 0.05, 260),
  coin:   () => { tone(950, 0.07, 'square', 0.045); setTimeout(() => tone(1420, 0.13, 'square', 0.045), 55); },
  stomp:  () => tone(220, 0.13, 'triangle', 0.08, -140),
  hurt:   () => tone(300, 0.35, 'sawtooth', 0.06, -230),
  geyser: () => tone(110, 0.5, 'sawtooth', 0.04, 320),
  splash: () => tone(520, 0.2, 'sine', 0.05, -340),
  flag:   () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'square', 0.05), i * 130)),
  over:   () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.06), i * 220)),
  shoot:  () => tone(680, 0.09, 'square', 0.04, -220),
  bubble: () => tone(440, 0.14, 'sine', 0.045, 240),
  hit:    () => tone(340, 0.12, 'triangle', 0.06, -90),
  power:  () => [660, 880, 1100].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.05), i * 70)),
  roar:   () => tone(90, 0.45, 'sawtooth', 0.08, -40),
  rescue: () => [523, 659, 784, 880, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'square', 0.05), i * 110)),
  check:  () => { tone(587, 0.1, 'square', 0.05); setTimeout(() => tone(880, 0.16, 'square', 0.05), 90); },
  quake:  () => tone(55, 0.7, 'sawtooth', 0.05, -15),
  photo:  () => { tone(1200, 0.05, 'square', 0.05); setTimeout(() => tone(1600, 0.08, 'square', 0.04), 60); },
  medal:  () => [659, 784, 988, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'triangle', 0.05), i * 110)),
  crumb:  () => tone(160, 0.25, 'triangle', 0.05, -80),
  hatpop: () => tone(500, 0.25, 'square', 0.06, -180),
};

/* ------------------------- BACKGROUND MELODY ------------------------- */
let melodyI = 0;
const MELODY = [0, 2, 4, 7, 4, 2, 3, -1, 5, 3, 2, 4, 2, 1, 0, -1];
function playMelody() {
  const minor = !!(lvl && lvl.boss);
  const scale = minor ? [220, 247, 262, 330, 349, 392, 415, 440]
                      : [392, 440, 494, 587, 659, 740, 784, 880];
  const n = MELODY[melodyI % MELODY.length];
  if (n >= 0) tone(scale[n], 0.26, 'triangle', 0.02);
  if (melodyI % 4 === 2) tone(scale[0] / 2, 0.32, 'sine', 0.014);
  melodyI++;
}

/* ------------------------------ THEMES ------------------------------ */
const THEMES = {
  mammoth:   { sky: ['#a7e0f5','#fdf3e0'], ground: '#d8c8a6', top: '#f6ecd6', dark: '#b9a685',
               liquid: ['#45cdec','#0d8fc0'], rim: '#f0a05a', bg: 'mammoth',  pine: '#2e6b3e' },
  norris:    { sky: ['#b9d6de','#efeede'], ground: '#cdc3ad', top: '#e9e2cd', dark: '#aaa088',
               liquid: ['#62d6db','#188fa3'], rim: '#e4dcc2', bg: 'norris',   pine: '#7a7466' },
  prismatic: { sky: ['#8bcdf0','#ffe7c4'], ground: '#d6b787', top: '#eed6a8', dark: '#b3925f',
               liquid: 'rainbow',           rim: '#f2b04e', bg: 'prismatic', pine: '#2e6b3e' },
  lake:      { sky: ['#9cd2f2','#eaf7ff'], ground: '#b59a70', top: '#d8c592', dark: '#8f794f',
               liquid: ['#3aa7e0','#15689e'], rim: '#c9b27e', bg: 'lake',     pine: '#1f5d39' },
  hayden:    { sky: ['#99d0ef','#f2f7d6'], ground: '#8a6b46', top: '#72b94c', dark: '#6d4f30',
               liquid: ['#9b7a50','#6b4c2c'], rim: '#7d5c38', bg: 'hayden',   pine: '#27693a' },
  canyon:    { sky: ['#a6d2ef','#fbe4be'], ground: '#d8a25a', top: '#eac078', dark: '#b07c3c',
               liquid: ['#dff2fb','#85bcdc'], rim: '#f3d9a0', bg: 'canyon',   pine: '#33623c' },
  faithful:  { sky: ['#9ac7ec','#fde8cc'], ground: '#b78c5b', top: '#9cc35d', dark: '#8f6a3e',
               liquid: ['#45cdec','#0d8fc0'], rim: '#d8cfae', bg: 'faithful', pine: '#2e6b3e' },
  lair:      { sky: ['#1a0b10','#8a2a12'], ground: '#3d2226', top: '#63302a', dark: '#261216',
               liquid: ['#ffc03c','#e8500f'], rim: '#ff7a3c', bg: 'lair',     pine: '#170a0c' },
};

/* --------------------------- CHARACTER PALETTES --------------------------- */
const PAL_ALLIE = { body: '#ffb3c8', belly: '#ffd3df', gill: '#ff5f8a', tail: '#ff9eb8', leg: '#f78aa8' };
const PAL_AXEL  = { body: '#3ecfc4', belly: '#c9f4ef', gill: '#0e9c93', tail: '#2fb9ae', leg: '#2fb0a6' };

/* --------------------------- LEVEL BUILDER --------------------------- */
class B {
  constructor(cols) {
    this.cols = cols;
    this.g = Array.from({ length: ROWS }, () => Array(cols).fill(' '));
    this.ents = [];
    this.startPos = { x: 2, y: 10 };
    this.flagT = null;
  }
  set(x, y, c) { if (x >= 0 && x < this.cols && y >= 0 && y < ROWS) this.g[y][x] = c; }
  ground(x0, x1, h = 2)  { for (let x = x0; x <= x1; x++) for (let y = ROWS - h; y < ROWS; y++) this.set(x, y, 'X'); }
  blockRow(x0, x1, y)    { for (let x = x0; x <= x1; x++) this.set(x, y, 'X'); }
  platform(x0, x1, y)    { for (let x = x0; x <= x1; x++) this.set(x, y, '='); }
  pool(x0, x1)           { for (let x = x0; x <= x1; x++) this.set(x, ROWS - 1, '^'); }
  water(x0, x1, top)     { for (let x = x0; x <= x1; x++) for (let y = top; y < ROWS; y++) if (this.g[y][x] === ' ') this.set(x, y, 'W'); }
  coins(x0, x1, y)       { for (let x = x0; x <= x1; x++) this.set(x, y, 'o'); }
  coinCol(x, y0, y1)     { for (let y = y0; y <= y1; y++) this.set(x, y, 'o'); }
  geyser(x, y)           { this.set(x, y, 'G'); }
  tree(x, y)             { this.set(x, y, 't'); }
  bison(x)               { this.ents.push({ type: 'bison', tx: x }); }
  elk(x)                 { this.ents.push({ type: 'elk', tx: x }); }
  grizzly(x)             { this.ents.push({ type: 'grizzly', tx: x }); }
  eagle(x, y)            { this.ents.push({ type: 'eagle', tx: x, ty: y }); }
  salmon(x, y)           { this.ents.push({ type: 'salmon', tx: x, ty: y }); }
  power(x, y, kind)      { this.ents.push({ type: 'power', tx: x, ty: y, kind }); }
  checkpoint(x, y)       { this.ents.push({ type: 'check', tx: x, ty: y }); }
  wolf(x)                { this.ents.push({ type: 'wolf', tx: x }); }
  moose(x)               { this.ents.push({ type: 'moose', tx: x }); }
  mudpot(x)              { this.ents.push({ type: 'mudpot', tx: x }); }
  photo(x, y)            { this.ents.push({ type: 'photo', tx: x, ty: y }); }
  crumble(x0, x1, y)     { for (let x = x0; x <= x1; x++) this.set(x, y, 'C'); }
  mover(x0, x1, y, w, speed, skin) { this.ents.push({ type: 'mover', x0, x1, ty: y, w, speed, skin: skin || 'raft' }); }
  draft(x0, x1, y0, y1)  { this.ents.push({ type: 'draft', x0, x1, y0, y1 }); }
  stampede(x0, x1, top)  { this.ents.push({ type: 'stampede', x0, x1, top }); }
  start(x, y)            { this.startPos = { x, y }; }
  flag(x, y)             { this.flagT = { x, y }; }
}

/* ------------------- MEDALS, PAR TIMES & SAVED PROGRESS ------------------- */
// per-level par times in seconds: [gold, silver, bronze]
const PARS = [[75, 110, 170], [80, 120, 180], [80, 120, 180], [110, 160, 240],
              [110, 160, 240], [75, 110, 170], [110, 170, 260], [0, 0, 0]];
function loadSave(key, def) { try { const v = localStorage.getItem(key); return v === null ? def : JSON.parse(v); } catch (e) { return def; } }
function store(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
let photosFound = loadSave('allie_photos', 0);          // bitmask, one bit per level
let levelsDone = loadSave('allie_levels', 0);           // bitmask of COMPLETED levels
const levelUnlocked = i => i === 0 || !!(levelsDone & (1 << (i - 1)));
const anyProgress = () => levelsDone !== 0;
let selIdx = 0;                                          // highlighted card on the level-select screen

// short card blurbs for the level-select screen (full briefings live in `fact`)
const LEVEL_DESCS = [
  'Terraced springs & your first geysers',
  'The hottest basin — geysers everywhere!',
  'Boardwalks over the rainbow spring',
  'Dive & swim the great mountain lake',
  'Bison herds, rivers & a wild stampede',
  'Climb the golden canyon past the falls',
  'Ride three geysers to the summit flag',
  'Face Axel inside the volcano!',
];

// miniature terrain snapshots of each level, rendered from the real tile data
const thumbs = {};
function levelThumb(i) {
  if (thumbs[i]) return thumbs[i];
  const def = LEVELDEFS[i], b = new B(def.cols);
  def.build(b);
  const c = document.createElement('canvas'); c.width = 208; c.height = 64;
  const g = c.getContext('2d');
  const th = THEMES[def.theme];
  const sky = g.createLinearGradient(0, 0, 0, 64);
  sky.addColorStop(0, th.sky[0]); sky.addColorStop(1, th.sky[1]);
  g.fillStyle = sky; g.fillRect(0, 0, 208, 64);
  const tw = 208 / def.cols, thh = 64 / ROWS;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < def.cols; x++) {
    const ch = b.g[y][x];
    if (ch === ' ' || ch === 't') continue;
    g.fillStyle = ch === 'W' ? 'rgba(45,140,210,.85)'
      : ch === '^' ? (th.liquid === 'rainbow' ? '#ee8f2f' : th.liquid[1])
      : ch === 'o' ? '#ffd866'
      : (ch === '=' || ch === 'C') ? '#9a6b3d'
      : th.ground;
    g.fillRect(x * tw, y * thh, Math.ceil(tw) + 0.5, Math.ceil(thh) + 0.5);
  }
  thumbs[i] = c;
  return c;
}
const photoCount = () => { let n = 0; for (let i = 0; i < 8; i++) if (photosFound & (1 << i)) n++; return n; };
function medalFor(levelIdx, secs) {
  const p = PARS[levelIdx];
  if (!p || !p[0]) return null;
  if (secs <= p[0]) return { name: 'GOLD', color: '#ffd166' };
  if (secs <= p[1]) return { name: 'SILVER', color: '#cdd6dd' };
  if (secs <= p[2]) return { name: 'BRONZE', color: '#d29a68' };
  return null;
}
function fmtTime(secs) { const m = Math.floor(secs / 60), s = Math.ceil(secs % 60); return m + ':' + String(s).padStart(2, '0'); }

/* --------------------------- LEVEL DEFINITIONS --------------------------- */
const LEVELDEFS = [
{
  name: 'Mammoth Hot Springs', fact: 'Mammoth Hot Springs looks like a mountain of melting ice cream — but it’s rock! Hot water rises through old limestone and leaves behind a mineral called travertine, building new terrace steps every single day. Some terraces here have been growing for thousands of years. Watch out for the steaming pools!',
  theme: 'mammoth', cols: 190,
  build(b) {
    b.ground(0, 28, 2); b.start(3, 11);
    b.tree(8, 11); b.tree(15, 11);
    b.coins(9, 13, 10); b.bison(20); b.power(12, 9, 'bubble');
    b.crumble(20, 22, 10); b.coins(20, 22, 9);         // safe intro to crumbling travertine
    b.pool(29, 30);
    b.ground(31, 52, 3); b.coins(37, 41, 9); b.tree(48, 10);
    b.pool(53, 54);
    b.ground(55, 76, 4); b.bison(66); b.coins(60, 64, 8); b.power(62, 7, 'hat');
    b.pool(77, 90);
    b.platform(79, 81, 9); b.platform(84, 86, 8);
    b.coins(79, 81, 7); b.coins(84, 86, 6); b.eagle(74, 4);
    b.ground(91, 112, 4); b.geyser(100, 10); b.coinCol(100, 4, 7); b.bison(106);
    b.power(97, 7, 'gun'); b.checkpoint(94, 9);
    b.pool(113, 116);
    b.crumble(113, 116, 11);                            // crumble bridge over the hot pool
    b.ground(117, 152, 2); b.tree(122, 11); b.tree(133, 11);
    b.coins(126, 130, 10); b.mudpot(124); b.elk(140);
    b.pool(153, 155);
    b.ground(156, 165, 2); b.ground(166, 189, 3);
    b.tree(160, 11); b.coins(158, 162, 10);
    b.geyser(172, 11); b.coinCol(172, 5, 8); b.bison(178); b.tree(185, 10);
    b.blockRow(168, 169, 6); b.photo(168, 5);           // ride the geyser, drift LEFT
    b.flag(183, 10);
  }
},
{
  name: 'Norris Geyser Basin', fact: 'Norris is the hottest and oldest thermal area in Yellowstone — and it’s home to Steamboat, the tallest active geyser on Earth, which can blast water more than 300 feet high! The ground here is always hissing, bubbling, and changing, so rangers say: always stay on the trail!',
  theme: 'norris', cols: 200,
  quake: { period: 1000, dur: 90 },        // gentle tremors — Yellowstone has ~2,000 quakes a year!
  build(b) {
    b.ground(0, 24, 2); b.start(3, 11);
    b.geyser(12, 12); b.coinCol(12, 6, 8); b.tree(18, 11); b.power(20, 9, 'gun');
    b.pool(25, 27);
    b.ground(28, 52, 2); b.geyser(38, 12); b.geyser(46, 12);
    b.eagle(43, 5); b.coins(32, 35, 10);
    b.pool(53, 64);
    b.platform(55, 57, 10); b.platform(60, 62, 10);
    b.coins(55, 57, 9); b.coins(60, 62, 9);
    b.ground(65, 88, 2); b.bison(74); b.geyser(82, 12); b.coins(69, 73, 10); b.tree(86, 11);
    b.power(70, 9, 'berry'); b.mudpot(50);
    b.pool(89, 97); b.ground(91, 93, 3); b.coins(91, 93, 9);
    b.ground(98, 124, 2); b.geyser(105, 12); b.coinCol(105, 4, 8); b.eagle(115, 4); b.bison(119);
    b.power(107, 9, 'bubble'); b.checkpoint(110, 11);
    b.pool(125, 127);
    b.ground(128, 159, 2); b.geyser(140, 12); b.coinCol(140, 6, 8); b.tree(146, 11);
    b.grizzly(150);
    b.blockRow(136, 137, 6); b.photo(136, 5);           // geyser boost, then drift LEFT
    b.pool(160, 162);
    b.ground(163, 199, 2); b.geyser(170, 12); b.coinCol(170, 6, 8);
    b.elk(178); b.mudpot(186); b.coins(184, 188, 10); b.tree(192, 11);
    b.flag(193, 11);
  }
},
{
  name: 'Grand Prismatic Spring', fact: 'Grand Prismatic is the biggest hot spring in the United States — larger than a football field! Its rainbow rings are painted by trillions of tiny living things called thermophiles: heat-loving microbes. Each color is a different kind of microbe that likes a different temperature of water.',
  theme: 'prismatic', cols: 200,
  build(b) {
    b.ground(0, 18, 2); b.start(3, 11); b.tree(8, 11);
    b.coins(10, 14, 10);
    b.pool(19, 58);
    b.platform(20, 24, 10); b.platform(28, 32, 10); b.platform(36, 40, 10);
    b.platform(44, 48, 10); b.platform(52, 56, 10);
    b.coins(21, 23, 9); b.coins(29, 31, 9); b.coins(37, 39, 9);
    b.coins(45, 47, 9); b.coins(53, 55, 9);
    b.eagle(38, 5); b.power(30, 8, 'bubble');
    b.mover(22, 54, 7, 3, 1.1); b.coins(30, 44, 6);     // drifting raft: the scenic high road
    b.ground(59, 76, 2); b.bison(68); b.tree(62, 11);
    b.pool(77, 116);
    b.platform(78, 82, 10); b.platform(85, 88, 7); b.platform(93, 97, 10);
    b.platform(100, 103, 7); b.platform(108, 113, 10);
    b.coins(85, 88, 6); b.coins(100, 103, 6); b.coins(93, 97, 9);
    b.eagle(98, 4);
    b.ground(117, 162, 2); b.geyser(128, 12); b.coinCol(128, 5, 8);
    b.coins(134, 140, 10); b.tree(146, 11); b.elk(150); b.power(121, 9, 'gun');
    b.checkpoint(119, 11); b.power(146, 9, 'berry');
    b.pool(163, 186);
    b.platform(164, 168, 10); b.platform(172, 176, 10); b.platform(180, 184, 10);
    b.coins(165, 167, 9); b.coins(173, 175, 9); b.coins(181, 183, 9);
    b.eagle(176, 5);
    b.mover(164, 183, 9, 3, 1.2); b.photo(174, 8);      // upper raft carries you to the photo
    b.ground(187, 199, 2); b.tree(197, 11);
    b.flag(194, 11);
  }
},
{
  name: 'Yellowstone Lake', fact: 'Yellowstone Lake is the largest high-mountain lake in North America, sitting 7,730 feet above sea level — and it stays icy cold all year, brrr! Native cutthroat trout swim below the surface while otters, ospreys, and eagles hunt along 141 miles of wild shoreline. Perfect for an axolotl!',
  theme: 'lake', cols: 210,
  build(b) {
    b.ground(0, 18, 7); b.start(3, 6); b.tree(6, 6); b.tree(12, 6);
    b.coins(8, 12, 5);
    b.ground(19, 148, 1);            // lakebed
    b.ground(36, 40, 7); b.ground(66, 70, 7); b.ground(96, 100, 7); b.ground(126, 130, 7); // islands
    b.water(19, 148, 8);
    b.coins(24, 30, 11); b.coins(46, 54, 10); b.coins(76, 84, 12); b.coins(106, 114, 10); b.coins(136, 142, 11);
    b.coins(37, 39, 5); b.coins(67, 69, 5); b.coins(97, 99, 5); b.coins(127, 129, 5);
    b.blockRow(56, 58, 12); b.blockRow(86, 88, 12); b.blockRow(116, 118, 12); // sunken rocks
    b.eagle(52, 4); b.eagle(82, 3); b.eagle(112, 4); b.eagle(140, 3);
    b.salmon(48, 10); b.salmon(78, 11); b.salmon(108, 10); b.salmon(138, 11);
    b.power(37, 4, 'bubble'); b.power(68, 4, 'snorkel');
    b.photo(114, 12);                                   // dive between the sunken rocks
    b.ground(149, 166, 7); b.tree(156, 6); b.moose(158); b.power(164, 4, 'gun');
    b.checkpoint(151, 6);
    b.ground(167, 196, 1);
    b.ground(178, 182, 7);
    b.water(167, 196, 8);
    b.mover(168, 194, 7, 3, 1.0, 'ice'); b.coins(176, 178, 6);   // drifting ice floe
    b.coins(170, 176, 11); b.coins(185, 192, 10); b.coins(179, 181, 5);
    b.salmon(172, 10); b.salmon(190, 11); b.eagle(186, 3);
    b.ground(197, 209, 7); b.tree(207, 6);
    b.flag(203, 6);
  }
},
{
  name: 'Hayden Valley', fact: 'Hayden Valley is Yellowstone’s most famous wildlife meadow — a real-life safari! Huge herds of bison graze here; a big bull can weigh 2,000 pounds and still sprint 35 miles per hour. Grizzly bears, wolves, and elk roam the valley too. Rangers always keep a safe distance — and so should Allie!',
  theme: 'hayden', cols: 210,
  build(b) {
    b.ground(0, 34, 3); b.start(3, 10);
    b.tree(10, 10); b.tree(28, 10);
    b.bison(22); b.coins(12, 18, 9); b.power(26, 9, 'gun'); b.power(33, 9, 'hat');
    b.ground(35, 40, 1); b.water(35, 40, 11); b.salmon(37, 11);   // river crossing
    b.ground(41, 74, 3);
    b.stampede(44, 72, 11);                      // ⚠ THE HERD IS COMING — RUN!
    b.coins(55, 60, 9); b.platform(66, 68, 8); b.coins(66, 68, 7); b.tree(71, 10);
    b.blockRow(67, 68, 5); b.photo(67, 4);       // brave the stampede's high refuge
    b.ground(75, 81, 1); b.water(75, 81, 11); b.salmon(78, 11);   // second river
    b.ground(82, 118, 3); b.wolf(86); b.bison(102); b.eagle(96, 4); b.grizzly(106);
    b.coins(86, 92, 9); b.geyser(110, 11); b.coinCol(110, 5, 7); b.mudpot(114);
    b.pool(119, 121);                            // mud pots
    b.ground(122, 169, 3); b.elk(132); b.wolf(142); b.bison(148); b.grizzly(160);
    b.coins(140, 146, 9); b.tree(126, 10); b.tree(156, 10); b.power(140, 8, 'bubble');
    b.checkpoint(129, 10);
    b.ground(170, 176, 1); b.water(170, 176, 11); b.salmon(172, 11);  // third river
    b.mover(166, 178, 10, 2, 0.7, 'bison');      // or hitch a ride on a friendly bison!
    b.ground(177, 209, 3); b.elk(184); b.bison(196);
    b.coins(188, 194, 9); b.tree(200, 10);
    b.flag(202, 10);
  }
},
{
  name: 'Grand Canyon of the Yellowstone', fact: 'This canyon is about 20 miles long and over 1,000 feet deep, carved by the rushing Yellowstone River. Its golden-yellow cliffs are how the whole park got its name! The mighty Lower Falls plunges 308 feet — that’s almost twice as tall as Niagara Falls. Can you hear it thunder?',
  theme: 'canyon', cols: 190,
  quake: { period: 850, dur: 150, rocks: true },   // real earthquakes shake rocks loose here!
  build(b) {
    b.ground(0, 20, 6); b.start(3, 7); b.tree(8, 7);
    b.coins(10, 15, 6);
    b.ground(23, 25, 4); b.ground(28, 30, 3);    // stepping ledges down
    b.coins(23, 25, 9);
    b.ground(32, 58, 2); b.coins(36, 42, 10); b.eagle(44, 5); b.elk(50); b.power(36, 9, 'bubble');
    b.draft(50, 51, 3, 11);                          // feel the updraft — just float!
    b.blockRow(46, 48, 3); b.photo(47, 2);           // ride the draft, drift LEFT to the nest
    b.pool(59, 67);                              // rapids
    b.platform(60, 62, 10); b.platform(65, 67, 9);
    b.coins(60, 62, 9);
    b.ground(68, 70, 4); b.ground(73, 75, 6); b.ground(78, 80, 8); // cliff climb
    b.coinCol(69, 7, 8); b.coins(73, 75, 6); b.coins(78, 80, 4);
    b.ground(81, 99, 9);                         // upper rim (sealed against the ledge)
    b.coins(86, 92, 3); b.eagle(90, 2); b.tree(96, 4); b.power(92, 2, 'gun');
    b.checkpoint(94, 4);
    b.pool(100, 110);                            // gorge
    b.platform(101, 103, 7); b.platform(106, 108, 9);
    b.coins(101, 103, 6);
    b.ground(111, 130, 4); b.grizzly(118); b.coins(122, 126, 8); b.power(122, 7, 'hat');
    b.pool(131, 133);
    b.ground(134, 152, 4); b.elk(144); b.tree(139, 9);
    b.pool(153, 161);                            // lower rapids
    b.platform(153, 161, 10);                    // boardwalk bridges bank to bank
    b.coins(155, 159, 9);
    b.ground(162, 189, 4); b.grizzly(170); b.eagle(178, 4);
    b.coins(174, 180, 8); b.tree(184, 9);
    b.flag(182, 9);
  }
},
{
  name: 'Old Faithful', fact: 'Old Faithful is the most famous geyser in the world! About every 90 minutes it blasts thousands of gallons of boiling water up to 180 feet into the sky. It earned its name by keeping that schedule for over a hundred years — park rangers can predict every show. Ready to ride one?',
  theme: 'faithful', cols: 212,
  build(b) {
    b.ground(0, 30, 2); b.start(3, 11); b.tree(8, 11); b.tree(14, 11);
    b.bison(20); b.coins(10, 16, 10); b.geyser(26, 12); b.coinCol(26, 6, 8);
    b.pool(31, 33);
    b.ground(34, 60, 2); b.geyser(44, 12); b.geyser(54, 12); b.eagle(64, 4);
    b.coinCol(44, 5, 7); b.coinCol(54, 5, 7); b.power(38, 9, 'gun');
    b.pool(61, 72);
    b.platform(63, 65, 9); b.platform(68, 70, 9);
    b.coins(63, 65, 8); b.coins(68, 70, 8);
    b.ground(73, 100, 2); b.bison(82); b.geyser(92, 12); b.coins(78, 86, 10); b.tree(97, 11);
    b.power(90, 9, 'berry');
    b.pool(101, 103);
    b.crumble(101, 103, 11);                     // crumbling causeway over the hot pool
    b.ground(104, 152, 2); b.bison(112); b.geyser(116, 12); b.eagle(124, 5);
    b.coins(120, 128, 10); b.coinCol(116, 6, 8); b.tree(134, 11);
    b.grizzly(140); b.geyser(146, 12); b.coinCol(146, 6, 8); b.power(110, 9, 'bubble');
    b.checkpoint(108, 11); b.mudpot(130);
    b.pool(153, 154);
    b.ground(155, 162, 3); b.geyser(158, 11);    // Old Faithful's cone
    b.ground(163, 211, 2); b.tree(199, 11); b.tree(206, 11);
    // the geyser stairway: ride three eruptions to reach the summit flag
    b.blockRow(165, 168, 7); b.geyser(166, 7);
    b.blockRow(172, 175, 6); b.geyser(173, 6);
    b.blockRow(180, 190, 5);
    b.coins(161, 163, 8); b.coins(169, 171, 5); b.coins(176, 178, 4);
    b.coins(181, 185, 4);
    b.photo(177, 11);                            // tucked away on the floor beneath the stairway
    b.flag(187, 4);
  }
},
{
  name: "Axel's Caldera Lair", fact: 'Axel is hiding inside the Yellowstone Caldera — a gigantic volcano crater about 30 by 45 miles wide! A huge chamber of hot magma deep below powers every geyser and hot spring in the park. Don’t worry: it hasn’t erupted in about 640,000 years... but tonight, Axel has made it EXTRA angry!',
  theme: 'lair', cols: 30, boss: true,
  build(b) {
    b.ground(0, 29, 2); b.start(3, 11);
    // left tower: small staggered ledges zig-zag up to the water gun
    // (the middle ledges crumble — the arena degrades as the fight rages)
    b.platform(3, 4, 9); b.crumble(6, 7, 8); b.platform(3, 4, 6);
    b.power(3, 5, 'gun'); b.coins(3, 4, 8); b.coins(6, 7, 7);
    // right tower: mirror climb up to the bubble blower
    b.platform(25, 26, 9); b.crumble(22, 23, 8); b.platform(25, 26, 6);
    b.power(26, 5, 'bubble'); b.coins(25, 26, 8); b.coins(22, 23, 7);
    b.coins(13, 16, 9);
  }
},
];

// the wildlife photo album: what Allie photographs in each area
const PHOTO_META = [
  { emoji: '🦌', name: 'Elk on the Terraces' },
  { emoji: '♨️', name: 'Steamboat Geyser' },
  { emoji: '🌈', name: 'Rainbow Thermophiles' },
  { emoji: '🐟', name: 'Cutthroat Trout' },
  { emoji: '🦬', name: 'Thundering Bison' },
  { emoji: '🦅', name: 'Canyon Bald Eagle' },
  { emoji: '💦', name: 'Old Faithful Blast' },
];

// Axel's taunt after clearing each of the 7 areas (index = level cleared)
const AXEL_TAUNTS = [
  "Took you long enough! These terraces took 8,000 years — you nearly matched them!",
  "Norris is the HOTTEST spot in the park — and I'm still too cool to catch!",
  "Ooooh, a rainbow! Make a wish, Allie — wish you were FASTER! Hee hee!",
  "You swim like a fish... but I swim like an EVIL fish! Blub-blub, bye!",
  "I told the bison you were a wolf! HA! Should've seen your little face!",
  "You climbed 1,000 feet of canyon?! Ugh — you're starting to ANNOY me!",
  "Fine! FINE! Come to my lair then — Aria and I will be WAITING! MWAHAHA!",
];

/* --------------------------- GAME STATE --------------------------- */
let state = 'title';     // title | story | intro | play | pause | dead | complete | rescue | win | over
let cur = 0;             // current level index
let lvl = null;          // parsed level
let score = 0, badges = 0, lives = 3;
let snapScore = 0, snapBadges = 0;
let frame = 0, stTimer = 0, camX = 0, storyPanel = 0;
let checkpoint = null;   // { level, tx, ty } — survives deaths, cleared on fresh level entry

const p = { x: 0, y: 0, w: 28, h: 26, vx: 0, vy: 0, face: 1, onGround: false,
            inWater: false, anim: 0, coyote: 0, buffer: 0, hop: 0, canCut: false,
            weapon: null, ammo: 0, inv: 0, dead: false,
            hat: false, boostT: 0, snorkel: false, carrier: null };

// one centralized hit: the Ranger Hat absorbs a single enemy/projectile hit
function hurtPlayer() {
  if (p.inv > 0 || p.dead) return;
  if (p.hat) {
    p.hat = false; p.inv = 100;
    addPop(p.x + p.w / 2, p.y - 14, 'HAT SAVED YOU!', '#8cf0b4');
    sfx.hatpop();
  } else die();
}

function solidAt(tx, ty) {
  if (ty >= ROWS) return false;
  if (tx < 0 || tx >= lvl.cols) return true;     // walls at level edges
  if (ty < 0) return false;
  const c = lvl.g[ty][tx];
  if (c === 'C') { const s = lvl.crumbles.get(tx + ',' + ty); return !s || s.gone <= 0; }
  return c === 'X' || c === 'G';
}
function tileAt(tx, ty) {
  if (tx < 0 || tx >= lvl.cols || ty < 0 || ty >= ROWS) return ' ';
  return lvl.g[ty][tx];
}
function groundTopAt(g, x) {
  for (let y = 0; y < ROWS; y++) { const c = g[y][x]; if (c === 'X' || c === 'G') return y; }
  return ROWS;
}

const ENEMY_DIMS = { bison: [58, 38], elk: [50, 46], grizzly: [66, 46] };

function loadLevel(i, fresh = true) {
  const def = LEVELDEFS[i];
  const b = new B(def.cols);
  def.build(b);
  lvl = {
    name: def.name, fact: def.fact, theme: THEMES[def.theme], cols: def.cols,
    g: b.g, geysers: [], enemies: [], powers: [], shots: [], eshots: [],
    checks: [], pops: [], movers: [], drafts: [], rocks: [], booms: [],
    crumbles: new Map(), stampede: null, quake: def.quake || null, time: 0,
    flag: b.flagT, start: b.startPos, boss: null,
  };
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < def.cols; x++)
    if (b.g[y][x] === 'C') lvl.crumbles.set(x + ',' + y, { t: 0, gone: 0 });
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < def.cols; x++)
    if (b.g[y][x] === 'G') lvl.geysers.push({ tx: x, ty: y, wasOn: false });
  for (const e of b.ents) {
    if (ENEMY_DIMS[e.type]) {
      const [w, h] = ENEMY_DIMS[e.type];
      const gy = groundTopAt(b.g, e.tx);
      lvl.enemies.push({ type: e.type, x: e.tx * T, y: gy * T - h, w, h,
                         vx: e.type === 'grizzly' ? 0.7 : e.type === 'elk' ? 1.3 : 0.9,
                         hp: e.type === 'grizzly' ? 2 : 1,
                         alive: true, squish: 0, flash: 0, anim: Math.random() * 10 });
    } else if (e.type === 'eagle') {
      lvl.enemies.push({ type: 'eagle', x: e.tx * T, y: e.ty * T, w: 38, h: 24, hp: 1,
                         baseX: e.tx * T, baseY: e.ty * T, dir: 1, alive: true, squish: 0, flash: 0,
                         seed: e.tx * 0.37 });
    } else if (e.type === 'salmon') {
      lvl.enemies.push({ type: 'salmon', x: e.tx * T, y: e.ty * T, w: 44, h: 20, hp: 1,
                         baseX: e.tx * T, baseY: e.ty * T, dir: 1, alive: true, squish: 0, flash: 0,
                         seed: e.tx * 0.53 });
    } else if (e.type === 'power') {
      lvl.powers.push({ kind: e.kind, x: e.tx * T + 6, y: e.ty * T + 6, taken: false });
    } else if (e.type === 'photo') {
      lvl.powers.push({ kind: 'photo', x: e.tx * T + 6, y: e.ty * T + 6,
                        taken: !!(photosFound & (1 << i)) });
    } else if (e.type === 'check') {
      lvl.checks.push({ x: e.tx * T, y: e.ty * T, tx: e.tx, ty: e.ty, on: false });
    } else if (e.type === 'wolf') {
      const gy = groundTopAt(b.g, e.tx);
      lvl.enemies.push({ type: 'wolf', x: e.tx * T, y: gy * T - 30, w: 46, h: 30, vx: 1.1,
                         hp: 1, alive: true, squish: 0, flash: 0, anim: 0, chaseT: 0, cool: 0 });
    } else if (e.type === 'moose') {
      const gy = groundTopAt(b.g, e.tx);
      lvl.enemies.push({ type: 'moose', x: e.tx * T, y: gy * T - 52, w: 62, h: 52, vx: 0,
                         hp: 2, alive: true, squish: 0, flash: 0, anim: 0, mode: 'idle', tired: 0 });
    } else if (e.type === 'mudpot') {
      const gy = groundTopAt(b.g, e.tx);
      lvl.enemies.push({ type: 'mudpot', x: e.tx * T - 2, y: gy * T - 30, w: 44, h: 30, vx: 0,
                         hp: 1, alive: true, squish: 0, flash: 0, anim: 0, lobT: 100 + (e.tx % 5) * 22 });
    } else if (e.type === 'mover') {
      lvl.movers.push({ x: e.x0 * T, y: e.ty * T, w: e.w * T, h: 16,
                        min: e.x0 * T, max: (e.x1 - e.w + 1) * T,
                        speed: e.speed, dir: 1, dx: 0, skin: e.skin });
    } else if (e.type === 'draft') {
      lvl.drafts.push({ x: e.x0 * T, y: e.y0 * T, w: (e.x1 - e.x0 + 1) * T, h: (e.y1 - e.y0 + 1) * T });
    } else if (e.type === 'stampede') {
      lvl.stampede = { x0: e.x0 * T, x1: e.x1 * T, top: e.top, spawnT: 30 };
    }
  }
  if (def.boss) {
    lvl.boss = { x: 24 * T, y: 12 * T - 54, w: 64, h: 54, vx: 0, vy: 0, face: -1,
                 hp: 6, maxHp: 6, inv: 0, jumpT: 90, spitT: 200, hops: 0, dead: false };
    lvl.cage = { x: 27 * T, open: false };
  }
  p.x = lvl.start.x * T + 6;
  p.y = (lvl.start.y + 1) * T - p.h;
  if (fresh) checkpoint = null;
  else if (checkpoint && checkpoint.level === i) {
    const c = lvl.checks.find(cc => cc.tx === checkpoint.tx);
    if (c) c.on = true;
    p.x = checkpoint.tx * T + 4;
    p.y = (checkpoint.ty + 1) * T - p.h;
  }
  p.vx = p.vy = 0; p.face = 1; p.onGround = false; p.inWater = false; p.dead = false; p.hop = 0;
  p.inv = fresh ? 0 : 120;
  camX = Math.max(0, Math.min(p.x - VW / 3, lvl.cols * T - VW));
  if (fresh) { snapScore = score; snapBadges = badges; }
  else { score = snapScore; badges = snapBadges; }
}

/* --------------------------- GEYSERS --------------------------- */
function geyserPhase(g) { return ((frame / 60) + g.tx * 0.73) % 5.2; }
function geyserActive(g) { return geyserPhase(g) < 1.7; }
function geyserRect(g) { return { x: g.tx * T - 8, y: (g.ty - 7) * T, w: T + 16, h: 7 * T }; }
function hit(a, b2) { return a.x < b2.x + b2.w && a.x + a.w > b2.x && a.y < b2.y + b2.h && a.y + a.h > b2.y; }

/* --------------------------- PLAYER UPDATE --------------------------- */
function updatePlayer() {
  if (p.inv > 0) p.inv--;
  if (p.boostT > 0) p.boostT--;
  // water check (body center)
  const wasWater = p.inWater;
  const cx = Math.floor((p.x + p.w / 2) / T), cy = Math.floor((p.y + p.h / 2) / T);
  p.inWater = tileAt(cx, cy) === 'W';
  if (p.inWater && !wasWater && p.vy > 3) sfx.splash();

  // horizontal (huckleberry boost & snorkel raise the caps)
  const boost = p.boostT > 0 ? 1.4 : 1;
  const ACC = (p.inWater ? 0.35 : 0.55) * boost;
  const MAXV = p.inWater ? (p.snorkel ? 4.4 : 3.2) : 4.4 * boost;
  if (heldL()) { p.vx -= ACC; p.face = -1; }
  if (heldR()) { p.vx += ACC; p.face = 1; }
  if (!heldL() && !heldR()) p.vx *= p.onGround ? 0.78 : 0.92;
  p.vx = Math.max(-MAXV, Math.min(MAXV, p.vx));
  if (Math.abs(p.vx) < 0.05) p.vx = 0;

  // jumping / swimming
  if (tapJump()) p.buffer = 7;
  if (p.onGround) p.coyote = 7;
  if (p.inWater) {
    p.vy += 0.16;
    if (heldU()) p.vy -= 0.42;
    p.vy = Math.min(2.4, p.vy);
    if (p.hop > 0) p.hop--;
    else p.vy = Math.max(-3.4, p.vy);   // swim speed cap (suspended during a breach hop)
    // breach hop when at the surface
    const headTy = Math.floor((p.y + 4) / T);
    if (tapJump() && tileAt(cx, headTy - 1) !== 'W' && tileAt(cx, headTy) === 'W') {
      p.vy = -9.8; p.hop = 25; sfx.jump();
    }
  } else {
    if (p.buffer > 0 && p.coyote > 0) {
      p.vy = -13.0; p.buffer = 0; p.coyote = 0; p.onGround = false; p.canCut = true; sfx.jump();
    }
    if (!heldU() && p.vy < -4 && p.canCut) p.vy = -4;   // variable jump height (not on geyser rides)
    p.vy += 0.62;
    if (p.vy > 14) p.vy = 14;
  }
  if (p.buffer > 0) p.buffer--;
  if (p.coyote > 0) p.coyote--;

  // fire the water gun / bubble blower
  if (tapFire() && p.weapon && p.ammo > 0) {
    p.ammo--;
    const sx = p.face > 0 ? p.x + p.w + 2 : p.x - 10;
    if (p.weapon === 'gun') {
      lvl.shots.push({ kind: 'drop', x: sx, y: p.y + 8, vx: p.face * 8.5, vy: -0.15, life: 90 });
      sfx.shoot();
    } else {
      lvl.shots.push({ kind: 'bub', x: sx, y: p.y + 4, vx: p.face * 3.1, vy: -0.35, life: 140, seed: frame });
      sfx.bubble();
    }
    if (p.ammo <= 0) p.weapon = null;
  }

  // --- horizontal movement & collision ---
  p.x += p.vx;
  if (p.x < 0) { p.x = 0; p.vx = 0; }
  {
    const y0 = Math.floor(p.y / T), y1 = Math.floor((p.y + p.h - 1) / T);
    if (p.vx > 0) {
      const tx = Math.floor((p.x + p.w) / T);
      for (let ty = y0; ty <= y1; ty++) if (solidAt(tx, ty)) { p.x = tx * T - p.w - 0.01; p.vx = 0; break; }
    } else if (p.vx < 0) {
      const tx = Math.floor(p.x / T);
      for (let ty = y0; ty <= y1; ty++) if (solidAt(tx, ty)) { p.x = (tx + 1) * T + 0.01; p.vx = 0; break; }
    }
  }

  // --- vertical movement & collision ---
  const prevBottom = p.y + p.h;
  p.y += p.vy;
  p.onGround = false;
  {
    const x0 = Math.floor((p.x + 2) / T), x1 = Math.floor((p.x + p.w - 3) / T);
    if (p.vy > 0) {
      const ty = Math.floor((p.y + p.h) / T);
      for (let tx = x0; tx <= x1; tx++) {
        const c = tileAt(tx, ty);
        const landSolid = solidAt(tx, ty);
        const landPlat = c === '=' && prevBottom <= ty * T + 0.5;
        if (landSolid || landPlat) {
          p.y = ty * T - p.h; p.vy = 0; p.onGround = true; break;
        }
      }
    } else if (p.vy < 0) {
      const ty = Math.floor(p.y / T);
      for (let tx = x0; tx <= x1; tx++) if (solidAt(tx, ty)) { p.y = (ty + 1) * T + 0.01; p.vy = 0; break; }
    }
  }

  // waterfall updrafts: rising air floats Allie upward
  if (!p.inWater) {
    for (const d of lvl.drafts) {
      if (p.x + p.w > d.x && p.x < d.x + d.w && p.y + p.h > d.y && p.y < d.y + d.h) {
        p.vy -= 0.95;
        if (p.vy < -7) p.vy = -7;
        p.canCut = false;
      }
    }
  }

  // moving platforms (rafts / ice floes / bison backs): land & ride
  p.carrier = null;
  for (const m of lvl.movers) {
    if (p.vy >= 0 && p.x + p.w - 4 > m.x && p.x + 4 < m.x + m.w &&
        prevBottom <= m.y + 2 && p.y + p.h >= m.y - 2 && p.y + p.h <= m.y + 14) {
      p.y = m.y - p.h; p.vy = 0; p.onGround = true; p.carrier = m;
    }
  }
  if (p.carrier) p.x += p.carrier.dx;

  // crumbling travertine: standing on it starts the collapse
  if (p.onGround) {
    const fy = Math.floor((p.y + p.h + 2) / T);
    for (let tx = Math.floor((p.x + 4) / T); tx <= Math.floor((p.x + p.w - 4) / T); tx++) {
      if (tileAt(tx, fy) === 'C') {
        const s = lvl.crumbles.get(tx + ',' + fy);
        if (s && s.gone <= 0 && s.t === 0) { s.t = 1; sfx.crumb(); }
      }
    }
  }

  // fell into the void
  if (p.y > ROWS * T + 60) return die();

  // coins / hazards
  const sx0 = Math.floor((p.x + 4) / T), sx1 = Math.floor((p.x + p.w - 4) / T);
  const sy0 = Math.floor((p.y + 4) / T), sy1 = Math.floor((p.y + p.h - 4) / T);
  for (let ty = sy0; ty <= sy1; ty++) for (let tx = sx0; tx <= sx1; tx++) {
    const c = tileAt(tx, ty);
    if (c === 'o') { lvl.g[ty][tx] = ' '; score += 100; badges++; addPop(tx * T + 20, ty * T, '+100'); sfx.coin(); }
    else if (c === '^') return die();
  }

  // checkpoints
  for (const c of lvl.checks) {
    if (!c.on && hit(p, { x: c.x - 2, y: c.y - 20, w: 44, h: 62 })) {
      c.on = true;
      checkpoint = { level: cur, tx: c.tx, ty: c.ty };
      addPop(c.x + 20, c.y - 24, 'CHECKPOINT!', '#8cf0b4');
      sfx.check();
    }
  }

  // power-ups & collectibles
  for (const pw of lvl.powers) {
    if (pw.taken) continue;
    if (hit(p, { x: pw.x, y: pw.y, w: 28, h: 28 })) {
      pw.taken = true;
      if (pw.kind === 'photo') {
        photosFound |= (1 << cur); store('allie_photos', photosFound);
        score += 500; addPop(pw.x + 14, pw.y - 12, 'WILDLIFE PHOTO! 📷', '#8cf0b4'); sfx.photo();
      } else if (pw.kind === 'hat') {
        p.hat = true; score += 50; addPop(pw.x + 14, pw.y - 12, 'RANGER HAT!', '#ffd166'); sfx.power();
      } else if (pw.kind === 'berry') {
        p.boostT = 600; score += 50; addPop(pw.x + 14, pw.y - 12, 'BERRY SPEED BOOST!', '#d8a0f4'); sfx.power();
      } else if (pw.kind === 'snorkel') {
        p.snorkel = true; score += 50; addPop(pw.x + 14, pw.y - 12, 'SNORKEL!', '#a0e8ff'); sfx.power();
      } else {
        p.weapon = pw.kind;
        p.ammo = pw.kind === 'gun' ? 18 : 12;
        score += 50; sfx.power();
        addPop(pw.x + 14, pw.y - 12, pw.kind === 'gun' ? 'WATER GUN!' : 'BUBBLE BLOWER!', '#a0e8ff');
      }
    }
  }

  // geysers: boost!
  for (const g of lvl.geysers) {
    const on = geyserActive(g);
    if (on && !g.wasOn && Math.abs(g.tx * T - p.x) < VW * 0.7) sfx.geyser();
    g.wasOn = on;
    if (on && hit(p, geyserRect(g))) { p.vy = -18; p.onGround = false; p.canCut = false; }
  }

  // enemies
  for (const e of lvl.enemies) {
    if (!e.alive) continue;
    if (hit(p, e)) {
      if (e.type === 'salmon' && p.snorkel) continue;      // snorkel: salmon ignore you
      if (e.type === 'mudpot') {
        // the crusty lid is safe to bounce off — the danger is the mud it lobs
        if (p.vy > 0.5 && (p.y + p.h) - e.y < 20) { p.vy = -10.5; sfx.bubble(); }
        else if (p.inv <= 0) return hurtPlayer();
        continue;
      }
      if (p.vy > 0.5 && (p.y + p.h) - e.y < 20) {
        damageEnemy(e, true);
        p.vy = e.type === 'runner' ? -11 : -9.5;           // stampede backs bounce higher
      } else if (p.inv <= 0) return hurtPlayer();
    }
  }

  // the boss
  if (lvl.boss && !lvl.boss.dead) {
    const bo = lvl.boss;
    if (hit(p, bo)) {
      if (p.vy > 0.5 && (p.y + p.h) - bo.y < 24 && bo.inv <= 0) {
        bo.hp--; bo.inv = 70; p.vy = -11; score += 300; sfx.roar();
        addPop(bo.x + bo.w / 2, bo.y - 10, '+300');
        if (bo.hp <= 0) return defeatBoss();
      } else if (bo.inv <= 0 && p.inv <= 0) return hurtPlayer();
    }
  }

  // flag
  if (lvl.flag) {
    const fx = lvl.flag.x * T + T / 2;
    const fTop = (lvl.flag.y - 3) * T, fBot = (lvl.flag.y + 1) * T;
    if (Math.abs(p.x + p.w / 2 - fx) < 22 && p.y + p.h > fTop && p.y < fBot) {
      state = 'complete'; stTimer = 0; sfx.flag();
      // save progress: this level is done, the next one unlocks
      levelsDone |= (1 << cur); store('allie_levels', levelsDone);
      // record time, medal & best
      lvl.finalSecs = lvl.time / 60;
      lvl.medal = medalFor(cur, lvl.finalSecs);
      const bk = 'allie_best_' + cur;
      const prev = loadSave(bk, null);
      lvl.newBest = prev === null || lvl.finalSecs < prev;
      if (lvl.newBest) store(bk, lvl.finalSecs);
      lvl.bestSecs = lvl.newBest ? lvl.finalSecs : prev;
      if (lvl.medal) setTimeout(() => { if (!muted) sfx.medal(); }, 700);
      return;
    }
  }

  p.anim += Math.abs(p.vx) * 0.12 + (p.inWater ? 0.08 : 0);

  // camera
  const target = p.x + p.w / 2 - VW * 0.42;
  camX += (target - camX) * 0.12;
  camX = Math.max(0, Math.min(camX, lvl.cols * T - VW));
}

function damageEnemy(e, stomped) {
  e.hp--;
  if (e.hp <= 0) {
    e.alive = false; e.squish = 22; score += stomped ? 200 : 150;
    addPop(e.x + e.w / 2, e.y - 6, stomped ? '+200' : '+150');
    sfx[stomped ? 'stomp' : 'hit']();
  } else {
    e.flash = 30; e.vx = (e.vx > 0 ? 1 : -1) * 1.5;   // angry grizzly speeds up
    score += 100; addPop(e.x + e.w / 2, e.y - 6, '+100'); sfx.hit();
  }
}

function addPop(x, y, txt, color = '#ffd866') {
  lvl.pops.push({ x, y, txt, color, life: 45 });
}
function updatePops() {
  for (const q of lvl.pops) { q.y -= 0.7; q.life--; }
  lvl.pops = lvl.pops.filter(q => q.life > 0);
}

function die() {
  if (p.dead) return;
  p.dead = true; p.vy = -10; p.vx = 0;
  p.weapon = null; p.ammo = 0;
  p.hat = false; p.boostT = 0; p.snorkel = false; p.carrier = null;
  state = 'dead'; stTimer = 0; sfx.hurt();
}

function defeatBoss() {
  const bo = lvl.boss;
  bo.dead = true;
  bo.vy = -9;
  bo.vx = -bo.face * 3.5;      // knocked backward, away from Allie
  bo.inv = 0;
  levelsDone |= (1 << cur); store('allie_levels', levelsDone);   // the finale counts too
  state = 'rescue'; stTimer = 0;
  sfx.rescue();
}

/* --------------------------- ENEMY / BOSS UPDATE --------------------------- */
function updateEnemies() {
  for (const e of lvl.enemies) {
    if (!e.alive) { if (e.squish > 0) e.squish--; continue; }
    if (e.flash > 0) e.flash--;
    if (e.type === 'bison' || e.type === 'elk' || e.type === 'grizzly') {
      e.anim += 0.15;
      const nx = e.x + e.vx;
      const footX = e.vx > 0 ? nx + e.w + 2 : nx - 2;
      const midY = Math.floor((e.y + e.h / 2) / T);
      const belowY = Math.floor((e.y + e.h + 4) / T);
      const ftx = Math.floor(footX / T);
      if (solidAt(ftx, midY) || !solidAt(ftx, belowY)) e.vx = -e.vx;
      else e.x = nx;
    } else if (e.type === 'eagle') {
      e.x += e.dir * 1.1;
      if (e.x > e.baseX + 100) e.dir = -1;
      if (e.x < e.baseX - 100) e.dir = 1;
      e.y = e.baseY + Math.sin(frame * 0.05 + e.seed) * 34;
    } else if (e.type === 'salmon') {
      const nx = e.x + e.dir * 1.5;
      const frontTx = Math.floor((e.dir > 0 ? nx + e.w + 4 : nx - 4) / T);
      const myTy = Math.floor((e.y + e.h / 2) / T);
      if (tileAt(frontTx, myTy) !== 'W' || Math.abs(nx - e.baseX) > 140) e.dir = -e.dir;
      else e.x = nx;
      e.y = e.baseY + Math.sin(frame * 0.06 + e.seed) * 10;
    } else if (e.type === 'wolf') {
      e.anim += 0.18;
      if (e.cool > 0) e.cool--;
      const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
      const sameBand = Math.abs((p.y + p.h) - (e.y + e.h)) < 60;
      if (e.cool <= 0 && e.chaseT < 130 && sameBand && Math.abs(dx) < 280 && state === 'play') {
        e.vx = (dx > 0 ? 1 : -1) * 2.6;          // brief chase burst
        e.chaseT++;
      } else {
        if (e.chaseT > 0) { e.chaseT = 0; e.cool = 130; }
        e.vx = (e.vx >= 0 ? 1 : -1) * 1.1;       // back to patrol pace
      }
      const nx = e.x + e.vx;
      const ftx = Math.floor((e.vx > 0 ? nx + e.w + 2 : nx - 2) / T);
      const midY = Math.floor((e.y + e.h / 2) / T);
      const belowY = Math.floor((e.y + e.h + 4) / T);
      if (solidAt(ftx, midY) || !solidAt(ftx, belowY)) { e.vx = -e.vx; e.chaseT = 0; e.cool = 60; }
      else e.x = nx;
    } else if (e.type === 'moose') {
      e.anim += 0.12;
      if (e.mode === 'idle') {
        const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
        const sameBand = Math.abs((p.y + p.h) - (e.y + e.h)) < 60;
        if (sameBand && Math.abs(dx) < 330 && state === 'play') { e.mode = 'charge'; e.vx = (dx > 0 ? 1 : -1) * 3.3; }
      } else if (e.mode === 'charge') {
        const nx = e.x + e.vx;
        const ftx = Math.floor((e.vx > 0 ? nx + e.w + 2 : nx - 2) / T);
        const midY = Math.floor((e.y + e.h / 2) / T);
        const belowY = Math.floor((e.y + e.h + 4) / T);
        if (solidAt(ftx, midY) || !solidAt(ftx, belowY)) { e.mode = 'tired'; e.tired = 110; e.vx = 0; }
        else e.x = nx;
      } else if (--e.tired <= 0) e.mode = 'idle';
    } else if (e.type === 'mudpot') {
      if (--e.lobT <= 0) {
        e.lobT = 165;
        const dist = Math.abs(p.x - e.x);
        if (dist < 520 && dist > 130) {           // never point-blank into a jump arc
          const d = p.x > e.x ? 1 : -1;
          lvl.eshots.push({ x: e.x + e.w / 2, y: e.y + 6, vx: d * 1.3, vy: -7.2, life: 130, mud: true });
        }
      }
    } else if (e.type === 'runner') {
      e.anim += 0.3;
      e.x += 4.5;
      if (lvl.stampede && e.x > lvl.stampede.x1 + 300) { e.alive = false; e.squish = 0; }
    }
  }

  // bison stampede: while Allie is in the zone, runners thunder in from behind
  const st = lvl.stampede;
  if (st && state === 'play' && p.x > st.x0 && p.x < st.x1) {
    if (--st.spawnT <= 0) {
      st.spawnT = 105;
      const live = lvl.enemies.filter(e => e.type === 'runner' && e.alive).length;
      if (live < 3) {
        lvl.enemies.push({ type: 'runner', x: Math.max(st.x0 - 200, camX - 120), y: st.top * T - 38,
                           w: 58, h: 38, vx: 4.5, hp: 1, alive: true, squish: 0, flash: 0, anim: 0 });
        sfx.quake();
      }
    }
  }
}

/* ------------------- MOVERS, CRUMBLES, QUAKES & ROCKS ------------------- */
function updateWorld() {
  for (const m of lvl.movers) {
    m.dx = m.speed * m.dir;
    m.x += m.dx;
    if (m.x <= m.min) { m.x = m.min; m.dir = 1; }
    if (m.x >= m.max) { m.x = m.max; m.dir = -1; }
  }
  for (const s of lvl.crumbles.values()) {
    if (s.gone > 0) { if (--s.gone === 0) s.t = 0; }
    else if (s.t > 0 && ++s.t > 38) { s.gone = 190; }
  }
  const q = lvl.quake;
  if (q) {
    const ph = frame % q.period;
    q.active = ph < q.dur;
    if (q.active && ph === 0 && Math.abs((p.x + p.w / 2) - camX - VW / 2) < VW) sfx.quake();
    if (q.active && q.rocks && frame % 55 === 0 && state === 'play') {
      const rx = p.x + ((frame * 131) % 360) - 160;
      lvl.rocks.push({ x: rx, y: -30, vy: 0, warn: 42 });
    }
  }
  for (const r of lvl.rocks) {
    if (r.warn > 0) { r.warn--; continue; }
    r.vy = Math.min(9, r.vy + 0.5);
    r.y += r.vy;
    const ty = Math.floor((r.y + 14) / T), tx = Math.floor((r.x + 8) / T);
    if (solidAt(tx, ty) || r.y > ROWS * T) {
      if (r.magma) { lvl.booms.push({ x: r.x + 9, y: ty * T - 4, t: 0 }); sfx.roar(); }
      r.dead = true; continue;
    }
    if (state === 'play' && p.inv <= 0 && hit({ x: r.x, y: r.y, w: 18, h: 16 }, p)) { r.dead = true; hurtPlayer(); }
  }
  lvl.rocks = lvl.rocks.filter(r => !r.dead);
  // magma explosions: a growing fireball that singes anything close
  for (const bm of lvl.booms) {
    bm.t++;
    if (bm.t < 24 && state === 'play' && p.inv <= 0) {
      const R = 22 + bm.t * 2.4;
      const dx = (p.x + p.w / 2) - bm.x, dy = (p.y + p.h / 2) - bm.y;
      if (dx * dx + dy * dy < R * R) hurtPlayer();
    }
  }
  lvl.booms = lvl.booms.filter(b => b.t < 36);
}

function updateShots() {
  for (const s of lvl.shots) {
    if (s.kind === 'drop') { s.vy += 0.03; }
    else { s.vx *= 0.985; s.vy = -0.35 + Math.sin((frame + s.seed) * 0.2) * 0.15; }
    s.x += s.vx; s.y += s.vy; s.life--;
    const tx = Math.floor(s.x / T), ty = Math.floor(s.y / T);
    if (solidAt(tx, ty) || s.life <= 0) { s.life = 0; continue; }
    const box = { x: s.x - 6, y: s.y - 6, w: 12, h: 12 };
    for (const e of lvl.enemies) {
      if (e.alive && hit(box, e)) { damageEnemy(e, false); s.life = 0; break; }
    }
    if (s.life > 0 && lvl.boss && !lvl.boss.dead && lvl.boss.inv <= 0 && hit(box, lvl.boss)) {
      lvl.boss.hp--; lvl.boss.inv = 45; score += 150; sfx.roar(); s.life = 0;
      if (lvl.boss.hp <= 0) defeatBoss();
    }
  }
  lvl.shots = lvl.shots.filter(s => s.life > 0);

  for (const s of lvl.eshots) {
    s.vy += 0.25; s.x += s.vx; s.y += s.vy; s.life--;
    const tx = Math.floor(s.x / T), ty = Math.floor(s.y / T);
    if (solidAt(tx, ty) || s.life <= 0) { s.life = 0; continue; }
    if (state === 'play' && p.inv <= 0 && hit({ x: s.x - 7, y: s.y - 7, w: 14, h: 14 }, p)) { s.life = 0; hurtPlayer(); }
  }
  lvl.eshots = lvl.eshots.filter(s => s.life > 0);
}

function updateBoss() {
  const bo = lvl.boss;
  if (!bo || bo.dead) return;
  if (bo.inv > 0) bo.inv--;
  bo.face = p.x > bo.x ? 1 : -1;

  // gravity + horizontal move with wall stop
  bo.vy += 0.7;
  const prevBottom = bo.y + bo.h;
  bo.x += bo.vx;
  bo.x = Math.max(2 * T, Math.min(bo.x, (lvl.cols - 4) * T));

  // vertical move: land on solid tiles AND one-way platforms (so the boss can chase up)
  bo.y += bo.vy;
  bo.onGround = false;
  const bx0 = Math.floor((bo.x + 6) / T), bx1 = Math.floor((bo.x + bo.w - 6) / T);
  if (bo.vy > 0) {
    const ty = Math.floor((bo.y + bo.h) / T);
    for (let tx = bx0; tx <= bx1; tx++) {
      const c = tileAt(tx, ty);
      if (solidAt(tx, ty) || (c === '=' && prevBottom <= ty * T + 2)) {
        bo.y = ty * T - bo.h; bo.vy = 0; bo.onGround = true; break;
      }
    }
  } else if (bo.vy < 0) {
    const ty = Math.floor(bo.y / T);
    for (let tx = bx0; tx <= bx1; tx++) if (solidAt(tx, ty)) { bo.y = (ty + 1) * T + 0.01; bo.vy = 0; break; }
  }
  if (bo.y > ROWS * T) { bo.y = 12 * T - bo.h; bo.vy = 0; }   // safety

  // jump AI: chase the player, hopping toward them and up onto their platform
  if (bo.onGround) {
    bo.vx *= 0.6;
    bo.jumpT--;
    if (bo.jumpT <= 0) {
      bo.hops++;
      const above = p.y + p.h < bo.y - 8;              // player is on a higher ledge
      const big = above || bo.hops % 3 === 0;
      bo.vy = big ? -15.5 : -10;                       // big hop reaches the small platforms
      bo.vx = bo.face * (big ? 3.4 : 2.6);
      const enraged = bo.hp <= 3;
      bo.jumpT = (enraged ? 38 : 55) + (bo.hops % 3) * (enraged ? 14 : 22);
    }
  }

  // PHASE 2: at half health Axel enrages — the caldera rains exploding magma!
  if (bo.hp <= 3 && !bo.enraged) {
    bo.enraged = true;
    addPop(bo.x + bo.w / 2, bo.y - 20, "YOU'LL PAY FOR THAT, PINKIE!", '#3ecfc4');
    sfx.roar();
  }
  if (bo.enraged && state === 'play') {
    bo.magmaT = (bo.magmaT || 40) - 1;
    if (bo.magmaT <= 0) {
      bo.magmaT = 115;
      const rx = p.x + ((frame * 97) % 320) - 150;          // falls near Allie — watch the marker!
      lvl.rocks.push({ x: Math.max(80, Math.min(rx, (lvl.cols - 2) * T)), y: -30, vy: 0, warn: 48, magma: true });
      sfx.quake();
    }
  }

  // spit attack: three-ball fan, five when enraged
  bo.spitT--;
  if (bo.spitT <= 0) {
    bo.spitT = bo.hp <= 3 ? 180 : 210;
    const d = bo.face, ox = bo.x + bo.w / 2, oy = bo.y + 14;
    lvl.eshots.push({ x: ox, y: oy, vx: d * 2.4, vy: -6.2, life: 170 });   // high lob
    lvl.eshots.push({ x: ox, y: oy, vx: d * 4.2, vy: -4.8, life: 170 });   // mid arc
    lvl.eshots.push({ x: ox, y: oy, vx: d * 6.0, vy: -3.0, life: 170 });   // flat & fast
    if (bo.hp <= 3) {
      lvl.eshots.push({ x: ox, y: oy, vx: -d * 2.6, vy: -5.6, life: 170 }); // backwards!
      lvl.eshots.push({ x: ox, y: oy, vx: d * 5.2, vy: -6.8, life: 170 });  // extra high
    }
    sfx.geyser();
  }
}

/* ============================ RENDERING ============================ */
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function hashf(n) { return (Math.sin(n * 127.1) * 43758.5453) % 1 * 0.5 + 0.5; }
// word-wrap for the current ctx.font; returns an array of lines
function wrapText(txt, maxW) {
  const words = txt.split(' ');
  const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; }
    else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

/* ----- backgrounds ----- */
function drawSky(th) {
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  if (th.bg === 'lair') return;
  ctx.fillStyle = 'rgba(255,245,200,.9)';
  ctx.beginPath(); ctx.arc(800, 80, 34, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,245,200,.25)';
  ctx.beginPath(); ctx.arc(800, 80, 52, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  for (let i = 0; i < 5; i++) {
    const cx2 = ((i * 260 + frame * 0.12 - camX * 0.05) % (VW + 300)) - 150;
    const cy2 = 50 + hashf(i + 3) * 90;
    rr(cx2, cy2, 110 + hashf(i) * 60, 22, 11); ctx.fill();
    rr(cx2 + 25, cy2 - 12, 60, 18, 9); ctx.fill();
  }
}
function ridge(color, baseY, amp, par, seed, step = 60) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(0, VH);
  for (let x = -step; x <= VW + step; x += step) {
    const wx = x + camX * par;
    ctx.lineTo(x, baseY - Math.abs(Math.sin(wx * 0.004 + seed) * amp) - Math.sin(wx * 0.013 + seed * 2) * amp * 0.3);
  }
  ctx.lineTo(VW, VH); ctx.closePath(); ctx.fill();
}
function pinesRow(color, baseY, par, gap, seed) {
  ctx.fillStyle = color;
  const off = camX * par;
  for (let x = -((off % gap) + gap); x < VW + gap; x += gap) {
    const h = 36 + hashf(Math.floor((x + off) / gap) + seed) * 30;
    ctx.beginPath();
    ctx.moveTo(x, baseY); ctx.lineTo(x + 12, baseY - h); ctx.lineTo(x + 24, baseY);
    ctx.closePath(); ctx.fill();
  }
}
function steamPlume(x, y, t, s, alpha) {
  for (let i = 0; i < 4; i++) {
    const ph = (((t * 0.35 + i * 30 + x) % 120) + 120) % 120 / 120;   // always 0..1, even for negative x
    ctx.fillStyle = `rgba(255,255,255,${alpha * (1 - ph)})`;
    ctx.beginPath();
    ctx.arc(x + Math.sin(ph * 6 + i) * 8 * s, y - ph * 90 * s, (6 + ph * 16) * s, 0, 7);
    ctx.fill();
  }
}
function drawBG() {
  const th = lvl.theme;
  drawSky(th);
  switch (th.bg) {
    case 'mammoth': {
      ridge('#cfd9d6', 360, 120, 0.12, 1);
      ctx.fillStyle = '#f3ecdd';
      for (let i = 0; i < 5; i++) {
        const w = 560 - i * 90, x = 300 - camX * 0.25 + i * 45, y = 420 - i * 38;
        rr(x, y, w, 200, 16); ctx.fill();
      }
      ctx.fillStyle = 'rgba(240,160,90,.35)';
      for (let i = 0; i < 5; i++) rr(300 - camX * 0.25 + i * 45, 420 - i * 38 + 30, 560 - i * 90, 8, 4), ctx.fill();
      steamPlume(520 - camX * 0.25, 290, frame, 1.4, 0.35);
      pinesRow('#3d6b4d', 470, 0.4, 110, 5);
      break;
    }
    case 'norris': {
      ridge('#c2cdc5', 350, 90, 0.12, 4);
      ctx.fillStyle = '#e7e3d2'; ctx.fillRect(0, 400, VW, VH - 400);
      for (let i = 0; i < 6; i++) steamPlume(((i * 240 - camX * 0.3) % (VW + 200) + VW + 200) % (VW + 200) - 100, 420, frame + i * 17, 1.1, 0.3);
      ctx.strokeStyle = '#9a917e'; ctx.lineWidth = 4;
      for (let i = 0; i < 7; i++) {
        const x = ((i * 190 - camX * 0.4) % (VW + 160) + VW + 160) % (VW + 160) - 80;
        ctx.beginPath(); ctx.moveTo(x, 460); ctx.lineTo(x, 380);
        ctx.moveTo(x, 405); ctx.lineTo(x + 16, 392);
        ctx.moveTo(x, 425); ctx.lineTo(x - 14, 412); ctx.stroke();
      }
      break;
    }
    case 'prismatic': {
      ridge('#b9cfd8', 330, 90, 0.1, 7);
      const px = 480 - camX * 0.22, py = 430;
      const rings = ['#2a6db5','#1d9e9e','#3fae4a','#e8d24b','#ee8f2f','#d4502a'];
      for (let i = rings.length - 1; i >= 0; i--) {
        ctx.fillStyle = rings[i];
        ctx.beginPath(); ctx.ellipse(px, py, 90 + i * 65, 26 + i * 18, 0, 0, 7); ctx.fill();
      }
      steamPlume(px - 60, py - 40, frame, 1.6, 0.3);
      steamPlume(px + 80, py - 30, frame + 40, 1.3, 0.25);
      pinesRow('#33704a', 330, 0.18, 130, 9);
      break;
    }
    case 'lake': {
      ridge('#9db8cf', 300, 110, 0.1, 11);
      ctx.fillStyle = '#5aa9d8'; ctx.fillRect(0, 330, VW, 160);
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      for (let i = 0; i < 14; i++) {
        const x = ((i * 90 + frame * 0.4 - camX * 0.15) % (VW + 60) + VW + 60) % (VW + 60) - 30;
        ctx.fillRect(x, 345 + (i % 5) * 26, 26, 2);
      }
      pinesRow('#1f5d39', 340, 0.22, 90, 13);
      break;
    }
    case 'hayden': {
      ridge('#a9c79b', 340, 80, 0.12, 15);
      ridge('#8db97e', 410, 70, 0.25, 18);
      ctx.fillStyle = '#5a4530';
      for (let i = 0; i < 8; i++) {
        const x = ((i * 170 + 60 - camX * 0.3) % (VW + 120) + VW + 120) % (VW + 120) - 60;
        rr(x, 425 + (i % 3) * 8, 18, 9, 4); ctx.fill();
      }
      pinesRow('#2c6b40', 350, 0.18, 160, 21);
      break;
    }
    case 'canyon': {
      ridge('#e9c98e', 330, 100, 0.1, 23);
      ctx.fillStyle = '#dfae62'; ctx.fillRect(0, 380, VW, VH - 380);
      ctx.fillStyle = 'rgba(180,110,50,.3)';
      for (let i = 0; i < 6; i++) ctx.fillRect(0, 395 + i * 26, VW, 7);
      const fx = 620 - camX * 0.2;
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.fillRect(fx, 320, 26, 180);
      ctx.fillStyle = 'rgba(255,255,255,.4)';
      ctx.fillRect(fx - 6, 320 + (frame * 3 % 60), 38, 14);
      ctx.fillRect(fx - 6, 320 + ((frame * 3 + 90) % 160), 38, 10);
      steamPlume(fx + 12, 500, frame, 1.5, 0.4);
      pinesRow('#33623c', 335, 0.14, 150, 25);
      break;
    }
    case 'faithful': {
      ridge('#a9c2a0', 340, 90, 0.1, 29);
      const ix = 180 - camX * 0.18;
      ctx.fillStyle = '#6e4f33';
      ctx.beginPath(); ctx.moveTo(ix, 470); ctx.lineTo(ix + 110, 350); ctx.lineTo(ix + 220, 470); ctx.closePath(); ctx.fill();
      ctx.fillRect(ix - 60, 430, 340, 40);
      ctx.fillStyle = '#4d3722'; ctx.fillRect(ix + 100, 330, 20, 30);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(ix + 60, 440, 10, 12); ctx.fillRect(ix + 150, 440, 10, 12); ctx.fillRect(ix + 104, 400, 12, 14);
      const gx = 760 - camX * 0.18;
      const eru = (frame % 600) < 220;
      if (eru) {
        ctx.fillStyle = 'rgba(255,255,255,.8)';
        ctx.beginPath();
        ctx.moveTo(gx - 6, 470); ctx.quadraticCurveTo(gx - 20, 360, gx - 34, 320);
        ctx.lineTo(gx + 34, 320); ctx.quadraticCurveTo(gx + 20, 360, gx + 6, 470);
        ctx.closePath(); ctx.fill();
        steamPlume(gx, 330, frame, 1.6, 0.45);
      } else steamPlume(gx, 466, frame, 1.0, 0.3);
      pinesRow('#2e6b3e', 345, 0.14, 140, 31);
      break;
    }
    case 'lair': {
      // inside the Yellowstone Caldera: ember-filled sky over a rumbling volcano
      for (let i = 0; i < 26; i++) {
        const ph = ((frame * 0.7 + i * 53) % 300) / 300;
        const ex = (hashf(i) * VW + Math.sin(ph * 8 + i) * 30 + VW) % VW;
        ctx.fillStyle = `rgba(255,${140 + (i % 3) * 40},60,${0.7 * (1 - ph)})`;
        ctx.fillRect(ex, 480 - ph * 460, 3, 3);
      }
      // the volcano cone with a glowing, pulsing crater
      const vx2 = 500 - camX * 0.12;
      const pulse = 0.5 + 0.5 * Math.sin(frame * 0.045);
      ctx.fillStyle = `rgba(255,120,30,${0.25 + pulse * 0.3})`;   // crater glow halo
      ctx.beginPath(); ctx.arc(vx2, 205, 90 + pulse * 25, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a1418';
      ctx.beginPath();
      ctx.moveTo(vx2 - 320, 470); ctx.lineTo(vx2 - 55, 205); ctx.lineTo(vx2 + 55, 205); ctx.lineTo(vx2 + 320, 470);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(255,${150 + pulse * 60},40,${0.75 + pulse * 0.25})`;  // lava in the crater
      ctx.beginPath(); ctx.ellipse(vx2, 208, 52, 12, 0, 0, 7); ctx.fill();
      // lava streaks running down the cone
      ctx.strokeStyle = `rgba(255,120,30,${0.5 + pulse * 0.3})`; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(vx2 - 30, 214); ctx.quadraticCurveTo(vx2 - 60, 300, vx2 - 95, 380);
      ctx.moveTo(vx2 + 24, 214); ctx.quadraticCurveTo(vx2 + 48, 290, vx2 + 70, 355);
      ctx.stroke();
      // dark caldera rim ridges + a glowing lava lake on the horizon
      ridge('#170a0e', 400, 110, 0.1, 33);
      ridge('#24101a', 450, 80, 0.22, 37);
      ctx.fillStyle = `rgba(255,110,20,${0.16 + pulse * 0.1})`;
      ctx.beginPath(); ctx.ellipse(480, 505, 400, 55, 0, 0, 7); ctx.fill();
      for (let i = 0; i < 4; i++) steamPlume(((i * 300 - camX * 0.3) % (VW + 200) + VW + 200) % (VW + 200) - 100, 480, frame + i * 29, 1.2, 0.14);
      break;
    }
  }
}

/* ----- tiles ----- */
function drawTiles() {
  const th = lvl.theme;
  const x0 = Math.floor(camX / T) - 1, x1 = Math.floor((camX + VW) / T) + 1;
  for (let tx = x0; tx <= x1; tx++) {
    if (tx < 0 || tx >= lvl.cols) continue;
    for (let ty = 0; ty < ROWS; ty++) {
      const c = lvl.g[ty][tx];
      if (c === ' ') continue;
      const px = tx * T - camX, py = ty * T;
      if (c === 'X' || c === 'G') {
        ctx.fillStyle = th.ground;
        ctx.fillRect(px, py, T, T);
        ctx.fillStyle = th.dark;
        if (hashf(tx * 7 + ty * 13) > 0.6) ctx.fillRect(px + 8 + hashf(tx + ty) * 18, py + 10 + hashf(tx * 3 + ty) * 20, 5, 4);
        if (!solidAt(tx, ty - 1)) {
          ctx.fillStyle = th.top;
          ctx.fillRect(px, py, T, 9);
          ctx.fillRect(px, py + 9, T, 2);
        }
        if (c === 'G') {
          ctx.fillStyle = th.rim;
          ctx.beginPath(); ctx.ellipse(px + T / 2, py + 7, 17, 9, 0, 0, 7); ctx.fill();
          ctx.fillStyle = '#3a4750';
          ctx.beginPath(); ctx.ellipse(px + T / 2, py + 6, 9, 4.5, 0, 0, 7); ctx.fill();
        }
      } else if (c === '=') {
        ctx.fillStyle = '#9a6b3d'; ctx.fillRect(px, py + 2, T, 12);
        ctx.fillStyle = '#7d5430'; ctx.fillRect(px, py + 11, T, 3);
        ctx.fillStyle = '#b5824e';
        ctx.fillRect(px + 3, py + 4, 14, 3); ctx.fillRect(px + 22, py + 4, 14, 3);
        if (tileAt(tx - 1, ty) !== '=' || tileAt(tx + 1, ty) !== '=') {
          ctx.fillStyle = '#7d5430';
          const below = (ty + 1) * T;
          ctx.fillRect(px + 16, py + 12, 8, Math.min(60, ROWS * T - below + 60));
        }
      } else if (c === 'C') {
        const s = lvl.crumbles.get(tx + ',' + ty);
        if (s && s.gone > 0) {
          if (s.gone > 176) {   // dust puff as it falls
            ctx.fillStyle = 'rgba(220,210,190,.5)';
            ctx.beginPath(); ctx.arc(px + T / 2, py + 10, (190 - s.gone) * 1.6 + 6, 0, 7); ctx.fill();
          }
          continue;
        }
        const shake = s && s.t > 0 ? Math.sin(frame * 1.4) * 2.5 : 0;
        ctx.fillStyle = '#e8dcc2';
        rr(px + 1 + shake, py + 4, T - 2, 16, 4); ctx.fill();
        ctx.fillStyle = '#c9b896';
        ctx.fillRect(px + 1 + shake, py + 15, T - 2, 5);
        ctx.strokeStyle = '#a8977a'; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px + 12 + shake, py + 5); ctx.lineTo(px + 16 + shake, py + 12);
        ctx.moveTo(px + 27 + shake, py + 6); ctx.lineTo(px + 23 + shake, py + 14);
        ctx.stroke();
      } else if (c === 'W') {
        const surf = tileAt(tx, ty - 1) !== 'W' && !solidAt(tx, ty - 1);
        ctx.fillStyle = 'rgba(45,140,210,.65)';
        ctx.fillRect(px, py + (surf ? 6 : 0), T, T - (surf ? 6 : 0));
        if (surf) {
          ctx.fillStyle = 'rgba(220,245,255,.8)';
          const wv = Math.sin(frame * 0.08 + tx * 1.3) * 2;
          ctx.fillRect(px, py + 5 + wv, T, 3);
        }
      } else if (c === '^') {
        if (th.liquid === 'rainbow') {
          const cols = ['#d4502a','#ee8f2f','#e8d24b','#3fae4a','#1d9e9e'];
          ctx.fillStyle = cols[(tx + Math.floor(frame / 30)) % cols.length];
          ctx.fillRect(px, py + 6, T, T - 6);
          ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(px, py + 6, T, 3);
        } else {
          const g = ctx.createLinearGradient(0, py, 0, py + T);
          g.addColorStop(0, th.liquid[0]); g.addColorStop(1, th.liquid[1]);
          ctx.fillStyle = g; ctx.fillRect(px, py + 6, T, T - 6);
          ctx.fillStyle = th.rim; ctx.fillRect(px, py + 4, T, 3);
        }
        ctx.fillStyle = 'rgba(255,255,255,.7)';
        const bph = (frame * 1.3 + tx * 23) % 40;
        ctx.beginPath(); ctx.arc(px + 8 + (tx % 3) * 11, py + T - 6 - bph * 0.6, 2.5 + (bph % 3), 0, 7); ctx.fill();
        steamPlume(px + T / 2, py + 4, frame + tx * 31, 0.5, 0.18);
      } else if (c === 'o') {
        const wob = Math.sin(frame * 0.12 + tx * 0.8);
        const cw = 9 * Math.abs(Math.sin(frame * 0.07 + tx * 0.5)) + 3;
        ctx.fillStyle = '#e8a020';
        ctx.beginPath(); ctx.ellipse(px + T / 2, py + T / 2 + wob * 3, cw, 11, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd866';
        ctx.beginPath(); ctx.ellipse(px + T / 2, py + T / 2 + wob * 3, cw * 0.6, 7, 0, 0, 7); ctx.fill();
      } else if (c === 't') {
        const bx = px + T / 2, by = py + T;
        ctx.fillStyle = '#6e4a2a'; ctx.fillRect(bx - 4, by - 26, 8, 26);
        ctx.fillStyle = th.pine;
        for (let i = 0; i < 3; i++) {
          const w = 40 - i * 10, yy = by - 22 - i * 22;
          ctx.beginPath(); ctx.moveTo(bx - w / 2, yy); ctx.lineTo(bx, yy - 30); ctx.lineTo(bx + w / 2, yy);
          ctx.closePath(); ctx.fill();
        }
      }
    }
  }
}

/* ----- movers, drafts & falling rocks ----- */
function drawWorld() {
  for (const m of lvl.movers) {
    const px = m.x - camX;
    if (px + m.w < -60 || px > VW + 60) continue;
    if (m.skin === 'ice') {
      ctx.fillStyle = '#e8f6ff';
      rr(px, m.y, m.w, 14, 6); ctx.fill();
      ctx.fillStyle = 'rgba(160,210,240,.7)';
      rr(px + 4, m.y + 9, m.w - 8, 5, 2); ctx.fill();
    } else if (m.skin === 'bison') {
      // a patient bison ferrying Allie across the river
      ctx.save(); ctx.translate(px + m.w / 2, m.y + 14); ctx.scale(m.dir, 1);
      const trot = Math.sin(frame * 0.12) * 2;
      ctx.fillStyle = '#3d2c1c';
      ctx.fillRect(-24 + trot, 18, 7, 12); ctx.fillRect(12 - trot, 18, 7, 12);
      ctx.fillStyle = '#5a4028';
      ctx.beginPath();
      ctx.moveTo(-m.w / 2, 22); ctx.quadraticCurveTo(-m.w / 2 - 2, -8, -8, -12);
      ctx.quadraticCurveTo(14, -16, 24, -2); ctx.lineTo(m.w / 2 + 6, 2); ctx.lineTo(m.w / 2 + 4, 22);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3d2c1c';
      rr(m.w / 2 - 6, -4, 16, 18, 6); ctx.fill();
      ctx.fillStyle = '#d8c9a8';
      ctx.beginPath(); ctx.arc(m.w / 2 - 1, -5, 4, Math.PI, Math.PI * 1.9); ctx.fill();
      ctx.restore();
    } else {
      // log raft
      ctx.fillStyle = '#9a6b3d';
      rr(px, m.y, m.w, 14, 5); ctx.fill();
      ctx.strokeStyle = '#7d5430'; ctx.lineWidth = 2;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(px + (m.w * i / 4), m.y + 2); ctx.lineTo(px + (m.w * i / 4), m.y + 12); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath(); ctx.ellipse(px + m.w / 2, m.y + 16, m.w / 2 + 6, 4, 0, 0, 7); ctx.fill();
    }
  }
  for (const d of lvl.drafts) {
    const px = d.x - camX;
    if (px + d.w < 0 || px > VW) continue;
    for (let i = 0; i < 7; i++) {
      const ph = ((frame * 2.2 + i * 41 + d.x) % d.h) / d.h;
      const sx = px + (hashf(i + d.x) * (d.w - 10)) + 5;
      ctx.strokeStyle = `rgba(255,255,255,${0.35 * (1 - ph)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx + Math.sin(ph * 9) * 5, d.y + d.h - ph * d.h);
      ctx.lineTo(sx + Math.sin(ph * 9) * 5, d.y + d.h - ph * d.h - 14);
      ctx.stroke();
    }
  }
  for (const r of lvl.rocks) {
    const px = r.x - camX;
    if (r.warn > 0) {
      // shadow + warning marker where the rock will land
      ctx.fillStyle = `rgba(255,80,60,${0.4 + 0.3 * Math.sin(frame * 0.5)})`;
      ctx.font = 'bold 22px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('!', px + 9, 46);
      continue;
    }
    if (r.magma) {
      // molten magma ball with a flame trail
      for (let i = 1; i <= 3; i++) {
        ctx.fillStyle = `rgba(255,${130 - i * 25},20,${0.4 - i * 0.1})`;
        ctx.beginPath(); ctx.arc(px + 9, r.y - i * 11, 8 - i * 1.6, 0, 7); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,120,20,.35)';
      ctx.beginPath(); ctx.arc(px + 9, r.y + 8, 15, 0, 7); ctx.fill();
      const mg = ctx.createRadialGradient(px + 9, r.y + 8, 1, px + 9, r.y + 8, 10);
      mg.addColorStop(0, '#ffe27a'); mg.addColorStop(0.6, '#ff8a20'); mg.addColorStop(1, '#d84a10');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(px + 9, r.y + 8, 10, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = '#8a7050';
      ctx.beginPath();
      ctx.moveTo(px, r.y + 8); ctx.lineTo(px + 5, r.y); ctx.lineTo(px + 14, r.y + 2);
      ctx.lineTo(px + 18, r.y + 10); ctx.lineTo(px + 10, r.y + 16); ctx.lineTo(px + 2, r.y + 13);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.25)';
      ctx.fillRect(px + 5, r.y + 3, 5, 3);
    }
  }
  // magma ground explosions
  for (const bm of lvl.booms) {
    const px = bm.x - camX, k = bm.t / 36;
    if (px < -120 || px > VW + 120) continue;
    // white-hot flash, then an expanding fire ring with embers
    if (bm.t < 10) {
      ctx.fillStyle = `rgba(255,240,190,${1 - bm.t / 10})`;
      ctx.beginPath(); ctx.arc(px, bm.y, 14 - bm.t, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = `rgba(255,140,30,${1 - k})`;
    ctx.lineWidth = 6 - k * 4;
    ctx.beginPath(); ctx.arc(px, bm.y, 8 + k * 58, Math.PI, 0); ctx.stroke();
    ctx.strokeStyle = `rgba(255,220,90,${0.8 * (1 - k)})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px, bm.y, 4 + k * 40, Math.PI, 0); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI + (i + 0.5) * (Math.PI / 6);
      const d = k * (30 + (i % 3) * 14);
      ctx.fillStyle = `rgba(255,${150 - (i % 3) * 40},30,${1 - k})`;
      ctx.beginPath();
      ctx.arc(px + Math.cos(a) * d, bm.y + Math.sin(a) * d - k * 10, 3.5 - k * 2, 0, 7);
      ctx.fill();
    }
  }
}

/* ----- geyser eruption columns ----- */
function drawGeysers() {
  for (const g of lvl.geysers) {
    const px = g.tx * T - camX;
    if (px < -120 || px > VW + 120) continue;
    const baseY = g.ty * T;
    const ph = geyserPhase(g);
    if (geyserActive(g)) {
      const k = Math.min(1, ph / 0.25) * (ph > 1.45 ? (1.7 - ph) / 0.25 : 1);
      const hgt = 7 * T * k;
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath();
      ctx.moveTo(px + 12, baseY);
      ctx.quadraticCurveTo(px + 6 + Math.sin(frame * 0.3) * 4, baseY - hgt / 2, px + 9, baseY - hgt);
      ctx.lineTo(px + T - 9, baseY - hgt);
      ctx.quadraticCurveTo(px + T - 6 + Math.sin(frame * 0.3 + 2) * 4, baseY - hgt / 2, px + T - 12, baseY);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(170,225,250,.6)';
      ctx.fillRect(px + 15, baseY - hgt, T - 30, hgt);
      for (let i = 0; i < 5; i++) {
        const a = (i / 4 - 0.5) * 1.6, r = 14 + ((frame * 2 + i * 9) % 22);
        ctx.fillStyle = 'rgba(255,255,255,.5)';
        ctx.beginPath(); ctx.arc(px + T / 2 + Math.sin(a) * r, baseY - hgt - Math.cos(a) * r * 0.6, 4, 0, 7); ctx.fill();
      }
      steamPlume(px + T / 2, baseY - hgt, frame, 1.2, 0.4);
    } else if (ph > 4.4) {
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      const sp = (frame * 2) % 16;
      ctx.beginPath(); ctx.arc(px + T / 2, baseY - 4 - sp, 4, 0, 7); ctx.fill();
      steamPlume(px + T / 2, baseY, frame, 0.6, 0.3);
    } else {
      steamPlume(px + T / 2, baseY + 2, frame + g.tx * 13, 0.45, 0.2);
    }
  }
}

/* ----- the American flag finish line ----- */
function drawFlag() {
  if (!lvl.flag) return;
  const px = lvl.flag.x * T - camX + T / 2, base = (lvl.flag.y + 1) * T;
  ctx.fillStyle = '#5b6770'; ctx.fillRect(px - 3, base - 150, 6, 150);
  ctx.fillStyle = '#c8a028';
  ctx.beginPath(); ctx.arc(px, base - 153, 6, 0, 7); ctx.fill();
  const FW = 66, FH = 40, fy = base - 148;
  // waving stripes
  for (let s = 0; s < 7; s++) {
    const sh = FH / 7;
    const wave = Math.sin(frame * 0.1 + s * 0.55) * 4;
    ctx.fillStyle = s % 2 === 0 ? '#b22234' : '#ffffff';
    ctx.beginPath();
    ctx.moveTo(px + 3, fy + s * sh);
    ctx.lineTo(px + 3 + FW + wave, fy + s * sh + 1.5);
    ctx.lineTo(px + 3 + FW + wave, fy + (s + 1) * sh + 1.5);
    ctx.lineTo(px + 3, fy + (s + 1) * sh);
    ctx.closePath(); ctx.fill();
  }
  // canton with stars
  ctx.fillStyle = '#3c3b6e'; ctx.fillRect(px + 3, fy, 30, 22);
  ctx.fillStyle = '#fff';
  for (let r = 0; r < 3; r++) for (let cst = 0; cst < 4; cst++) {
    ctx.beginPath(); ctx.arc(px + 8 + cst * 7, fy + 5 + r * 7, 1.4, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#7d5430'; ctx.fillRect(px - 12, base - 8, 24, 8);
}

/* ----- characters ----- */
function drawAxolotl(x, y, face, animT, inWater, dead, scale = 1, pal = PAL_ALLIE, evil = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face * scale, scale);
  if (dead) ctx.rotate(Math.sin(frame * 0.3) * 0.3), ctx.scale(1, -1);
  const wig = Math.sin(animT * 2) * (inWater ? 6 : 3);
  ctx.fillStyle = pal.tail;
  ctx.beginPath();
  ctx.moveTo(-10, 2);
  ctx.quadraticCurveTo(-26, -6 + wig, -34, 2 + wig * 1.4);
  ctx.quadraticCurveTo(-26, 10 + wig, -10, 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = pal.leg;
  const step = Math.sin(animT * 3) * 4;
  ctx.fillRect(-8 + step, 10, 5, 7);
  ctx.fillRect(2 - step, 10, 5, 7);
  ctx.fillStyle = pal.body;
  rr(-14, -8, 30, 22, 10); ctx.fill();
  ctx.fillStyle = pal.belly;
  rr(-10, 2, 22, 11, 6); ctx.fill();
  ctx.fillStyle = pal.body;
  ctx.beginPath(); ctx.arc(12, -2, 12, 0, 7); ctx.fill();
  // external gills
  ctx.strokeStyle = pal.gill; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  const gw = Math.sin(frame * 0.2) * (inWater ? 3 : 1.6);
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(8, -8 + i * 2);
    ctx.quadraticCurveTo(2 + i * 2, -16 + i * 4 + gw, -2 + i * 3, -14 + i * 5 + gw);
    ctx.stroke();
  }
  ctx.fillStyle = pal.gill;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath(); ctx.arc(-2 + i * 3, -14 + i * 5 + gw, 2.6, 0, 7); ctx.fill();
  }
  // face
  ctx.fillStyle = '#2b2b33';
  ctx.beginPath(); ctx.arc(15, -4, 2.6, 0, 7); ctx.fill();
  ctx.strokeStyle = '#2b2b33'; ctx.lineWidth = 1.6;
  if (evil) {
    // angry brow + jagged grin
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(10, -10); ctx.lineTo(19, -6); ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(10, 2); ctx.lineTo(13, 5); ctx.lineTo(16, 2); ctx.lineTo(19, 5); ctx.lineTo(22, 2);
    ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(15, 1, 4.5, 0.3, Math.PI - 0.6); ctx.stroke();
    ctx.fillStyle = 'rgba(255,90,130,.45)';
    ctx.beginPath(); ctx.arc(19, 1, 2.6, 0, 7); ctx.fill();
  }
  ctx.restore();
}
function drawPlayer() {
  // huckleberry sparkle trail
  if (p.boostT > 0) {
    for (let i = 0; i < 4; i++) {
      const ph = ((frame * 3 + i * 22) % 40) / 40;
      ctx.fillStyle = `rgba(190,120,230,${0.5 * (1 - ph)})`;
      ctx.beginPath();
      ctx.arc(p.x + p.w / 2 - camX - p.face * (14 + ph * 34), p.y + 10 + Math.sin(frame * 0.4 + i) * 8, 3.5 - ph * 2, 0, 7);
      ctx.fill();
    }
  }
  if (p.inv > 0 && state === 'play' && Math.floor(frame / 4) % 2 === 0) return;   // respawn flicker
  drawAxolotl(p.x + p.w / 2 - camX, p.y + p.h / 2, p.face, p.anim, p.inWater, p.dead);
  // the ranger hat rides along until it saves you
  if (p.hat && !p.dead) {
    const hx = p.x + p.w / 2 - camX + p.face * 10, hy = p.y - 6;
    ctx.save(); ctx.translate(hx, hy); ctx.scale(p.face, 1);
    ctx.fillStyle = '#a8834f';
    ctx.beginPath(); ctx.ellipse(0, 2, 11, 3.6, -0.08, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -1.5, 5.8, 4.6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7d5f38'; ctx.fillRect(-5.8, -0.8, 11.6, 2.4);
    ctx.restore();
  }
  // snorkel shows while swimming
  if (p.snorkel && p.inWater && !p.dead) {
    ctx.strokeStyle = '#f2b04e'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x + p.w / 2 - camX + p.face * 14, p.y + 2);
    ctx.lineTo(p.x + p.w / 2 - camX + p.face * 18, p.y - 12);
    ctx.stroke();
  }
}
function drawRanger(x, y, scale = 1, walkT = 0, face = 1) {
  // Park Ranger Aria — campaign hat, green NPS uniform, gold badge, ponytail
  ctx.save(); ctx.translate(x, y); ctx.scale(face * scale, scale);
  const sw = Math.sin(walkT) * 3.5;
  // legs (khaki) + boots
  ctx.fillStyle = '#b0925c';
  ctx.fillRect(-7 + sw * 0.6, 14, 6, 14); ctx.fillRect(1 - sw * 0.6, 14, 6, 14);
  ctx.fillStyle = '#4a3524';
  rr(-8 + sw * 0.6, 26, 8, 6, 2); ctx.fill(); rr(0 - sw * 0.6, 26, 8, 6, 2); ctx.fill();
  // green shirt
  ctx.fillStyle = '#3e6b45';
  rr(-9, -6, 18, 22, 5); ctx.fill();
  // belt + gold buckle
  ctx.fillStyle = '#4a3524'; ctx.fillRect(-9, 12, 18, 4);
  ctx.fillStyle = '#ffd166'; ctx.fillRect(-2, 12, 4, 4);
  // pocket stitching
  ctx.strokeStyle = '#2f5236'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(-6, 1); ctx.lineTo(-2, 1); ctx.moveTo(2, 1); ctx.lineTo(6, 1); ctx.stroke();
  // static arm with hand
  ctx.fillStyle = '#3e6b45'; rr(-13, -4, 5, 14, 2.5); ctx.fill();
  ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(-10.5, 11, 2.6, 0, 7); ctx.fill();
  // waving arm with hand
  ctx.save(); ctx.translate(9, -3); ctx.rotate(-0.7 - Math.sin(walkT * 0.7) * 0.5);
  ctx.fillStyle = '#3e6b45'; rr(-2, 0, 5, 13, 2.5); ctx.fill();
  ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(0.5, 14, 2.6, 0, 7); ctx.fill();
  ctx.restore();
  // gold ranger badge
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(-4.5, -1, 2.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#c8a028'; ctx.beginPath(); ctx.arc(-4.5, -1, 1.2, 0, 7); ctx.fill();
  // collar
  ctx.fillStyle = '#2f5236';
  ctx.beginPath(); ctx.moveTo(-5, -6); ctx.lineTo(0, -2); ctx.lineTo(5, -6); ctx.closePath(); ctx.fill();
  // head
  ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(0, -14, 8, 0, 7); ctx.fill();
  // swinging ponytail
  ctx.fillStyle = '#6b4a2e';
  ctx.beginPath();
  ctx.moveTo(-7, -16);
  ctx.quadraticCurveTo(-13, -12 + Math.sin(walkT) * 2, -11, -2 + Math.sin(walkT) * 3);
  ctx.quadraticCurveTo(-8, -6, -8, -12);
  ctx.closePath(); ctx.fill();
  // hair fringe
  ctx.beginPath(); ctx.arc(-1, -16, 8, Math.PI * 0.85, Math.PI * 1.75); ctx.fill();
  // face: two bright eyes, warm smile, blush
  ctx.fillStyle = '#2b2b33';
  ctx.beginPath(); ctx.arc(2.5, -15, 1.5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(6.5, -15, 1.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(3, -15.5, 0.6, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(7, -15.5, 0.6, 0, 7); ctx.fill();
  ctx.strokeStyle = '#2b2b33'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(4.5, -11.5, 3, 0.35, Math.PI - 0.55); ctx.stroke();
  ctx.fillStyle = 'rgba(255,120,140,.4)';
  ctx.beginPath(); ctx.arc(8, -11.5, 2, 0, 7); ctx.fill();
  // campaign hat: wide flat brim, dome crown, dark band
  ctx.fillStyle = '#a8834f';
  ctx.beginPath(); ctx.ellipse(0, -21, 14, 4.5, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -24, 7.5, 5.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#7d5f38'; ctx.fillRect(-7.5, -23, 15, 3);
  ctx.restore();
}
function rescueAriaPos() {
  const cageX = lvl.cage.x;
  const targetX = p.x + p.w / 2 + 50;
  const D = Math.max(0, cageX - targetX);
  const walked = Math.min(D, Math.max(0, stTimer - 60) * 1.4);
  return { x: cageX - walked, arrived: walked >= D - 0.5 && stTimer > 70 };
}
function drawCage(x, y, open) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#3a3440';
  ctx.fillRect(-38, 58, 76, 8);                          // base
  ctx.strokeStyle = open ? '#6d6478' : '#8a8296'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 10, 36, Math.PI, 0); ctx.stroke();   // dome
  for (let i = -3; i <= 3; i++) {
    if (open && i >= -1 && i <= 1) continue;             // bars swing away
    ctx.beginPath();
    ctx.moveTo(i * 11, 10 - Math.cos(i * 0.42) * 1);
    ctx.lineTo(i * 11, 58);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(-36, 10); ctx.lineTo(36, 10); ctx.stroke();
  ctx.restore();
}

/* ----- enemies ----- */
function drawEnemies() {
  for (const e of lvl.enemies) {
    const px = e.x - camX;
    if (px < -120 || px > VW + 120) continue;
    if (!e.alive) {
      if (e.squish > 0) {
        ctx.fillStyle = 'rgba(120,90,60,.6)';
        ctx.beginPath(); ctx.ellipse(px + e.w / 2, e.y + e.h - 4, e.w / 2, 6, 0, 0, 7); ctx.fill();
      }
      continue;
    }
    if (e.flash > 0 && Math.floor(frame / 3) % 2 === 0) continue;   // hurt flicker
    if (e.type === 'bison') {
      const dir = e.vx > 0 ? 1 : -1;
      ctx.save(); ctx.translate(px + e.w / 2, e.y); ctx.scale(dir, 1);
      const trot = Math.sin(e.anim) * 3;
      ctx.fillStyle = '#3d2c1c';
      ctx.fillRect(-22 + trot, 26, 7, 12); ctx.fillRect(-6 - trot, 26, 7, 12);
      ctx.fillRect(6 + trot, 26, 7, 12); ctx.fillRect(18 - trot, 26, 7, 12);
      ctx.fillStyle = '#5a4028';
      ctx.beginPath();
      ctx.moveTo(-28, 30);
      ctx.quadraticCurveTo(-30, 4, -10, 0);
      ctx.quadraticCurveTo(8, -6, 18, 6);
      ctx.lineTo(28, 8); ctx.lineTo(28, 30);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4a3320';
      ctx.beginPath();
      ctx.moveTo(8, 0); ctx.quadraticCurveTo(24, 0, 28, 12); ctx.lineTo(28, 30); ctx.lineTo(8, 30);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3d2c1c';
      rr(20, 8, 16, 18, 6); ctx.fill();
      ctx.fillStyle = '#d8c9a8';
      ctx.beginPath(); ctx.arc(24, 7, 4, Math.PI, Math.PI * 1.9); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(29, 13, 2.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(29.6, 13, 1.4, 0, 7); ctx.fill();
      ctx.restore();
    } else if (e.type === 'elk') {
      const dir = e.vx > 0 ? 1 : -1;
      ctx.save(); ctx.translate(px + e.w / 2, e.y); ctx.scale(dir, 1);
      const trot = Math.sin(e.anim) * 4;
      ctx.fillStyle = '#8a6844';                          // legs
      ctx.fillRect(-18 + trot, 30, 5, 16); ctx.fillRect(-4 - trot, 30, 5, 16);
      ctx.fillRect(8 + trot, 30, 5, 16); ctx.fillRect(16 - trot, 30, 5, 16);
      ctx.fillStyle = '#b08954';                          // body
      rr(-22, 12, 44, 22, 9); ctx.fill();
      ctx.fillStyle = '#e8dcc0';                          // rump patch
      ctx.beginPath(); ctx.arc(-19, 20, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#a37c4a';                          // neck + head
      ctx.beginPath();
      ctx.moveTo(14, 18); ctx.lineTo(24, -2); ctx.lineTo(30, 0); ctx.lineTo(24, 20);
      ctx.closePath(); ctx.fill();
      rr(20, -8, 15, 11, 4); ctx.fill();
      ctx.fillStyle = '#4a3320';                          // muzzle
      ctx.fillRect(32, -5, 5, 5);
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(27, -4, 1.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#d8c9a8'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';   // antlers
      ctx.beginPath();
      ctx.moveTo(24, -8); ctx.lineTo(18, -20); ctx.moveTo(20, -16) ; ctx.lineTo(14, -19);
      ctx.moveTo(21, -13); ctx.lineTo(16, -14);
      ctx.moveTo(28, -8); ctx.lineTo(28, -21); ctx.moveTo(28, -17); ctx.lineTo(33, -20);
      ctx.stroke();
      ctx.restore();
    } else if (e.type === 'grizzly') {
      const dir = e.vx > 0 ? 1 : -1;
      const angry = e.hp === 1;
      ctx.save(); ctx.translate(px + e.w / 2, e.y); ctx.scale(dir, 1);
      const trot = Math.sin(e.anim) * 3;
      ctx.fillStyle = '#4d3520';                          // legs
      ctx.fillRect(-24 + trot, 32, 9, 14); ctx.fillRect(-4 - trot, 32, 9, 14);
      ctx.fillRect(10 + trot, 32, 9, 14);
      ctx.fillStyle = '#6b4a2e';                          // body with shoulder hump
      ctx.beginPath();
      ctx.moveTo(-32, 36);
      ctx.quadraticCurveTo(-34, 8, -14, 2);
      ctx.quadraticCurveTo(-4, -4, 8, 2);
      ctx.quadraticCurveTo(22, 4, 28, 14);
      ctx.lineTo(30, 36);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5c3f26';                          // head
      ctx.beginPath(); ctx.arc(24, 10, 12, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(17, 0, 4, 0, 7); ctx.fill();   // ear
      ctx.beginPath(); ctx.arc(29, -1, 4, 0, 7); ctx.fill();
      ctx.fillStyle = '#c9a878';                          // muzzle
      rr(28, 10, 11, 8, 3); ctx.fill();
      ctx.fillStyle = '#2b1d10';
      ctx.beginPath(); ctx.arc(38, 13, 2.2, 0, 7); ctx.fill();
      ctx.fillStyle = angry ? '#d43a2a' : '#fff';
      ctx.beginPath(); ctx.arc(26, 7, 2.8, 0, 7); ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(26.8, 7, 1.5, 0, 7); ctx.fill();
      if (angry) {
        ctx.strokeStyle = '#2b1d10'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(21, 2); ctx.lineTo(30, 5); ctx.stroke();
      }
      ctx.restore();
    } else if (e.type === 'eagle') {
      ctx.save(); ctx.translate(px + e.w / 2, e.y + e.h / 2); ctx.scale(e.dir, 1);
      const flap = Math.sin(frame * 0.25 + e.seed) * 10;
      ctx.fillStyle = '#4a3020';                          // dark body
      rr(-12, -5, 26, 12, 6); ctx.fill();
      ctx.fillStyle = '#fff';                             // white tail
      ctx.beginPath(); ctx.moveTo(-12, -2); ctx.lineTo(-20, -4); ctx.lineTo(-20, 6); ctx.lineTo(-12, 5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a2517';                          // wing
      ctx.beginPath();
      ctx.moveTo(-4, -2); ctx.quadraticCurveTo(-16, -14 - flap, -26, -8 - flap);
      ctx.quadraticCurveTo(-14, 0, -4, 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff';                             // bald head
      ctx.beginPath(); ctx.arc(13, -3, 6.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#e8a020';                          // hooked beak
      ctx.beginPath(); ctx.moveTo(18, -5); ctx.lineTo(25, -2); ctx.lineTo(18, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(14, -4, 1.6, 0, 7); ctx.fill();
      ctx.restore();
    } else if (e.type === 'wolf') {
      const dir = e.vx >= 0 ? 1 : -1;
      ctx.save(); ctx.translate(px + e.w / 2, e.y); ctx.scale(dir, 1);
      const trot = Math.sin(e.anim) * 3.5;
      ctx.fillStyle = '#6a6e75';                          // legs
      ctx.fillRect(-16 + trot, 20, 5, 10); ctx.fillRect(-2 - trot, 20, 5, 10);
      ctx.fillRect(8 + trot, 20, 5, 10);
      ctx.fillStyle = '#7d828a';                          // body
      rr(-20, 6, 38, 17, 8); ctx.fill();
      ctx.fillStyle = '#6a6e75';                          // bushy tail
      ctx.beginPath();
      ctx.moveTo(-18, 10); ctx.quadraticCurveTo(-30, 4 + Math.sin(e.anim) * 3, -28, 14);
      ctx.quadraticCurveTo(-24, 18, -16, 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8b9098';                          // head + snout
      rr(12, 0, 15, 12, 5); ctx.fill();
      ctx.fillRect(24, 5, 8, 6);
      ctx.fillStyle = '#4a4e55';                          // ears + nose
      ctx.beginPath(); ctx.moveTo(13, 2); ctx.lineTo(16, -5); ctx.lineTo(19, 2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(32, 7, 1.8, 0, 7); ctx.fill();
      ctx.fillStyle = e.chaseT > 0 ? '#e8b020' : '#d8d3c8';   // eyes glow when chasing
      ctx.beginPath(); ctx.arc(19, 5, 2.2, 0, 7); ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(19.6, 5, 1.1, 0, 7); ctx.fill();
      ctx.restore();
    } else if (e.type === 'moose') {
      const dir = e.mode === 'charge' ? (e.vx > 0 ? 1 : -1) : (p.x > e.x ? 1 : -1);
      ctx.save(); ctx.translate(px + e.w / 2, e.y); ctx.scale(dir, 1);
      const trot = e.mode === 'charge' ? Math.sin(e.anim * 3) * 4 : 0;
      ctx.fillStyle = '#4a3826';                          // legs
      ctx.fillRect(-22 + trot, 34, 6, 18); ctx.fillRect(-8 - trot, 34, 6, 18);
      ctx.fillRect(6 + trot, 34, 6, 18); ctx.fillRect(16 - trot, 34, 6, 18);
      ctx.fillStyle = '#5c4630';                          // big body
      rr(-26, 12, 50, 26, 10); ctx.fill();
      ctx.fillStyle = '#513e2a';                          // neck + head, lowered when charging
      const hy = e.mode === 'charge' ? 8 : 0;
      ctx.beginPath();
      ctx.moveTo(16, 20); ctx.lineTo(26, -2 + hy); ctx.lineTo(33, 0 + hy); ctx.lineTo(28, 22);
      ctx.closePath(); ctx.fill();
      rr(24, -8 + hy, 17, 13, 5); ctx.fill();
      ctx.fillStyle = '#3a2c1c';                          // drooping muzzle
      rr(36, -3 + hy, 9, 9, 4); ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(31, -3 + hy, 1.7, 0, 7); ctx.fill();
      // broad palmate antlers
      ctx.fillStyle = '#c9b088';
      ctx.beginPath();
      ctx.ellipse(22, -13 + hy, 10, 5.5, -0.5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(36, -14 + hy, 9, 5, 0.4, 0, 7); ctx.fill();
      if (e.mode === 'charge') {                          // charge dust
        ctx.fillStyle = 'rgba(180,160,130,.4)';
        ctx.beginPath(); ctx.arc(-30 - (frame * 4 % 20), 48, 6, 0, 7); ctx.fill();
      }
      ctx.restore();
    } else if (e.type === 'mudpot') {
      // bubbling mud cauldron — do NOT jump on it!
      const bulge = e.lobT < 30 ? (30 - e.lobT) * 0.25 : 0;
      ctx.fillStyle = '#7d5c38';
      ctx.beginPath(); ctx.ellipse(px + e.w / 2, e.y + e.h - 6, e.w / 2 + 2, 12, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#9b7a50';
      ctx.beginPath(); ctx.ellipse(px + e.w / 2, e.y + 10 - bulge, e.w / 2 - 4, 8 + bulge, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#b8956a';
      const bp = (frame * 1.6 + e.x) % 34;
      ctx.beginPath(); ctx.arc(px + 12 + (e.x % 3) * 7, e.y + 8 - bp * 0.25, 3 + (bp % 4), 0, 7); ctx.fill();
      steamPlume(px + e.w / 2, e.y + 4, frame + e.x, 0.5, 0.2);
    } else if (e.type === 'runner') {
      // stampeding bison — leaning into the run, dust flying
      ctx.save(); ctx.translate(px + e.w / 2, e.y);
      ctx.rotate(0.06);
      const trot = Math.sin(e.anim) * 5;
      ctx.fillStyle = '#3d2c1c';
      ctx.fillRect(-22 + trot, 26, 7, 12); ctx.fillRect(-6 - trot, 26, 7, 12);
      ctx.fillRect(6 + trot, 26, 7, 12); ctx.fillRect(18 - trot, 26, 7, 12);
      ctx.fillStyle = '#4f3822';
      ctx.beginPath();
      ctx.moveTo(-28, 30); ctx.quadraticCurveTo(-30, 4, -10, 0);
      ctx.quadraticCurveTo(8, -6, 18, 6); ctx.lineTo(28, 8); ctx.lineTo(28, 30);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3d2c1c';
      rr(20, 10, 16, 16, 6); ctx.fill();
      ctx.fillStyle = 'rgba(200,190,170,.45)';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-34 - i * 12 - (frame * 5 % 14), 34, 5 + i, 0, 7); ctx.fill(); }
      ctx.restore();
    } else if (e.type === 'salmon') {
      ctx.save(); ctx.translate(px + e.w / 2, e.y + e.h / 2); ctx.scale(e.dir, 1);
      const wag = Math.sin(frame * 0.25 + e.seed) * 4;
      ctx.fillStyle = '#d4604e';                          // tail
      ctx.beginPath();
      ctx.moveTo(-12, 0); ctx.lineTo(-22, -8 + wag); ctx.lineTo(-22, 8 + wag);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e46a5a';                          // body
      ctx.beginPath(); ctx.ellipse(0, 0, 16, 9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#f4a08c';                          // belly
      ctx.beginPath(); ctx.ellipse(2, 3, 12, 5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#c04a3a';                          // dorsal fin
      ctx.beginPath(); ctx.moveTo(-4, -8); ctx.lineTo(2, -14); ctx.lineTo(6, -8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a3328';                          // hooked jaw
      ctx.beginPath(); ctx.moveTo(14, 2); ctx.quadraticCurveTo(20, 2, 18, -2); ctx.lineTo(14, -2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(10, -3, 1.8, 0, 7); ctx.fill();
      ctx.restore();
    }
  }
}

function drawBoss() {
  const bo = lvl.boss;
  if (!bo || bo.gone) return;
  if (bo.inv > 0 && !bo.dead && Math.floor(frame / 4) % 2 === 0) return;
  const cx2 = bo.x + bo.w / 2 - camX, cy2 = bo.y + bo.h / 2;
  if (bo.dead && !bo.recovered) {
    // KO'd: belly-up with X eyes and dizzy stars
    ctx.save();
    ctx.translate(cx2, cy2); ctx.scale(1, -1); ctx.translate(-cx2, -cy2);
    drawAxolotl(cx2, cy2, bo.face, 0, false, false, 2.1, PAL_AXEL, true);
    ctx.restore();
    // X eyes (drawn upright over the flipped head)
    const ex = cx2 + bo.face * 31, ey = cy2 + 9;
    ctx.fillStyle = PAL_AXEL.body;
    ctx.beginPath(); ctx.arc(ex, ey, 6.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#173a37'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - 4, ey - 4); ctx.lineTo(ex + 4, ey + 4);
    ctx.moveTo(ex + 4, ey - 4); ctx.lineTo(ex - 4, ey + 4);
    ctx.stroke();
    // dizzy stars circling
    for (let i = 0; i < 3; i++) {
      const a = frame * 0.09 + i * 2.1;
      const sx = cx2 + Math.cos(a) * 34, sy = cy2 - 34 + Math.sin(a) * 9;
      ctx.fillStyle = `rgba(255,220,110,${0.55 + 0.35 * Math.sin(a * 2)})`;
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const sa = a + k * (Math.PI * 4 / 5);
        ctx[k ? 'lineTo' : 'moveTo'](sx + Math.cos(sa) * 5, sy + Math.sin(sa) * 5);
      }
      ctx.closePath(); ctx.fill();
    }
    return;
  }
  // alive — or back on his feet after the KO
  const fleeing = bo.recovered && state === 'rescue' && stTimer > 440;
  drawAxolotl(cx2, cy2, bo.face, fleeing ? frame * 0.35 : frame * 0.1, false, false, 2.1, PAL_AXEL, true);
  if (fleeing) {
    ctx.fillStyle = 'rgba(200,220,210,.4)';
    for (let i = 0; i < 3; i++) {
      const dp = (frame * 4 + i * 12) % 32;
      ctx.beginPath(); ctx.arc(cx2 + 40 + dp, bo.y + bo.h - 4, 4 + dp * 0.15, 0, 7); ctx.fill();
    }
  }
}

function drawShots() {
  for (const s of lvl.shots) {
    const px = s.x - camX;
    if (s.kind === 'drop') {
      ctx.fillStyle = '#3aa7e0';
      ctx.beginPath(); ctx.ellipse(px, s.y, 7, 4.5, Math.atan2(s.vy, s.vx), 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.beginPath(); ctx.arc(px - 2, s.y - 1.5, 1.6, 0, 7); ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(160,220,255,.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, s.y, 9, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(190,235,255,.25)';
      ctx.beginPath(); ctx.arc(px, s.y, 9, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      ctx.beginPath(); ctx.arc(px - 3, s.y - 3, 2, 0, 7); ctx.fill();
    }
  }
  for (const s of lvl.eshots) {
    const px = s.x - camX;
    ctx.fillStyle = '#1d8f86';
    ctx.beginPath(); ctx.arc(px, s.y, 7, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(120,240,225,.6)';
    ctx.beginPath(); ctx.arc(px - 2, s.y - 2, 2.5, 0, 7); ctx.fill();
  }
}

function drawChecks() {
  for (const c of lvl.checks) {
    const px = c.x - camX + 20, base = c.y + T;
    if (px < -60 || px > VW + 60) continue;
    if (c.on) {
      ctx.fillStyle = `rgba(140,240,180,${0.25 + 0.15 * Math.sin(frame * 0.15)})`;
      ctx.beginPath(); ctx.arc(px, base - 36, 20, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#7d5430'; ctx.fillRect(px - 3, base - 46, 6, 46);
    // trailhead shield
    ctx.fillStyle = c.on ? '#2d7a45' : '#5a6b5e';
    ctx.beginPath();
    ctx.moveTo(px - 12, base - 46); ctx.lineTo(px + 12, base - 46);
    ctx.lineTo(px + 12, base - 30); ctx.lineTo(px, base - 22); ctx.lineTo(px - 12, base - 30);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f5f0e0'; ctx.lineWidth = 2; ctx.stroke();
    if (c.on) {
      const wv = Math.sin(frame * 0.12) * 2;
      ctx.fillStyle = '#b22234'; ctx.fillRect(px + 3, base - 62, 14 + wv, 3);
      ctx.fillStyle = '#fff'; ctx.fillRect(px + 3, base - 59, 14 + wv, 3);
      ctx.fillStyle = '#3c3b6e'; ctx.fillRect(px + 3, base - 62, 6, 6);
    }
  }
}

function drawPops() {
  for (const q of lvl.pops) {
    ctx.globalAlpha = Math.min(1, q.life / 25);
    ctx.font = 'bold 14px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillText(q.txt, q.x - camX + 1.5, q.y + 1.5);
    ctx.fillStyle = q.color; ctx.fillText(q.txt, q.x - camX, q.y);
    ctx.globalAlpha = 1;
  }
}

function drawPowers() {
  for (const pw of lvl.powers) {
    if (pw.taken) continue;
    const px = pw.x - camX + 14, py = pw.y + 14 + Math.sin(frame * 0.08 + pw.x) * 4;
    if (px < -60 || px > VW + 60) continue;
    ctx.fillStyle = 'rgba(255,255,220,.25)';
    ctx.beginPath(); ctx.arc(px, py, 20, 0, 7); ctx.fill();
    if (pw.kind === 'gun') {
      // water pistol
      ctx.save(); ctx.translate(px, py);
      ctx.fillStyle = '#f28c28';
      rr(-10, -6, 18, 9, 3); ctx.fill();          // barrel
      ctx.fillRect(-4, 2, 7, 9);                  // grip
      ctx.fillStyle = '#3aa7e0';
      rr(-6, -12, 9, 7, 3); ctx.fill();           // water tank
      ctx.fillStyle = '#1d6fa8';
      ctx.fillRect(8, -5, 4, 4);                  // nozzle
      ctx.restore();
    } else if (pw.kind === 'hat') {
      // ranger hat (one free hit!)
      ctx.save(); ctx.translate(px, py);
      ctx.fillStyle = '#a8834f';
      ctx.beginPath(); ctx.ellipse(0, 2, 14, 5, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -2, 7.5, 6, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#7d5f38'; ctx.fillRect(-7.5, -1, 15, 3);
      ctx.restore();
    } else if (pw.kind === 'berry') {
      // huckleberry cluster
      ctx.save(); ctx.translate(px, py);
      ctx.fillStyle = '#2e6b3e';
      ctx.beginPath(); ctx.ellipse(-1, -10, 6, 3.5, 0.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#6a3d8f';
      [[-5, -2], [4, -3], [0, 5], [-7, 6], [7, 5]].forEach(([bx2, by2]) => {
        ctx.beginPath(); ctx.arc(bx2, by2, 4.5, 0, 7); ctx.fill();
      });
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      ctx.beginPath(); ctx.arc(-6, -3, 1.4, 0, 7); ctx.fill();
      ctx.restore();
    } else if (pw.kind === 'snorkel') {
      // dive mask + snorkel tube
      ctx.save(); ctx.translate(px, py);
      ctx.strokeStyle = '#f2b04e'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(8, 6); ctx.lineTo(10, -8); ctx.stroke();
      ctx.fillStyle = '#1d6fa8';
      rr(-12, -3, 20, 12, 5); ctx.fill();
      ctx.fillStyle = 'rgba(190,235,255,.85)';
      rr(-9, 0, 14, 6, 3); ctx.fill();
      ctx.restore();
    } else if (pw.kind === 'photo') {
      // wildlife camera — the hidden collectible
      ctx.save(); ctx.translate(px, py);
      ctx.fillStyle = 'rgba(255,220,120,.3)';
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, 7); ctx.fill();
      ctx.fillStyle = '#3a4750';
      rr(-11, -7, 22, 15, 4); ctx.fill();
      ctx.fillStyle = '#5b6770'; ctx.fillRect(-4, -10, 9, 4);
      ctx.fillStyle = '#8fd8f4';
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-1.5, -1.5, 1.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#e84a3a'; ctx.fillRect(6, -5, 3, 3);
      ctx.restore();
    } else {
      // bubble blower wand
      ctx.save(); ctx.translate(px, py);
      ctx.fillStyle = '#c464d8';
      ctx.fillRect(-3, -2, 6, 14);                // handle
      ctx.strokeStyle = '#e8a0f4'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -8, 7, 0, 7); ctx.stroke();  // ring
      ctx.fillStyle = 'rgba(190,235,255,.5)';
      ctx.beginPath(); ctx.arc(0, -8, 6, 0, 7); ctx.fill();    // film
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.beginPath(); ctx.arc(-2, -10, 1.6, 0, 7); ctx.fill();
      ctx.restore();
    }
  }
}

/* ----- HUD & overlays ----- */
function drawHUD() {
  ctx.fillStyle = 'rgba(20,35,30,.55)';
  rr(12, 10, 936, 40, 10); ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < lives ? '#ff6f91' : 'rgba(255,255,255,.18)';
    const hx = 36 + i * 30, hy = 30;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 7);
    ctx.bezierCurveTo(hx - 11, hy - 3, hx - 7, hy - 11, hx, hy - 4);
    ctx.bezierCurveTo(hx + 7, hy - 11, hx + 11, hy - 3, hx, hy + 7);
    ctx.fill();
  }
  ctx.fillStyle = '#e8a020'; ctx.beginPath(); ctx.arc(146, 30, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd866'; ctx.beginPath(); ctx.arc(146, 30, 5.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 17px "Trebuchet MS", sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('× ' + badges, 161, 36);
  // weapon + ammo
  if (p.weapon) {
    ctx.fillStyle = p.weapon === 'gun' ? '#3aa7e0' : '#c464d8';
    if (p.weapon === 'gun') { rr(222, 24, 16, 8, 3); ctx.fill(); ctx.fillRect(226, 31, 6, 7); }
    else { ctx.strokeStyle = '#c464d8'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(230, 28, 6, 0, 7); ctx.stroke(); }
    ctx.fillStyle = '#fff';
    ctx.fillText('× ' + p.ammo, 246, 36);
  }
  // ranger hat indicator
  if (p.hat) {
    ctx.fillStyle = '#a8834f';
    ctx.beginPath(); ctx.ellipse(300, 32, 10, 3.4, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(300, 28.5, 5.4, 4.4, 0, 0, 7); ctx.fill();
  }
  // huckleberry boost timer
  if (p.boostT > 0) {
    ctx.fillStyle = '#6a3d8f';
    ctx.beginPath(); ctx.arc(330, 30, 6, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(340, 26, 40, 8);
    ctx.fillStyle = '#c48ae0'; ctx.fillRect(340, 26, 40 * p.boostT / 600, 8);
  }
  // wildlife photo count + level timer
  ctx.fillStyle = '#3a4750'; rr(613, 22, 20, 14, 3); ctx.fill();
  ctx.fillStyle = '#8fd8f4'; ctx.beginPath(); ctx.arc(623, 29, 4, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px "Trebuchet MS", sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(photoCount() + '/7', 638, 36);
  if (!lvl.boss) {
    ctx.fillStyle = '#cfe8d8'; ctx.font = 'bold 13px "Trebuchet MS", sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(fmtTime(lvl.time / 60), 936, 58);
    ctx.textAlign = 'left';
  }
  ctx.textAlign = 'center'; ctx.fillStyle = '#cfe8d8'; ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
  ctx.fillText(lvl.boss ? 'FINAL  —  ' + lvl.name : (cur + 1) + ' / 7  —  ' + lvl.name, VW / 2, 36);
  ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.font = 'bold 18px "Trebuchet MS", sans-serif';
  ctx.fillText('SCORE ' + String(score).padStart(6, '0'), 936, 36);
  ctx.textAlign = 'left';
  if (muted) { ctx.fillStyle = '#ffd166'; ctx.font = '13px sans-serif'; ctx.fillText('MUTED (M)', 20, 70); }
  // trail progress bar to the flag
  if (!lvl.boss && lvl.flag && (state === 'play' || state === 'pause' || state === 'dead')) {
    const bw2 = 220, bx2 = VW / 2 - bw2 / 2, by2 = 62;
    ctx.fillStyle = 'rgba(20,35,30,.4)'; rr(bx2 - 10, by2 - 8, bw2 + 28, 16, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx2, by2); ctx.lineTo(bx2 + bw2, by2); ctx.stroke();
    if (checkpoint && checkpoint.level === cur) {
      ctx.fillStyle = '#8cf0b4';
      ctx.fillRect(bx2 + bw2 * Math.min(1, checkpoint.tx * T / (lvl.flag.x * T)) - 1.5, by2 - 5, 3, 10);
    }
    ctx.fillStyle = '#b22234';
    ctx.beginPath(); ctx.moveTo(bx2 + bw2 + 4, by2 - 7); ctx.lineTo(bx2 + bw2 + 13, by2 - 3.5); ctx.lineTo(bx2 + bw2 + 4, by2); ctx.closePath(); ctx.fill();
    const prog = Math.max(0, Math.min(1, (p.x + p.w / 2) / (lvl.flag.x * T)));
    ctx.fillStyle = '#ff8fae';
    ctx.beginPath(); ctx.arc(bx2 + bw2 * prog, by2, 5, 0, 7); ctx.fill();
  }
  // boss health bar
  if (lvl.boss && !lvl.boss.dead) {
    const bw = 300, bx = VW / 2 - bw / 2;
    ctx.fillStyle = 'rgba(20,35,30,.6)'; rr(bx - 6, 60, bw + 12, 24, 8); ctx.fill();
    ctx.fillStyle = '#4a2030'; ctx.fillRect(bx, 66, bw, 12);
    ctx.fillStyle = '#3ecfc4'; ctx.fillRect(bx, 66, bw * lvl.boss.hp / lvl.boss.maxHp, 12);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('AXEL THE EVIL AXOLOTL', VW / 2, 100);
    ctx.textAlign = 'left';
  }
}
function dimmer(a) { ctx.fillStyle = `rgba(8,20,16,${a})`; ctx.fillRect(0, 0, VW, VH); }
function bigText(txt, y, size, color = '#fff') {
  ctx.textAlign = 'center';
  ctx.font = `bold ${size}px "Trebuchet MS", sans-serif`;
  const off = Math.max(1.2, size * 0.055);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillText(txt, VW / 2 + off, y + off);
  ctx.fillStyle = color; ctx.fillText(txt, VW / 2, y);
}

function drawTitle() {
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, '#7ec8ed'); g.addColorStop(1, '#fdf0d5');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  ridge('#a3bdd1', 330, 110, 0, 2);
  ridge('#7fa893', 420, 80, 0, 6);
  pinesRow('#2e6b3e', 470, 0, 95, 4);
  ctx.fillStyle = '#6da55f'; ctx.fillRect(0, 470, VW, 90);
  steamPlume(770, 430, frame, 2.2, 0.5);
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  const eh = 90 + Math.sin(frame * 0.05) * 25;
  ctx.beginPath();
  ctx.moveTo(756, 470); ctx.quadraticCurveTo(748, 470 - eh / 2, 752, 470 - eh);
  ctx.lineTo(788, 470 - eh); ctx.quadraticCurveTo(792, 470 - eh / 2, 784, 470);
  ctx.closePath(); ctx.fill();

  bigText("ALLIE AXOLOTL'S", 122, 52, '#ff6f91');
  bigText('YELLOWSTONE ADVENTURES', 170, 34, '#2d7a45');
  drawAxolotl(VW / 2, 268, 1, frame * 0.06, false, false, 2.6);
  // Axel lurking at the edge...
  drawAxolotl(VW - 52, 452, -1, frame * 0.04, false, false, 1.5, PAL_AXEL, true);
  // readable panel behind the instructions so text never fights the scenery
  ctx.fillStyle = 'rgba(12, 26, 20, .58)';
  rr(VW / 2 - 360, 350, 720, 168, 18); ctx.fill();
  if (Math.floor(frame / 35) % 2 === 0)
    bigText(IS_TOUCH ? 'TAP  SCREEN  TO  START' : 'PRESS  ENTER  TO  START', 388, 27, '#ffe27a');
  bigText('Rescue Park Ranger Aria from Axel the Evil Axolotl!', 430, 19, '#ffffff');
  bigText('7 wild wonders · stomp or squirt the wildlife · ride the geysers', 460, 16, '#dff0e4');
  bigText('collect park badges & power-ups along the way', 484, 16, '#dff0e4');
  if (anyProgress())
    bigText(IS_TOUCH ? '▶ tap CONTINUE to pick up where you left off' : '▶ press C to CONTINUE from your unlocked levels', 508, 15, '#ffe27a');
  bigText(IS_TOUCH ? '📷 tap ALBUM to see your wildlife photos' : '📷 press G to open your wildlife photo album', 530, 15, '#9fc7ad');
}

/* ----- opening story ----- */
function drawStory() {
  const cap = [
    'Park Ranger Aria keeps Yellowstone safe and beautiful for everyone.',
    'But Axel the Evil Axolotl has KIDNAPPED her — and slithered off to his lair!',
    'Allie Axolotl sets off across 7 wild wonders to rescue her best friend!',
  ][storyPanel];
  if (storyPanel === 0) {
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#7ec8ed'); g.addColorStop(1, '#fdf0d5');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    ctx.fillStyle = 'rgba(255,245,200,.9)';
    ctx.beginPath(); ctx.arc(790, 90, 36, 0, 7); ctx.fill();
    ridge('#a3bdd1', 340, 100, 0, 3);
    pinesRow('#2e6b3e', 440, 0, 105, 8);
    ctx.fillStyle = '#6da55f'; ctx.fillRect(0, 440, VW, 120);
    // flag pole + US flag
    ctx.fillStyle = '#5b6770'; ctx.fillRect(560, 250, 6, 190);
    for (let s = 0; s < 7; s++) {
      const wave = Math.sin(frame * 0.1 + s * 0.55) * 5;
      ctx.fillStyle = s % 2 === 0 ? '#b22234' : '#fff';
      ctx.fillRect(566, 254 + s * 7, 86 + wave, 7);
    }
    ctx.fillStyle = '#3c3b6e'; ctx.fillRect(566, 254, 36, 25);
    drawRanger(430, 400, 2.2, frame * 0.15);
    drawAxolotl(300, 425, 1, frame * 0.06, false, false, 1.6);
  } else if (storyPanel === 1) {
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#3a2d52'); g.addColorStop(1, '#7a4a63');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    ridge('#241d3d', 380, 110, 0, 5);
    pinesRow('#141a24', 470, 0, 110, 9);
    ctx.fillStyle = '#2c3540'; ctx.fillRect(0, 470, VW, 90);
    // Axel dragging poor Aria off to the right
    const dash = (frame * 3) % 40;
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo(180 + i * 90 - dash, 430); ctx.lineTo(220 + i * 90 - dash, 430); ctx.stroke();
    }
    drawAxolotl(560, 400, 1, frame * 0.25, false, false, 2.4, PAL_AXEL, true);
    ctx.save(); ctx.translate(640, 378); ctx.rotate(0.5);
    drawRanger(0, 0, 1.9, frame * 0.4); ctx.restore();
    ctx.textAlign = 'center'; ctx.font = 'bold 26px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('HELP!', 680, 320 + Math.sin(frame * 0.15) * 4);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#7ec8ed'); g.addColorStop(1, '#e8f0d0');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    ridge('#a3bdd1', 350, 100, 0, 3);
    pinesRow('#2e6b3e', 455, 0, 105, 8);
    ctx.fillStyle = '#6da55f'; ctx.fillRect(0, 455, VW, 105);
    drawAxolotl(VW / 2, 300, 1, frame * 0.1, false, false, 3.2);
    // determined sparkle
    ctx.fillStyle = '#ffd166';
    const tw = 3 + Math.sin(frame * 0.2) * 1.5;
    ctx.beginPath(); ctx.arc(VW / 2 + 90, 240, tw, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(VW / 2 - 110, 220, tw * 0.7, 0, 7); ctx.fill();
  }
  // caption box
  ctx.fillStyle = 'rgba(10,22,18,.82)';
  rr(90, 480, 780, 58, 12); ctx.fill();
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  ctx.font = '19px "Trebuchet MS", sans-serif';
  ctx.fillText(cap, VW / 2, 512);
  if (Math.floor(frame / 30) % 2 === 0) {
    ctx.fillStyle = '#ffd166'; ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
    ctx.fillText(IS_TOUCH ? 'TAP ▶' : 'ENTER ▶', 826, 530);
  }
  ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.font = '13px "Trebuchet MS", sans-serif';
  ctx.fillText((storyPanel + 1) + ' / 3', 120, 530);
}

/* ----- continue: the level-select map ----- */
function selectCardRect(i) {
  const w = 214, h = 138, gapX = 14, gapY = 18;
  const col = i % 4, row = Math.floor(i / 4);
  return { x: VW / 2 + (col - 1.5) * (w + gapX) - w / 2, y: 116 + row * (h + gapY), w, h };
}
function drawSelect() {
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, '#2d4a3a'); g.addColorStop(1, '#16281f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  bigText('CHOOSE  A  LEVEL', 56, 32, '#ffd166');
  bigText('★ = completed', 88, 15, '#8fd8a8');
  for (let i = 0; i < 8; i++) {
    const r = selectCardRect(i);
    const unlocked = levelUnlocked(i);
    const done = !!(levelsDone & (1 << i));
    // card body
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    rr(r.x + 3, r.y + 4, r.w, r.h, 8); ctx.fill();
    ctx.fillStyle = unlocked ? '#f5f2e8' : '#3a453e';
    rr(r.x, r.y, r.w, r.h, 8); ctx.fill();
    if (i === selIdx) {
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4;
      rr(r.x - 2, r.y - 2, r.w + 4, r.h + 4, 10); ctx.stroke();
    }
    ctx.textAlign = 'center';
    if (unlocked) {
      // a real miniature of the level terrain
      ctx.drawImage(levelThumb(i), r.x + 7, r.y + 7, r.w - 14, 60);
      ctx.strokeStyle = '#c9c2ae'; ctx.lineWidth = 1;
      ctx.strokeRect(r.x + 7, r.y + 7, r.w - 14, 60);
      ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#2b4a38';
      ctx.fillText((i + 1) + '. ' + LEVELDEFS[i].name, r.x + r.w / 2, r.y + 86);
      ctx.font = '11px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#5a6b60';
      wrapText(LEVEL_DESCS[i], r.w - 20).forEach((l, k) => ctx.fillText(l, r.x + r.w / 2, r.y + 103 + k * 13));
      if (done) {
        ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
        ctx.fillStyle = '#e8a020';
        ctx.fillText('★', r.x + r.w - 16, r.y + 24);
      }
      const best = loadSave('allie_best_' + i, null);
      if (best !== null && i < 7) {
        ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
        ctx.fillStyle = '#7a8a7e';
        ctx.fillText('best ' + fmtTime(best), r.x + r.w / 2, r.y + 130);
      }
    } else {
      // locked: no image, no name, no secrets
      ctx.font = '34px "Trebuchet MS", sans-serif';
      ctx.fillText('🔒', r.x + r.w / 2, r.y + 66);
      ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#8a958e';
      ctx.fillText('LEVEL ' + (i + 1), r.x + r.w / 2, r.y + 96);
      ctx.font = '11px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#6a756e';
      ctx.fillText('Clear Level ' + i + ' to unlock', r.x + r.w / 2, r.y + 114);
    }
  }
  bigText(IS_TOUCH ? 'Tap a level to play  ·  tap  ⏸  to go back'
                   : '← → ↑ ↓  choose   ·   ENTER  play   ·   Q  back', 448 + 88, 16, '#cfe8d8');
}

/* ----- the wildlife photo album ----- */
function drawGallery() {
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, '#2d4a3a'); g.addColorStop(1, '#16281f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  bigText('WILDLIFE  PHOTO  ALBUM', 62, 34, '#ffd166');
  bigText(photoCount() + ' of 7 photos collected' + (photoCount() >= 7 ? '  —  WILDLIFE PHOTOGRAPHER! ★' : ''), 98, 17, '#8fd8a8');
  // polaroids: 4 on the top row, 3 below
  for (let i = 0; i < 7; i++) {
    const row = i < 4 ? 0 : 1;
    const inRow = row === 0 ? 4 : 3;
    const idx = row === 0 ? i : i - 4;
    const w = 196, h = 176;
    const x = VW / 2 + (idx - (inRow - 1) / 2) * 224 - w / 2;
    const y = 128 + row * 196;
    const found = !!(photosFound & (1 << i));
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate((hashf(i * 3 + 1) - 0.5) * 0.07);           // slightly askew, like a real album
    ctx.translate(-(x + w / 2), -(y + h / 2));
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    rr(x + 4, y + 6, w, h, 6); ctx.fill();                  // shadow
    ctx.fillStyle = found ? '#fdfaf2' : '#8a938c';          // polaroid frame
    rr(x, y, w, h, 6); ctx.fill();
    // photo window
    if (found) {
      const pg = ctx.createLinearGradient(0, y + 12, 0, y + 124);
      pg.addColorStop(0, '#9cd2f2'); pg.addColorStop(1, '#c8e8b0');
      ctx.fillStyle = pg;
    } else ctx.fillStyle = '#4a544d';
    ctx.fillRect(x + 12, y + 12, w - 24, 112);
    ctx.textAlign = 'center';
    if (found) {
      ctx.font = '58px "Trebuchet MS", sans-serif';
      ctx.fillText(PHOTO_META[i].emoji, x + w / 2, y + 88);
      ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#3a4a3e';
      ctx.fillText(PHOTO_META[i].name, x + w / 2, y + 146);
      ctx.font = '12px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#7a8a7e';
      ctx.fillText('Level ' + (i + 1), x + w / 2, y + 164);
    } else {
      ctx.font = 'bold 52px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#39423b';
      ctx.fillText('?', x + w / 2, y + 86);
      ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#e8e2d2';
      ctx.fillText('Hidden in Level ' + (i + 1), x + w / 2, y + 146);
      ctx.font = '11px "Trebuchet MS", sans-serif';
      wrapText(LEVELDEFS[i].name, w - 28).forEach((l, k) => ctx.fillText(l, x + w / 2, y + 162 + k * 12));
    }
    ctx.restore();
  }
  if (Math.floor(frame / 35) % 2 === 0)
    bigText((IS_TOUCH ? 'Tap the screen' : 'Press ENTER or G') + ' to go back', 540, 16, '#ffd166');
}

function drawIntro() {
  drawBG(); drawTiles(); dimmer(0.72);
  bigText(lvl.boss ? 'FINAL  SHOWDOWN' : 'LEVEL ' + (cur + 1), 118, 26, '#ffd166');
  bigText(lvl.name, 166, 40);
  // Ranger Briefing: a kid-sized science lesson about the real place
  const panelW = 780;
  ctx.font = '17px "Trebuchet MS", sans-serif';
  const lines = wrapText(lvl.fact, panelW - 150);
  const panelH = 58 + lines.length * 24;
  ctx.fillStyle = 'rgba(14, 34, 26, .78)';
  rr(VW / 2 - panelW / 2, 196, panelW, panelH, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(143, 216, 168, .5)'; ctx.lineWidth = 2;
  rr(VW / 2 - panelW / 2, 196, panelW, panelH, 14); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#8fd8a8';
  ctx.fillText('⭐ RANGER BRIEFING ⭐', VW / 2, 222);
  ctx.font = '17px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#f2f8f3';
  lines.forEach((l, i) => ctx.fillText(l, VW / 2, 250 + i * 24));
  // Aria delivers the briefing; Allie listens
  drawRanger(VW / 2 - panelW / 2 - 42, 246, 1.5, frame * 0.06);
  drawAxolotl(VW / 2 + panelW / 2 + 44, 262, -1, frame * 0.08, false, false, 1.3);
  if (lvl.boss) drawAxolotl(VW / 2, 196 + panelH + 62, -1, frame * 0.08, false, false, 1.8, PAL_AXEL, true);
  // photo hint
  const py2 = 196 + panelH + 26;
  if (!lvl.boss) {
    bigText((photosFound & (1 << cur))
      ? '📷 You already snapped this area’s wildlife photo!'
      : '📷 A hidden wildlife photo is waiting somewhere in this area!', py2, 15, '#9fc7ad');
  }
  if (stTimer > 40 && Math.floor(frame / 30) % 2 === 0)
    bigText(IS_TOUCH ? 'Tap to begin' : 'Press ENTER', Math.max(py2 + 44, 470), 20, '#ffd166');
}
function drawComplete() {
  dimmer(0.6);
  bigText('AREA  CLEAR!', 140, 46, '#ffd166');
  bigText(lvl.name + ' explored', 184, 22);
  bigText('Score: ' + score + '   ·   Badges: ' + badges, 218, 20, '#cfe8d8');
  // time + medal + best
  if (lvl.finalSecs !== undefined) {
    let line = 'Time: ' + fmtTime(lvl.finalSecs);
    if (lvl.medal) line += '   ·   ' + lvl.medal.name + ' MEDAL!';
    line += lvl.newBest ? '   ·   NEW BEST!' : '   ·   best ' + fmtTime(lvl.bestSecs);
    bigText(line, 250, 19, lvl.medal ? lvl.medal.color : '#cfe8d8');
    if (lvl.medal) {   // medal disc
      ctx.fillStyle = lvl.medal.color;
      ctx.beginPath(); ctx.arc(VW / 2 - 260, 244, 13, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.arc(VW / 2 - 260, 244, 8, 0, 7); ctx.fill();
    }
    bigText((photosFound & (1 << cur)) ? '📷 Wildlife photo found!' : '📷 A wildlife photo is still hidden here...', 280, 15, '#9fc7ad');
  }

  // Axel dashes across to the right side, taunts for 5 seconds, then bolts
  const groundY = 420;
  const stopX = VW - 190;                                   // where he pauses to gloat
  const runIn = Math.min(stTimer * 9, stopX - 60);          // sprint in from the left
  const HOLD = 300;                                         // 5 seconds of read time
  const fleeing = stTimer > 80 + HOLD;
  const runOff = fleeing ? (stTimer - (80 + HOLD)) * 7 : 0; // then flee off the right edge
  const ax = 60 + runIn + runOff;
  const running = stTimer < 80 || fleeing;
  // little dust puffs at his feet while running
  if (running) {
    ctx.fillStyle = 'rgba(200,220,210,.35)';
    for (let i = 0; i < 3; i++) {
      const dp = ((frame * 3 + i * 14) % 30);
      ctx.beginPath(); ctx.arc(ax - 34 - dp, groundY + 20, 5 + dp * 0.2, 0, 7); ctx.fill();
    }
  }
  drawAxolotl(ax, groundY, 1, running ? frame * 0.3 : frame * 0.06, false, false, 2.2, PAL_AXEL, true);

  // speech bubble with this level's unique taunt — word-wrapped so it always fits
  if (stTimer > 40 && !fleeing) {
    const taunt = AXEL_TAUNTS[Math.min(cur, AXEL_TAUNTS.length - 1)];
    ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
    const lines = wrapText(taunt, 440);
    const lineW = Math.max(...lines.map(l => ctx.measureText(l).width));
    const bw = lineW + 44;
    const bh = 20 + lines.length * 21;
    const by = groundY - 60 - bh;                          // bottom of bubble sits above Axel
    const bx = Math.min(ax, VW - bw / 2 - 14);             // keep the bubble on screen
    const tailX = Math.max(bx - bw / 2 + 26, Math.min(ax, bx + bw / 2 - 26));
    ctx.fillStyle = 'rgba(255,255,255,.96)';
    rr(bx - bw / 2, by, bw, bh, 12); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tailX - 10, by + bh - 2); ctx.lineTo(tailX, by + bh + 18); ctx.lineTo(tailX + 10, by + bh - 2);
    ctx.closePath(); ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0e6b62';
    lines.forEach((l, i) => ctx.fillText(l, bx, by + 26 + i * 21));
  }
  if (stTimer > 60) bigText(cur < 6 ? PROMPT + ' to chase him to the next area' : PROMPT + " to storm Axel's Caldera Lair!", 476, 19, '#ffd166');
}
function drawGameOver() {
  dimmer(0.75);
  bigText('GAME  OVER', 240, 52, '#ff6f91');
  bigText('Even axolotls need a rest sometimes.', 295, 20, '#cfe8d8');
  bigText(PROMPT + ' to try ' + lvl.name + ' again', 360, 22, '#ffd166');
  if (!IS_TOUCH) bigText('(or press Q to return to the title screen)', 400, 16, '#cfe8d8');
}
function drawRescue() {
  // Axel tumbles away, the cage opens, Aria runs over to say thanks!
  if (stTimer > 60) {
    bigText('RANGER  ARIA  IS  SAFE!', 150, 40, '#ffd166');
  }
  // Axel staggers up and vows revenge before scurrying off
  const bo = lvl.boss;
  if (bo && bo.recovered && !bo.gone && stTimer > 315 && stTimer < 470) {
    const bx = Math.max(150, Math.min(bo.x + bo.w / 2 - camX, VW - 150)), by = bo.y - 64;
    ctx.fillStyle = 'rgba(255,255,255,.96)';
    rr(bx - 138, by - 30, 276, 44, 12); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(bx - 10, by + 14); ctx.lineTo(bx, by + 32); ctx.lineTo(bx + 10, by + 14);
    ctx.closePath(); ctx.fill();
    ctx.textAlign = 'center'; ctx.fillStyle = '#0e6b62';
    ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
    ctx.fillText("I'll get you next time, Allie!", bx, by - 3);
  }
  const a = rescueAriaPos();
  // Aria yields the floor while Axel delivers his revenge vow (stTimer 315-470)
  if (a.arrived && stTimer > 90 && (stTimer < 300 || stTimer > 485)) {
    // speech bubble above Aria
    const bx = a.x - camX, by = 350;
    ctx.fillStyle = 'rgba(255,255,255,.96)';
    rr(bx - 100, by - 44, 200, 58, 12); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(bx - 14, by + 14); ctx.lineTo(bx - 2, by + 34); ctx.lineTo(bx + 6, by + 14);
    ctx.closePath(); ctx.fill();
    ctx.textAlign = 'center'; ctx.fillStyle = '#2b4a38';
    ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
    ctx.fillText('Thank you, Allie!', bx, by - 20);
    ctx.fillText('You’re my hero! ♥', bx, by + 2);
  }
  if (stTimer > 150 && Math.floor(frame / 30) % 2 === 0) bigText(IS_TOUCH ? 'Tap the screen' : 'Press ENTER', 470, 20, '#ffd166');
  // floating hearts
  for (let i = 0; i < 6; i++) {
    const ph = ((stTimer * 0.8 + i * 40) % 200) / 200;
    if (stTimer < 60) break;
    const hx = lvl.cage.x - camX - 60 + i * 24, hy = 380 - ph * 140;
    ctx.fillStyle = `rgba(255,110,145,${1 - ph})`;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 5);
    ctx.bezierCurveTo(hx - 7, hy - 2, hx - 4, hy - 8, hx, hy - 3);
    ctx.bezierCurveTo(hx + 4, hy - 8, hx + 7, hy - 2, hx, hy + 5);
    ctx.fill();
  }
}
function drawWin() {
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, '#1c3b5a'); g.addColorStop(1, '#3d6b8f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  for (let i = 0; i < 40; i++) {
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(frame * 0.04 + i));
    ctx.fillStyle = `rgba(255,255,230,${tw})`;
    ctx.fillRect(hashf(i) * VW, hashf(i + 50) * 300, 2.5, 2.5);
  }
  ridge('#142836', 460, 90, 0, 8);
  pinesRow('#0e1f1a', 500, 0, 85, 12);
  steamPlume(480, 470, frame, 2.4, 0.4);
  bigText('RANGER  ARIA  IS  RESCUED!', 140, 40, '#ffd166');
  bigText('YELLOWSTONE  IS  SAVED!', 192, 30, '#8fd8a8');
  drawAxolotl(VW / 2 - 80, 300, 1, frame * 0.08, false, false, 2.6);
  drawRanger(VW / 2 + 80, 290, 2.4, frame * 0.12, -1);
  // celebratory hearts between them
  const hb = 3 + Math.sin(frame * 0.15) * 1.5;
  ctx.fillStyle = '#ff6f91';
  ctx.beginPath(); ctx.arc(VW / 2 - 6, 240, hb, 0, 7); ctx.arc(VW / 2 + 6, 240, hb, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(VW / 2 - 9, 242); ctx.lineTo(VW / 2, 254); ctx.lineTo(VW / 2 + 9, 242); ctx.closePath(); ctx.fill();
  bigText('Final score: ' + score + '    Park badges: ' + badges + '    Photos: ' + photoCount() + '/7', 400, 24);
  bigText(photoCount() >= 7
    ? '★ JUNIOR RANGER  +  WILDLIFE PHOTOGRAPHER — all 7 photos! ★'
    : 'Allie earns the title of JUNIOR RANGER', 440, 20, '#8fd8a8');
  if (Math.floor(frame / 35) % 2 === 0) bigText(PROMPT + ' to play again', 505, 20, '#ffd166');
}

/* ============================ MAIN LOOP ============================ */
function startRun(level) {
  cur = level; score = 0; badges = 0; lives = 3;
  loadLevel(cur); state = 'intro'; stTimer = 0;
}
function step() {
  frame++; stTimer++;
  if (pressed.KeyM) { muted = !muted; }
  switch (state) {
    case 'title':
      for (let i = 1; i <= 8; i++) if (pressed['Digit' + i]) startRun(i - 1);
      if (pressed.KeyG) { state = 'gallery'; stTimer = 0; }
      else if (pressed.KeyC && anyProgress()) {
        // continue: highlight the furthest unlocked level
        selIdx = 0;
        for (let i = 7; i >= 0; i--) if (levelUnlocked(i)) { selIdx = i; break; }
        state = 'select'; stTimer = 0;
      }
      else if (tapAdvance()) { storyPanel = 0; state = 'story'; stTimer = 0; }
      break;
    case 'select': {
      if (pressed.ArrowLeft || pressed.KeyA) selIdx = (selIdx + 7) % 8;
      if (pressed.ArrowRight || pressed.KeyD) selIdx = (selIdx + 1) % 8;
      if (pressed.ArrowUp || pressed.KeyW) selIdx = (selIdx + 4) % 8;
      if (pressed.ArrowDown || pressed.KeyS) selIdx = (selIdx + 4) % 8;
      if (pressed.Enter || pressed.Space || pressed.KeyX) {
        if (levelUnlocked(selIdx)) startRun(selIdx);
        else sfx.hurt();
      }
      if (pressed.KeyQ || pressed.KeyP || pressed.Escape) { state = 'title'; stTimer = 0; }
      break;
    }
    case 'gallery':
      if (tapAdvance() || pressed.KeyG || pressed.KeyQ) { state = 'title'; stTimer = 0; }
      break;
    case 'story':
      if (tapAdvance()) {
        storyPanel++;
        if (storyPanel > 2) startRun(0);
        stTimer = 0;
      }
      break;
    case 'intro':
      // wait for the player — read the Ranger Briefing at your own pace
      // (short grace period so button-mashing from the previous screen can't skip it)
      if (tapAdvance() && stTimer > 25) { state = 'play'; stTimer = 0; }
      break;
    case 'play':
      if (pressed.KeyP) { state = 'pause'; break; }
      lvl.time++;
      updatePlayer();
      if (state === 'play' || state === 'rescue') {
        updateEnemies();
        updateWorld();
        updateShots();
        updateBoss();
        updatePops();
        if (!muted && AC && frame % 21 === 0) playMelody();
      }
      break;
    case 'pause':
      if (pressed.KeyP) state = 'play';
      else if (pressed.Enter || pressed.KeyQ) { checkpoint = null; state = 'title'; stTimer = 0; }
      break;
    case 'dead':
      p.vy += 0.5; p.y += p.vy;
      if (stTimer > 80) {
        lives--;
        if (lives <= 0) { state = 'over'; stTimer = 0; sfx.over(); }
        else { loadLevel(cur, false); state = 'play'; stTimer = 0; }
      }
      break;
    case 'complete':
      if (tapAdvance() && stTimer > 30) {
        cur++;
        if (cur >= LEVELDEFS.length) { state = 'win'; stTimer = 0; }
        else { lives = 3; loadLevel(cur); state = 'intro'; stTimer = 0; }
      }
      break;
    case 'rescue': {
      const bo = lvl.boss;
      if (bo && !bo.gone) {
        if (!bo.recovered) {
          // KO'd: tumble backward and lie belly-up with X eyes
          bo.vy += 0.6; bo.y += bo.vy; bo.x += bo.vx;
          const floor = 12 * T - bo.h;
          if (bo.y >= floor) { bo.y = floor; bo.vy = 0; bo.vx *= 0.8; }
          bo.x = Math.max(70, Math.min(bo.x, (lvl.cols - 5) * T));
          if (stTimer === 300) { bo.recovered = true; bo.face = p.x > bo.x ? 1 : -1; sfx.roar(); }
        } else if (stTimer > 440) {
          // ...and scurries off to fight another day
          bo.face = -1; bo.x -= 4.4;
          if (bo.x < -140) bo.gone = true;
        } else {
          bo.face = p.x > bo.x ? 1 : -1;   // glares at Allie while vowing revenge
        }
      }
      if (stTimer > 40 && lvl.cage) lvl.cage.open = true;
      if (tapAdvance() && stTimer > 120) { state = 'win'; stTimer = 0; }
      if (stTimer > 660) { state = 'win'; stTimer = 0; }
      break;
    }
    case 'over':
      if (tapAdvance()) { lives = 3; loadLevel(cur, false); state = 'intro'; stTimer = 0; }
      else if (pressed.KeyQ) { checkpoint = null; state = 'title'; stTimer = 0; }
      break;
    case 'win':
      if (tapAdvance()) { state = 'title'; stTimer = 0; }
      break;
  }
  for (const k in pressed) pressed[k] = false;
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, VW, VH);
  if (state === 'title') { drawTitle(); return; }
  if (state === 'story') { drawStory(); return; }
  if (state === 'gallery') { drawGallery(); return; }
  if (state === 'select') { drawSelect(); return; }
  if (state === 'win') { drawWin(); return; }
  // earthquake screen shake wraps everything in the world
  const shaking = lvl.quake && lvl.quake.active && (state === 'play' || state === 'pause');
  ctx.save();
  if (shaking) ctx.translate(Math.sin(frame * 1.6) * 4, Math.cos(frame * 2.3) * 3);
  drawBG();
  drawTiles();
  drawGeysers();
  drawWorld();
  drawFlag();
  if (lvl.cage) {
    drawCage(lvl.cage.x - camX, 12 * T - 66, lvl.cage.open);
    if (!lvl.cage.open) drawRanger(lvl.cage.x - camX, 12 * T - 34, 1, 0);
    else if (state === 'rescue') {
      const a = rescueAriaPos();
      drawRanger(a.x - camX, 12 * T - 34, 1.05, a.arrived ? frame * 0.06 : stTimer * 0.35, -1);
    }
  }
  drawChecks();
  drawPowers();
  drawEnemies();
  drawBoss();
  drawShots();
  drawPlayer();
  drawPops();
  ctx.restore();
  drawHUD();
  if (state === 'intro') drawIntro();
  else if (state === 'complete') drawComplete();
  else if (state === 'rescue') drawRescue();
  else if (state === 'over') drawGameOver();
  else if (state === 'pause') {
    dimmer(0.6);
    bigText('PAUSED', 220, 44);
    if (IS_TOUCH) {
      bigText('◀ ▶   move', 278, 18, '#cfe8d8');
      bigText('▲   jump & swim', 306, 18, '#cfe8d8');
      bigText('💧   fire power-up', 334, 18, '#cfe8d8');
      bigText('⏸   resume playing', 396, 20, '#ffd166');
      bigText('QUIT   exit to the title screen', 428, 20, '#ff9db4');
    } else {
      bigText('← →  or  A D   move', 278, 18, '#cfe8d8');
      bigText('↑ / W / SPACE   jump & swim', 306, 18, '#cfe8d8');
      bigText('X / F   fire power-up      M   mute', 334, 18, '#cfe8d8');
      bigText('P   resume playing', 396, 20, '#ffd166');
      bigText('ENTER / Q   quit to title screen', 428, 20, '#ff9db4');
    }
  }
}
let last = 0, acc = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  if (!last) last = ts;
  let dt = ts - last; last = ts;
  if (dt > 100) dt = 100;
  acc += dt;
  while (acc >= 1000 / 60) { step(); acc -= 1000 / 60; }
  render();
}
loadLevel(0);
state = 'title';
requestAnimationFrame(loop);

/* debug / test hooks */
window.GAME = {
  get state() { return state; },
  set state(s) { state = s; },
  get level() { return cur; },
  player: p,
  keys,
  warp(i) { cur = i; lives = 3; loadLevel(cur); state = 'play'; },
  get lvl() { return lvl; },
  get lives() { return lives; },
  set lives(n) { lives = n; },
  get boss() { return lvl && lvl.boss; },
  get hasProgress() { return anyProgress(); },
};
