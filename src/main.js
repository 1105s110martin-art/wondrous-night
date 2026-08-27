const W = 1280, H = 720;

/* ---------------- config ---------------- */
const DEFAULTS = {
  move:  { walkSpeed: 190, chargeMax: 1.0, chargeRate: 1.6, jumpMaxDist: 300 },
  vines: { tightenRate: 0.10, struggleGain: 0.16 },
  fall:  { fallSpeed: 300, driftSpeed: 320, rockDensity: 1.0, maxHits: 3 },
  atmos: { ambient: 0.55, heartGlow: 1.0, heartPulse: 1.6, fireflies: 18 },
  text:  { typeSpeed: 34 },
};
const CFG = structuredClone(DEFAULTS);
function applyConfig(raw) {
  const src = raw || {};
  for (const g of Object.keys(DEFAULTS)) Object.assign(CFG[g], DEFAULTS[g], src[g] || {});
  document.documentElement.style.setProperty('--pulse', CFG.atmos.heartPulse + 's');
  if (heartEl) {
    const g = CFG.atmos.heartGlow;
    heartEl.style.width = 190 * g + 'px';
    heartEl.style.height = 190 * g + 'px';
    heartEl.style.animationDuration = CFG.atmos.heartPulse + 's';
  }
  vign.style.opacity = String(1.25 - CFG.atmos.ambient);
  if (typeof night === 'function' && lyFar.children.length) night();
  syncFireflies();
}
window.addEventListener('muse:config-updated', e => applyConfig(e.detail));

/* ---------------- dom ---------------- */
const $ = s => document.querySelector(s);
const stage = $('#stage'), world = $('#world'), vign = $('#vignette');
const lyFar = $('#lyFar'), lyMid = $('#lyMid'), lyScene = $('#lyScene'),
      lyProps = $('#lyProps'), lyActors = $('#lyActors'), lyNear = $('#lyNear'), lyFx = $('#lyFx');
const hintLayer = $('#hintLayer');
const dlg = $('#dialogue'), dlgWho = $('#dlgWho'), dlgText = $('#dlgText'), dlgMore = $('#dlgMore');
const chapterEl = $('#chapter'), titleEl = $('#title'), pauseEl = $('#pause'), endingEl = $('#ending');
const pauseBtn = $('#pauseBtn');

const gauge = document.createElement('div');
gauge.id = 'gauge'; gauge.className = 'hide';
gauge.innerHTML = '<i></i>';
stage.appendChild(gauge);
const gaugeFill = gauge.querySelector('i');

const dim = document.createElement('div');
dim.className = 'dim';
stage.appendChild(dim);

/* ---------------- fit ---------------- */
function fit() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  stage.style.transform = `translate(-50%, -50%) scale(${s})`;
}
addEventListener('resize', fit); fit();

/* ---------------- assets ---------------- */
const A = {
  far: 'assets/backgrounds/forest-far.png',
  mid: 'assets/backgrounds/forest-mid.png',
  near: 'assets/backgrounds/forest-near.png',
  cross: 'assets/backgrounds/crossroad.png',
  fallbg: 'assets/backgrounds/waterfall.png',
  lake: 'assets/backgrounds/lake.png',
  grass: 'assets/items/strange-grass.png',
  stone: 'assets/items/lake-stone.png',
  frock: 'assets/items/fall-rock.png',
  girl: 'assets/characters/mystery-girl.png',
  lingSheet: 'assets/animations/xiaoling_walk.png',
  maiSheet: 'assets/animations/amai_walk.png',
};
const SHEET = {
  ling: { fw: 530, fh: 846, cols: 2, rows: 2 },
  mai:  { fw: 577, fh: 906, cols: 2, rows: 2 },
};

/* ---------------- audio ---------------- */
let bgm = null, audioReady = false;
function initAudio() {
  if (audioReady) return; audioReady = true;
  bgm = new Audio('assets/audio/night.wav');
  bgm.loop = true; bgm.volume = 0.5;
  bgm.play().catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (!bgm) return;
  if (document.hidden) bgm.pause(); else bgm.play().catch(() => {});
});

/* ---------------- actor ---------------- */
function makeActor(kind, h) {
  const meta = SHEET[kind];
  const sheet = kind === 'ling' ? A.lingSheet : A.maiSheet;
  const sc = h / meta.fh;
  const el = document.createElement('div');
  el.className = 'actor';
  el.style.width = meta.fw * sc + 'px';
  el.style.height = h + 'px';
  el.style.backgroundImage = `url(${sheet})`;
  el.style.backgroundSize = `${meta.fw * meta.cols * sc}px ${meta.fh * meta.rows * sc}px`;
  el.style.backgroundPosition = '0px 0px';
  const a = {
    el, kind, h, sc, meta, x: 0, y: 0, frame: 0, t: 0, moving: false, facing: 1,
    setFrame(i) {
      const c = i % meta.cols, r = Math.floor(i / meta.cols) % meta.rows;
      el.style.backgroundPosition = `${-c * meta.fw * sc}px ${-r * meta.fh * sc}px`;
    },
    place() {
      el.style.transform = `translate(${a.x - (meta.fw * sc) / 2}px, ${-a.y}px)` + (a.facing < 0 ? ' scaleX(-1)' : '');
    },
    tick(dt) {
      if (a.moving) {
        a.t += dt;
        if (a.t > 0.14) { a.t = 0; a.frame = (a.frame + 1) % 4; a.setFrame(a.frame); }
      } else if (a.frame !== 0) { a.frame = 0; a.setFrame(0); }
      a.place();
    },
  };
  el.style.bottom = '0px';
  return a;
}

let heartEl = null;
function attachHeart() {
  heartEl = document.createElement('div');
  heartEl.className = 'heart';
  lyFx.appendChild(heartEl);
  const g = CFG.atmos.heartGlow;
  heartEl.style.width = 190 * g + 'px';
  heartEl.style.height = 190 * g + 'px';
  heartEl.style.animationDuration = CFG.atmos.heartPulse + 's';
}
function moveHeart(x, y) {
  if (heartEl) heartEl.style.left = x + 'px', heartEl.style.top = y + 'px';
}

/* ---------------- fireflies ---------------- */
let ffHost = null;
function syncFireflies() {
  if (!ffHost) return;
  const want = Math.round(CFG.atmos.fireflies);
  while (ffHost.children.length > want) ffHost.lastChild.remove();
  while (ffHost.children.length < want) {
    const wrap = document.createElement('div');
    wrap.className = 'ffwrap';
    wrap.style.left = Math.random() * W + 'px';
    wrap.style.top = 90 + Math.random() * 520 + 'px';
    wrap.style.setProperty('--ax', (Math.random() * 180 - 90) + 'px');
    wrap.style.setProperty('--ay', (Math.random() * 130 - 65) + 'px');
    wrap.style.setProperty('--dur', (5 + Math.random() * 7).toFixed(1) + 's');
    const f = document.createElement('div');
    f.className = 'firefly';
    f.style.setProperty('--bd', (1.4 + Math.random() * 2.6).toFixed(1) + 's');
    wrap.appendChild(f);
    ffHost.appendChild(wrap);
  }
}

/* ---------------- hints ---------------- */
const shownHints = new Set();
function hint(text, x, y, once = true) {
  if (once) { if (shownHints.has(text)) return null; shownHints.add(text); }
  const el = document.createElement('div');
  el.className = 'hint'; el.textContent = text;
  el.style.left = x + 'px'; el.style.top = y + 'px';
  hintLayer.appendChild(el);
  return el;
}
function killHint(el) {
  if (!el || el.dataset.dying) return;
  el.dataset.dying = '1';
  el.classList.add('out');
  el.addEventListener('animationend', () => el.remove());
}
function clearHints() { hintLayer.querySelectorAll('.hint').forEach(killHint); }

/* ---------------- dialogue ---------------- */
let dlgActive = false, dlgResolve = null, dlgTyping = false, typeTimer = null;
function say(who, text) {
  return new Promise(res => {
    dlgActive = true; dlgResolve = res;
    dlg.classList.remove('hide');
    dlgWho.textContent = who || '';
    dlgText.innerHTML = '';
    dlgMore.classList.add('off');
    const per = 1000 / Math.max(4, CFG.text.typeSpeed);
    const chars = [...text];
    chars.forEach((c, i) => {
      const s = document.createElement('span');
      s.className = 'ch'; s.textContent = c;
      s.style.animationDelay = (i * per) + 'ms';
      dlgText.appendChild(s);
    });
    dlgTyping = true;
    clearTimeout(typeTimer);
    typeTimer = setTimeout(() => { dlgTyping = false; dlgMore.classList.remove('off'); }, chars.length * per + 100);
  });
}
function advanceDialogue() {
  if (!dlgActive) return false;
  if (dlgTyping) {
    dlgTyping = false;
    clearTimeout(typeTimer);
    dlgText.querySelectorAll('.ch').forEach(s => { s.style.animationDelay = '0ms'; });
    dlgMore.classList.remove('off');
    return true;
  }
  const r = dlgResolve; dlgActive = false; dlgResolve = null;
  r && r();
  return true;
}
function hideDialogue() { dlg.classList.add('hide'); dlgActive = false; }

function ask(who, text, options) {
  return new Promise(async res => {
    await say(who, text);
    dlgActive = true; dlgResolve = null;
    const box = document.createElement('div');
    box.className = 'choices';
    options.forEach(o => {
      const c = document.createElement('div');
      c.className = 'choice'; c.textContent = o.label;
      c.onclick = () => { box.remove(); dlgActive = false; hideDialogue(); res(o.value); };
      box.appendChild(c);
    });
    dlgMore.classList.add('off');
    dlg.appendChild(box);
  });
}

async function lines(arr) {
  for (const [who, txt] of arr) await say(who, txt);
  hideDialogue();
}

/* ---------------- input ---------------- */
const keys = {};
let onKeyExtra = null;
addEventListener('keydown', e => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Space'].includes(e.key)) e.preventDefault();
  initAudio();
  if (e.key === 'Escape') { togglePause(); return; }
  if (!keys[e.code] && onKeyExtra) onKeyExtra(e.code);
  keys[e.code] = true;
  if (e.key === ' ' || e.key === 'Enter') { if (advanceDialogue()) return; }
});
addEventListener('keyup', e => { keys[e.code] = false; });
stage.addEventListener('pointerdown', e => {
  initAudio();
  if (e.target.closest('.mi') || e.target.closest('.choice') || e.target === pauseBtn) return;
  advanceDialogue();
});
const left = () => keys.ArrowLeft || keys.KeyA;
const right = () => keys.ArrowRight || keys.KeyD;
const jumpKey = () => keys.Space;

/* ---------------- loop ---------------- */
let last = performance.now(), paused = false, tickFn = null;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!paused && tickFn) tickFn(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
function shake() {
  world.classList.remove('shake'); void world.offsetWidth; world.classList.add('shake');
}
async function fadeOut(ms = 600) { dim.style.transition = `opacity ${ms}ms linear`; dim.style.opacity = '1'; await wait(ms); }
async function fadeIn(ms = 700) { dim.style.transition = `opacity ${ms}ms linear`; dim.style.opacity = '0'; await wait(ms); }

async function chapter(text) {
  chapterEl.querySelector('span').textContent = text;
  chapterEl.classList.remove('hide');
  chapterEl.querySelector('span').style.animation = 'none';
  void chapterEl.offsetWidth;
  chapterEl.querySelector('span').style.animation = 'ttIn 1s ease-out both';
  await wait(1900);
  chapterEl.classList.add('hide');
}

function clearWorld() {
  [lyFar, lyMid, lyScene, lyProps, lyActors, lyNear, lyFx].forEach(l => { l.replaceChildren(); l.style.filter = ''; });
  heartEl = null; ffHost = null;
  clearHints();
  gauge.classList.add('hide');
  world.classList.remove('warp');
  world.style.transform = '';
  tickFn = null;
  onKeyExtra = null;
}

/* darken & desaturate the painted layers so the night reads as night;
   far layer loses the most (aerial perspective) */
function night() {
  const a = CFG.atmos.ambient;
  lyFar.style.filter = `brightness(${(0.30 * a + 0.06).toFixed(3)}) saturate(.35) hue-rotate(-22deg)`;
  lyMid.style.filter = `brightness(${(0.46 * a + 0.08).toFixed(3)}) saturate(.5) hue-rotate(-16deg)`;
  lyScene.style.filter = `brightness(${(0.62 * a + 0.10).toFixed(3)}) saturate(.62) hue-rotate(-10deg)`;
  lyProps.style.filter = `brightness(${(0.66 * a + 0.10).toFixed(3)}) saturate(.6)`;
  lyNear.style.filter = `brightness(${(0.22 * a + 0.03).toFixed(3)}) saturate(.3)`;
  lyActors.style.filter = `brightness(${(0.92 * a + 0.26).toFixed(3)}) saturate(.75) drop-shadow(0 0 14px rgba(150,190,220,.22))`;
}

function strip(host, url, h) {
  const el = document.createElement('div');
  el.className = 'bgstrip';
  el.style.backgroundImage = `url(${url})`;
  el.style.backgroundSize = `auto ${h}`;
  host.appendChild(el);
  return el;
}
function scenePic(url) {
  const el = document.createElement('div');
  el.className = 'scenepic';
  el.style.backgroundImage = `url(${url})`;
  lyScene.appendChild(el);
  return el;
}
function fxNode(cls, x, y, life = 900, style = {}) {
  const el = document.createElement('div');
  el.className = cls;
  el.style.left = x + 'px'; el.style.top = y + 'px';
  Object.assign(el.style, style);
  lyFx.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
  setTimeout(() => el.remove(), life + 400);
  return el;
}
function splash(x, y, n = 12) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (0.15 + Math.random() * 0.7);
    const d = 40 + Math.random() * 90;
    fxNode('splash', x, y, 600, {
      '--dx': Math.cos(a) * d + 'px',
      '--dy': Math.sin(a) * d + 'px',
    });
  }
}
function ripple(x, y, size = 90) {
  fxNode('ripple', x - size / 2, y - size / 2, 900, { width: size + 'px', height: size + 'px' });
}

/* =====================================================
   ACT 1 — dark forest entrance + vines
   ===================================================== */
const state = { path: null, hesitated: false, metGirl: false, fallHits: 0, drowned: 0 };

async function actForest() {
  clearWorld();
  await chapter('一 · 入口');

  const far = strip(lyFar, A.far, '100%');
  const mid = strip(lyMid, A.mid, '100%');
  const near = strip(lyNear, A.near, '28%');
  near.style.backgroundPosition = '0 bottom';
  night();
  ffHost = document.createElement('div');
  ffHost.style.cssText = 'position:absolute;inset:0';
  lyFx.appendChild(ffHost);
  syncFireflies();

  const beam = document.createElement('div');
  beam.className = 'beam';
  beam.style.left = '1660px'; beam.style.top = '40px';
  lyMid.appendChild(beam);

  const ling = makeActor('ling', 220);
  ling.x = 180; ling.el.style.bottom = '96px';
  lyActors.appendChild(ling.el);
  ling.place();

  const grass = document.createElement('div');
  grass.className = 'prop';
  grass.style.cssText = 'width:210px;height:200px;bottom:52px;left:1660px;opacity:0;transition:opacity 1s linear';
  grass.style.backgroundImage = `url(${A.grass})`;
  lyProps.appendChild(grass);

  let scroll = 0;
  const GOAL = 1620;
  let phase = 'walk';
  let hintEl = hint('← →  走', 640, 560);

  await fadeIn(900);
  await lines([
    ['小凌', '……我怎么会在这里。'],
    ['', '前面只有一束忽明忽暗的光。除此之外，什么都没有。'],
  ]);

  let struggle = 0, tight = 0;
  let vineHint = null;

  await new Promise(done => {
    tickFn = dt => {
      if (phase === 'walk') {
        const dir = (right() ? 1 : 0) - (left() ? 1 : 0);
        ling.moving = dir !== 0;
        if (dir) { ling.facing = dir; if (hintEl) { killHint(hintEl); hintEl = null; } }
        scroll = Math.max(0, Math.min(GOAL, scroll + dir * CFG.move.walkSpeed * dt));
        far.style.transform = `translate3d(${-scroll * 0.14}px,0,0)`;
        mid.style.transform = `translate3d(${-scroll * 0.45}px,0,0)`;
        near.style.transform = `translate3d(${-scroll * 0.95}px,0,0)`;
        beam.style.left = (1660 - scroll * 0.45) + 'px';
        grass.style.left = (1660 - scroll * 0.95) + 'px';
        ling.tick(dt);
        if (scroll > GOAL - 260) grass.style.opacity = '1';
        if (scroll >= GOAL - 2) {
          phase = 'caught';
          ling.moving = false; ling.tick(0);
          beam.style.transition = 'opacity 1.1s linear';
          beam.style.animation = 'none';
          beam.style.opacity = '0';
          grass.style.transition = 'transform .5s cubic-bezier(.2,1.7,.4,1)';
          grass.style.transform = 'scale(1.35) translateY(6px)';
          grass.style.left = (ling.x - 70) + 'px';
          shake();
          done();
        }
      } else if (phase === 'struggle') {
        tight = Math.min(1, tight + CFG.vines.tightenRate * dt);
        struggle = Math.max(0, struggle - 0.035 * dt);
        gaugeFill.style.width = (struggle * 100) + '%';
        gauge.style.opacity = '1';
        grass.style.transform = `scale(${1.35 + tight * 0.5}) translateY(${6 + tight * 10}px)`;
        ling.el.style.transform = `translate(${ling.x - (ling.meta.fw * ling.sc) / 2 + Math.sin(performance.now() / 60) * tight * 4}px, 0px)`;
        if (struggle >= 0.999) { phase = 'free'; const f = done2; done2 = null; f && f(); }
      }
    };
  });

  await lines([
    ['', '光灭了。死寂。'],
    ['小凌', '什么东西……缠住我的腿了！'],
  ]);

  vineHint = hint('左右 交替 挣扎', 640, 500, false);
  gauge.classList.remove('hide');
  phase = 'struggle';
  let lastDir = 0;
  onKeyExtra = code => {
    if (phase !== 'struggle') return;
    const d = (code === 'ArrowLeft' || code === 'KeyA') ? -1 : (code === 'ArrowRight' || code === 'KeyD') ? 1 : 0;
    if (!d) return;
    const gain = CFG.vines.struggleGain * (d !== lastDir ? 1 : 0.5);
    lastDir = d;
    struggle = Math.min(1, struggle + gain);
    // 每次挣扎都要被看见:人物一顿、藤蔓一抖、碎光飞出
    splash(ling.x, 150, 5);
    gauge.classList.remove('kick'); void gauge.offsetWidth; gauge.classList.add('kick');
    grass.classList.remove('yank'); void grass.offsetWidth; grass.classList.add('yank');
    // 满格立刻放人,不等下一帧(下一帧的衰减会让判定永远差一丝)
    if (struggle >= 0.999) {
      phase = 'free'; gaugeFill.style.width = '100%';
      const f = done2; done2 = null; f && f();
    }
  };
  let done2;
  await new Promise(r => { done2 = r; });
  onKeyExtra = null;
  gauge.classList.add('hide');
  killHint(vineHint);
  grass.style.transition = 'transform .4s ease-out, opacity .8s linear';
  grass.style.transform = 'scale(.9) translateY(30px)';
  grass.style.opacity = '0';
  shake();

  // amai appears
  attachHeart();
  const mai = makeActor('mai', 246);
  mai.x = ling.x + 300; mai.el.style.bottom = '96px'; mai.facing = -1;
  lyActors.appendChild(mai.el);
  mai.place();
  moveHeart(mai.x, H - 96 - 150);
  tickFn = dt => { ling.tick(dt); mai.tick(dt); moveHeart(mai.x, H - 96 - 150); };

  await lines([
    ['', '黑暗里亮起一点暖光。是一颗心脏，在别人的胸口里跳。'],
    ['阿麦', '你终于挣开了。我等了很久。'],
    ['小凌', '你是谁？这是哪儿？'],
    ['阿麦', '名字不重要。你要跟我走吗？——今晚，你什么都可以做。'],
  ]);
  await fadeOut(700);
  await actCrossroad();
}

/* =====================================================
   ACT 2 — crossroad
   ===================================================== */
async function actCrossroad() {
  clearWorld();
  await chapter('二 · 岔路');
  scenePic(A.cross); night();
  ffHost = document.createElement('div'); ffHost.style.cssText = 'position:absolute;inset:0';
  lyFx.appendChild(ffHost); syncFireflies();

  attachHeart();
  const ling = makeActor('ling', 210); ling.x = 560; ling.el.style.bottom = '70px';
  const mai = makeActor('mai', 236); mai.x = 730; mai.el.style.bottom = '70px'; mai.facing = -1;
  lyActors.append(ling.el, mai.el); ling.place(); mai.place();
  moveHeart(mai.x, H - 70 - 145);
  tickFn = dt => { ling.tick(dt); mai.tick(dt); };
  await fadeIn(700);

  const pick = await ask('', '左边的小路铺满花瓣，安静得像早就等着人走。右边黑漆漆的，传来水声。', [
    { label: '走左边', value: 'left' },
    { label: '走右边', value: 'right' },
  ]);
  state.path = pick;

  if (pick === 'left') {
    state.hesitated = true;
    await fadeOut(600);
    clearWorld();
    scenePic(A.cross);
    lyScene.style.filter = 'brightness(.5) saturate(.75) hue-rotate(6deg)';
    await fadeIn(600);
    await lines([
      ['', '花瓣很软，路很安全。走了一会儿，花瓣变少，路也变窄。'],
      ['', '最后，路自己合上了——像一句被咽回去的话。'],
      ['阿麦', '看到了吗。安全的那条路，根本没有尽头，也没有别的东西。'],
    ]);
    await fadeOut(600);
    clearWorld();
    scenePic(A.cross); night();
    attachHeart();
    await fadeIn(600);
    await lines([['阿麦', '还剩一条。跟我来。']]);
  } else {
    await lines([
      ['阿麦', '你听见水声了。那就对了。'],
    ]);
  }
  await fadeOut(700);
  await actWaterfall();
}

/* =====================================================
   ACT 3 — waterfall descent
   ===================================================== */
async function actWaterfall() {
  clearWorld();
  await chapter('三 · 瀑布');
  const wall = document.createElement('div');
  wall.style.cssText = `position:absolute;left:0;top:0;width:100%;height:300%;background:url(${A.fallbg}) top center/100% auto repeat-y`;
  lyScene.appendChild(wall);
  night();

  attachHeart();
  const ling = makeActor('ling', 200);
  ling.el.style.bottom = 'auto';
  lyActors.appendChild(ling.el);
  let px = W / 2, py = 120;
  const mai = makeActor('mai', 210);
  mai.el.style.bottom = 'auto';
  lyActors.appendChild(mai.el);

  await fadeIn(700);
  mai.el.style.top = '380px'; mai.el.style.left = (W / 2 - 260) + 'px';
  ling.el.style.top = '400px'; ling.el.style.left = (W / 2 - 60) + 'px';
  await lines([
    ['', '瀑布高得看不见底。站在顶上，风把人往前推。'],
    ['阿麦', '我先下去。'],
    ['', '那颗光一头扎进水里，越来越小，然后不见了。'],
    ['小凌', '……凭什么她可以。'],
  ]);
  mai.el.remove();

  const rocks = [];
  let depth = 0, hits = 0, running = true;
  const TOTAL = 3200;
  let spawnAt = 260;
  const hintEl = hint('← → 躲开石头', 640, 620, false);
  setTimeout(() => killHint(hintEl), 4200);
  ling.el.style.left = '0px';
  ling.el.style.top = '0px';

  await new Promise(done => {
    tickFn = dt => {
      if (!running) return;
      depth += CFG.fall.fallSpeed * dt;
      wall.style.transform = `translate3d(0,${-(depth % (H * 2))}px,0)`;
      const dir = (right() ? 1 : 0) - (left() ? 1 : 0);
      px = Math.max(120, Math.min(W - 120, px + dir * CFG.fall.driftSpeed * dt));
      py = 210;
      ling.el.style.transform = `translate(${px - 60}px, ${py}px) rotate(${dir * 8}deg)`;

      while (depth > spawnAt) {
        spawnAt += (300 + Math.random() * 220) / Math.max(0.3, CFG.fall.rockDensity);
        const r = document.createElement('div');
        r.className = 'rock';
        const size = 110 + Math.random() * 110;
        r.style.cssText = `width:${size}px;height:${size}px;background-image:url(${A.frock})`;
        const rx = 130 + Math.random() * (W - 260);
        r.style.left = (rx - size / 2) + 'px';
        lyProps.appendChild(r);
        rocks.push({ el: r, x: rx, size, d: spawnAt + H });
      }
      for (let i = rocks.length - 1; i >= 0; i--) {
        const r = rocks[i];
        const sy = r.d - depth;
        r.el.style.top = sy + 'px';
        if (sy < -260) { r.el.remove(); rocks.splice(i, 1); continue; }
        if (!r.hit && Math.abs(sy - py - 60) < r.size * 0.45 && Math.abs(r.x - px) < r.size * 0.4 + 34) {
          r.hit = true;
          hits++; state.fallHits++;
          shake();
          splash(px, py + 60, 16);
          px += (px < r.x ? -1 : 1) * 70;
          if (hits >= CFG.fall.maxHits) { running = false; done('fail'); return; }
        }
      }
      if (depth >= TOTAL) { running = false; done('ok'); }
    };
  }).then(async res => {
    tickFn = null;
    if (res === 'fail') {
      await lines([['', '水把她推回了岸边。石头不肯让路。']]);
      await fadeOut(400);
      state.fallHits = 0;
      await actWaterfall();
      return { retry: true };
    }
    return { retry: false };
  }).then(async r => {
    if (r && r.retry) return;
    splash(px, 320, 26); ripple(px, 380, 200);
    await lines([
      ['', '落水的一瞬，所有声音消失了。'],
      ['小凌', '……我居然，跳了。'],
    ]);
    await fadeOut(700);
    await actLake();
  });
}

/* =====================================================
   ACT 4 — lake stone hopping
   ===================================================== */
async function actLake() {
  clearWorld();
  await chapter('四 · 神秘湖');
  scenePic(A.lake); night();
  ffHost = document.createElement('div'); ffHost.style.cssText = 'position:absolute;inset:0';
  lyFx.appendChild(ffHost); syncFireflies();

  const STONES = [
    { x: 150, y: 120, w: 230 },
    { x: 430, y: 132, w: 210 },
    { x: 700, y: 116, w: 200 },
    { x: 980, y: 140, w: 220 },
    { x: 1270, y: 124, w: 200 },
    { x: 1560, y: 148, w: 230 },
    { x: 1840, y: 120, w: 210 },
    { x: 2130, y: 136, w: 220 },
    { x: 2420, y: 128, w: 240 },
  ];
  const stoneEls = STONES.map(s => {
    const el = document.createElement('div');
    el.className = 'prop';
    el.style.cssText = `width:${s.w}px;height:${s.w * 0.6}px;bottom:${s.y - s.w * 0.42}px;background-image:url(${A.stone})`;
    lyProps.appendChild(el);
    return el;
  });

  attachHeart();
  const ling = makeActor('ling', 190);
  ling.el.style.bottom = '0px';
  lyActors.appendChild(ling.el);
  const mai = makeActor('mai', 200);
  mai.el.style.bottom = '0px';
  lyActors.appendChild(mai.el);
  const girl = document.createElement('div');
  girl.className = 'prop';
  girl.style.cssText = `width:150px;height:210px;background-image:url(${A.girl});bottom:0px;opacity:0;transition:opacity 1.2s linear`;
  lyActors.appendChild(girl);

  let idx = 0, scroll = 0;
  let charge = 0, charging = false, air = null;
  let girlShown = false;
  const GIRL_AT = 5;

  function stoneTop(i) { return STONES[i].y + 22; }
  function render() {
    scroll = Math.max(0, STONES[idx].x - 420);
    stoneEls.forEach((el, i) => { el.style.left = (STONES[i].x - STONES[i].w / 2 - scroll) + 'px'; });
    girl.style.left = (STONES[GIRL_AT + 1].x - 75 - scroll) + 'px';
    girl.style.bottom = stoneTop(GIRL_AT + 1) + 'px';
    const mx = STONES[Math.max(0, idx - 1)].x - scroll;
    mai.x = mx; mai.y = stoneTop(Math.max(0, idx - 1)); mai.facing = 1; mai.place();
    moveHeart(mx, H - mai.y - 120);
  }
  render();
  ling.x = STONES[0].x - scroll; ling.y = stoneTop(0); ling.place();

  await fadeIn(800);
  await lines([
    ['', '湖大得像一个张开的嘴。水面上散着几块黑石头。'],
    ['', '对岸有一片尖尖的红色植物，在没有风的地方摇。'],
    ['阿麦', '跳过去。按住不放，攒够了再松手。'],
  ]);
  const hintEl = hint('按住 空格 蓄力，松手起跳', 640, 470, false);

  await new Promise(done => {
    tickFn = dt => {
      if (air) {
        air.t += dt;
        const k = Math.min(1, air.t / air.dur);
        const x = air.x0 + (air.x1 - air.x0) * k;
        const y = air.y0 + (air.y1 - air.y0) * k + Math.sin(Math.PI * k) * 130;
        ling.x = x; ling.y = y; ling.moving = false; ling.place();
        if (k >= 1) {
          if (air.ok) {
            idx = air.target;
            render();
            ling.x = STONES[idx].x - scroll; ling.y = stoneTop(idx); ling.place();
            splash(ling.x, H - ling.y, 8);
            ripple(ling.x, H - ling.y + 10, 70);
            air = null;
            if (idx >= STONES.length - 1) { tickFn = null; done('win'); return; }
            if (idx === GIRL_AT && !girlShown) { girlShown = true; girl.style.opacity = '1'; tickFn = null; done('girl'); return; }
          } else {
            air = null; tickFn = null; done('drown'); return;
          }
        }
        return;
      }
      if (jumpKey()) {
        if (!charging) { charging = true; charge = 0; gauge.classList.remove('hide'); killHint(hintEl); }
        charge = Math.min(CFG.move.chargeMax, charge + CFG.move.chargeRate * dt);
        gaugeFill.style.width = (charge / CFG.move.chargeMax * 100) + '%';
        ling.el.style.filter = `brightness(${1 + charge * 0.25})`;
      } else if (charging) {
        charging = false; gauge.classList.add('hide');
        ling.el.style.filter = '';
        const dist = charge * CFG.move.jumpMaxDist;
        const targetWorldX = STONES[idx].x + dist;
        let best = -1, bestD = 1e9;
        STONES.forEach((s, i) => {
          if (i <= idx) return;
          const d = Math.abs(s.x - targetWorldX);
          if (d < bestD) { bestD = d; best = i; }
        });
        const ok = best > idx && bestD < STONES[best].w * 0.42;
        const landWorld = ok ? STONES[best].x : targetWorldX;
        air = {
          t: 0, dur: 0.42 + charge * 0.3,
          x0: ling.x, y0: ling.y,
          x1: landWorld - scroll, y1: ok ? stoneTop(best) : -60,
          ok, target: best,
        };
        charge = 0;
      }
      ling.tick(dt);
      mai.tick(dt);
    };
  }).then(async res => {
    if (res === 'drown') {
      splash(ling.x, H - 40, 24); ripple(ling.x, H - 30, 240);
      await wait(300);
      await fadeOut(900);
      state.drowned++;
      await lines([['', '水没有声音地合上了。下沉的时候，她看见上面那点光越来越远。']]);
      await actLake();
      return 'redo';
    }
    if (res === 'girl') {
      state.metGirl = true;
      await lines([
        ['', '前面那块石头上站着一个人。短发，男孩一样的打扮，安静地看着她。'],
        ['神秘女孩', '你也是被那点光带过来的。'],
        ['小凌', '你……我好像见过你。'],
        ['神秘女孩', '我年轻的时候，也站在这块石头上。往前跳的人，谁都没告诉过我该跳多远。'],
        ['神秘女孩', '你可以慢一点。但别退回去。'],
      ]);
      girl.style.opacity = '0';
      // resume hopping
      return await resumeLake();
    }
    return 'win';
  }).then(async r => {
    if (r === 'win') {
      await lines([
        ['', '脚落在对岸。红色的植物贴着她的手背，像一小簇不烫人的火。'],
        ['小凌', '原来我一直可以过来。'],
      ]);
      await fadeOut(800);
      await actCollapse();
    }
  });

  async function resumeLake() {
    return await new Promise(done => {
      tickFn = dt => {
        if (air) {
          air.t += dt;
          const k = Math.min(1, air.t / air.dur);
          ling.x = air.x0 + (air.x1 - air.x0) * k;
          ling.y = air.y0 + (air.y1 - air.y0) * k + Math.sin(Math.PI * k) * 130;
          ling.place();
          if (k >= 1) {
            if (air.ok) {
              idx = air.target; render();
              ling.x = STONES[idx].x - scroll; ling.y = stoneTop(idx); ling.place();
              splash(ling.x, H - ling.y, 8);
              air = null;
              if (idx >= STONES.length - 1) { tickFn = null; done('win'); return; }
            } else { air = null; tickFn = null; done('drown'); return; }
          }
          return;
        }
        if (jumpKey()) {
          if (!charging) { charging = true; charge = 0; gauge.classList.remove('hide'); }
          charge = Math.min(CFG.move.chargeMax, charge + CFG.move.chargeRate * dt);
          gaugeFill.style.width = (charge / CFG.move.chargeMax * 100) + '%';
        } else if (charging) {
          charging = false; gauge.classList.add('hide');
          const dist = charge * CFG.move.jumpMaxDist;
          const tw = STONES[idx].x + dist;
          let best = -1, bestD = 1e9;
          STONES.forEach((s, i) => { if (i <= idx) return; const d = Math.abs(s.x - tw); if (d < bestD) { bestD = d; best = i; } });
          const ok = best > idx && bestD < STONES[best].w * 0.42;
          air = { t: 0, dur: 0.42 + charge * 0.3, x0: ling.x, y0: ling.y, x1: (ok ? STONES[best].x : tw) - scroll, y1: ok ? stoneTop(best) : -60, ok, target: best };
          charge = 0;
        }
        ling.tick(dt); mai.tick(dt);
      };
    }).then(async res => {
      if (res === 'drown') {
        splash(ling.x, H - 40, 24); ripple(ling.x, H - 30, 240);
        await fadeOut(900); state.drowned++;
        await lines([['', '水没有声音地合上了。']]);
        await actLake();
        return 'redo';
      }
      return 'win';
    });
  }
}

/* =====================================================
   ACT 5 — collapse
   ===================================================== */
async function actCollapse() {
  clearWorld();
  await chapter('五 · 关上');
  const far = strip(lyFar, A.far, '100%');
  const mid = strip(lyMid, A.mid, '100%');
  const near = strip(lyNear, A.near, '28%');
  night();
  attachHeart();
  const ling = makeActor('ling', 220);
  ling.x = 300; ling.el.style.bottom = '96px';
  lyActors.appendChild(ling.el); ling.place();

  const exit = document.createElement('div');
  exit.className = 'beam';
  exit.style.cssText = 'left:1500px;top:0;width:220px;height:700px;animation:none;opacity:.9';
  lyMid.appendChild(exit);

  await fadeIn(600);
  await lines([
    ['阿麦', '天要亮了。这里要关上了。'],
    ['小凌', '我还能再来吗？'],
    ['阿麦', '看你了。'],
  ]);
  const hintEl = hint('往光那边跑', 640, 520, false);
  world.classList.add('warp');

  let scroll = 0, t = 0;
  await new Promise(done => {
    tickFn = dt => {
      t += dt;
      const dir = (right() ? 1 : 0) - (left() ? 1 : 0);
      ling.moving = dir !== 0;
      if (dir) { ling.facing = dir; killHint(hintEl); }
      scroll = Math.max(0, scroll + dir * CFG.move.walkSpeed * 1.25 * dt);
      far.style.transform = `translate3d(${-scroll * 0.14}px,0,0)`;
      mid.style.transform = `translate3d(${-scroll * 0.45}px,0,0)`;
      near.style.transform = `translate3d(${-scroll * 0.95}px,0,0)`;
      exit.style.left = (1500 - scroll * 0.45) + 'px';
      moveHeart(ling.x + 90, H - 96 - 150);
      ling.tick(dt);
      if (t > 1.2 && Math.random() < dt * 1.6) shake();
      if (scroll > 1150 || t > 8) { tickFn = null; done(); }
    };
  });
  await fadeOut(1200);
  await showEnding();
}

/* =====================================================
   ending
   ===================================================== */
async function showEnding() {
  clearWorld();
  const box = $('#edLines');
  const txt = [];
  txt.push('天亮了。小凌醒在自己的床上，二十九岁，明天照常上班。');
  if (state.path === 'left') txt.push('她记得自己先选了那条铺满花瓣的路——安全的那条，走到最后什么也没有。');
  else txt.push('她记得自己没有选花瓣那条路。');
  if (state.drowned > 0) txt.push(`她沉进那片湖 ${state.drowned} 次，每一次都又爬上了石头。`);
  if (state.metGirl) txt.push('她也记得那个短发的女孩，站在湖中央说：你可以慢一点，但别退回去。');
  else txt.push('湖中央好像有个人想跟她说话，她跳得太快，错过了。');
  txt.push('胸口有一点热。像有人把一颗会发光的心脏，留在了那里。');

  box.replaceChildren();
  txt.forEach((s, i) => {
    const p = document.createElement('p');
    p.textContent = s;
    p.style.animationDelay = (300 + i * 520) + 'ms';
    box.appendChild(p);
  });
  endingEl.classList.remove('hide');
  await fadeIn(800);
}

/* =====================================================
   menus
   ===================================================== */
const HELP = [
  ['行走', '← → 或 A D'],
  ['推进对话', '空格 / 点击画面'],
  ['挣脱缠绕', '快速交替按 ← →'],
  ['跳上石头', '按住空格蓄力，松手起跳'],
  ['暂停', 'Esc'],
];
function buildHelp() {
  const host = $('#helpBody');
  host.replaceChildren();
  HELP.forEach(([k, v]) => {
    const r = document.createElement('div');
    r.className = 'pn-row';
    r.innerHTML = `<b>${k}</b><span>${v}</span>`;
    host.appendChild(r);
  });
}
buildHelp();

let started = false;
function togglePause() {
  if (!started) return;
  if (!endingEl.classList.contains('hide')) return;
  if (pauseEl.classList.contains('hide')) { paused = true; pauseEl.classList.remove('hide'); }
  else { paused = false; pauseEl.classList.add('hide'); }
}
pauseBtn.onclick = togglePause;

document.addEventListener('click', e => {
  const mi = e.target.closest('.mi');
  if (!mi) return;
  initAudio();
  const act = mi.dataset.act;
  if (act === 'start') {
    titleEl.classList.add('hide');
    started = true;
    dim.style.opacity = '1';
    actForest();
  } else if (act === 'help') {
    paused = true; pauseEl.classList.remove('hide');
  } else if (act === 'resume') {
    paused = false; pauseEl.classList.add('hide');
    if (!started) titleEl.classList.remove('hide');
  } else if (act === 'quit') {
    location.reload();
  } else if (act === 'again') {
    location.reload();
  }
});

applyConfig(window.__museGameConfig);

// dev: ?act=cross|fall|lake|collapse|ending 直接跳段(便于检查演出)
{
  const act = new URLSearchParams(location.search).get('act');
  const map = { cross: () => actCrossroad(), fall: () => actWaterfall(), lake: () => actLake(), collapse: () => actCollapse(), ending: () => showEnding() };
  if (act && map[act]) {
    titleEl.classList.add('hide');
    started = true;
    dim.style.opacity = '1';
    map[act]();
  }
}
