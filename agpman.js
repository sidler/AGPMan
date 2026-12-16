// AGPMan – Der Compliance-Held
// Einbinden: <script src="agpman.js"></script>, dann AGPMan.mount(containerElement).
// Der Container braucht eine feste Höhe; das Canvas füllt ihn aus. mount() liefert { destroy }.
(function () {
'use strict';

// Ostereier: ein Gruß für alle, die die Entwicklerwerkzeuge öffnen (einmal pro Seite)
let greeted = false;

function mount(container) {
  const cleanups = [];
  function on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    cleanups.push(() => target.removeEventListener(type, fn, opts));
  }


  // ---------------------------------------------------------------------------
  // Grundkonstanten
  // ---------------------------------------------------------------------------
  const VIEW_H0 = 360;     // logische Höhe der Spielwelt
  const MIN_W = 460;       // mindestens so viel Welt soll horizontal sichtbar sein
  const GROUND_Y = 300;    // Oberkante des Bodens
  const GRAV = 1900;
  const JUMP_V = 640;
  const RUN = 210;
  const ACC = 1900;
  const AIR_ACC = 1300;
  const FRICTION = 2100;
  const STEP = 1 / 120;

  // Hausfarben (aus dem AGP-Logo abgeleitet)
  const INDIGO = '#4f46e5';
  const INDIGO_D = '#312e81';
  const INDIGO_DD = '#1e1b4b';
  const INDIGO_L = '#a5b4fc';
  const INDIGO_LL = '#e0e7ff';
  const VIOLET = '#7c3aed';
  const GOLD = '#facc15';
  const GREEN = '#22c55e';
  const OUTLINE = 'rgba(30,27,75,0.45)';   // weicher Umriss der Spielfigur

  // AGP-Logo: Pfade 1:1 aus artemeon-logo.svg (Koordinaten im Original-Raum)
  const LOGO = [
    { d: 'm 42.591,79.094 -2.033,5.016 h 5.028 l 2.033,-5.016 z', fill: false },
    { d: 'm 45.8,71.127 -2.031,5.016 h 5.034 l 2.033,-5.016 z', fill: false },
    { d: 'm 37.833,71.127 -2.032,5.016 h 5.035 l 2.033,-5.016 z', fill: false },
    { d: 'm 49.024,63.159 -2.032,5.035 h 5.028 l 2.033,-5.035 z', fill: true },
    { d: 'm 41.059,63.159 -2.032,5.035 h 5.029 l 2.037,-5.035 z', fill: false },
    { d: 'm 33.095,63.159 -2.031,5.035 h 5.026 l 2.035,-5.035 z', fill: false },
  ].map(p => ({ path: new Path2D(p.d), fill: p.fill }));
  const LOGO_W = 24.47, LOGO_CX = 42.558, LOGO_CY = 73.634;

  const THEMES = [
    { name: 'Büro', ground: 'Teppich' },
    { name: 'Rechenzentrum', ground: 'Doppelboden' },
    { name: 'Prüfungsraum', ground: 'Parkett' },
    { name: 'Quellcode', ground: 'Code' },
  ];
  const BOSSES = [
    { kind: 'incident', name: 'Major Incident', sub: 'Alle Systeme brennen!' },
    { kind: 'zeroday', name: 'Zero-Day', sub: 'Unbekannt. Ungepatcht. Unberechenbar.' },
    { kind: 'pruefer', name: 'Der Prüfer', sub: 'Jahresabschlussprüfung – drei Phasen.' },
  ];
  const KILL_TEXT = { bug: 'Gefixt!', vuln: 'Gepatcht!', incident: 'Gelöst!', finding: 'Behoben!', checklist: 'Erledigt!' };

  const isPage = container === document.body;   // ganze Seite (index.html) statt eingebettet
  const cv = document.createElement('canvas');
  cv.tabIndex = 0;                                 // Tastatur nur, wenn das Spiel den Fokus hat
  cv.style.cssText = 'display:block;outline:none;touch-action:none;user-select:none;-webkit-user-select:none;' +
    '-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;';
  container.appendChild(cv);
  const ctx = cv.getContext('2d');

  let W = 0, H = 0, dpr = 1, scale = 1, viewW = 640, viewH = 360, worldOY = 0, uiK = 1;
  const btns = {};

  function resize() {
    if (isPage) {
      // Notch und abgerundete Ecken freilassen (wichtig im Vollbild / vom Home-Bildschirm)
      const cs = getComputedStyle(document.documentElement);
      const inset = k => parseFloat(cs.getPropertyValue(k)) || 0;
      const L = inset('--sal'), R = inset('--sar'), T = inset('--sat'), B = inset('--sab');
      W = (window.innerWidth || document.documentElement.clientWidth || 640) - L - R;
      H = (window.innerHeight || document.documentElement.clientHeight || 360) - T - B;
      cv.style.marginLeft = L + 'px';
      cv.style.marginTop = T + 'px';
    } else {
      const cs = getComputedStyle(container);
      const px = k => parseFloat(cs.getPropertyValue(k)) || 0;
      W = container.clientWidth - px('padding-left') - px('padding-right');
      H = container.clientHeight - px('padding-top') - px('padding-bottom');
    }
    W = Math.max(1, W); H = Math.max(1, H);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    scale = Math.min(H / VIEW_H0, W / MIN_W);
    viewW = W / scale;
    viewH = H / scale;
    worldOY = Math.max(0, (viewH - VIEW_H0) * 0.4);
    layoutButtons();
  }

  function layoutButtons() {
    uiK = viewH > 480 ? 1.45 : 1;              // Hochformat: größere Knöpfe
    const r = 32 * uiK;
    const by = viewH - 18 - r;
    btns.left  = { x: 22 + r,           y: by, r };
    btns.right = { x: 22 + r * 3.15,    y: by, r };
    btns.jump  = { x: viewW - 22 - r * 1.1, y: by, r: r * 1.1 };
    btns.shoot = { x: viewW - 22 - r * 3.6, y: by + 4 * uiK, r: r * 0.85 };
  }

  on(window, 'resize', resize);
  on(window, 'load', resize);
  const ro = new ResizeObserver(() => resize());
  ro.observe(container);
  cleanups.push(() => ro.disconnect());
  on(document, 'fullscreenchange', () => setTimeout(resize, 100));
  on(document, 'webkitfullscreenchange', () => setTimeout(resize, 100));
  on(window, 'orientationchange', () => setTimeout(resize, 200));
  resize();

  // ---------------------------------------------------------------------------
  // Hilfsfunktionen
  // ---------------------------------------------------------------------------
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hash(i) {
    const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h - 0.01 && a.y + a.h > b.y + 0.01;
  }

  function text(str, x, y, size, color, align = 'center', outline = INDIGO_DD) {
    ctx.font = `900 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    if (outline) {
      ctx.lineWidth = Math.max(3, size / 6);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = outline;
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  // Signierte Werte: "wert.signatur" (cyrb53 über Schlüssel+Wert+Salz). Manipulierte oder
  // unsignierte Einträge lesen sich als null. ponytail: Salz steckt im Quelltext, das hält
  // Dev-Tools-Tüftler ab, aber keinen Entschlossenen; echter Schutz geht nur serverseitig.
  function sign(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return ((h2 >>> 0).toString(36) + (h1 >>> 0).toString(36));
  }
  const SALT = 'agp\u00b7compliance\u00b7v1';

  function store(key, val) {
    try {
      if (val === undefined) {
        const raw = window.localStorage.getItem(key);
        const i = raw === null ? -1 : raw.lastIndexOf('.');
        if (i < 0) return null;
        const v = raw.slice(0, i);
        return raw.slice(i + 1) === sign(key + '|' + v + '|' + SALT) ? v : null;
      }
      window.localStorage.setItem(key, val + '.' + sign(key + '|' + val + '|' + SALT));
    } catch (e) { /* privater Modus o.ä. */ }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Sound (kleiner Synthesizer, kein Download nötig)
  // ---------------------------------------------------------------------------
  let ac = null;
  let muted = store('agpman_muted') === '1';
  function audioInit() {
    if (!ac) {
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; }
    }
    if (ac && ac.state === 'suspended') ac.resume();
  }
  function tone(f0, f1, dur, type = 'square', vol = 0.06, delay = 0, out = null) {
    if (!ac || muted) return;
    try {
    const t = ac.currentTime + delay;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(out || ac.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
    } catch (e) { /* Ton ist optional */ }
  }
  const sfx = {
    jump:  () => tone(320, 680, 0.14, 'square', 0.04),
    stomp: () => { tone(520, 110, 0.16, 'triangle', 0.12); tone(1400, 700, 0.08, 'sine', 0.04, 0.02); },
    shoot: () => { tone(700, 1400, 0.06, 'square', 0.025); tone(1400, 1800, 0.05, 'sine', 0.02, 0.05); },
    zap:   () => tone(300, 90, 0.12, 'triangle', 0.08),
    tick:  () => { tone(1500, 2600, 0.12, 'sine', 0.06); tone(2200, 3200, 0.1, 'sine', 0.03, 0.06); },
    point: () => { tone(1250, 1500, 0.07, 'square', 0.03); tone(1700, 2100, 0.08, 'square', 0.03, 0.06); },
    power: () => [660, 880, 1100].forEach((f, i) => tone(f, f * 1.05, 0.1, 'triangle', 0.07, i * 0.07)),
    hurt:  () => tone(240, 70, 0.4, 'sawtooth', 0.07),
    empty: () => tone(160, 120, 0.1, 'square', 0.04),
    throw: () => tone(500, 300, 0.1, 'triangle', 0.035),
    boom:  () => { tone(140, 40, 0.45, 'sawtooth', 0.09); tone(90, 30, 0.5, 'triangle', 0.1, 0.03); },
    warp:  () => tone(200, 1600, 0.3, 'sine', 0.05),
    hit:   () => tone(420, 160, 0.1, 'square', 0.05),
    alarm: () => [880, 660, 880, 660].forEach((f, i) => tone(f, f, 0.14, 'square', 0.04, i * 0.16)),
    bossDown: () => [262, 330, 392, 523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.18, 'square', 0.05, i * 0.09)),
    clear: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.2, 'square', 0.045, i * 0.11)),
    over:  () => [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.97, 0.3, 'triangle', 0.08, i * 0.22)),
  };

  // Hintergrundmusik: kleiner 16tel-Sequencer, je Theme eigene Tonart, Akkorde und Tempo; Boss schneller und düsterer.
  // Die Melodie entsteht aus den Akkordtönen (hash) und wiederholt sich alle zwei Takte, damit sie im Ohr bleibt.
  // ponytail: generierte Melodie statt komponierter Stücke; echte Noten pro Theme, falls das nicht reicht.
  const SONGS = [
    { bpm: 118, key: 48, arp16: false, chords: [[0, 0], [7, 0], [9, 1], [5, 0]] },   // Büro: C-Dur, I–V–vi–IV
    { bpm: 126, key: 45, arp16: true,  chords: [[0, 1], [8, 0], [3, 0], [10, 0]] },  // Rechenzentrum: a-Moll
    { bpm: 100, key: 50, arp16: false, chords: [[0, 1], [5, 1], [7, 0], [0, 1]] },   // Archiv: d-Moll, schleichend
    { bpm: 134, key: 40, arp16: true,  chords: [[0, 1], [0, 1], [8, 0], [10, 0]] },  // Quellcode: e-Moll
    { bpm: 148, key: 45, arp16: true,  chords: [[0, 1], [1, 0], [0, 1], [10, 0]] },  // Boss
    { bpm: 56,  key: 50, calm: true,   chords: [[0, 0], [7, 0], [9, 1], [5, 0]] },   // Titel: D-Dur, lange Flächen, ohne Schlagzeug
  ];
  let musicOut = null, noiseBuf = null, song = -1, mStep = 0, mNext = 0;
  function note(n, dur, type, vol, t) {
    const f = 440 * 2 ** ((n - 69) / 12);
    tone(f, f, dur, type, vol, t - ac.currentTime, musicOut);
  }
  // Weicher Ton mit langsamem Ein- und Ausblenden (für die Titelmusik), leicht verstimmt doppelt für Schwebung
  function pad(n, dur, vol, t) {
    const f = 440 * 2 ** ((n - 69) / 12), g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.35);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    g.connect(musicOut);
    for (const d of [-4, 4]) {
      const o = ac.createOscillator();
      o.type = 'sine'; o.frequency.value = f; o.detune.value = d;
      o.connect(g); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  function hat(t, vol) {
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.05), ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 7000;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    src.connect(f); f.connect(g); g.connect(musicOut); src.start(t);
  }
  function music() {
    const want = !ac || muted ? -1 : state === 'title' ? 5 : state === 'play' && lv ? (lv.boss ? 4 : lv.theme) : -1;
    if (want !== song) {   // Stückwechsel: noch klingende Noten des alten Stücks (z. B. lange Titelflächen) sofort abschneiden
      song = want; mStep = 0;
      if (musicOut) { musicOut.disconnect(); musicOut = null; }
      if (ac) mNext = ac.currentTime + 0.05;
    }
    if (song < 0) return;
    if (!musicOut) { musicOut = ac.createGain(); musicOut.gain.value = 2; musicOut.connect(ac.destination); }
    const S = SONGS[song], sp = 60 / S.bpm / 4;
    if (mNext < ac.currentTime) mNext = ac.currentTime + 0.02;   // nach Hängern (Tab im Hintergrund) nicht nachholen
    while (mNext < ac.currentTime + 0.12) {
      const bar = Math.floor(mStep / 16), st = mStep % 16;
      const [r, minor] = S.chords[bar % 4];
      const root = S.key + r, tones = [0, minor ? 3 : 4, 7];
      if (S.calm) {   // Titel: ein langer Flächenakkord pro Takt, darüber ab und zu ein gehaltener Ton
        if (st === 0) {
          pad(root - 12, sp * 20, 0.045, mNext);
          for (const iv of [0, tones[1], 7, 14]) pad(root + iv, sp * 20, 0.011, mNext);
        }
        const seed = 500 + (bar % 4) * 2 + st / 8;
        if (st % 8 === 0 && hash(seed) > 0.35) pad(root + 12 + [tones[1], 7, 14, 12][Math.floor(hash(seed + 50) * 4)], sp * 16, 0.02, mNext + sp * 2);
        mStep++; mNext += sp; continue;
      }
      if (st % 4 === 0) tone(150, 45, 0.12, 'sine', 0.12, mNext - ac.currentTime, musicOut);   // Kick
      if (st % 4 === 2) hat(mNext, 0.035);
      if (st % 2 === 0) note(root - 12 + (st % 4 === 2 ? 12 : 0), sp * 1.8, 'triangle', 0.1, mNext);   // Bass
      if (S.arp16 || st % 2 === 0) note(root + 12 + tones[(st >> (S.arp16 ? 0 : 1)) % 3], sp * 0.9, 'square', 0.012, mNext);
      if (st % 2 === 0) {   // Melodie
        const seed = song * 100 + (bar % 2) * 8 + st / 2;
        if (hash(seed) > 0.4) {
          const n = root + 24 + tones[Math.floor(hash(seed + 50) * 3)] + (hash(seed + 60) > 0.75 ? 12 : 0);
          note(n, sp * (hash(seed + 70) > 0.6 ? 3.5 : 1.7), 'square', 0.022, mNext);
        }
      }
      mStep++; mNext += sp;
    }
  }

  // ---------------------------------------------------------------------------
  // Gegner
  // ---------------------------------------------------------------------------
  function makeEnemy(kind, x, n) {
    const e = { kind, x, y: 0, vx: 0, vy: 0, dir: -1, alive: true, deadT: 0, t: Math.random() * 6,
                hitT: 0, onGround: false, hp: 1 };
    if (kind === 'bug') { e.w = 28; e.h = 20; e.sp = 38 + Math.min(52, n * 7); }
    else if (kind === 'vuln') { e.w = 28; e.h = 26; e.range = 50 + Math.min(40, n * 5);
                                e.sp = 0.9 + Math.random() * 0.5 + Math.min(0.6, n * 0.05); }
    else if (kind === 'incident') { e.w = 24; e.h = 26; e.sp = 70 + Math.min(60, n * 6); e.hopT = 0.6 + Math.random(); }
    else if (kind === 'finding') { e.w = 26; e.h = 38; e.hp = 2; e.sp = 26 + Math.min(20, n * 2);
                                   e.throwT = 1.2 + Math.random() * 1.5; e.pauseT = 0; }
    else if (kind === 'checklist') { e.w = 30; e.h = 36; e.hp = 3; }
    e.maxHp = e.hp;
    e.y = GROUND_Y - e.h;
    return e;
  }
  function makeFlyer(x, y, n) {
    const e = makeEnemy('vuln', x, n);
    e.x0 = x; e.y0 = y; e.y = y;
    return e;
  }

  // ---------------------------------------------------------------------------
  // Level-Generator
  // ---------------------------------------------------------------------------
  const isBossLevel = n => n % 5 === 0;
  const themeOf = n => Math.floor((n - 1) / 5) % THEMES.length;

  function buildLevel(n) {
    return isBossLevel(n) ? buildBossLevel(n) : buildRunLevel(n);
  }

  function buildRunLevel(n) {
    const rnd = mulberry32(n * 7919 + 13);
    const diff = Math.min(1, (n - 1) / 7);
    const lv = { n, theme: themeOf(n), solids: [], enemies: [], items: [], len: 0, goalX: 0, goalOpen: true, boss: null };
    const ground = (x0, x1) => lv.solids.push({ type: 'ground', x: x0, y: GROUND_Y, w: x1 - x0, h: 420, seed: rnd() * 100 });
    const block = (x, w, h) => lv.solids.push({ type: 'block', x, y: GROUND_Y - h, w, h, seed: rnd() * 100 });
    const plat = (x, y, w) => lv.solids.push({ type: 'plat', x, y, w, h: 16, seed: rnd() * 100 });
    const item = (type, x, y) => lv.items.push({ type, x, y, t: rnd() * 6, taken: false });
    const arc = (x0, x1, yb, count, height) => {
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0.5 : i / (count - 1);
        item('point', x0 + (x1 - x0) * t, yb - Math.sin(t * Math.PI) * height);
      }
    };
    // Welche Gegner gibt es ab welchem Level?
    const pickGroundEnemy = () => {
      const pool = ['bug', 'bug', 'checklist'];
      if (n >= 3) pool.push('incident', 'incident');
      if (n >= 4) pool.push('finding', 'finding');
      if (n >= 7) pool.push('finding', 'incident');
      return pool[Math.floor(rnd() * pool.length)];
    };

    ground(0, 560);
    for (let i = 0; i < 4; i++) item('point', 250 + i * 40, GROUND_Y - 30);
    let x = 560;
    const chunks = Math.min(30, 8 + n * 2);

    for (let c = 0; c < chunks; c++) {
      const r = rnd();
      if (r < 0.5) {
        const gap = 56 + rnd() * (25 + 45 * diff);
        arc(x - 10, x + gap + 10, GROUND_Y - 40, 3, 55);
        // Osterei: in Level 12 (und alle 20 Level wieder) führt die erste Grube ins Schattenarchiv;
        // zwei Münzen in der Grube deuten es an
        if (n % 20 === 12 && !lv.secret) {
          lv.secret = { x0: x, x1: x + gap };
          item('point', x + gap / 2, GROUND_Y + 28);
          item('point', x + gap / 2, GROUND_Y + 58);
        }
        x += gap;
      } else if (r < 0.8) {
        const g1 = 55 + rnd() * (20 + 30 * diff);
        const pw = 64 + rnd() * 30;
        const g2 = 55 + rnd() * (20 + 30 * diff);
        const py = GROUND_Y - (35 + rnd() * 45);
        plat(x + g1, py, pw);
        item(rnd() < 0.25 ? 'coffee' : 'point', x + g1 + pw / 2, py - 26);
        if (n >= 2 && rnd() < 0.3 + 0.35 * diff) lv.enemies.push(makeFlyer(x + g1 + pw / 2 - 14, py - 100, n));
        x += g1 + pw + g2;
      }
      const len = 240 + rnd() * 300;
      const x0 = x;
      ground(x0, x0 + len);
      let tx = x0 + 60 + rnd() * 50;
      while (tx < x0 + len - 100) {
        const pick = rnd();
        if (pick < 0.4) {
          const w = 40 + rnd() * 20;
          const h = 28 + rnd() * (30 + 34 * diff);
          block(tx, w, h);
          if (rnd() < 0.5) item('point', tx + w / 2, GROUND_Y - h - 24);
          tx += w + 80 + rnd() * 90;
        } else if (pick < 0.7 + 0.2 * diff) {
          lv.enemies.push(makeEnemy(pickGroundEnemy(), tx + 20, n));
          tx += 110 + rnd() * 60;
        } else {
          const q = rnd();
          item(q < 0.1 ? 'backup' : q < 0.35 ? 'coffee' : 'point', tx + 20, GROUND_Y - 30);
          tx += 70;
        }
      }
      x += len;
    }
    ground(x, x + 540);
    for (let i = 0; i < 5; i++) item('point', x + 80 + i * 36, GROUND_Y - 30 - (i % 2) * 20);
    lv.goalX = x + 360;
    lv.len = x + 540;
    return lv;
  }

  function buildBossLevel(n) {
    const round = n / 5 - 1;
    const def = BOSSES[round % BOSSES.length];
    const loop = Math.floor(round / BOSSES.length);
    const len = 860;
    const lv = { n, theme: themeOf(n), solids: [], enemies: [], items: [], len, goalX: len - 110, goalOpen: false,
                 boss: null, introT: 2.6, coffeeT: 8 };
    lv.solids.push({ type: 'ground', x: 0, y: GROUND_Y, w: len, h: 420, seed: 3 });
    // Plattformen hoch genug, dass auch der Prüfer darunter durchpasst
    lv.solids.push({ type: 'plat', x: 190, y: GROUND_Y - 94, w: 96, h: 16, seed: 1 });
    lv.solids.push({ type: 'plat', x: 560, y: GROUND_Y - 94, w: 96, h: 16, seed: 2 });
    if (def.kind !== 'incident') lv.solids.push({ type: 'plat', x: 370, y: GROUND_Y - 170, w: 100, h: 16, seed: 4 });
    for (let i = 0; i < 3; i++) lv.items.push({ type: 'point', x: 120 + i * 30, y: GROUND_Y - 30, t: i, taken: false });
    lv.items.push({ type: 'coffee', x: 238, y: GROUND_Y - 120, t: 0, taken: false });

    const hpMul = 1 + loop * 0.4;
    const b = { kind: def.kind, name: def.name, sub: def.sub, spd: 1 + loop * 0.25, t: 0, inv: 0, hitT: 0,
                vx: 0, vy: 0, dir: -1, onGround: false, dead: false, deadT: 0, phase: 1 };
    if (def.kind === 'incident') {
      Object.assign(b, { w: 64, h: 60, hp: Math.round(16 * hpMul), jumpT: 2.2 });
      b.x = len - 220; b.y = GROUND_Y - b.h;
    } else if (def.kind === 'zeroday') {
      Object.assign(b, { w: 50, h: 50, hp: Math.round(14 * hpMul), mode: 'hover', modeT: 0, fired: 0 });
      // Schwebepunkte: frei von Plattformen, von Boden oder Plattform aus erreichbar
      b.anchors = [
        { x: 600, y: GROUND_Y - 170 }, { x: 395, y: GROUND_Y - 260 }, { x: 215, y: GROUND_Y - 170 },
        { x: 720, y: GROUND_Y - 60 }, { x: 330, y: GROUND_Y - 60 }, { x: 485, y: GROUND_Y - 120 },
      ];
      b.ax = 600; b.ay = GROUND_Y - 170; b.x = b.ax; b.y = b.ay;
    } else {
      Object.assign(b, { w: 46, h: 78, hp: Math.round(20 * hpMul), throwT: 1.8, rainT: 0, rainOn: 0, dropT: 0 });
      b.x = len - 200; b.y = GROUND_Y - b.h;
    }
    b.maxHp = b.hp;
    lv.boss = b;
    return lv;
  }

  // ---------------------------------------------------------------------------
  // Spielzustand
  // ---------------------------------------------------------------------------
  let state = 'title';
  let stateTime = 0;
  let lv = null;
  let P = null;
  let score = 0;
  let best = parseInt(store('agpman_best') || '0', 10) || 0;
  let camX = 0;
  let time = 0;
  let shake = 0;
  let particles = [];
  let shots = [];
  let eshots = [];
  let popups = [];
  let clearInfo = null;
  let newRecord = false;   // in diesem Durchlauf einen neuen Rekord aufgestellt
  let lvCoins = 0, lvCoinsAll = 0, lvHit = false;   // pro Level: eingesammelte/alle Münzen, Treffer kassiert (Datensparsam / Zero Findings)
  let goldCape = false;             // Konami-Code: goldener Umhang bis zum Game over
  let lastInput = performance.now(); // für die Leerlauf-Ostereier
  let eggKeys = '';                 // letzte Tasten auf dem Titelbild (Konami-Code, AUDIT)
  let auditT = -1e9, stamped = false; // AUDIT: Der Prüfer läuft übers Titelbild und stempelt das Logo
  let moonPing = -1e9;              // Klick auf den Mond
  let showTouch = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window);

  function setState(s) { state = s; stateTime = performance.now(); }

  function newPlayer(lives) {
    return { x: 80, y: GROUND_Y - 44, w: 24, h: 44, vx: 0, vy: 0, face: 1, onGround: false, ground: null,
             coyote: 0, jumpBuf: 0, inv: 0, lives, maxLives: 5, cap: 100, sx: 1, sy: 1, run: 0,
             combo: 0, shootCD: 0, shootT: 0, lastSafe: 80, prevY: 0, blink: 3, still: 0 };
  }

  // Checkpoint = höchstes erreichtes Level (localStorage); Level-Auswahl auf dem Titelbild.
  let maxLevel = parseInt(store('agpman_level') || '1', 10) || 1;
  let startLevel = maxLevel;
  const pickLevel = d => { if (!outroT) startLevel = clamp(startLevel + d, 1, maxLevel); };
  const LEVEL_PICK_DY = 20;   // Levelwahl-Zeile unter der Bodenkante (Titelbild)
  const levelArrow = p => maxLevel > 1 && Math.abs(p.y - (worldOY + GROUND_Y + LEVEL_PICK_DY)) < 14 && Math.abs(p.x - viewW / 2) > 40 && Math.abs(p.x - viewW / 2) < 140
    ? (p.x < viewW / 2 ? -1 : 1) : 0;

  function startGame() {
    score = 0;
    newRecord = false;
    loadLevel(startLevel, 3);
    introT = performance.now();
  }

  function loadLevel(n, lives) {
    lv = buildLevel(n);
    if (n > maxLevel) { maxLevel = n; store('agpman_level', n); }
    P = newPlayer(lives);
    camX = 0;
    lvCoins = 0; lvHit = false; lvCoinsAll = lv.items.filter(it => it.type === 'point').length;
    shots = []; eshots = []; particles = []; popups = [];
    if (lv.boss) sfx.alarm();
    setState('play');
  }

  // ---------------------------------------------------------------------------
  // Eingabe
  // ---------------------------------------------------------------------------
  const keys = {};
  let jumpPressed = false, shootPressed = false;
  const pointers = new Map();

  const KEY = {
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    jump: ['Space', 'ArrowUp', 'KeyW'],
    shoot: ['KeyX', 'KeyJ', 'KeyK', 'ShiftLeft', 'ShiftRight'],
  };
  const isKey = (code, k) => KEY[k].includes(code);

  on(cv, 'keydown', e => {
    audioInit();
    lastInput = performance.now();
    if (state === 'title' && !e.repeat) titleKey(e.code);
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    if (fsHint) { fsHint = false; stateTime = performance.now(); return; }
    if (state === 'play') {
      if (isKey(e.code, 'jump')) jumpPressed = true;
      if (isKey(e.code, 'shoot')) shootPressed = true;
      if (e.code === 'KeyP' || e.code === 'Escape') setState('pause');
    } else if (state === 'title' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      pickLevel(e.code === 'ArrowLeft' ? -1 : 1);
    } else if (e.code === 'Enter' || e.code === 'Space' || ((e.code === 'KeyP' || e.code === 'Escape') && state === 'pause')) {
      screenTap();
    }
    if (e.code === 'KeyM') toggleSound();
    if (e.code === 'KeyF') toggleFullscreen();
  });
  on(cv, 'keyup', e => { keys[e.code] = false; });
  on(cv, 'blur', () => {
    // Fokus verloren (Klick in die Host-Seite): keine hängenden Tasten, Spiel anhalten
    for (const k in keys) keys[k] = false;
    if (state === 'play') setState('pause');
  });

  function toLogical(e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  }
  const dist = (p, b) => Math.hypot(p.x - b.x, p.y - b.y);

  function touchZone(p) {
    if (p.y < viewH * 0.3) return null;
    if (p.x < viewW / 2) {
      return p.x < (btns.left.x + btns.right.x) / 2 ? 'left' : 'right';
    }
    return dist(p, btns.shoot) < btns.shoot.r * 1.5 ? 'shoot' : 'jump';
  }

  // Runde Knöpfe oben rechts, von rechts nach links: Pause (nicht auf dem Titel), Ton, Vollbild
  function hudButtons() {
    const kinds = state === 'title' ? ['sound'] : ['pause', 'sound'];
    if (showFsButton()) kinds.push('fs');
    return kinds.map((kind, i) => ({ kind, x: viewW - 26 - i * 42, y: 26, r: 17 }));
  }
  function hudButton(p) {
    for (const b of hudButtons()) if (dist(p, b) < b.r * 1.5) return b.kind;
    return null;
  }

  function pressStart(id, e, isTouch) {
    audioInit();
    lastInput = performance.now();
    if (fsHint) { fsHint = false; stateTime = performance.now(); return; }
    if (isTouch) showTouch = true;
    const p = toLogical(e);
    const hb = hudButton(p);
    if (hb) btnPress = { kind: hb, t: performance.now() };
    if (hb === 'sound') { toggleSound(); return; }
    if (hb === 'fs') { toggleFullscreen(); return; }
    if (state === 'play') {
      if (hb === 'pause') { setState('pause'); return; }
      if (lv.theme === 0 && dist(p, moonPos()) < 20) { moonPing = time; sfx.tick(); return; }   // Osterei
      if (!showTouch) return;
      const z = touchZone(p);
      pointers.set(id, z);
      if (z === 'jump') jumpPressed = true;
      if (z === 'shoot') shootPressed = true;
      return;
    }
    const d = state === 'title' ? levelArrow(p) : 0;
    if (d) { pickLevel(d); return; }
    screenTap();
  }

  function pressMove(id, e) {
    if (!pointers.has(id)) return;
    const z = touchZone(toLogical(e));
    const old = pointers.get(id);
    // Daumen von links nach rechts rutschen lassen erlaubt; Sprung/Schuss nicht neu auslösen
    if (z !== old && (old === 'left' || old === 'right' || old === null) && (z === 'left' || z === 'right')) {
      pointers.set(id, z);
    }
  }

  if (window.PointerEvent) {
    on(cv, 'pointerdown', e => {
      e.preventDefault();             // verhindert auch den automatischen Fokus
      cv.focus({ preventScroll: true });
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
      pressStart(e.pointerId, e, e.pointerType === 'touch');
    }, { passive: false });
    on(cv, 'pointermove', e => pressMove(e.pointerId, e));
    const endPointer = e => pointers.delete(e.pointerId);
    on(cv, 'pointerup', endPointer);
    on(cv, 'pointercancel', endPointer);
    on(cv, 'lostpointercapture', endPointer);
  } else {
    // ältere Browser ohne Pointer Events
    const each = (e, fn) => { for (let i = 0; i < e.changedTouches.length; i++) fn(e.changedTouches[i]); };
    on(cv, 'touchstart', e => { e.preventDefault(); each(e, t => pressStart('t' + t.identifier, t, true)); }, { passive: false });
    on(cv, 'touchmove', e => { e.preventDefault(); each(e, t => pressMove('t' + t.identifier, t)); }, { passive: false });
    const endTouch = e => each(e, t => pointers.delete('t' + t.identifier));
    on(cv, 'touchend', endTouch);
    on(cv, 'touchcancel', endTouch);
    on(cv, 'mousedown', e => { e.preventDefault(); cv.focus({ preventScroll: true }); pressStart('m', e, false); });
    on(window, 'mouseup', () => pointers.delete('m'));
  }
  on(cv, 'contextmenu', e => e.preventDefault());
  on(cv, 'gesturestart', e => e.preventDefault());
  on(document, 'visibilitychange', () => {
    if (document.hidden && state === 'play') setState('pause');
  });

  function inputState() {
    const s = {
      left: KEY.left.some(k => keys[k]),
      right: KEY.right.some(k => keys[k]),
      jump: KEY.jump.some(k => keys[k]),
      shoot: KEY.shoot.some(k => keys[k]),
    };
    for (const z of pointers.values()) if (z) s[z] = true;
    return s;
  }

  // Ostereier auf dem Titelbild: Konami-Code (goldener Umhang), AUDIT (Der Prüfer kommt vorbei)
  const KONAMI = 'UUDDLRLRBA';
  const EGG_CODE = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R', KeyB: 'B', KeyA: 'A' };
  function titleKey(code) {
    const c = EGG_CODE[code] || (code.startsWith('Key') ? code[3] : '?');   // Pfeile als U/D/L/R, Buchstaben als sie selbst
    eggKeys = (eggKeys + c).slice(-10);
    if (eggKeys.endsWith(KONAMI) && !goldCape) { goldCape = true; sfx.power(); }
    if (eggKeys.endsWith('AUDIT') && performance.now() - auditT > 8000) auditT = performance.now();
  }

  function screenTap() {
    if (performance.now() - stateTime < 450 || outroT) return;
    if (state === 'title') outroT = performance.now();   // erst Kreisblende zu, dann startGame() in render()
    else if (state === 'over') startGame();
    else if (state === 'clear') loadLevel(lv.n + 1, P.lives);
    else if (state === 'pause') { pointers.clear(); setState('play'); }
  }

  function toggleSound() {
    muted = !muted;
    store('agpman_muted', muted ? '1' : '0');
  }
  let fsHint = false;
  function fsAvailable() {
    return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  }
  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }
  function isStandalone() {
    try {
      return window.navigator.standalone === true ||
        window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches;
    } catch (e) { return false; }
  }
  function showFsButton() {
    return !isStandalone() || isFullscreen();
  }
  function toggleFullscreen() {
    if (!fsAvailable()) {
      // z.B. iPhone-Safari: kein Vollbild per Knopf möglich -> Anleitung zeigen
      if (state === 'play') setState('pause');
      fsHint = true;
      return;
    }
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        const el = isPage ? document.documentElement : container;
        const req = el.requestFullscreen || el.webkitRequestFullscreen;
        const pr = req && req.call(el);
        if (pr && pr.then) {
          pr.then(() => {
            try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* nicht unterstützt */ }
          }).catch(() => {});
        }
      }
    } catch (e) { /* nicht unterstützt */ }
  }

  // ---------------------------------------------------------------------------
  // Physik
  // ---------------------------------------------------------------------------
  function moveEntity(e, dt) {
    e.hitWall = false;
    e.x += e.vx * dt;
    for (const s of lv.solids) {
      if (s.x > e.x + 120 || s.x + s.w < e.x - 120) continue;
      if (overlap(e, s)) {
        if (e.vx > 0) e.x = s.x - e.w;
        else if (e.vx < 0) e.x = s.x + s.w;
        e.vx = 0;
        e.hitWall = true;
      }
    }
    e.y += e.vy * dt;
    e.onGround = false;
    for (const s of lv.solids) {
      if (s.x > e.x + 120 || s.x + s.w < e.x - 120) continue;
      if (overlap(e, s)) {
        if (e.vy > 0) { e.y = s.y - e.h; e.onGround = true; e.ground = s; }
        else if (e.vy < 0) { e.y = s.y + s.h; }
        e.vy = 0;
      }
    }
  }

  function solidAt(x, y) {
    for (const s of lv.solids) if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return s;
    return null;
  }

  // ---------------------------------------------------------------------------
  // Effekte
  // ---------------------------------------------------------------------------
  function burst(x, y, n, color, speed, type = 'dot', up = 0) {
    for (let i = 0; i < n; i++) {
      if (particles.length > 350) particles.shift();
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.6);
      const life = 0.4 + Math.random() * 0.5;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up, life, max: life,
                       r: 2 + Math.random() * 3, color, type });
    }
  }
  // Staubwölkchen beim Absprung/Landen: gleiten seitlich am Boden weg, wachsen und verblassen
  function dust(x, y, n, speed) {
    for (let i = 0; i < n; i++) {
      if (particles.length > 350) particles.shift();
      const dir = i % 2 ? 1 : -1;
      const life = 0.35 + Math.random() * 0.25;
      particles.push({ x: x + dir * (2 + Math.random() * 6), y: y - 1, vx: dir * speed * (0.5 + Math.random() * 0.7),
                       vy: -10 - Math.random() * 18, life, max: life, r: 2.2 + Math.random() * 1.6,
                       color: INDIGO_LL, type: 'dust' });
    }
  }
  function popup(x, y, str, color = '#fff') {
    popups.push({ x, y, str, color, life: 0.9 });
  }
  function addScore(n, x, y) {
    score += n;
    if (x !== undefined) popup(x, y, '+' + n, '#fef08a');
  }

  // ---------------------------------------------------------------------------
  // Update
  // ---------------------------------------------------------------------------
  function hurt(fromX) {
    if (P.inv > 0) return;
    lvHit = true;
    P.lives--;
    P.inv = 1.6;
    P.vx = (P.x + P.w / 2 < fromX ? -1 : 1) * 260;
    P.vy = -380;
    sfx.hurt();
    burst(P.x + P.w / 2, P.y + 20, 10, '#f87171', 160);
    if (P.lives <= 0) gameOver();
  }

  function gameOver() {
    goldCape = false;
    if (score > best) { best = score; newRecord = true; store('agpman_best', best); }
    sfx.over();
    startLevel = lv.n; // Neustart ab dem Level, in dem es passiert ist
    setState('over');
  }

  function killEnemy(e, stomped) {
    e.alive = false;
    e.deadT = 0.45;
    e.stomped = stomped;
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    burst(cx, cy, 10, '#ffffff', 170, 'spark', 40);
    burst(cx, cy, 6, enemyColor(e.kind), 140);
    let pts = { bug: 100, vuln: 120, incident: 150, finding: 250, checklist: 150 }[e.kind];
    if (stomped) { P.combo++; pts *= P.combo; sfx.stomp(); } else sfx.zap();
    score += pts;
    popup(cx, cy - 16, KILL_TEXT[e.kind] + ' +' + pts, '#fef08a');
  }

  // Ein Treffer; erst wenn alle Lebenspunkte weg sind, ist der Gegner erledigt
  function damageEnemy(e, stomped) {
    e.hp--;
    if (e.hp <= 0) { killEnemy(e, stomped); return; }
    e.hitT = 0.25;
    const cx = e.x + e.w / 2;
    if (e.kind === 'checklist') {
      sfx.tick();
      addScore(25, cx, e.y - 10);
      burst(cx, e.y + 10, 6, GREEN, 100, 'spark');
    } else {
      sfx.hit();
      popup(cx, e.y - 10, 'Nachbesserung!', '#fdba74');
      burst(cx, e.y + 10, 6, '#ffffff', 100);
    }
    if (stomped) P.combo++;
  }

  function enemyColor(kind) {
    return { bug: '#ef4444', vuln: '#f97316', incident: '#facc15', finding: '#94a3b8', checklist: GREEN }[kind] || '#fff';
  }

  function throwPaper(x, y, tx, speedK = 1) {
    const vx = clamp((tx - x) / 0.95, -260, 260) * speedK;
    eshots.push({ kind: 'paper', x: x - 6, y: y - 5, w: 12, h: 10, vx, vy: -300, grav: 560, life: 3, t: 0 });
    sfx.throw();
  }

  // Osterei: das Schattenarchiv, ein Raum voller Münzen unter einer Grube in Level 12
  function enterRoom() {
    lv.secret.used = true;
    const len = Math.max(960, Math.ceil(viewW) + 40);
    const room = { n: lv.n, theme: 2, solids: [{ type: 'ground', x: 0, y: GROUND_Y, w: len, h: 420, seed: 7 }],
                   enemies: [], items: [], len, goalX: lv.goalX, goalOpen: false, boss: null, room: true, back: lv };
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 14; c++) room.items.push({ type: 'point', x: 170 + c * 36, y: GROUND_Y - 30 - r * 36, t: c * 0.4, taken: false });
    }
    lv = room;
    P.x = 50; P.y = GROUND_Y - P.h - 120; P.vx = 0; P.vy = 0; P.lastSafe = 50;
    camX = 0; shots = []; eshots = [];
    introT = performance.now();
    sfx.warp();
  }
  function exitRoom() {
    const s = lv.back.secret;
    lv = lv.back;
    P.x = s.x1 + 24; P.y = GROUND_Y - P.h; P.vx = 0; P.vy = 0; P.lastSafe = P.x;
    camX = clamp(P.x + P.w / 2 - viewW * 0.38, 0, Math.max(0, lv.len - viewW));
    shots = []; eshots = [];
    introT = performance.now();
    sfx.warp();
  }

  function update(dt) {
    time += dt;
    const inp = inputState();

    // --- Spieler -------------------------------------------------------------
    const ax = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (ax) {
      P.vx += ax * (P.onGround ? ACC : AIR_ACC) * dt;
      P.face = ax;
    } else if (P.onGround) {
      const f = FRICTION * dt;
      P.vx = Math.abs(P.vx) <= f ? 0 : P.vx - Math.sign(P.vx) * f;
    }
    if (P.inv < 1.3) P.vx = clamp(P.vx, -RUN, RUN);

    if (jumpPressed) { P.jumpBuf = 0.13; jumpPressed = false; }
    P.jumpBuf -= dt;
    P.coyote = P.onGround ? 0.1 : P.coyote - dt;
    if (P.jumpBuf > 0 && P.coyote > 0) {
      P.vy = -JUMP_V;
      P.jumpBuf = 0;
      P.coyote = 0;
      P.onGround = false;
      P.sx = 0.75; P.sy = 1.3;
      sfx.jump();
      dust(P.x + P.w / 2, P.y + P.h, 4, 55);
    }
    if (!inp.jump && P.vy < -230) P.vy = -230;   // kurzer Tipp = kleiner Sprung

    P.vy = Math.min(P.vy + GRAV * dt, 900);
    const wasGround = P.onGround;
    const vyBefore = P.vy;
    P.prevY = P.y;
    moveEntity(P, dt);
    if (P.x < 0) { P.x = 0; P.vx = 0; }
    if (P.x + P.w > lv.len) { P.x = lv.len - P.w; P.vx = 0; }
    if (lv.room && P.x + P.w >= lv.len - 1) { exitRoom(); return; }

    if (P.onGround && !wasGround) {
      P.combo = 0;
      if (vyBefore > 300) {
        P.sx = 1.3; P.sy = 0.72;
        dust(P.x + P.w / 2, P.y + P.h, 6, 80);
      }
    }
    // Wiedereinstieg am Anfang des Bodenstücks, nicht direkt an der Kante
    if (P.onGround && P.ground && P.ground.type === 'ground') P.lastSafe = P.ground.x + 20;

    P.sx += (1 - P.sx) * Math.min(1, dt * 12);
    P.sy += (1 - P.sy) * Math.min(1, dt * 12);
    P.run += Math.abs(P.vx) * dt * 0.09;
    P.inv = Math.max(0, P.inv - dt);
    P.shootCD -= dt;
    P.shootT = Math.max(0, P.shootT - dt);
    P.cap = Math.min(100, P.cap + dt * 2.5);
    P.blink -= dt;
    if (P.blink < -0.12) P.blink = 2 + Math.random() * 3;
    P.still = !ax && !inp.jump && !inp.shoot && P.onGround && Math.abs(P.vx) < 1 ? P.still + dt : 0;

    // In die Tiefe gefallen
    if (P.y > VIEW_H0 + 80) {
      const s = lv.secret, mid = P.x + P.w / 2;
      if (s && !s.used && mid > s.x0 - 10 && mid < s.x1 + 10) { enterRoom(); return; }
      lvHit = true;
      P.lives--;
      sfx.hurt();
      if (P.lives <= 0) { gameOver(); return; }
      P.x = P.lastSafe; P.y = GROUND_Y - P.h - 40; P.vx = 0; P.vy = 0; P.inv = 2;
      popup(P.x + P.w / 2, P.y - 10, 'Datenverlust!', '#fca5a5');
    }

    // Haken werfen
    if (shootPressed) {
      shootPressed = false;
      if (P.shootCD <= 0) {
        if (P.cap >= 10) {
          P.cap -= 10;
          P.shootCD = 0.18;
          P.shootT = 0.15;
          // startet an der Hand und fällt in einem flachen Bogen, damit er auch Bugs am Boden trifft
          shots.push({ x: P.face > 0 ? P.x + P.w : P.x - 14, y: P.y + 16, w: 14, h: 12,
                       vx: P.face * 460 + P.vx * 0.3, vy: -30, life: 0.9, t: 0 });
          P.sx = 1.12; P.sy = 0.92;
          sfx.shoot();
        } else {
          sfx.empty();
          popup(P.x + P.w / 2, P.y - 10, 'Keine Kapazität!', INDIGO_L);
          P.shootCD = 0.4;
        }
      }
    }

    // --- Haken-Geschosse -------------------------------------------------------
    for (const s of shots) {
      s.vy += 180 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.t += dt;
      s.life -= dt;
      let hit = false;
      for (const so of lv.solids) {
        if (so.x > s.x + 40 || so.x + so.w < s.x - 40) continue;
        if (overlap(s, so)) { hit = true; break; }
      }
      if (!hit) {
        for (const e of lv.enemies) {
          if (e.alive && overlap(s, e)) { damageEnemy(e, false); hit = true; break; }
        }
      }
      if (!hit && lv.boss && bossTouchable(lv.boss) && overlap(s, lv.boss)) {
        damageBoss(1, false);
        hit = true;
      }
      if (!hit) {
        // Mängelzettel und Exploits lassen sich abfangen
        for (const q of eshots) {
          if (!q.dead && q.kind !== 'fire' && overlap(s, q)) {
            q.dead = true; hit = true;
            addScore(10, q.x, q.y - 8);
            burst(q.x + q.w / 2, q.y + q.h / 2, 6, '#ffffff', 90);
            break;
          }
        }
      }
      if (hit || s.life <= 0) {
        s.dead = true;
        burst(s.x + 7, s.y + 6, 5, GREEN, 90, 'spark');
      }
    }
    shots = shots.filter(s => !s.dead);

    // --- Gegner -------------------------------------------------------------------
    const pcx = P.x + P.w / 2, pcy = P.y + P.h / 2;
    for (const e of lv.enemies) {
      if (!e.alive) { e.deadT -= dt; continue; }
      if (e.x > camX + viewW + 220 || e.x + e.w < camX - 260) continue;
      e.t += dt;
      e.hitT = Math.max(0, e.hitT - dt);
      const dx = pcx - (e.x + e.w / 2);
      if (e.kind === 'bug' || e.kind === 'incident' || e.kind === 'finding') {
        let sp = e.sp;
        let chase = false;
        if (e.kind === 'incident' && Math.abs(dx) < 300) {
          chase = true;
          e.dir = dx > 0 ? 1 : -1;
          if (e.onGround) {
            e.hopT -= dt;
            if (e.hopT <= 0) { e.vy = -430; e.hopT = 0.9 + Math.random() * 0.6; }
          }
        } else if (e.kind === 'incident') sp *= 0.5;
        if (e.kind === 'finding') {
          e.pauseT = Math.max(0, e.pauseT - dt);
          if (Math.abs(dx) < 300) {
            e.throwT -= dt;
            if (e.throwT <= 0) {
              e.dir = dx > 0 ? 1 : -1;
              throwPaper(e.x + e.w / 2, e.y + 10, pcx);
              e.throwT = 2.3 + Math.random() * 1.2;
              e.pauseT = 0.5;
            }
          }
          if (e.pauseT > 0) sp = 0;
        }
        // Kante voraus? Patrouille dreht um, Verfolger bleibt stehen
        if (e.onGround) {
          const px = e.dir > 0 ? e.x + e.w + 2 : e.x - 2;
          if (!solidAt(px, e.y + e.h + 4)) {
            if (chase) sp = 0; else e.dir = -e.dir;
          }
        }
        e.vx = e.dir * sp;
        e.vy = Math.min(e.vy + GRAV * dt, 900);
        moveEntity(e, dt);
        if (e.hitWall) {
          if (chase && e.onGround) e.vy = -430;
          else e.dir = -e.dir;
        }
        if (e.y > VIEW_H0 + 100) e.alive = false;
      } else if (e.kind === 'vuln') {
        const nx = e.x0 + Math.sin(e.t * e.sp) * e.range;
        e.dir = nx >= e.x ? 1 : -1;
        e.x = nx;
        e.y = e.y0 + Math.sin(e.t * e.sp * 2.3) * 16;
      }
      if (overlap(P, e)) {
        const stomp = P.vy > 0 && P.prevY + P.h <= e.y + e.h * 0.6;
        if (stomp) {
          damageEnemy(e, true);
          P.vy = inp.jump ? -JUMP_V * 0.95 : -JUMP_V * 0.6;
          P.sx = 0.8; P.sy = 1.2;
        } else {
          hurt(e.x + e.w / 2);
          if (state !== 'play') return;
        }
      }
    }
    lv.enemies = lv.enemies.filter(e => e.alive || e.deadT > 0);

    // --- Boss ---------------------------------------------------------------------
    if (lv.boss) {
      updateBoss(lv.boss, dt, inp);
      if (state !== 'play') return;
    }

    // --- Gegnerische Geschosse ------------------------------------------------------
    for (const q of eshots) {
      q.t += dt;
      q.vy += q.grav * dt;
      if (q.kind === 'paper' && q.rain) q.vx = Math.sin(q.t * 3 + q.x) * 40;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.life -= dt;
      if (q.life <= 0 || q.y > VIEW_H0 + 60) { q.dead = true; continue; }
      if (!q.rain || q.y > 0) {
        for (const so of lv.solids) {
          if (so.x > q.x + 40 || so.x + so.w < q.x - 40) continue;
          if (overlap(q, so)) { q.dead = true; break; }
        }
      }
      if (q.dead) {
        burst(q.x + q.w / 2, q.y + q.h / 2, 4, q.kind === 'fire' ? '#f97316' : '#ffffff', 70);
        continue;
      }
      if (overlap(P, q)) {
        q.dead = true;
        hurt(q.x + q.w / 2);
        if (state !== 'play') return;
      }
    }
    eshots = eshots.filter(q => !q.dead);

    // --- Gegenstände --------------------------------------------------------------
    for (const it of lv.items) {
      if (it.taken) continue;
      it.t += dt;
      if (Math.abs(it.x - pcx) < 22 && Math.abs(it.y - pcy) < 30) {
        it.taken = true;
        if (it.type === 'point') {
          lvCoins++;
          addScore(10);
          sfx.point();
          burst(it.x, it.y, 6, '#fef08a', 90, 'spark');
        } else if (it.type === 'coffee') {
          P.cap = Math.min(100, P.cap + 45);
          addScore(20);
          popup(it.x, it.y - 14, 'Kaffee! +Kapazität', '#fde68a');
          sfx.power();
          burst(it.x, it.y, 10, '#d97706', 110, 'spark');
        } else if (it.type === 'backup') {
          if (P.lives < P.maxLives) { P.lives++; popup(it.x, it.y - 14, 'Backup! +1 Leben', INDIGO_L); }
          else addScore(200, it.x, it.y - 14);
          sfx.power();
          burst(it.x, it.y, 10, INDIGO_L, 110, 'spark');
        }
      }
    }
    // Im Boss-Kampf gibt es immer wieder Kaffee-Nachschub
    if (lv.boss && !lv.boss.dead && !lv.items.some(it => it.type === 'coffee' && !it.taken)) {
      lv.coffeeT -= dt;
      if (lv.coffeeT <= 0) {
        lv.coffeeT = 7;
        const plats = lv.solids.filter(s => s.type === 'plat');
        const s = plats[Math.floor(Math.random() * plats.length)];
        lv.items.push({ type: 'coffee', x: s.x + s.w / 2, y: s.y - 26, t: 0, taken: false });
      }
    }

    // --- Ziel -------------------------------------------------------------------------
    if (lv.goalOpen && P.x + P.w > lv.goalX - 14) {
      const capBonus = Math.round(P.cap) * 3;
      const lifeBonus = P.lives * 100;
      const levelBonus = lv.boss ? 1500 : 500;
      score += capBonus + lifeBonus + levelBonus;
      // Datensparsam: höchstens ein Viertel der Münzen (einige liegen im Laufweg, null wäre kaum machbar)
      clearInfo = { capBonus, lifeBonus, levelBonus, frugal: lvCoins <= lvCoinsAll / 4, flawless: !lvHit };
      if (score > best) { best = score; newRecord = true; store('agpman_best', best); }
      sfx.clear();
      for (let i = 0; i < 4; i++) burst(lv.goalX, GROUND_Y - 200 + i * 30, 12, GOLD, 220, 'spark');
      setState('clear');
    }

    // --- Kamera -----------------------------------------------------------------------
    const target = P.x + P.w / 2 - viewW * 0.38 + P.face * 30;
    camX += (target - camX) * Math.min(1, dt * 6);
    camX = clamp(camX, 0, Math.max(0, lv.len - viewW));

    updateFx(dt);
  }

  // ---------------------------------------------------------------------------
  // Bosse
  // ---------------------------------------------------------------------------
  function bossTouchable(b) {
    if (b.dead) return false;
    if (b.kind === 'zeroday') return b.mode === 'hover';
    return true;
  }

  function damageBoss(d, stomped) {
    const b = lv.boss;
    if (stomped) {
      if (b.inv > 0) return;
      b.inv = 0.6;
    }
    b.hp = Math.max(0, b.hp - d);
    b.hitT = 0.15;
    sfx.hit();
    const cx = b.x + b.w / 2;
    burst(cx, b.y + b.h / 2, 6, '#ffffff', 140, 'spark');
    addScore(stomped ? 60 : 30, cx, b.y - 12);
    if (b.hp <= 0) {
      b.dead = true;
      b.deadT = 1.4;
      eshots = [];
      shake = 0.6;
      sfx.boom();
      sfx.bossDown();
      for (let i = 0; i < 5; i++) burst(cx, b.y + b.h / 2, 14, i % 2 ? GOLD : '#ffffff', 260, 'spark');
      const pts = 2000 + 500 * Math.floor((lv.n / 5 - 1) / BOSSES.length);
      score += pts;
      popup(cx, b.y - 30, b.name + ' besiegt! +' + pts, GOLD);
      lv.goalOpen = true;
    }
  }

  function updateBoss(b, dt, inp) {
    if (lv.introT > 0) lv.introT -= dt;
    b.t += dt;
    b.inv = Math.max(0, b.inv - dt);
    b.hitT = Math.max(0, b.hitT - dt);
    if (b.dead) { b.deadT -= dt; return; }
    const active = lv.introT <= 0;
    const pcx = P.x + P.w / 2, pcy = P.y + P.h / 2;
    const bcx = b.x + b.w / 2, bcy = b.y + b.h / 2;
    const half = b.hp <= b.maxHp / 2;

    if (b.kind === 'incident') {
      if (active) {
        b.dir = pcx > bcx ? 1 : -1;
        b.vx = b.dir * 60 * b.spd * (half ? 1.5 : 1);
        if (b.onGround) {
          b.jumpT -= dt;
          if (b.jumpT <= 0) { b.vy = -720; b.jumpT = (half ? 1.9 : 2.6) / b.spd; }
        }
      } else b.vx = 0;
      const was = b.onGround;
      b.vy = Math.min(b.vy + GRAV * dt, 900);
      moveEntity(b, dt);
      b.x = clamp(b.x, 0, lv.len - b.w);
      if (b.onGround && !was && active) {
        // Aufprall: Feuerbälle fliegen in alle Richtungen
        shake = 0.3;
        sfx.boom();
        const speeds = half ? [-300, -220, -140, -70, 70, 140, 220, 300] : [-260, -160, -80, 80, 160, 260];
        for (const v of speeds) {
          eshots.push({ kind: 'fire', x: bcx - 7, y: b.y + 10, w: 14, h: 14, vx: v * b.spd,
                        vy: -380 - Math.random() * 120, grav: 900, life: 3, t: 0 });
        }
        burst(bcx, b.y + b.h, 12, '#f97316', 180);
      }
    } else if (b.kind === 'zeroday') {
      b.modeT += dt;
      if (b.mode === 'hover') {
        b.x = b.ax + Math.sin(b.t * 1.7) * 14;
        b.y = b.ay + Math.sin(b.t * 2.3) * 8;
        const shotsAt = [0.7, 1.4, 2.1];
        if (active && b.fired < shotsAt.length && b.modeT > shotsAt[b.fired]) {
          b.fired++;
          const a = Math.atan2(pcy - bcy, pcx - bcx);
          const spread = half ? [-0.25, 0, 0.25] : [0];
          for (const s of spread) {
            const v = 210 * b.spd;
            eshots.push({ kind: 'exploit', x: bcx - 7, y: bcy - 7, w: 14, h: 14,
                          vx: Math.cos(a + s) * v, vy: Math.sin(a + s) * v, grav: 0, life: 4, t: 0 });
          }
          sfx.throw();
        }
        if (b.modeT > (half ? 2.4 : 2.8) && active) { b.mode = 'out'; b.modeT = 0; sfx.warp(); }
      } else if (b.mode === 'out') {
        if (b.modeT > 0.45) {
          // neuer Ort, nicht direkt neben AGPMan
          const opts = b.anchors.filter(a => Math.abs(a.x - b.ax) > 40 && Math.abs(a.x + 25 - pcx) > 140);
          const a = opts[Math.floor(Math.random() * opts.length)] || b.anchors[0];
          b.ax = a.x; b.ay = a.y; b.x = a.x; b.y = a.y;
          b.mode = 'in'; b.modeT = 0;
        }
      } else if (b.modeT > 0.45) { b.mode = 'hover'; b.modeT = 0; b.fired = 0; }
    } else {
      // Der Prüfer: drei Phasen
      const ph = b.hp > b.maxHp * 2 / 3 ? 1 : b.hp > b.maxHp / 3 ? 2 : 3;
      if (ph > b.phase) {
        b.phase = ph;
        b.inv = 1;
        sfx.alarm();
        popup(bcx, b.y - 30, ph === 2 ? 'Phase 2: Nachprüfung!' : 'Phase 3: Sonderprüfung!', '#fca5a5');
        b.rainT = 0;
      }
      if (active) {
        const sp = 45 * b.spd * (b.phase === 3 ? 1.7 : 1);
        if (b.x < 120) b.dir = 1;
        if (b.x + b.w > lv.len - 30) b.dir = -1;
        b.vx = b.dir * sp;
        b.throwT -= dt;
        if (b.throwT <= 0) {
          throwPaper(bcx, b.y + 18, pcx, 1);
          if (b.phase === 3) throwPaper(bcx, b.y + 18, pcx + (Math.random() < 0.5 ? -70 : 70), 1);
          b.throwT = (b.phase === 1 ? 2.0 : b.phase === 2 ? 2.6 : 1.5) / b.spd;
        }
        if (b.phase >= 2) {
          // Mängelzettel-Regen in Schüben
          const cycle = b.phase === 3 ? 6 : 7, on = b.phase === 3 ? 4 : 3;
          const was = b.rainT % cycle < on;
          b.rainT += dt;
          const rain = b.rainT % cycle < on;
          if (rain && !was) popup(pcx, P.y - 30, 'Mängelzettel-Regen!', '#fca5a5');
          if (rain) {
            b.dropT -= dt;
            if (b.dropT <= 0) {
              b.dropT = b.phase === 3 ? 0.22 : 0.3;
              const x = camX + 20 + Math.random() * (viewW - 40);
              eshots.push({ kind: 'paper', rain: true, x, y: -worldOY - 20, w: 12, h: 10, vx: 0, vy: 110,
                            grav: 40, life: 6, t: Math.random() * 6 });
            }
          }
        }
      } else b.vx = 0;
      b.vy = Math.min(b.vy + GRAV * dt, 900);
      moveEntity(b, dt);
      if (b.hitWall) b.dir = -b.dir;
    }

    // Berührung mit AGPMan
    if (bossTouchable(b) && overlap(P, b)) {
      const stomp = P.vy > 0 && P.prevY + P.h <= b.y + b.h * 0.4;
      if (stomp) {
        P.vy = inp.jump ? -JUMP_V * 0.95 : -JUMP_V * 0.75;
        P.sx = 0.8; P.sy = 1.2;
        damageBoss(2, true);
        sfx.stomp();
      } else {
        hurt(bcx);
      }
    }
  }

  function updateFx(dt) {
    shake = Math.max(0, shake - dt);
    for (const p of particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.type === 'dot') p.vy += 600 * dt;
      else { p.vx *= 0.94; p.vy *= 0.94; }
    }
    particles = particles.filter(p => p.life > 0);
    for (const p of popups) { p.life -= dt; p.y -= 40 * dt; }
    popups = popups.filter(p => p.life > 0);
  }

  // ---------------------------------------------------------------------------
  // Zeichnen: Logo & Kleinkram
  // ---------------------------------------------------------------------------
  function drawLogo(x, y, size, color, lw = 1) {
    const k = size / LOGO_W;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.translate(-LOGO_CX, -LOGO_CY);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'miter';
    for (const p of LOGO) {
      if (p.fill) ctx.fill(p.path);
      ctx.stroke(p.path);
    }
    ctx.restore();
  }

  function drawSparkle(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  }

  function checkPath(x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x - s * 0.5, y);
    ctx.lineTo(x - s * 0.15, y + s * 0.38);
    ctx.lineTo(x + s * 0.55, y - s * 0.42);
  }
  function drawCheck(x, y, s, color = GREEN, outline = '#ffffff') {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (outline) {
      checkPath(x, y, s);
      ctx.strokeStyle = outline;
      ctx.lineWidth = s * 0.42;
      ctx.stroke();
    }
    checkPath(x, y, s);
    ctx.strokeStyle = color;
    ctx.lineWidth = s * 0.24;
    ctx.stroke();
  }

  // ---------------------------------------------------------------------------
  // Zeichnen: Kulissen
  // ---------------------------------------------------------------------------
  const BG = [
    ['#1e1b4b', '#312e81', '#0f0d2e'],
    ['#020617', '#0f172a', '#020617'],
    ['#2a1a0e', '#4a2c17', '#1c1008'],
    ['#020a05', '#052e16', '#010503'],
  ];
  let bgGrad = null, bgGradKey = '', bgCache = {}, bgCacheKey = '';
  const GLYPHS = '01{}<>;=()[]#$&*+/\\';
  const CODE_LINES = [
    'if (audit.passed) deploy();',
    'const risk = assess(control);',
    'for (const finding of report) fix(finding);',
    'await backup.verify();',
    'if (!user.can("approve")) throw new AccessDenied();',
    'patch(vulnerabilities.filter(v => v.critical));',
    'controls.filter(c => c.status === "open")',
    'logger.info("Compliance OK");',
    'return isoCompliant && gdprReady;',
    'incident.escalate(Priority.P1);',
    'checklist.items.every(i => i.done)',
    'git commit -m "fix: close audit finding"',
  ];

  // 7-Segment-Ziffer: leuchtende Segmente rot mit Schein, die übrigen ganz schwach sichtbar
  const SEG7 = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];   // Bits: a b c d e f g
  function seg7(x, y, w, h, d) {
    const t = Math.max(1.4, w * 0.2), m = h / 2, on = SEG7[d] || 0;
    // Segment als Sechseck: waagrecht (a, g, d) oder senkrecht (b, c, e, f)
    const hz = (sx, sy) => { ctx.moveTo(sx + t / 2, sy); ctx.lineTo(sx + t, sy - t / 2); ctx.lineTo(sx + w - t, sy - t / 2); ctx.lineTo(sx + w - t / 2, sy); ctx.lineTo(sx + w - t, sy + t / 2); ctx.lineTo(sx + t, sy + t / 2); ctx.closePath(); };
    const vt = (sx, sy) => { ctx.moveTo(sx, sy + t / 2); ctx.lineTo(sx + t / 2, sy + t); ctx.lineTo(sx + t / 2, sy + m - t); ctx.lineTo(sx, sy + m - t / 2); ctx.lineTo(sx - t / 2, sy + m - t); ctx.lineTo(sx - t / 2, sy + t); ctx.closePath(); };
    const segs = [
      () => hz(x, y + t / 2), () => vt(x + w - t / 2, y), () => vt(x + w - t / 2, y + m - t / 2),
      () => hz(x, y + h - t / 2), () => vt(x + t / 2, y + m - t / 2), () => vt(x + t / 2, y), () => hz(x, y + m),
    ];
    for (const lit of [false, true]) {
      ctx.beginPath();
      segs.forEach((f, i) => { if (!!(on & (1 << i)) === lit) f(); });
      if (lit) { ctx.fillStyle = '#ff4d4d'; ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 4; }
      else { ctx.fillStyle = 'rgba(239,68,68,0.08)'; ctx.shadowBlur = 0; }
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }

  // Mondphase 0..1 (0 = Neumond, 0.5 = Vollmond) aus dem mittleren synodischen Monat ab dem Neumond am 6.1.2000.
  // ponytail: mittlere Phase, weicht bis ca. einen Tag ab; reicht für die Hintergrundkulisse
  function moonPhase() {
    const days = (Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000;
    return ((days / 29.530588853) % 1 + 1) % 1;
  }

  // Ostereier nach echtem Datum und Uhrzeit (wie Mond und Uhren)
  function egg() {
    const d = new Date(), m = d.getMonth(), day = d.getDate(), h = d.getHours();
    return { fri13: d.getDay() === 5 && day === 13, xmas: m === 11, gifts: m === 11 && day >= 24, newYear: m === 0 && day === 1, nikolaus: m === 11 && day === 6, halloween: m === 9 && day >= 25, winter: m === 0,
             night: h >= 22 || h < 6 };
  }
  const moonPos = () => ({ x: viewW * 0.78, y: Math.max(60, (worldOY + GROUND_Y - 50) * 0.24) });
  // "AGP" als Morsezeichen: Liste von [an?, Einheiten]
  const MORSE = (() => {
    const out = [];
    for (const ch of ['.-', '--.', '.--.']) {
      for (const sym of ch) out.push([true, sym === '.' ? 1 : 3], [false, 1]);
      out.push([false, 2]);   // Buchstabenpause (3 Einheiten insgesamt)
    }
    return out;
  })();
  function morseOn() {   // alle 20 s einmal, eine Einheit = 0,2 s
    let u = (Date.now() % 20000) / 200;
    for (const [on, n] of MORSE) { if (u < n) return on; u -= n; }
    return false;
  }
  const EGG_LINES = ['// TODO: remove before audit', 'if (auditor.isLooking) { behave(); }'];

  // schwarze Katze, die (am Freitag, dem 13.) ab und zu über die Bühne läuft – von rechts nach links
  function drawCat(x, y, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#05040f';
    const st = Math.sin(t * 14) * 2.2;
    ctx.fillRect(-8 + st, -6, 2, 6); ctx.fillRect(-4 - st, -6, 2, 6); ctx.fillRect(5 + st, -6, 2, 6); ctx.fillRect(9 - st, -6, 2, 6);
    ctx.beginPath(); ctx.ellipse(1, -9, 11, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-11, -14, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-15, -16); ctx.lineTo(-14.5, -22); ctx.lineTo(-11.5, -18); ctx.moveTo(-10.5, -18); ctx.lineTo(-7.5, -22); ctx.lineTo(-7, -16); ctx.fill();
    ctx.strokeStyle = '#05040f'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(11, -11); ctx.quadraticCurveTo(19, -14, 17 + Math.sin(t * 3) * 2, -24); ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-14, -15, 1.6, 1.3); ctx.fillRect(-10.5, -15, 1.6, 1.3);
    ctx.restore();
  }

  // Silhouette: Weihnachtsmann im Schlitten mit vier Rentieren, fliegt nach rechts
  function drawSanta(x, y, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = ctx.strokeStyle = '#0a0920';
    ctx.lineCap = 'round';
    // Schlitten: Kufe mit vorderem Bogen, Kasten mit hoher Rückenlehne
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-16, 5); ctx.lineTo(2, 5); ctx.quadraticCurveTo(6, 5, 5, 1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, 5); ctx.lineTo(-10, 3); ctx.moveTo(-2, 5); ctx.lineTo(-2, 3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-15, -4); ctx.lineTo(-13, 3); ctx.lineTo(2, 3); ctx.quadraticCurveTo(4, 0, 2, -2); ctx.lineTo(-11, -1); ctx.closePath(); ctx.fill();
    // Weihnachtsmann mit Mütze und Sack
    ctx.beginPath(); ctx.arc(-15, -4, 3.6, 0, Math.PI * 2); ctx.fill();                // Sack
    ctx.beginPath(); ctx.ellipse(-7, -3, 3.4, 3.8, 0, 0, Math.PI * 2); ctx.fill();      // Körper
    ctx.beginPath(); ctx.arc(-6.4, -8.2, 2.1, 0, Math.PI * 2); ctx.fill();              // Kopf
    ctx.beginPath(); ctx.moveTo(-8.4, -9); ctx.quadraticCurveTo(-7, -13, -10.5, -12.5); ctx.lineTo(-4.6, -9.2); ctx.fill();   // Mütze
    // Zügel zu den Rentieren
    ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(-5, -4); ctx.quadraticCurveTo(10, -2, 42, -6); ctx.stroke();
    // vier Rentiere hintereinander, galoppieren versetzt
    for (let k = 0; k < 4; k++) {
      const rx = 12 + k * 9, g = Math.sin(t * 9 + k * 1.3), ry = -3 - k * 0.8 + g * 0.7;
      ctx.beginPath(); ctx.ellipse(rx, ry, 3.6, 1.6, -0.1, 0, Math.PI * 2); ctx.fill();          // Körper
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(rx + 2.5, ry + 0.8); ctx.lineTo(rx + 4.2 + g * 1.2, ry + 3);                     // Vorderbeine
      ctx.moveTo(rx + 1.6, ry + 0.8); ctx.lineTo(rx + 3 - g * 1.2, ry + 3.2);
      ctx.moveTo(rx - 2.4, ry + 0.8); ctx.lineTo(rx - 4.2 - g * 1.2, ry + 2.6);                   // Hinterbeine
      ctx.moveTo(rx - 1.6, ry + 0.8); ctx.lineTo(rx - 3 + g * 1.2, ry + 3);
      ctx.moveTo(rx + 3, ry - 0.6); ctx.lineTo(rx + 4.4, ry - 3);                                  // Hals
      ctx.stroke();
      ctx.beginPath(); ctx.ellipse(rx + 5.2, ry - 3.4, 1.5, 1, 0.2, 0, Math.PI * 2); ctx.fill();   // Kopf
      ctx.lineWidth = 0.5;
      ctx.beginPath();                                                                             // Geweih
      ctx.moveTo(rx + 4.4, ry - 4); ctx.lineTo(rx + 3.4, ry - 6.6); ctx.lineTo(rx + 2.2, ry - 7.2);
      ctx.moveTo(rx + 3.8, ry - 5.6); ctx.lineTo(rx + 5, ry - 7.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBackground(cx, theme) {
    const E = egg();
    const key = theme + ':' + viewH;
    if (!bgGrad || bgGradKey !== key) {
      bgGrad = ctx.createLinearGradient(0, 0, 0, viewH);
      bgGrad.addColorStop(0, BG[theme][0]);
      bgGrad.addColorStop(0.55, BG[theme][1]);
      bgGrad.addColorStop(1, BG[theme][2]);
      bgGradKey = key;
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, viewW, viewH);
    const gy = worldOY + GROUND_Y;

    // Verläufe hängen nur von Größe und Theme ab: einmal bauen, bei Größenänderung neu
    const gk = viewW + 'x' + viewH + ':' + gy;
    if (bgCacheKey !== gk) { bgCache = {}; bgCacheKey = gk; }
    const grad = (k, make) => bgCache[k] || (bgCache[k] = make());

    if (theme === 0) {
      // Abendliche Skyline durch die Bürofenster
      const hz = gy - 50;   // Fensterbrüstung verdeckt alles darunter
      ctx.fillStyle = grad('sky', () => {
        const g = ctx.createLinearGradient(0, 0, 0, hz);
        g.addColorStop(0, '#0b0a26'); g.addColorStop(0.45, '#221a58');
        g.addColorStop(0.8, '#55286a'); g.addColorStop(1, '#b4546c');
        return g;
      });
      ctx.fillRect(0, 0, viewW, hz);
      // Sterne funkeln leicht, wandern kaum mit
      const ps = cx * 0.02;
      for (let i = 0; i < 70; i++) {
        const sx = ((hash(i * 3.1) * (viewW + 400) - ps) % (viewW + 400) + viewW + 400) % (viewW + 400) - 200;
        const sy = 22 + hash(i * 7.7) * hz * 0.5;
        ctx.globalAlpha = 0.25 + 0.5 * hash(i * 1.3) * (0.6 + 0.4 * Math.sin(time * (1 + hash(i) * 2) + i));
        ctx.fillStyle = '#e0e7ff';
        ctx.fillRect(sx, sy, hash(i * 5.3) > 0.85 ? 2 : 1, hash(i * 5.3) > 0.85 ? 2 : 1);
      }
      ctx.globalAlpha = 1;
      // Mond in der echten, aktuellen Mondphase (Nordhalbkugel: zunehmend rechts beleuchtet), Hof je nach Helligkeit
      const { x: mx, y: my } = moonPos(), MR = 15;
      const ph = moonPhase(), lit = (1 - Math.cos(ph * Math.PI * 2)) / 2;
      const mg = ctx.createRadialGradient(mx, my, 10, mx, my, 70);
      mg.addColorStop(0, `rgba(254,243,199,${0.28 * (0.15 + 0.85 * lit)})`); mg.addColorStop(1, 'rgba(254,243,199,0)');
      ctx.fillStyle = mg; ctx.fillRect(mx - 70, my - 70, 140, 140);
      ctx.fillStyle = 'rgba(46,42,94,0.9)';   // unbeleuchteter Teil mit etwas Erdschein
      ctx.beginPath(); ctx.arc(mx, my, MR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(254,243,199,0.12)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.save();
      ctx.translate(mx, my);
      if (ph > 0.5) ctx.scale(-1, 1);          // abnehmend: links beleuchtet
      const k = Math.cos(ph * Math.PI * 2);    // >0 Sichel, <0 Dreiviertel
      ctx.beginPath();
      ctx.arc(0, 0, MR, -Math.PI / 2, Math.PI / 2);
      ctx.ellipse(0, 0, Math.max(0.01, MR * Math.abs(k)), MR, 0, Math.PI / 2, -Math.PI / 2, k > 0);
      ctx.clip();
      ctx.fillStyle = ball(0, 0, MR, '#fffbeb', '#fde68a', '#d6b35c');
      ctx.fillRect(-MR, -MR, MR * 2, MR * 2);
      const sx = ph > 0.5 ? -1 : 1;            // Krater nur auf dem beleuchteten Teil, gespiegelt zurück an ihren Platz
      ctx.fillStyle = 'rgba(180,140,60,0.25)';
      ctx.beginPath(); ctx.arc(4 * sx, -3, 3.2, 0, Math.PI * 2); ctx.arc(-5 * sx, 5, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // Osterei: angeklickter Mond schickt einen kleinen Haken zurück, der zweimal aufspringt und verblasst
      const mt = time - moonPing;
      if (mt >= 0 && mt < 1.4) {
        const k = mt / 1.4, hop = Math.abs(Math.sin(k * Math.PI * 2.5)) * (1 - k) * 18;
        ctx.globalAlpha = 1 - k * k;
        drawCheck(mx - 18 - k * 46, my + 10 + k * 24 - hop, 9, GREEN, '#ffffff');
        ctx.globalAlpha = 1;
      }
      // Osterei an Neujahr: Feuerwerk über der Skyline. Vier versetzte Raketen, jede steigt auf und zerplatzt
      if (E.newYear) {
        const COLS = ['253,224,71', '248,113,113', '134,239,172', '147,197,253', '240,171,252', '255,255,255'];
        for (let slot = 0; slot < 4; slot++) {
          const P0 = 2.8, tt = time + slot * 0.71, c = Math.floor(tt / P0), u = (tt % P0) / P0, sd = slot * 97 + c * 13;
          const fx = viewW * (0.08 + hash(sd) * 0.84), fy = 60 + hash(sd + 1) * hz * 0.3, col = COLS[Math.floor(hash(sd + 2) * COLS.length)];
          if (u < 0.22) {   // Aufstieg mit Funkenschweif
            const k = u / 0.22, yy = hz - (hz - fy) * (1 - (1 - k) * (1 - k));
            ctx.strokeStyle = `rgba(${col},0.7)`; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(fx, yy); ctx.lineTo(fx, Math.min(hz, yy + 18)); ctx.stroke();
            ctx.fillStyle = '#fff'; ctx.fillRect(fx - 1, yy - 1, 2, 2);
          } else {   // Explosion: Funken fliegen kreisförmig, sinken ab und verglühen
            const k = (u - 0.22) / 0.78, r = (40 + hash(sd + 4) * 22) * (1 - (1 - k) ** 3), drop = 20 * k * k, a = (1 - k) ** 1.2;
            if (k < 0.12) {   // kurzer Lichtblitz
              const fl = ctx.createRadialGradient(fx, fy, 0, fx, fy, 40);
              fl.addColorStop(0, `rgba(${col},${0.35 * (1 - k / 0.12)})`); fl.addColorStop(1, `rgba(${col},0)`);
              ctx.fillStyle = fl; ctx.fillRect(fx - 40, fy - 40, 80, 80);
            }
            ctx.strokeStyle = `rgba(${col},${a})`; ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
            ctx.shadowColor = `rgba(${col},${a})`; ctx.shadowBlur = 8;
            ctx.beginPath();
            const tips = [];
            for (let j = 0; j < 28; j++) {
              const an = j / 28 * Math.PI * 2 + hash(sd + 3), rr2 = r * (0.85 + hash(sd + j * 1.7) * 0.3);
              const px = fx + Math.cos(an) * rr2, py = fy + Math.sin(an) * rr2 + drop, tl = 9 * (1 - k) + 2;
              ctx.moveTo(px, py); ctx.lineTo(px - Math.cos(an) * tl, py - Math.sin(an) * tl - 2 * k);
              tips.push(px, py);
            }
            ctx.stroke();
            ctx.shadowBlur = 0;
            if (Math.sin(time * 40 + slot) > -0.3) for (let j = 0; j < tips.length; j += 2) ctx.fillRect(tips[j] - 0.8, tips[j + 1] - 0.8, 1.6, 1.6);   // glitzernde Spitzen
          }
        }
        ctx.lineCap = 'butt';
      }
      // Osterei im Dezember: alle 40 s fliegt der Weihnachtsmann übers Bild, genau vor dem Mond vorbei
      if (E.xmas) {
        const st = (time + 20) % 40;   // versetzt zur Katze am Freitag, dem 13.
        if (st < 8) {
          const sxp = -70 + st / 8 * (viewW + 140);
          drawSanta(sxp, my - (sxp - mx) * 0.12 + Math.sin(st * 2) * 2, time);
        }
      }
      // ferne Skyline: dunstig und heller (Luftperspektive)
      const p0 = cx * 0.06;
      for (let i = Math.floor(p0 / 46) - 1; i < (p0 + viewW) / 46 + 2; i++) {
        const x = i * 46 - p0, h = hz * (0.22 + hash(i + 900) * 0.3), w = 30 + hash(i + 901) * 22;
        ctx.fillStyle = '#3a2c78';
        ctx.fillRect(x, hz - h, w, h);
        if (hash(i + 902) > 0.7) ctx.fillRect(x + w / 2 - 1, hz - h - 16, 2, 16);
        ctx.fillStyle = 'rgba(253,230,138,0.35)';
        // Anzahl aus der Gebäudegröße, nicht aus Bildschirmkoordinaten: sonst kippt durch Rundung mal eine Spalte rein/raus
        const rows = Math.ceil((h - 14) / 9), cols = Math.ceil((w - 9) / 7);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) if (hash(i * 53 + r * 7.3 + c * 1.9 + 500) > (E.night ? 0.985 : 0.86)) ctx.fillRect(x + 4 + c * 7, hz - h + 8 + r * 9, 3, 4);
        }
      }
      // nahe Skyline: Dachaufbauten, Schattenseite, warme und kühle Fenster
      const p1 = cx * 0.15;
      for (let i = Math.floor(p1 / 72) - 1; i < (p1 + viewW) / 72 + 2; i++) {
        const w = 44 + Math.floor(hash(i + 50) * 3) * 10, x = i * 72 - p1 + (72 - w) / 2;
        const h = hz * (0.28 + hash(i) * 0.36), top = hz - h;
        const roof = hash(i + 77);
        ctx.fillStyle = '#18143f';
        if (roof > 0.75) { ctx.fillRect(x + 8, top - 14, w - 16, 14); ctx.fillRect(x + w / 2 - 1, top - 40, 2, 26); }
        else if (roof > 0.5) { ctx.fillRect(x + 8, top - 10, 12, 10); ctx.fillRect(x + 6, top - 13, 16, 3); }
        ctx.fillRect(x, top, w, h);
        // Licht von links: helle Kante links, Schattenseite rechts
        ctx.fillStyle = '#100d30'; ctx.fillRect(x + w * 0.72, top, w * 0.28, h);
        ctx.fillStyle = 'rgba(196,181,253,0.18)'; ctx.fillRect(x, top, 2, h); ctx.fillRect(x, top, w, 2);
        if (E.winter) {   // Januar: Schnee auf den Dächern
          ctx.fillStyle = 'rgba(241,245,249,0.85)';
          rr(x - 1, top - 2.5, w + 2, 4, 2); ctx.fill();
          if (roof > 0.75) { rr(x + 7, top - 16, w - 14, 3.5, 1.5); ctx.fill(); }
          else if (roof > 0.5) { rr(x + 5, top - 15, 18, 3, 1.5); ctx.fill(); }
        }
        // Flugwarnlicht auf hohen Antennen
        if (roof > 0.75 && Math.sin(time * 3 + i) > 0.3) {
          ctx.fillStyle = 'rgba(248,113,113,0.35)'; ctx.beginPath(); ctx.arc(x + w / 2, top - 41, 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#f87171'; ctx.fillRect(x + w / 2 - 1.5, top - 42.5, 3, 3);
        }
        const rows = Math.ceil((h - 18) / 13), cols = Math.ceil((w - 14) / 10);   // aus der Größe, nicht aus Bildschirmkoordinaten
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const wx = x + 6 + col * 10, wy = top + 8 + row * 13;
            const r = hash(i * 31 + row * 4.7 + col * 1.3);   // nur Gebäude/Zeile/Spalte, sonst flackert es beim Scrollen
            const litW = E.night ? r > 0.975 : r > 0.66;   // nachts (22–6 Uhr) brennt kaum noch Licht
            ctx.fillStyle = litW ? (r > 0.93 ? 'rgba(186,230,253,0.6)' : 'rgba(253,224,71,0.62)') : 'rgba(40,34,96,0.9)';
            ctx.fillRect(wx, wy, 5, 7);
          }
        }
      }
      // Dunst über dem Horizont
      ctx.fillStyle = grad('haze', () => {
        const g = ctx.createLinearGradient(0, hz - 110, 0, hz);
        g.addColorStop(0, 'rgba(180,84,108,0)'); g.addColorStop(1, 'rgba(180,84,108,0.3)');
        return g;
      });
      ctx.fillRect(0, hz - 110, viewW, 110);
      // Büro: Pfeiler mit Rundung, Spiegelung im Glas, Brüstung mit Sims
      const p2 = cx * 0.5;
      const pillar = grad('pillar', () => {
        const g = ctx.createLinearGradient(0, 0, 36, 0);
        g.addColorStop(0, '#3b358a'); g.addColorStop(0.3, '#2d2868'); g.addColorStop(1, '#1b1848');
        return g;
      });
      for (let i = Math.floor(p2 / 240) - 1; i < (p2 + viewW) / 240 + 1; i++) {
        const x = i * 240 - p2;
        // schräge Spiegelung auf der Scheibe rechts vom Pfeiler
        ctx.fillStyle = 'rgba(224,231,255,0.035)';
        ctx.beginPath(); ctx.moveTo(x + 70, 18); ctx.lineTo(x + 130, 18); ctx.lineTo(x + 60, hz); ctx.lineTo(x + 0, hz); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x + 145, 18); ctx.lineTo(x + 160, 18); ctx.lineTo(x + 90, hz); ctx.lineTo(x + 75, hz); ctx.fill();
        ctx.save(); ctx.translate(x, 0);
        ctx.fillStyle = pillar; ctx.fillRect(0, 0, 36, gy);
        ctx.fillStyle = 'rgba(15,12,46,0.6)'; ctx.fillRect(36, 0, 3, hz);   // Fensterrahmen
        ctx.fillStyle = 'rgba(15,12,46,0.35)'; ctx.fillRect(-3, 0, 3, hz);
        ctx.restore();
        if (hash(i + 5) > 0.4) {
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(x + 6, gy - 148, 28, 38, 2); ctx.fill();
          ctx.fillStyle = '#e0e7ff';
          rr(x + 4, gy - 150, 28, 38, 2); ctx.fill();
          drawLogo(x + 18, gy - 134, 18, INDIGO, 1.4);
        }
      }
      ctx.fillStyle = grad('beam', () => {
        const g = ctx.createLinearGradient(0, 0, 0, 18);
        g.addColorStop(0, '#1b1848'); g.addColorStop(1, '#2d2868');
        return g;
      });
      ctx.fillRect(0, 0, viewW, 18);
      ctx.fillStyle = 'rgba(15,12,46,0.6)'; ctx.fillRect(0, 18, viewW, 3);
      ctx.fillStyle = grad('wall', () => {
        const g = ctx.createLinearGradient(0, hz, 0, gy);
        g.addColorStop(0, '#2d2868'); g.addColorStop(1, '#1d1a4d');
        return g;
      });
      ctx.fillRect(0, hz, viewW, 50);
      ctx.fillStyle = '#433d9a'; ctx.fillRect(0, hz, viewW, 3);              // Sims, oben angestrahlt
      ctx.fillStyle = 'rgba(10,8,32,0.5)'; ctx.fillRect(0, hz + 3, viewW, 4); // Schatten unter dem Sims
      if (E.xmas) {
        for (let i = Math.floor(p2 / 240) - 1; i < (p2 + viewW) / 240 + 1; i++) {
          const x = i * 240 - p2;
          if (hash(i + 9) > 0.8) {   // Dezember: kleiner Weihnachtsbaum mit Lichterkette vor der Brüstung
            const bx = x + 70;
            ctx.save(); ctx.translate(bx, gy); ctx.scale(1.8, 1.8); ctx.translate(-bx, -gy);   // gut 70 px hoch
            // Topf und Stamm
            ctx.fillStyle = '#4a2a12'; ctx.fillRect(bx - 1.6, gy - 10, 3.2, 5);
            const pot = ctx.createLinearGradient(bx - 5, 0, bx + 5, 0);
            pot.addColorStop(0, '#dc6b4a'); pot.addColorStop(0.5, '#b4472a'); pot.addColorStop(1, '#7c2d12');
            ctx.fillStyle = pot;
            ctx.beginPath(); ctx.moveTo(bx - 5, gy - 6); ctx.lineTo(bx + 5, gy - 6); ctx.lineTo(bx + 3.8, gy); ctx.lineTo(bx - 3.8, gy); ctx.fill();
            ctx.fillStyle = '#e07a57'; ctx.fillRect(bx - 5.6, gy - 7, 11.2, 1.6);
            // Etagen mit hängenden, gewellten Zweigspitzen; Licht von links
            const tiers = [[gy - 8, 15, 14], [gy - 17, 12, 13], [gy - 25, 9, 11], [gy - 32, 6, 9]];
            const leaf = ctx.createLinearGradient(bx - 15, 0, bx + 15, 0);
            leaf.addColorStop(0, '#2f9e55'); leaf.addColorStop(0.45, '#17803d'); leaf.addColorStop(1, '#0d4f26');
            tiers.forEach(([ty, tw, th2], t) => {
              const tier = new Path2D();
              tier.moveTo(bx, ty - th2);
              tier.quadraticCurveTo(bx - tw * 0.45, ty - th2 * 0.45, bx - tw, ty);
              const n = 4;
              for (let k = 0; k < n; k++) {
                const x0 = bx - tw + (2 * tw) * k / n, x1 = bx - tw + (2 * tw) * (k + 1) / n;
                tier.quadraticCurveTo((x0 + x1) / 2, ty + 2.2, x1, ty);
              }
              tier.quadraticCurveTo(bx + tw * 0.45, ty - th2 * 0.45, bx, ty - th2);
              ctx.fillStyle = leaf; ctx.fill(tier);
              ctx.strokeStyle = 'rgba(6,40,20,0.6)'; ctx.lineWidth = 0.5; ctx.stroke(tier);
              // Schatten der Etage darüber
              if (t < tiers.length - 1) {
                ctx.fillStyle = 'rgba(4,30,14,0.35)';
                ctx.beginPath(); ctx.ellipse(bx, tiers[t + 1][0] + 1.2, tiers[t + 1][1] * 0.9, 1.6, 0, 0, Math.PI * 2); ctx.fill();
              }
              // helle Nadelkante links oben
              ctx.strokeStyle = 'rgba(134,239,172,0.35)'; ctx.lineWidth = 0.7;
              ctx.beginPath(); ctx.moveTo(bx - 0.5, ty - th2 + 1); ctx.quadraticCurveTo(bx - tw * 0.45, ty - th2 * 0.45, bx - tw + 1, ty - 0.5); ctx.stroke();
              // Girlande quer über die Etage
              ctx.strokeStyle = 'rgba(250,204,21,0.75)'; ctx.lineWidth = 0.6;
              ctx.beginPath(); ctx.moveTo(bx - tw * 0.7, ty - th2 * 0.3); ctx.quadraticCurveTo(bx, ty - th2 * 0.05, bx + tw * 0.7, ty - th2 * 0.38); ctx.stroke();
            });
            // Kugeln mit Glanzpunkt
            for (let k = 0; k < 7; k++) {
              const [ty, tw] = tiers[k % 4];
              const kx = bx + (hash(i * 5 + k + 70) * 2 - 1) * tw * 0.65, ky = ty - 1.5 - hash(i * 3 + k + 71) * 3;
              ctx.fillStyle = ball(kx, ky, 1.5, '#ffffff', ['#ef4444', '#facc15', '#60a5fa', '#e879f9'][k % 4], '#1e1b4b');
              ctx.beginPath(); ctx.arc(kx, ky, 1.5, 0, Math.PI * 2); ctx.fill();
            }
            // Lichterkette: warme Punkte mit weichem Schein, funkeln versetzt
            for (let k = 0; k < 12; k++) {
              const tw0 = Math.sin(time * 2.2 + k * 2.3);
              if (tw0 < -0.3) continue;
              const [ty, tw, th2] = tiers[k % 4];
              const f = hash(i * 11 + k + 80);
              const lx = bx + (f * 2 - 1) * tw * 0.8, ly = ty - 1 - (1 - Math.abs(f * 2 - 1)) * th2 * 0.55;
              const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, 3);
              lg.addColorStop(0, `rgba(254,240,138,${0.55 * (0.5 + tw0 / 2)})`); lg.addColorStop(1, 'rgba(254,240,138,0)');
              ctx.fillStyle = lg; ctx.fillRect(lx - 3, ly - 3, 6, 6);
              ctx.fillStyle = '#fffbeb'; ctx.fillRect(lx - 0.5, ly - 0.5, 1, 1);
            }
            // Geschenke darunter, erst ab Heiligabend: Anzahl, Größe, Farbe und Platz je Baum zufällig (fest pro Pfeiler)
            const nG = E.gifts ? 1 + Math.floor(hash(i + 31) * 3) : 0;
            for (let k = 0; k < nG; k++) {
              const h0 = hash(i * 13 + k * 5.7 + 40);
              const gw = 5 + hash(i * 7 + k + 41) * 4, gh = 4 + hash(i * 3 + k + 42) * 3;
              const gx = bx - 15 + h0 * 26 - gw / 2;
              const [box, rib] = [['#dc2626', '#fde047'], ['#2563eb', '#f8fafc'], ['#16a34a', '#fca5a5'], ['#facc15', '#dc2626'], ['#a855f7', '#fde047']][Math.floor(hash(i + k * 9 + 43) * 5)];
              ctx.fillStyle = box; ctx.fillRect(gx, gy - gh, gw, gh);
              ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(gx + gw * 0.7, gy - gh, gw * 0.3, gh);   // Schattenseite
              ctx.fillStyle = rib; ctx.fillRect(gx + gw / 2 - 0.5, gy - gh, 1, gh); ctx.fillRect(gx, gy - gh * 0.6, gw, 0.9);
              ctx.beginPath(); ctx.ellipse(gx + gw / 2 - 1.2, gy - gh - 0.8, 1.2, 0.8, 0, 0, Math.PI * 2); ctx.ellipse(gx + gw / 2 + 1.2, gy - gh - 0.8, 1.2, 0.8, 0, 0, Math.PI * 2); ctx.fill();
            }
            // Stern mit Schein auf der Spitze
            const sy0 = gy - 42;
            const sh = ctx.createRadialGradient(bx, sy0, 0, bx, sy0, 7);
            sh.addColorStop(0, 'rgba(253,224,71,0.5)'); sh.addColorStop(1, 'rgba(253,224,71,0)');
            ctx.fillStyle = sh; ctx.fillRect(bx - 7, sy0 - 7, 14, 14);
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            for (let k = 0; k < 10; k++) {
              const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 1.4 : 3.4;
              ctx.lineTo(bx + Math.cos(a) * r, sy0 + Math.sin(a) * r);
            }
            ctx.closePath(); ctx.fill();
            ctx.strokeStyle = '#ca8a04'; ctx.lineWidth = 0.4; ctx.stroke();
            ctx.restore();
          }
        }
      }
    } else if (theme === 1) {
      // Serverraum mit blinkenden LEDs: hintere Reihe im Dunkeln, vordere Racks mit Rundung
      const p0 = cx * 0.2;
      for (let i = Math.floor(p0 / 50) - 1; i < (p0 + viewW) / 50 + 2; i++) {
        const x = i * 50 - p0;
        ctx.fillStyle = '#070d1c';
        ctx.fillRect(x, gy - 170, 44, 170);
        for (let u = 0; u < 16; u++) {
          if (Math.sin(time * (1 + hash(i * 5 + u) * 4) + u * 2) < 0.5) continue;
          ctx.fillStyle = hash(i * 3 + u) > 0.8 ? 'rgba(96,165,250,0.5)' : 'rgba(34,197,94,0.45)';
          ctx.fillRect(x + 34, gy - 164 + u * 10, 2, 2);
        }
      }
      // Deckenleuchten mit Lichtkegel
      const pl = cx * 0.4;
      ctx.fillStyle = grad('cone', () => {
        const g = ctx.createLinearGradient(0, 16, 0, gy);
        g.addColorStop(0, 'rgba(186,230,253,0.12)'); g.addColorStop(1, 'rgba(186,230,253,0)');
        return g;
      });
      for (let i = Math.floor(pl / 280) - 1; i < (pl + viewW) / 280 + 2; i++) {
        const x = i * 280 - pl + 140;
        ctx.beginPath(); ctx.moveTo(x - 30, 18); ctx.lineTo(x + 30, 18); ctx.lineTo(x + 110, gy); ctx.lineTo(x - 110, gy); ctx.fill();
      }
      const p1 = cx * 0.4;
      const rack = grad('rack', () => {
        const g = ctx.createLinearGradient(0, 0, 60, 0);
        g.addColorStop(0, '#273449'); g.addColorStop(0.15, '#162032'); g.addColorStop(0.85, '#0f172a'); g.addColorStop(1, '#070b16');
        return g;
      });
      for (let i = Math.floor(p1 / 70) - 1; i < (p1 + viewW) / 70 + 2; i++) {
        const x = i * 70 - p1;
        ctx.save(); ctx.translate(x, 0);
        ctx.fillStyle = rack; ctx.fillRect(0, gy - 230, 60, 230);
        ctx.restore();
        ctx.fillStyle = '#334155'; ctx.fillRect(x, gy - 234, 60, 4);   // Deckel
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x + 60, gy - 230, 10, 230);   // Gang zwischen den Racks
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = 1;
        for (let u = 0; u < 22; u++) {
          const yy = gy - 224 + u * 10;
          ctx.strokeRect(x + 4, yy, 52, 8);
          const morse = u === 7 && ((i % 5) + 5) % 5 === 2;   // Osterei: diese LED morst "AGP", alle 20 s
          const on = morse ? morseOn() : Math.sin(time * (2 + hash(i * 9 + u) * 6) + u) > 0.2;
          ctx.fillStyle = morse ? (on ? '#fef3c7' : '#1c1917') : on ? (hash(i + u) > 0.85 ? '#f97316' : '#22c55e') : '#064e3b';
          ctx.fillRect(x + 46, yy + 3, 3, 2);
          ctx.fillStyle = on ? '#60a5fa' : '#1e3a8a';
          ctx.fillRect(x + 40, yy + 3, 3, 2);
        }
      }
      // kühle Luft aus dem Doppelboden
      ctx.fillStyle = 'rgba(96,165,250,0.06)';
      ctx.fillRect(0, gy - 90, viewW, 90);
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(0, 0, viewW, 16);
      for (let i = Math.floor(pl / 280) - 1; i < (pl + viewW) / 280 + 2; i++) {
        const x = i * 280 - pl + 140;
        ctx.fillStyle = '#1e293b'; ctx.fillRect(x - 34, 14, 68, 5);
        ctx.fillStyle = '#e0f2fe'; ctx.fillRect(x - 30, 18, 60, 2);
      }
      // rote LED-Uhr, wie sie in Serverräumen hängt: echte Uhrzeit als 7-Segment-Anzeige, Doppelpunkt blinkt
      if (state !== 'title') {   // auf dem Titelbild nicht, dort stört sie den Schriftzug
        const ux = viewW - 120, py = 100, now = new Date();
        // Abhängung: Deckenplatte und zwei dünne Stangen
        ctx.fillStyle = '#273449'; ctx.fillRect(ux - 20, 16, 40, 3);
        ctx.fillStyle = '#334155'; ctx.fillRect(ux - 16, 19, 1.5, py - 19); ctx.fillRect(ux + 14.5, 19, 1.5, py - 19);
        // Gehäuse: Metall mit Lichtkante oben
        const hw = 70, hh = 28, hx = ux - hw / 2;
        const hg = ctx.createLinearGradient(0, py, 0, py + hh);
        hg.addColorStop(0, '#3b4a61'); hg.addColorStop(0.12, '#1f2937'); hg.addColorStop(1, '#0b1220');
        ctx.fillStyle = hg; rr(hx, py, hw, hh, 4); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.stroke();
        // Anzeigefenster, rot getönt
        const wx = hx + 4, wy = py + 4, ww = hw - 8, wh = hh - 8;
        ctx.fillStyle = '#1a0405'; rr(wx, wy, ww, wh, 2); ctx.fill();
        // Ziffern
        const h2 = n => String(n).padStart(2, '0');
        const str = h2(now.getHours()) + h2(now.getMinutes());
        const dw = 9, dh = 14, gap = 3.5, colW = 5;
        let dx = ux - (dw * 4 + gap * 3 + colW) / 2;
        ctx.save();
        ctx.translate(0, py + hh / 2 - dh / 2);
        ctx.transform(1, 0, -0.08, 1, dh * 0.04, 0);   // leicht kursiv wie echte LED-Ziffern
        for (let i = 0; i < 4; i++) {
          seg7(dx, 0, dw, dh, +str[i]);
          dx += dw + gap + (i === 1 ? colW : 0);
          if (i === 1 && now.getMilliseconds() < 500) {
            ctx.fillStyle = '#ff4d4d'; ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 4;
            const cx2 = dx - colW / 2 - gap / 2;
            ctx.fillRect(cx2 - 0.9, dh * 0.3, 1.8, 1.8); ctx.fillRect(cx2 - 0.9, dh * 0.66, 1.8, 1.8);
            ctx.shadowBlur = 0;
          }
        }
        ctx.restore();
        // Glas: schräger Lichtreflex
        ctx.save();
        rr(wx, wy, ww, wh, 2); ctx.clip();
        const gg = ctx.createLinearGradient(wx, wy, wx + ww * 0.6, wy + wh);
        gg.addColorStop(0, 'rgba(255,255,255,0.1)'); gg.addColorStop(0.45, 'rgba(255,255,255,0.03)'); gg.addColorStop(0.46, 'rgba(255,255,255,0)');
        ctx.fillStyle = gg; ctx.fillRect(wx, wy, ww, wh);
        ctx.restore();
      }
    } else if (theme === 2) {
      // Archiv mit Regalen voller Ordner
      const p1 = cx * 0.35;
      const cols = ['#1d4ed8', '#b91c1c', '#15803d', '#a16207', INDIGO, '#64748b'];
      for (let i = Math.floor(p1 / 130) - 1; i < (p1 + viewW) / 130 + 2; i++) {
        const x = i * 130 - p1;
        ctx.fillStyle = '#3b2412';
        ctx.fillRect(x, gy - 240, 120, 240);
        for (let r = 0; r < 4; r++) {
          const sy = gy - 230 + r * 58;
          for (let f = 0; f < 9; f++) {
            ctx.fillStyle = cols[Math.floor(hash(i * 17 + r * 5 + f) * cols.length)];
            const fh = 40 + hash(i + r + f) * 8;
            ctx.fillRect(x + 6 + f * 12, sy + 48 - fh, 10, fh);
            ctx.fillStyle = 'rgba(0,0,0,0.3)';                       // gerundeter Rücken: Schattenkante rechts
            ctx.fillRect(x + 13 + f * 12, sy + 48 - fh, 3, fh);
            ctx.fillStyle = 'rgba(255,255,255,0.15)';
            ctx.fillRect(x + 7 + f * 12, sy + 48 - fh, 2, fh);
            ctx.fillStyle = 'rgba(255,255,255,0.7)';
            ctx.fillRect(x + 8 + f * 12, sy + 48 - fh + 8, 6, 9);
          }
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(x, sy - 10, 120, 6);                          // Schatten unter dem Brett darüber
          ctx.fillStyle = '#5c3a1c';
          ctx.fillRect(x, sy + 48, 120, 6);
          ctx.fillStyle = '#7a5230';
          ctx.fillRect(x, sy + 48, 120, 1.5);
        }
        ctx.fillStyle = '#2a190b';
        ctx.fillRect(x, gy - 240, 4, 240); ctx.fillRect(x + 116, gy - 240, 4, 240);   // Seitenwangen
      }
      // abdunkeln, damit Spielfiguren vor den bunten Regalen gut lesbar bleiben
      ctx.fillStyle = 'rgba(28,16,8,0.55)';
      ctx.fillRect(0, 0, viewW, gy);
      if (E.halloween) {   // letzte Oktoberwoche: leuchtende Kürbisse oben auf manchen Regalen
        for (let i = Math.floor(p1 / 130) - 1; i < (p1 + viewW) / 130 + 2; i++) {
          if (hash(i + 600) < 0.45) continue;
          const kx = i * 130 - p1 + 30 + hash(i + 601) * 60, ky = gy - 249;
          ctx.fillStyle = ball(kx, ky, 10, '#fdba74', '#ea580c', '#9a3412');
          ctx.beginPath(); ctx.ellipse(kx, ky, 11, 8.5, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#3f6212'; ctx.fillRect(kx - 1, ky - 12, 2.4, 4);
          ctx.fillStyle = `rgba(254,240,138,${0.75 + 0.25 * Math.sin(time * 9 + i)})`;
          ctx.beginPath(); ctx.moveTo(kx - 6, ky - 1); ctx.lineTo(kx - 3, ky - 5); ctx.lineTo(kx - 1, ky - 1);
          ctx.moveTo(kx + 1, ky - 1); ctx.lineTo(kx + 3, ky - 5); ctx.lineTo(kx + 6, ky - 1);
          ctx.moveTo(kx - 6, ky + 2); ctx.lineTo(kx + 6, ky + 2); ctx.lineTo(kx + 3, ky + 5.5); ctx.lineTo(kx, ky + 3.5); ctx.lineTo(kx - 3, ky + 5.5); ctx.fill();
        }
      }
      // Pendelleuchten mit warmem Lichtkegel
      const pl = cx * 0.35;
      for (let i = Math.floor(pl / 320) - 1; i < (pl + viewW) / 320 + 2; i++) {
        const x = i * 320 - pl + 60;
        ctx.fillStyle = grad('lamp', () => {
          const g = ctx.createLinearGradient(0, 40, 0, gy);
          g.addColorStop(0, 'rgba(253,186,116,0.2)'); g.addColorStop(1, 'rgba(253,186,116,0)');
          return g;
        });
        ctx.beginPath(); ctx.moveTo(x - 12, 44); ctx.lineTo(x + 12, 44); ctx.lineTo(x + 100, gy); ctx.lineTo(x - 100, gy); ctx.fill();
        ctx.strokeStyle = '#1c1008'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 32); ctx.stroke();
        ctx.fillStyle = ball(x, 38, 14, '#4d7c0f', '#14532d', '#052e16');
        ctx.beginPath(); ctx.moveTo(x - 14, 44); ctx.quadraticCurveTo(x - 12, 30, x, 30); ctx.quadraticCurveTo(x + 12, 30, x + 14, 44); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fef3c7'; ctx.beginPath(); ctx.ellipse(x, 44, 11, 2.4, 0, 0, Math.PI * 2); ctx.fill();
      }
      // Uhr
      const ux = viewW - 120, uy = 60;
      ctx.fillStyle = '#f5f5f4';
      ctx.beginPath(); ctx.arc(ux, uy, 18, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3b2412'; ctx.lineWidth = 3; ctx.stroke();
      // echte Uhrzeit: Stunden- und Minutenzeiger
      const now = new Date(), TAU = Math.PI * 2;
      const min = now.getMinutes() + now.getSeconds() / 60;
      const hand = (frac, len) => { const a = frac * TAU - Math.PI / 2; ctx.moveTo(ux, uy); ctx.lineTo(ux + Math.cos(a) * len, uy + Math.sin(a) * len); };
      ctx.lineWidth = 2.5; ctx.beginPath(); hand((now.getHours() % 12 + min / 60) / 12, 8); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); hand(min / 60, 13); ctx.stroke();
    } else {
      // Quellcode-Regen: hinten klein und blass, vorne groß
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 8px ui-monospace, Menlo, Consolas, monospace';
      const p0 = cx * 0.12;
      for (let i = Math.floor(p0 / 12) - 1; i < (p0 + viewW) / 12 + 1; i++) {
        const x = i * 12 - p0;
        const head = ((time * (18 + hash(i + 40) * 30) + hash(i + 41) * 900) % (viewH + 200)) - 100;
        for (let k = 0; k < 6; k++) {
          const y = head - k * 9;
          if (y < -10 || y > viewH) continue;
          ctx.fillStyle = `rgba(34,197,94,${0.16 - k * 0.025})`;
          ctx.fillText(GLYPHS[Math.floor(hash(i * 11 + k + Math.floor(time * 3)) * GLYPHS.length)], x, y);
        }
      }
      // Perspektivgitter als Boden: Querlinien rücken zum Horizont zusammen, Längslinien laufen im Fluchtpunkt zusammen
      const gh = gy - 70, vx = viewW / 2;   // niedriger Horizont = flach liegender Boden
      ctx.strokeStyle = grad('grid', () => {
        const g = ctx.createLinearGradient(0, gh, 0, gy);
        g.addColorStop(0, 'rgba(74,222,128,0)'); g.addColorStop(1, 'rgba(74,222,128,0.2)');
        return g;
      });
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let k = 1; k <= 8; k++) { const y = gh + (gy - gh) * (k / 8) ** 2; ctx.moveTo(0, y); ctx.lineTo(viewW, y); }
      const off = ((cx * 0.3) % 60 + 60) % 60;
      for (let xg = -viewW * 3 - off; xg < viewW * 4; xg += 60) { ctx.moveTo(vx + (xg - vx) * 0.3, gh); ctx.lineTo(xg, gy); }
      ctx.stroke();
      ctx.fillStyle = grad('codeglow', () => {
        const g = ctx.createLinearGradient(0, gy - 160, 0, gy);
        g.addColorStop(0, 'rgba(34,197,94,0)'); g.addColorStop(1, 'rgba(34,197,94,0.12)');
        return g;
      });
      ctx.fillRect(0, gy - 160, viewW, 160);
      ctx.font = '700 12px ui-monospace, Menlo, Consolas, monospace';
      const p1 = cx * 0.3;
      for (let i = Math.floor(p1 / 18) - 1; i < (p1 + viewW) / 18 + 1; i++) {
        const x = i * 18 - p1;
        const sp = 30 + hash(i) * 60;
        const head = ((time * sp + hash(i + 3) * 900) % (viewH + 200)) - 100;
        for (let k = 0; k < 9; k++) {
          const y = head - k * 14;
          if (y < -10 || y > viewH) continue;
          ctx.fillStyle = k === 0 ? 'rgba(187,247,208,0.45)' : `rgba(34,197,94,${0.28 - k * 0.028})`;
          ctx.fillText(GLYPHS[Math.floor(hash(i * 13 + k + Math.floor(time * 4)) * GLYPHS.length)], x, y);
        }
      }
      // ab und zu leuchtet eine echte Codezeile auf: wird getippt, glüht kurz, verblasst
      ctx.font = '700 13px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'left';
      const tt = time / 3.2, seed = Math.floor(tt), ph = tt - seed;
      if (state !== 'title' && hash(seed + 70) >= 0.7) {   // nur im Spiel, in ~30 % der Takte, also etwa alle 10 s
        const line = hash(seed + 74) > 0.88 ? EGG_LINES[Math.floor(hash(seed + 75) * 2)] : CODE_LINES[Math.floor(hash(seed + 71) * CODE_LINES.length)];
        const n = Math.min(line.length, Math.floor(line.length * ph * 3));
        const a = Math.min(1, ph * 4) * Math.min(1, (1 - ph) * 3);
        const lx = 20 + hash(seed + 72) * Math.max(0, viewW - 40 - line.length * 8);
        const ly = 70 + hash(seed + 73) * Math.max(0, gy - 200);
        ctx.shadowColor = '#4ade80'; ctx.shadowBlur = 10;
        ctx.fillStyle = `rgba(187,247,208,${0.75 * a})`;
        ctx.fillText(line.slice(0, n) + (n < line.length && ph * 6 % 1 < 0.5 ? '_' : ''), lx, ly);
        ctx.shadowBlur = 0;
      }
      ctx.textAlign = 'center';
    }
    if (E.fri13) {   // Freitag, der 13.: alle 40 s kreuzt eine schwarze Katze den Weg
      const ct = time % 40;
      if (ct < 9) drawCat(viewW + 30 - ct / 9 * (viewW + 60), gy, time);
    }
    // Vignette: Ränder leicht abdunkeln, lenkt den Blick zur Mitte
    ctx.fillStyle = grad('vig', () => {
      const r = Math.hypot(viewW, viewH) / 2;
      const g = ctx.createRadialGradient(viewW / 2, viewH * 0.45, r * 0.45, viewW / 2, viewH * 0.45, r);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.35)');
      return g;
    });
    ctx.fillRect(0, 0, viewW, viewH);
    // Tiefe unter dem Boden
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, gy + 6, viewW, viewH - gy);
  }

  function drawGround(s, bottom, theme) {
    const { x, y, w } = s;
    const h = bottom - y + 30;
    // Muster nur im sichtbaren Teil zeichnen (Bodenstücke sind oft viel breiter als der Bildschirm);
    // Raster am Stück ausgerichtet, damit nichts beim Scrollen springt
    const m = ctx.getTransform(), vl = -m.e / m.a - 10, vr = (cv.width - m.e) / m.a + 10;
    const from = st => x + Math.max(0, Math.floor((vl - x) / st) * st);
    const vgrad = (c0, c1, y0, y1) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; };
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y - 2, w, h + 2); ctx.clip();
    if (theme === 0) {
      // Büro: Teppichfliesen auf der Betondecke
      ctx.fillStyle = vgrad('#3a4258', '#141826', y + 12, y + 100);
      rr(x, y, w, h, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.05)';   // Betonkörnung
      for (let i = from(7); i < vr; i += 7) for (let r = 0; r < 5; r++) if (hash(i * 0.31 + r * 9.7) > 0.62) ctx.fillRect(i + hash(i + r) * 5, y + 18 + r * 11, 2, 2);
      ctx.fillStyle = '#545e7c'; rr(x, y, w, 12, 4); ctx.fill();
      ctx.fillStyle = '#7480a3'; ctx.fillRect(x + 2, y, w - 4, 2);
      for (let i = from(4); i < vr; i += 4) {   // Flor
        const k = hash(i * 0.7 + 3);
        ctx.fillStyle = k > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(i, y + 3 + Math.floor(k * 7), 2, 2);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      for (let i = from(48) + 48; i < vr; i += 48) ctx.fillRect(i, y + 2, 1, 10);   // Fliesenfugen
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(x, y + 12, w, 3);
    } else if (theme === 1) {
      // Doppelboden: Platten auf Stelzen, darunter Kabel
      ctx.fillStyle = vgrad('#0b1220', '#020617', y + 30, y + 120);
      ctx.fillRect(x, y + 28, w, h - 28);
      for (let i = from(30); i < vr; i += 30) {
        ctx.fillStyle = '#1e293b'; ctx.fillRect(i + 13, y + 30, 4, 58);
        ctx.fillStyle = '#334155'; ctx.fillRect(i + 9, y + 30, 12, 3); ctx.fillRect(i + 10, y + 86, 10, 3);
      }
      ctx.lineWidth = 2.5;
      for (const [c, dy, k] of [['#1d4ed8', 42, 1], ['#b45309', 50, 2], ['#15803d', 58, 3]]) {
        ctx.strokeStyle = c; ctx.beginPath();
        for (let i = from(90); i < vr; i += 90) { ctx.moveTo(i, y + dy); ctx.quadraticCurveTo(i + 45, y + dy + 6 + k * 3, i + 90, y + dy); }
        ctx.stroke();
      }
      ctx.fillStyle = vgrad('#64748b', '#3f4b5e', y, y + 28);
      ctx.fillRect(x, y, w, 28);
      for (let i = from(30); i < vr; i += 30) {
        ctx.fillStyle = 'rgba(203,213,225,0.5)'; ctx.fillRect(i + 1, y, 28, 2);      // Kante oben
        ctx.fillStyle = 'rgba(203,213,225,0.15)'; ctx.fillRect(i + 1, y + 2, 1, 24);
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(i + 1, y + 25, 29, 3);      // Kante unten
        ctx.fillStyle = '#0f172a'; ctx.fillRect(i, y, 1, 28);                         // Fuge
        if (hash(i * 0.11 + 7) > 0.55) {                                              // Lochplatte
          ctx.fillStyle = '#1e293b';
          for (let d = 0; d < 15; d++) ctx.fillRect(i + 6 + (d % 5) * 4, y + 7 + Math.floor(d / 5) * 5, 2, 2);
        }
      }
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x, y + 28, w, 3);
    } else if (theme === 2) {
      // Parkett: Dielen mit Farbstreuung und Maserung, lackierte Kante; darunter der Balken
      ctx.fillStyle = vgrad('#3b1d0a', '#140a03', y + 40, y + 120);
      ctx.fillRect(x, y + 38, w, h - 38);
      for (let r = 0; r < 4; r++) {
        const yy = y + 4 + r * 9;
        for (let i = from(44) - (r % 2) * 22; i < vr; i += 44) {
          const k = hash(i * 0.13 + r * 3.3);
          ctx.fillStyle = `hsl(${22 + k * 10}, ${58 + k * 14}%, ${27 + k * 10}%)`;
          ctx.fillRect(i, yy, 44, 9);
          ctx.strokeStyle = 'rgba(50,20,4,0.35)'; ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.moveTo(i + 3, yy + 3 + k * 3); ctx.quadraticCurveTo(i + 22, yy + 1 + k * 5, i + 41, yy + 4 + k * 2); ctx.stroke();
          ctx.fillStyle = 'rgba(255,220,180,0.12)'; ctx.fillRect(i + 1, yy, 42, 1);
          ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(i, yy, 1, 9);
        }
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x, yy + 8, w, 1);
      }
      ctx.fillStyle = '#b8682a'; ctx.fillRect(x, y, w, 4);
      ctx.fillStyle = 'rgba(255,236,210,0.45)'; ctx.fillRect(x, y, w, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x, y + 40, w, 3);
    } else {
      // Quellcode: Editor-Zeilen mit Syntaxfarben, leuchtende Oberkante
      ctx.fillStyle = vgrad('#063a1d', '#010d06', y, y + 90);
      rr(x, y, w, h, 4); ctx.fill();
      const TOK = ['rgba(34,197,94,0.5)', 'rgba(134,239,172,0.45)', 'rgba(56,189,248,0.4)', 'rgba(250,204,21,0.35)', 'rgba(244,114,182,0.35)'];
      for (let r = 0; r < 4; r++) {
        let cx = x + 8 + Math.floor(hash(s.seed + r * 5) * 3) * 12;   // Einrückung
        while (cx < x + w - 20) {
          const lw = 10 + hash(s.seed + r * 7 + cx) * 40;
          if (cx + lw > x + w - 8) break;
          if (cx + lw > vl && cx < vr) {
            ctx.fillStyle = TOK[Math.floor(hash(s.seed + r * 13 + cx * 0.7) * TOK.length)];
            ctx.fillRect(cx, y + 9 + r * 10, lw, 4);
          }
          cx += lw + 8;
        }
      }
      ctx.shadowColor = GREEN; ctx.shadowBlur = 10;
      ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 2, y + 1); ctx.lineTo(x + w - 2, y + 1); ctx.stroke();
      ctx.shadowBlur = 0;
    }
    // Stirnseiten an Abgründen: links etwas Licht, rechts Schatten
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(x, y + 2, 2, h);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + w - 3, y + 2, 3, h);
    ctx.restore();
  }

  function drawBlock(s, theme) {
    const { x, y, w, h } = s;
    const v = hash(s.seed) > 0.5;   // zwei Varianten je Theme
    const vg = (y0, y1, ...cols) => { const g = ctx.createLinearGradient(0, y0, 0, y1); cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c)); return g; };
    const hg = (x0, x1, ...cols) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c)); return g; };
    // Kontaktschatten am Boden
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(x + w / 2 + 3, y + h + 1, w / 2 + 5, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    if (theme === 0) {
      if (v) {
        // Aktenschrank aus Blech: Licht von links, Schubladen mit Kante, Griff und Etikett
        ctx.fillStyle = hg(x, x + w, '#e2e8f0', '#a8b4c6', '#7c8aa0');
        rr(x, y, w, h + 4, 3); ctx.fill();
        ctx.fillStyle = 'rgba(15,23,42,0.25)'; ctx.fillRect(x + w - 5, y + 3, 5, h);          // Seitenwand
        ctx.fillStyle = vg(y, y + 4, '#f8fafc', '#cbd5e1'); rr(x, y, w, 4, 2); ctx.fill();     // Deckel
        const n = Math.max(1, Math.round(h / 22)), dh = (h - 6) / n;
        for (let i = 0; i < n; i++) {
          const dy = y + 5 + i * dh;
          ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(x + 4, dy, w - 11, 1.2);      // Kante oben im Licht
          ctx.fillStyle = 'rgba(30,41,59,0.45)'; ctx.fillRect(x + 4, dy + dh - 2.5, w - 11, 1.5); // Fuge unten
          const cx = x + (w - 5) / 2, hy = dy + dh * 0.55;
          ctx.fillStyle = '#f8fafc'; ctx.fillRect(cx - 6, dy + dh * 0.2, 12, Math.min(5, dh * 0.22));   // Etikett
          ctx.fillStyle = 'rgba(15,23,42,0.35)'; rr(cx - 7, hy + 1.5, 14, 3.5, 1.5); ctx.fill();
          ctx.fillStyle = vg(hy, hy + 3.5, '#f1f5f9', '#64748b'); rr(cx - 7, hy, 14, 3.5, 1.5); ctx.fill();   // Griff
        }
        ctx.fillStyle = '#334155'; ctx.fillRect(x + 2, y + h - 1, w - 4, 3);                   // Sockel
      } else {
        // Umzugskartons: Kraftpapier, Klebeband, Griffloch, Etikett
        const n = Math.max(1, Math.round(h / 22)), bh = h / n;
        for (let i = n - 1; i >= 0; i--) {
          const by = y + i * bh, ox = (hash(s.seed + i) - 0.5) * 4, bw = w - 2;
          ctx.fillStyle = hg(x + ox, x + ox + bw, '#e0b47c', '#c8935a', '#a8743f');
          ctx.fillRect(x + ox, by, bw, bh);
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + ox, by + bh - 1.5, bw, 1.5);
          ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x + ox, by, bw, 1);
          ctx.fillStyle = 'rgba(214,180,120,0.8)'; ctx.fillRect(x + ox + bw / 2 - 3, by, 6, Math.min(8, bh * 0.4));   // Klebeband
          if (bh > 16) { ctx.fillStyle = '#5b3a1a'; rr(x + ox + bw * 0.62, by + bh * 0.3, 10, 3.5, 1.75); ctx.fill(); }   // Griffloch
          ctx.fillStyle = '#fafaf9'; ctx.fillRect(x + ox + 5, by + bh * 0.5, 14, Math.min(8, bh * 0.35));                 // Etikett
          ctx.fillStyle = 'rgba(30,41,59,0.5)'; ctx.fillRect(x + ox + 7, by + bh * 0.5 + 2.5, 9, 1);
        }
      }
    } else if (theme === 1) {
      if (v) {
        // Server-Rack: Rahmen mit Licht von links, Einschübe mit Lüftung und LEDs, Glastür-Spiegelung
        ctx.fillStyle = hg(x, x + w, '#334155', '#1e293b', '#0f172a');
        rr(x, y, w, h + 4, 3); ctx.fill();
        ctx.fillStyle = vg(y, y + 4, '#64748b', '#334155'); rr(x, y, w, 4, 2); ctx.fill();
        for (let u = 0; y + 6 + u * 9 < y + h - 4; u++) {
          const yy = y + 6 + u * 9;
          ctx.fillStyle = vg(yy, yy + 7, '#374151', '#111827'); ctx.fillRect(x + 4, yy, w - 8, 7);
          ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x + 4, yy, w - 8, 1);
          ctx.fillStyle = '#030712'; for (let i = x + 7; i < x + w - 22; i += 3) ctx.fillRect(i, yy + 2.5, 1.5, 2.5);
          const on = Math.sin(time * (3 + hash(s.seed + u) * 5) + u) > 0;
          ctx.fillStyle = on ? '#22c55e' : '#14532d'; ctx.fillRect(x + w - 10, yy + 2, 3, 3);
          ctx.fillStyle = on && hash(s.seed * 3 + u) > 0.8 ? '#ef4444' : '#1d4ed8'; ctx.fillRect(x + w - 16, yy + 2, 3, 3);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.beginPath(); ctx.moveTo(x + w * 0.2, y + 4); ctx.lineTo(x + w * 0.45, y + 4); ctx.lineTo(x + w * 0.15, y + h); ctx.lineTo(x + 3, y + h); ctx.lineTo(x + 3, y + h * 0.6); ctx.fill();
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5; rr(x, y, w, h + 4, 3); ctx.stroke();
      } else {
        // Klimagerät: helles Gehäuse, drehender Lüfter hinter Gitter, Display mit Temperatur
        ctx.fillStyle = hg(x, x + w, '#f1f5f9', '#cbd5e1', '#94a3b8');
        rr(x, y, w, h + 4, 3); ctx.fill();
        ctx.fillStyle = 'rgba(15,23,42,0.2)'; ctx.fillRect(x + w - 4, y + 3, 4, h);
        ctx.fillStyle = '#0f172a'; rr(x + 5, y + 4, 22, 9, 2); ctx.fill();
        ctx.font = '700 7px ui-monospace, Menlo, Consolas, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#38bdf8'; ctx.fillText('21°C', x + 7, y + 8.8);
        const r = Math.min(w * 0.36, (h - 18) / 2), fx = x + w / 2 - 1, fy = y + 16 + r;
        if (r > 5) {
          ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(fx, fy, r, 0, Math.PI * 2); ctx.fill();
          ctx.save(); ctx.translate(fx, fy); ctx.rotate(time * 14);
          ctx.fillStyle = '#64748b';
          for (let i = 0; i < 5; i++) { ctx.rotate(Math.PI * 2 / 5); ctx.beginPath(); ctx.ellipse(r * 0.45, 0, r * 0.45, r * 0.17, 0.5, 0, Math.PI * 2); ctx.fill(); }
          ctx.restore();
          ctx.strokeStyle = 'rgba(203,213,225,0.8)'; ctx.lineWidth = 0.8;
          ctx.beginPath(); for (const k of [0.35, 0.7, 1]) { ctx.moveTo(fx + r * k, fy); ctx.arc(fx, fy, r * k, 0, Math.PI * 2); } ctx.stroke();
          ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(fx, fy, r * 0.15, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(30,41,59,0.5)';
        for (let i = x + 6; i < x + w - 8; i += 4) ctx.fillRect(i, y + h - 5, 2, 4);
      }
    } else if (theme === 2) {
      if (v) {
        // liegende Ordner gestapelt: Deckel mit Verlauf, Seitenblock, leicht versetzt
        const cols = [['#3b82f6', '#1e3a8a'], ['#ef4444', '#7f1d1d'], ['#22c55e', '#14532d'], ['#eab308', '#713f12'], ['#818cf8', '#3730a3']];
        for (let yy = y, i = 0; yy < y + h; yy += 8, i++) {
          const c = cols[Math.floor(hash(s.seed + i) * cols.length)], off = (hash(s.seed + i * 3) - 0.5) * 6;
          ctx.fillStyle = vg(yy, yy + 8, c[0], c[1]); rr(x + off, yy, w, 8, 1.5); ctx.fill();
          ctx.fillStyle = '#f5f0e1'; ctx.fillRect(x + off + 6, yy + 2, w - 8, 4);
          ctx.fillStyle = 'rgba(120,90,40,0.35)'; ctx.fillRect(x + off + 6, yy + 3.5, w - 8, 0.6);
          ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x + off + 1, yy + 0.5, w - 2, 0.8);
        }
      } else {
        // Archivkartons mit Deckel, Griffloch und Jahreszahl
        const n = Math.max(1, Math.round(h / 24)), bh = h / n;
        for (let i = n - 1; i >= 0; i--) {
          const by = y + i * bh, ox = (hash(s.seed + i * 5) - 0.5) * 4;
          ctx.fillStyle = hg(x + ox, x + ox + w, '#f5f5f4', '#d6d3d1', '#a8a29e'); ctx.fillRect(x + ox, by, w, bh);
          ctx.fillStyle = vg(by, by + 5, '#e7e5e4', '#a8a29e'); ctx.fillRect(x + ox - 1, by, w + 2, Math.min(5, bh * 0.25));   // Deckel
          ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x + ox, by + Math.min(5, bh * 0.25), w, 1);
          if (bh > 14) { ctx.fillStyle = '#44403c'; rr(x + ox + w / 2 - 6, by + bh * 0.38, 12, 3.5, 1.75); ctx.fill(); }
          ctx.font = '700 7px ui-monospace, Menlo, Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = '#57534e'; ctx.fillText(String(2019 + Math.floor(hash(s.seed + i) * 7)), x + ox + w / 2, by + bh * 0.72);
          ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(x + ox, by + bh - 1, w, 1);
        }
      }
    } else {
      // Code-Block: dunkles Glas, leuchtender Rand, Symbol mit Glühen, Zeilen in Syntaxfarben
      ctx.fillStyle = vg(y, y + h, '#0b3a20', '#031a0c');
      rr(x, y, w, h + 6, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(x + 3, y + 2, w - 6, 2, 1); ctx.fill();
      ctx.shadowColor = GREEN; ctx.shadowBlur = 10;
      ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 2; rr(x, y, w, h + 6, 6); ctx.stroke();
      ctx.font = '900 18px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#bbf7d0';
      ctx.fillText(v ? '{ }' : '</>', x + w / 2, y + Math.min(h / 2, 18));
      ctx.shadowBlur = 0;
      const TOK = ['#86efac', '#38bdf8', '#facc15', '#f472b6'];
      for (let yy = y + 32, r = 0; yy < y + h - 4; yy += 8, r++) {
        const ind = Math.floor(hash(s.seed + r * 3) * 2) * 6;
        ctx.fillStyle = TOK[Math.floor(hash(s.seed + yy) * TOK.length)]; ctx.globalAlpha = 0.6;
        rr(x + 8 + ind, yy, (w - 16 - ind) * (0.4 + hash(s.seed + yy) * 0.6), 3, 1.5); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // zweite Plattform-Variante je Theme; welche kommt, entscheidet der Seed der Plattform
  function drawPlatAlt(s, theme) {
    const { x, y, w, h } = s;
    const vgrad = (y0, y1, ...cols) => {
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c));
      return g;
    };
    if (theme === 0) {
      // Glasregal: Milchglas mit heller Kante und Spiegelung, Chromhalter an den Enden
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; rr(x + 6, y + h, w - 12, 3, 1.5); ctx.fill();
      ctx.fillStyle = vgrad(y, y + h, 'rgba(219,234,254,0.55)', 'rgba(147,197,253,0.3)');
      rr(x, y + 1, w, h - 2, 1); ctx.fill();
      ctx.fillStyle = 'rgba(147,197,253,0.35)'; ctx.fillRect(x, y + h - 4, w, 3);   // dicke Glaskante, leicht grünlich-blau
      ctx.strokeStyle = 'rgba(239,246,255,0.85)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 2, y + 1.5); ctx.lineTo(x + w - 2, y + 1.5); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (const k of [0.25, 0.32, 0.7]) { ctx.beginPath(); ctx.moveTo(x + w * k, y + 2); ctx.lineTo(x + w * k + 6, y + 2); ctx.lineTo(x + w * k + 1, y + h - 4); ctx.lineTo(x + w * k - 5, y + h - 4); ctx.fill(); }
      for (const ex of [x - 1, x + w - 7]) {
        ctx.fillStyle = vgrad(y, y + h, '#f1f5f9', '#64748b', '#cbd5e1');
        rr(ex, y + 1, 8, h - 2, 2); ctx.fill();
        ctx.fillStyle = 'rgba(15,23,42,0.4)'; ctx.fillRect(ex + 2, y + h / 2 - 0.5, 4, 1);
      }
    } else if (theme === 1) {
      // herausgezogener 1U-Server: Blechfront mit Lüftungsschlitzen, Laufwerken, LEDs und Griffen
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(x + 4, y + h, w - 8, 3, 1.5); ctx.fill();
      ctx.fillStyle = vgrad(y, y + h, '#94a3b8', '#475569', '#334155');
      rr(x, y, w, h, 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x + 2, y + 0.5, w - 4, 1);
      ctx.fillStyle = '#1e293b';
      for (let i = x + 12; i < x + w * 0.45; i += 4) ctx.fillRect(i, y + 4, 2, h - 8);   // Lüftung
      const bays = Math.max(1, Math.floor((w * 0.4) / 13));
      for (let i = 0; i < bays; i++) {                                                     // Laufwerke
        const bx = x + w * 0.5 + i * 13;
        ctx.fillStyle = '#0f172a'; ctx.fillRect(bx, y + 3.5, 11, h - 7);
        ctx.fillStyle = Math.sin(time * (4 + hash(s.seed + i) * 6) + i) > 0 ? '#22c55e' : '#14532d';
        ctx.fillRect(bx + 8, y + 5, 2, 2);
      }
      for (const ex of [x + 1, x + w - 7]) {                                               // Griffe
        ctx.fillStyle = vgrad(y, y + h, '#e2e8f0', '#64748b');
        rr(ex, y + 2, 6, h - 4, 1.5); ctx.fill();
        ctx.fillStyle = '#334155'; ctx.fillRect(ex + 2, y + 4, 2, h - 8);
      }
    } else if (theme === 2) {
      // zwei liegende Leitz-Ordner übereinander, Rücken mit Etikett und Griffloch
      const half = h / 2, cols = [['#1d4ed8', '#1e3a8a'], ['#15803d', '#14532d']];
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; rr(x + 4, y + h - 1, w - 6, 4, 2); ctx.fill();
      for (let i = 0; i < 2; i++) {
        const by = y + i * half, ox = i ? 3 : 0, bw = w - 3;
        ctx.fillStyle = vgrad(by, by + half, ...cols[(i + Math.floor(hash(s.seed) * 2)) % 2]);
        rr(x + ox, by, bw, half, 2); ctx.fill();
        ctx.fillStyle = '#fafaf9'; ctx.fillRect(x + ox + bw * 0.3, by + 2, bw * 0.3, half - 4);       // Etikett
        ctx.fillStyle = 'rgba(30,41,59,0.5)'; ctx.fillRect(x + ox + bw * 0.33, by + half / 2 - 0.5, bw * 0.2, 1);
        ctx.fillStyle = '#0c0a09'; ctx.beginPath(); ctx.arc(x + ox + bw * 0.8, by + half / 2, 2, 0, Math.PI * 2); ctx.fill();   // Griffloch
        ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x + ox + 2, by + 0.6, bw - 4, 1);
      }
    } else {
      // Terminal-Fenster: Titelleiste mit drei Punkten, Prompt mit blinkendem Cursor
      ctx.save(); ctx.translate(x + w / 2, y + h + 2); ctx.scale(w / 2, 12);
      const ug = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      ug.addColorStop(0, 'rgba(34,197,94,0.25)'); ug.addColorStop(1, 'rgba(34,197,94,0)');
      ctx.fillStyle = ug; ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#020617'; rr(x, y, w, h, 4); ctx.fill();
      ctx.fillStyle = '#1e293b'; rr(x, y, w, 5, 4); ctx.fill(); ctx.fillRect(x, y + 3, w, 2);
      ['#ef4444', '#eab308', '#22c55e'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + 5 + i * 5, y + 2.5, 1.4, 0, Math.PI * 2); ctx.fill(); });
      ctx.strokeStyle = 'rgba(74,222,128,0.7)'; ctx.lineWidth = 1; rr(x, y, w, h, 4); ctx.stroke();
      const cmd = ['$ git push', '$ npm test', '$ audit', '$ deploy'][Math.floor(hash(s.seed + 2) * 4)];
      ctx.font = '700 8px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      // Prompt mit der echten Uhrzeit davor, wie in vielen Shells
      const now = new Date(), hm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + ' ';
      const tw = ctx.measureText(hm).width;
      const line = tw + ctx.measureText(cmd).width + 12 < w ? cmd : '$';   // schmales Fenster: leerer Prompt
      const cw = ctx.measureText(line).width;
      ctx.fillStyle = '#64748b'; ctx.fillText(hm, x + 5, y + 10.5);
      ctx.fillStyle = '#4ade80'; ctx.fillText(line, x + 5 + tw, y + 10.5);
      if (time % 1 < 0.5) ctx.fillRect(x + 6 + tw + cw + (line === '$' ? 2 : 0), y + 7, 4, 7);
    }
  }

  function drawPlat(s, theme) {
    if (hash(s.seed + 5) > 0.5) return drawPlatAlt(s, theme);
    const { x, y, w, h } = s;
    const vgrad = (y0, y1, ...cols) => {
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c));
      return g;
    };
    if (theme === 0) {
      // schwebendes Wandregal: Holzbrett mit Oberseite und Maserung, weicher Schatten an der Wand
      ctx.save(); ctx.translate(x + w / 2, y + h + 3); ctx.scale(w / 2, 7);
      const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      sg.addColorStop(0, 'rgba(0,0,0,0.35)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = vgrad(y + 5, y + h, '#b45309', '#7c3a0a');
      rr(x, y + 4, w, h - 4, 2); ctx.fill();
      ctx.fillStyle = vgrad(y, y + 5, '#f0a050', '#d97706');                              // Oberseite im Licht
      rr(x, y, w, 5.5, 2); ctx.fill();
      ctx.strokeStyle = 'rgba(69,26,3,0.35)'; ctx.lineWidth = 0.8;
      for (let i = 0; i < 2; i++) {
        const gy = y + 8 + i * 3.5, k = hash(s.seed + i);
        ctx.beginPath(); ctx.moveTo(x + 4, gy); ctx.bezierCurveTo(x + w * 0.3, gy - 1.5 + k * 3, x + w * 0.7, gy + 1.5 - k * 3, x + w - 4, gy); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + 3, y + 0.5, w - 6, 1);
    } else if (theme === 1) {
      // Kabeltrasse aus Gitterdraht, an Gewindestangen von der Decke
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5;
      for (const k of [0.15, 0.85]) { ctx.beginPath(); ctx.moveTo(x + w * k, y - 400); ctx.lineTo(x + w * k, y + 2); ctx.stroke(); }
      const cc = ['#2563eb', '#eab308', '#dc2626', GREEN];
      // ein paar Kabel quellen am Ende aus der Trasse und hängen mit Stecker herunter (Seite je Trasse)
      const side = hash(s.seed + 9) > 0.5 ? 1 : -1, ex = side > 0 ? x + w - 2 : x + 2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const cy = y + 5 + i * 2.4 + 1, drop = 16 + i * 7 + hash(s.seed + i) * 6, out = side * (4 + i * 5);
        const tx = ex + out + side * 2, ty = cy + drop;
        ctx.strokeStyle = cc[i]; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ex - side * 4, cy);
        ctx.bezierCurveTo(ex + out * 0.9, cy, ex + out, cy + drop * 0.3, tx, ty);
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1'; ctx.fillRect(tx - 1.8, ty, 3.6, 4);   // Stecker
        ctx.fillStyle = '#64748b'; ctx.fillRect(tx - 1.8, ty + 3, 3.6, 1);
      }
      ctx.fillStyle = 'rgba(15,23,42,0.75)'; ctx.fillRect(x + 2, y + 3, w - 4, h - 5);     // Innenraum
      for (let i = 0; i < 4; i++) {                                                         // Kabelbündel in der Trasse
        ctx.fillStyle = cc[i];
        ctx.fillRect(x + 3, y + 5 + i * 2.4, w - 6, 2);
      }
      ctx.strokeStyle = 'rgba(203,213,225,0.7)'; ctx.lineWidth = 1;                         // Gitter
      ctx.beginPath();
      for (let i = 6; i < w - 2; i += 7) { ctx.moveTo(x + i, y + 3); ctx.lineTo(x + i, y + h - 2); }
      ctx.moveTo(x + 2, y + h * 0.55); ctx.lineTo(x + w - 2, y + h * 0.55);
      ctx.stroke();
      ctx.fillStyle = vgrad(y, y + 4, '#e2e8f0', '#94a3b8'); rr(x, y, w, 3.5, 1.5); ctx.fill();          // Oberkante
      ctx.fillStyle = vgrad(y + h - 3, y + h, '#94a3b8', '#475569'); rr(x, y + h - 3, w, 3, 1.5); ctx.fill();
    } else if (theme === 2) {
      // liegendes dickes Buch: Ledereinband, Seitenblock, Rücken mit Goldbünden
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; rr(x + 4, y + h - 1, w - 6, 4, 2); ctx.fill();
      ctx.fillStyle = vgrad(y, y + h, '#7f1d1d', '#450a0a');
      rr(x, y, w, h, 3); ctx.fill();
      ctx.fillStyle = vgrad(y + 4, y + h - 3, '#fef3c7', '#e7d3a1');                         // Seiten
      ctx.fillRect(x + 9, y + 4, w - 12, h - 7.5);
      ctx.strokeStyle = 'rgba(120,90,40,0.35)'; ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let yy = y + 5.5; yy < y + h - 4; yy += 1.6) { ctx.moveTo(x + 10, yy); ctx.lineTo(x + w - 4, yy); }
      ctx.stroke();
      ctx.fillStyle = vgrad(y, y + h, '#991b1b', '#5b0f0f'); rr(x, y, 10, h, 3); ctx.fill();   // Rücken
      ctx.fillStyle = '#d4a017';
      for (const yy of [y + 3, y + h - 5]) ctx.fillRect(x + 1.5, yy, 7, 1.8);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x + 3, y + 0.8, w - 6, 1.2);    // Glanz auf dem Deckel
    } else {
      // schwebendes Editor-Fenster: dunkles Glas, leuchtender Rand, Code in Syntaxfarben
      ctx.save(); ctx.translate(x + w / 2, y + h + 2); ctx.scale(w / 2, 14);   // weiches Leuchten darunter
      const ug = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      ug.addColorStop(0, 'rgba(34,197,94,0.3)'); ug.addColorStop(1, 'rgba(34,197,94,0)');
      ctx.fillStyle = ug; ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = vgrad(y, y + h, '#0b4a26', '#032212');
      rr(x, y, w, h, 5); ctx.fill();
      ctx.shadowColor = GREEN; ctx.shadowBlur = 8;
      ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.shadowBlur = 0;
      const TOK = ['#86efac', '#38bdf8', '#facc15', '#f472b6', '#4ade80'];
      let cx = x + 7;
      while (cx < x + w - 12) {
        const lw = 6 + hash(s.seed + cx) * 18;
        if (cx + lw > x + w - 6) break;
        ctx.fillStyle = TOK[Math.floor(hash(s.seed * 3 + cx) * TOK.length)];
        ctx.globalAlpha = 0.85;
        rr(cx, y + 6, lw, 4, 2); ctx.fill();
        cx += lw + 5;
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x + 4, y + 1.5, w - 8, 1);
    }
  }

  // ---------------------------------------------------------------------------
  // Zeichnen: Gegenstände
  // ---------------------------------------------------------------------------
  function drawItem(it) {
    const bob = it.held ? 0 : Math.sin(it.t * 3) * 3;   // held: in der Hand, ohne Schweben (und Tasse ohne Henkel)
    const x = it.x, y = it.y + bob;
    if (it.type === 'point') {
      // Compliance-Punkt: echte Münze mit Rand, dreht sich ganz herum (vorn Haken, hinten AGP-Logo)
      const ang = it.t * 2.6;
      const c = Math.cos(ang), R = 9, T = 3.4;
      const w = Math.max(0.01, R * Math.abs(c));   // sichtbare Breite der Münzfläche
      const e = T * Math.sin(ang);                  // Versatz zwischen Vorder- und Rückseite = Rand
      ctx.save();
      ctx.translate(x, y);
      // Rand: beide Flächen-Ellipsen plus das Band dazwischen
      const edge = ctx.createLinearGradient(0, -R, 0, R);
      edge.addColorStop(0, '#d97706'); edge.addColorStop(0.5, '#fbbf24'); edge.addColorStop(1, '#92400e');
      ctx.fillStyle = edge;
      ctx.beginPath();
      ctx.ellipse(-e / 2, 0, w, R, 0, 0, Math.PI * 2);
      ctx.ellipse(e / 2, 0, w, R, 0, 0, Math.PI * 2);
      ctx.rect(-Math.abs(e) / 2, -R, Math.abs(e), 2 * R);
      ctx.fill();
      // Fläche, die gerade zum Betrachter zeigt; heller, je frontaler sie steht.
      // Vorderseite liegt bei +e/2, Rückseite bei -e/2: so dreht die Münze durch statt hin und her zu kippen
      const fx = c >= 0 ? e / 2 : -e / 2;
      const face = ctx.createLinearGradient(fx - w, -R, fx + w, R);
      face.addColorStop(0, '#fef3c7'); face.addColorStop(0.45, GOLD); face.addColorStop(1, '#ca8a04');
      ctx.fillStyle = face;
      ctx.beginPath(); ctx.ellipse(fx, 0, w, R, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.25 * (1 - Math.abs(c));  // schräg stehend etwas abdunkeln
      ctx.fillStyle = '#78350f'; ctx.fill();
      ctx.globalAlpha = 1;
      if (Math.abs(c) > 0.25) {
        ctx.save();
        ctx.translate(fx, 0);
        ctx.scale(Math.abs(c), 1);                  // Motiv nie gespiegelt
        ctx.strokeStyle = 'rgba(161,98,7,0.8)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(0, 0, R - 2.2, 0, Math.PI * 2); ctx.stroke();   // geprägter Innenring
        if (c > 0) drawCheck(0, 0.5, 8, '#a16207', null);
        else drawLogo(-0.3, 0.4, 9, '#a16207', 1.6);
        ctx.restore();
        // Glanzlicht oben links auf der Fläche
        ctx.fillStyle = 'rgba(255,255,255,' + (0.55 * Math.abs(c)) + ')';
        ctx.beginPath(); ctx.ellipse(fx - w * 0.38, -R * 0.45, w * 0.22, R * 0.16, -0.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else if (it.type === 'coffee') {
      // Kaffeetasse als Zylinder: schattierter Körper, ovaler Rand, Kaffee mit Crema, Henkel, Dampf
      ctx.save();
      ctx.translate(x, y);
      if (!it.held) ctx.rotate(Math.sin(it.t * 2.2) * 0.06);
      // Dampf: weiche Wölkchen steigen auf, schlängeln sich, werden größer und lösen sich auf
      for (let k = 0; k < 7; k++) {
        const ph = (it.t * 0.55 + k / 7) % 1;
        const px = Math.sin(ph * 5 + k * 1.9 + it.t * 0.8) * (0.8 + ph * 3) + (k % 3 - 1) * 2.2;
        const py = -8.5 - ph * 17;
        const r = 1.8 + ph * 4;
        const al = 0.32 * Math.sin(ph * Math.PI) * (1 - ph * 0.4);
        const sg = ctx.createRadialGradient(px, py, 0, px, py, r);
        sg.addColorStop(0, 'rgba(255,255,255,' + al + ')');
        sg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      }
      // Henkel: D-förmige Schlaufe mit Loch (Außen- minus Innenkontur), Ansätze stecken hinter dem Körper
      if (!it.held) {
      const handle = new Path2D();
      handle.moveTo(5.8, -4.6);
      handle.bezierCurveTo(13.2, -5.6, 13.2, 6.0, 5.6, 5.0);
      handle.closePath();
      handle.moveTo(5.8, -3.1);
      handle.bezierCurveTo(11.3, -3.8, 11.3, 4.4, 5.6, 3.7);
      handle.closePath();
      const hg = ctx.createLinearGradient(7, -5, 11, 5);
      hg.addColorStop(0, '#eef2ff'); hg.addColorStop(0.5, '#c7d2fe'); hg.addColorStop(1, '#a5b4fc');
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.2; ctx.stroke(handle);
      ctx.fillStyle = hg; ctx.fill(handle, 'evenodd');
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 0.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(8.4, -4.4); ctx.bezierCurveTo(10.8, -4.2, 11.5, -1.2, 11.3, 0.6); ctx.stroke();
      }
      // Körper: Seiten leicht konisch, unten runder Boden, oben die vordere Randhälfte
      const body = new Path2D();
      body.moveTo(-8, -7);
      body.lineTo(-6.8, 8);
      body.ellipse(0, 8, 6.8, 2.2, 0, Math.PI, 0, true);
      body.lineTo(8, -7);
      body.ellipse(0, -7, 8, 2.6, 0, 0, Math.PI, false);
      body.closePath();
      const bg = ctx.createLinearGradient(-8, 0, 8, 0);
      bg.addColorStop(0, '#c7d2fe'); bg.addColorStop(0.3, '#ffffff'); bg.addColorStop(0.62, '#eef2ff'); bg.addColorStop(1, '#a5b4fc');
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.2; ctx.stroke(body);
      ctx.fillStyle = bg; ctx.fill(body);
      // Logo-Band vorne
      drawLogo(0, 2.3, 7.5, INDIGO, 1.6);
      // Öffnung: Innenwand, Kaffee mit Crema und Glanz, heller Rand
      ctx.fillStyle = '#a5b4fc';
      ctx.beginPath(); ctx.ellipse(0, -7, 8, 2.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#78350f';
      ctx.beginPath(); ctx.ellipse(0, -6.4, 6.8, 1.9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(217,119,6,0.55)';
      ctx.beginPath(); ctx.ellipse(-0.6, -6.6, 4.6, 1.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(-3, -6.9, 1.6, 0.45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(0, -7, 7.6, 2.3, 0, 0, Math.PI * 2); ctx.stroke();
      // Glanzstreifen auf der Glasur
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.ellipse(-4.6, 1.5, 0.9, 4.6, 0.06, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (it.type === 'backup') {
      // Diskette als flache Scheibe mit Dicke: dreht sich leicht hin und her, Kante wird sichtbar
      const yaw = Math.sin(it.t * 1.7) * 0.5;
      const c = Math.cos(yaw), T = 3;
      const e = T * Math.sin(yaw);                 // Versatz der Rückseite -> sichtbare Kante
      ctx.save();
      ctx.translate(x, y);
      // weicher, pulsierender Schein statt Größen-Pulsieren
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 18);
      glow.addColorStop(0, 'rgba(165,180,252,' + (0.28 + Math.sin(it.t * 5) * 0.1) + ')');
      glow.addColorStop(1, 'rgba(165,180,252,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
      ctx.scale(c, 1);
      const shape = new Path2D();
      shape.moveTo(-8.5, -10); shape.lineTo(7, -10); shape.lineTo(10, -7); shape.lineTo(10, 8.5);
      shape.quadraticCurveTo(10, 10, 8.5, 10); shape.lineTo(-8.5, 10);
      shape.quadraticCurveTo(-10, 10, -10, 8.5); shape.lineTo(-10, -8.5);
      shape.quadraticCurveTo(-10, -10, -8.5, -10); shape.closePath();
      // Kante: Körper mehrfach nach hinten versetzt gestapelt
      ctx.fillStyle = '#312e81';
      for (let i = 4; i >= 1; i--) {
        ctx.save(); ctx.translate(-e * i / 4 / c, 0); ctx.fill(shape); ctx.restore();
      }
      // Vorderseite mit Verlauf und heller Fase oben links
      const bg = ctx.createLinearGradient(0, -10, 0, 10);
      bg.addColorStop(0, '#6366f1'); bg.addColorStop(0.5, INDIGO); bg.addColorStop(1, '#3730a3');
      ctx.fillStyle = bg; ctx.fill(shape);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-9.3, 8.5); ctx.lineTo(-9.3, -8.6); ctx.quadraticCurveTo(-9.3, -9.3, -8.5, -9.3); ctx.lineTo(6.7, -9.3); ctx.stroke();
      // Metallschieber, leicht erhaben (Schatten darunter)
      ctx.fillStyle = 'rgba(15,13,46,0.45)';
      ctx.fillRect(-5.5, -10, 11, 7.6);
      const sh = ctx.createLinearGradient(-5.5, 0, 5.5, 0);
      sh.addColorStop(0, '#f1f5f9'); sh.addColorStop(0.5, '#cbd5e1'); sh.addColorStop(1, '#94a3b8');
      ctx.fillStyle = sh;
      ctx.fillRect(-5.5, -10, 11, 6.8);
      ctx.fillStyle = '#312e81';
      ctx.fillRect(1, -9, 2.6, 4.6);                // Fenster im Schieber
      // Schreibschutz-Kerbe
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(-9, 6.5, 1.8, 2);
      // Etikett: Papier mit Linien und "+1"
      const lb = ctx.createLinearGradient(0, 0.5, 0, 8.8);
      lb.addColorStop(0, '#ffffff'); lb.addColorStop(1, '#e2e8f0');
      ctx.fillStyle = lb;
      rr(-7, 0.5, 14, 8.3, 1); ctx.fill();
      ctx.fillStyle = '#a5b4fc';
      ctx.fillRect(-6, 2.3, 12, 0.5);
      ctx.fillStyle = '#ef4444';
      ctx.font = '900 7px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('+1', 0, 5.9);
      // Glanz, wandert mit der Drehung
      ctx.save();
      ctx.clip(shape);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      const gx = yaw * 18;
      ctx.beginPath(); ctx.moveTo(gx - 6, -12); ctx.lineTo(gx - 1, -12); ctx.lineTo(gx - 9, 12); ctx.lineTo(gx - 14, 12); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Zeichnen: AGPMan
  // ---------------------------------------------------------------------------
  // pose: { sit, drink: 0..1 (Tasse zum Mund) } oder { watch: true } für die Leerlauf-Ostereier
  function drawHero(cx, by, face, sx, sy, run, moving, blink, scaleAll = 1, shootT = 0, airborne = false, pose = null) {
    ctx.save();
    ctx.translate(cx, by);
    ctx.scale(face * sx * scaleAll, sy * scaleAll);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Umhang (hinter dem Körper)
    const fl = Math.sin(time * 9 + run) * (moving || airborne ? 3 : 1.2);
    const lift = moving ? 6 : airborne ? 4 : 0;
    ctx.fillStyle = goldCape ? '#b45309' : '#5b21b6';
    ctx.beginPath();
    ctx.moveTo(-6, -35);
    ctx.quadraticCurveTo(-14 - lift, -24 + fl, -17 - lift * 1.6, -6 + fl * 0.6 - lift);
    ctx.lineTo(-6 - lift * 0.6, -9 + fl * 0.3 - lift * 0.3);
    ctx.lineTo(4, -34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = goldCape ? GOLD : VIOLET;
    ctx.beginPath();
    ctx.moveTo(-5, -35);
    ctx.quadraticCurveTo(-11 - lift, -24 + fl, -14 - lift * 1.6, -7 + fl * 0.6 - lift);
    ctx.lineTo(-8 - lift * 0.6, -10 + fl * 0.3 - lift * 0.3);
    ctx.lineTo(1, -33);
    ctx.closePath();
    ctx.fill();

    // Gliedmaßen mit Gelenk: Winkel im Bogenmaß von der Senkrechten, positiv = nach vorn (+x)
    // trim: zweites Segment so viel kürzer zeichnen (endet im Stiefel, runde Kappe ragt nicht heraus)
    function limb(x, y, a1, len1, a2, len2, w1, w2, color, trim = 0) {
      const kx = x + Math.sin(a1) * len1, ky = y + Math.cos(a1) * len1;
      const ex = kx + Math.sin(a2) * len2, ey = ky + Math.cos(a2) * len2;
      const tx = ex - Math.sin(a2) * trim, ty = ey - Math.cos(a2) * trim;
      for (const [c, d] of [[OUTLINE, 1.1], [color, 0]]) {   // erst dunkler Umriss, dann Farbe
        ctx.strokeStyle = c;
        ctx.lineWidth = w1 + d;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(kx, ky); ctx.stroke();
        ctx.lineWidth = w2 + d;
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(tx, ty); ctx.stroke();
      }
      return { x: ex, y: ey };
    }
    function boot(f, tilt) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(tilt);
      ctx.fillStyle = INDIGO_LL;
      ctx.beginPath();
      ctx.moveTo(-3.1, -5.2);
      ctx.lineTo(2.1, -5.2);
      ctx.lineTo(2.4, -2.8);
      ctx.quadraticCurveTo(6.9, -2.6, 6.6, 0.8);
      ctx.lineTo(-3.5, 0.8);
      ctx.quadraticCurveTo(-4.1, -2.2, -3.1, -5.2);
      ctx.fill();
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = INDIGO_L;
      ctx.fillRect(-3.5, -0.1, 10.1, 0.9);   // Sohle
      ctx.fillRect(-3.3, -5.2, 5.6, 1.1);    // Stulpe
      ctx.restore();
    }

    // Beine: Laufzyklus mit Kniebeugung, im Sprung ein Bein angezogen
    const legPose = i => {
      // Sprung: Unterschenkel nur leicht gebeugt, sonst verdeckt der Stiefel ihn und der Fuß wirkt abgelöst
      if (pose && pose.sit) return i ? [1.5, 0.12] : [1.35, 0];   // sitzt: Oberschenkel waagrecht, Unterschenkel hängen
      if (airborne) return i ? [0.5, 0.3] : [-0.3, -0.5];
      if (!moving) return i ? [0.14, 0.1] : [-0.14, -0.1];
      const ph = run + i * Math.PI;
      const th = Math.sin(ph) * 0.6;
      return [th, th - Math.max(0, Math.cos(ph)) * 1.0];
    };
    for (const i of [1, 0]) {                         // abgewandtes Bein zuerst
      const [t1, t2] = legPose(i);
      const f = limb(i ? 3.2 : -2.8, -13.5, t1, 6.4, t2, 6.6, 5.2, 4.4, i ? '#3730a3' : '#4338ca', 3);
      boot(f, pose && pose.sit ? 0.1 : airborne ? 0.25 : moving ? t2 * 0.35 : 0);   // in der Luft zeigen die Zehen leicht nach unten
    }

    // Arme: Oberarm + Unterarm, schwingen gegenläufig zu den Beinen
    const sw = moving ? Math.sin(run) * 0.75 : 0;
    const glove = (h, r) => {
      const hand = new Path2D();
      hand.arc(h.x, h.y, r, 0, Math.PI * 2);
      hand.moveTo(h.x + r * 1.05 + r * 0.45, h.y - r * 0.55);
      hand.arc(h.x + r * 1.05, h.y - r * 0.55, r * 0.45, 0, Math.PI * 2);   // Daumen
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.stroke(hand);
      ctx.fillStyle = '#ffffff'; ctx.fill(hand, 'nonzero');
    };
    // hinterer Arm: Dreiviertelansicht, die Schulter auf der Blickseite ist abgewandt
    // (zeigt beim Werfen nach vorn, die Hand ragt dann vor dem Körper heraus)
    glove(shootT > 0
      ? limb(6, -32, 1.45, 6, 1.6, 6, 4.4, 3.8, '#3730a3')
      : pose && pose.sit ? limb(6, -32, 0.1, 6, 0.6, 5.6, 4.4, 3.8, '#3730a3')
      : limb(6, -32, (airborne ? 0.9 : 0.2) + sw, 6, (airborne ? 1.6 : 0.55) + sw, 5.6, 4.4, 3.8, '#3730a3'), shootT > 0 ? 2.9 : 2.6);

    // Körper: breite Schultern, schmale Taille
    const g = ctx.createLinearGradient(-10, 0, 10, 0);
    g.addColorStop(0, '#6366f1');
    g.addColorStop(0.6, INDIGO);
    g.addColorStop(1, '#3730a3');
    const torso = new Path2D();
    torso.moveTo(-2.5, -37.6);                          // Hals, Schultern fallen ab
    torso.lineTo(3.5, -37.6);
    torso.quadraticCurveTo(10.6, -37.2, 10.6, -31.5);
    torso.quadraticCurveTo(10, -21, 7, -13);
    torso.lineTo(-6, -13);
    torso.quadraticCurveTo(-9, -21, -9.6, -31.5);
    torso.quadraticCurveTo(-9.6, -37.2, -2.5, -37.6);
    torso.closePath();
    // Hose (klassisch über dem Anzug)
    const briefs = new Path2D();
    briefs.moveTo(-6.4, -14.5); briefs.lineTo(7.4, -14.5); briefs.lineTo(7.8, -10.6);
    briefs.quadraticCurveTo(0.5, -8.4, -6.8, -10.6);
    briefs.closePath();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.1;
    ctx.stroke(torso); ctx.stroke(briefs);           // Umriss außen, Füllung deckt die Innenhälfte
    ctx.fillStyle = g; ctx.fill(torso);
    ctx.fillStyle = '#5b21b6'; ctx.fill(briefs);
    // Gürtel
    ctx.fillStyle = INDIGO_LL;
    ctx.fillRect(-6.8, -16.4, 14.6, 3);
    ctx.fillStyle = GOLD;
    rr(-2.1, -17.2, 5.2, 4.6, 1.2); ctx.fill();
    // Brust-Emblem mit AGP-Logo
    ctx.fillStyle = '#ffffff';
    // Kreis Richtung Blickseite verschoben, damit er auf der Brust sitzt (Dreiviertelansicht)
    const ex = 2.6, ey = -27.8, ls = 7.3, lk = ls / LOGO_W;
    ctx.beginPath(); ctx.arc(ex, ey, 5.5, 0, Math.PI * 2); ctx.fill();
    // Logo optisch mittig: etwas nach links/unten, damit das obere rechte Quadrat nicht an den
    // Kreisrand stößt, aber nicht so tief wie der exakte Umkreis-Mittelpunkt (wirkt zu tief)
    ctx.save();
    ctx.translate(ex, ey);
    ctx.scale(face, 1);                                // Logo nie spiegeln, auch wenn er nach links schaut
    drawLogo(-1.07 * lk, 1.2 * lk, ls, INDIGO, 1.4);
    ctx.restore();

    // vorderer Arm (die zugewandte Schulter)
    let mug = null;
    if (pose && pose.drink !== undefined) {
      // hält eine Tasse vor der Brust und hebt sie ab und zu an den Mund
      const d = pose.drink;
      const h = limb(-6.4, -32, 0.5 + d * 0.8, 6, 1.9 + d * 0.9, 5.6, 4.4, 3.8, '#4338ca');
      glove(h, 2.6);
      mug = { x: h.x + 3.2, y: h.y - 1.5, a: -d * 0.6 };   // Tasse erst nach dem Kopf zeichnen, sie liegt davor
    } else if (pose && pose.watch) {
      // hebt das Handgelenk und schaut auf die Uhr
      const h = limb(-6.4, -32, 0.75, 6, 2.15, 5.6, 4.4, 3.8, '#4338ca');
      glove(h, 2.6);
      ctx.fillStyle = GOLD; ctx.fillRect(h.x - 4.6, h.y - 2.2, 2.2, 4.4);
    } else {
      glove(limb(-6.4, -32, (airborne ? -0.7 : -0.15) - sw, 6, (airborne ? -0.2 : 0.35) - sw, 5.6, 4.4, 3.8, '#4338ca'), 2.6);
    }

    // Kopf
    ctx.fillStyle = '#f2c6a0';
    ctx.beginPath(); ctx.arc(0.5, -44, 8.5, 0, Math.PI * 2);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.fill();
    // Haare
    ctx.fillStyle = INDIGO_DD;
    ctx.beginPath();
    ctx.arc(0.5, -45.5, 8.7, Math.PI * 1.02, Math.PI * 1.98);
    ctx.quadraticCurveTo(6, -50, 9, -46);
    ctx.lineTo(4, -49.5);
    ctx.lineTo(-3, -48.5);
    ctx.lineTo(-8, -45);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-1, -52); ctx.quadraticCurveTo(4, -57, 8, -53); ctx.quadraticCurveTo(4, -54, 2, -51);
    ctx.fill();
    // Osterei am Nikolaustag: Weihnachtsmütze, sitzt leicht schräg nach hinten auf dem Kopf;
    // der weiche Zipfel knickt nach hinten ab und hängt mit dem Bommel herunter, schwingt etwas mit
    if (egg().nikolaus) {
      const sw2 = fl * 0.35;
      ctx.save();
      ctx.translate(0.5, -44); ctx.rotate(-0.12); ctx.translate(-0.5, 44);
      const cap = ctx.createLinearGradient(-11, -60, 9, -50);
      cap.addColorStop(0, '#ef4444'); cap.addColorStop(0.55, '#dc2626'); cap.addColorStop(1, '#991b1b');
      const body = new Path2D();
      body.moveTo(-7.9, -50.2);
      body.quadraticCurveTo(-5, -57.5, 1.5, -59.2);                     // Krone vorn
      body.quadraticCurveTo(7.5, -59.8, 9, -51);                        // rechte Seite zum Rand
      body.lineTo(-7.9, -50.2);
      const tip = new Path2D();
      tip.moveTo(1.5, -59.2);
      tip.quadraticCurveTo(-7, -61.5, -10.5 + sw2, -56);               // Zipfel knickt nach hinten
      tip.quadraticCurveTo(-12 + sw2, -53.5, -12.2 + sw2, -51.2);       // hängt herunter
      tip.quadraticCurveTo(-9.5 + sw2, -54, -5.5, -55.5);
      tip.quadraticCurveTo(-3, -56.5, -2, -57.5);
      tip.closePath();
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1;
      ctx.stroke(tip); ctx.stroke(body);
      ctx.fillStyle = '#b91c1c'; ctx.fill(tip);                          // Zipfel liegt etwas im Schatten
      ctx.fillStyle = cap; ctx.fill(body);
      ctx.strokeStyle = 'rgba(127,29,29,0.55)'; ctx.lineWidth = 0.8;     // Falte am Knick
      ctx.beginPath(); ctx.moveTo(-1.5, -57.8); ctx.quadraticCurveTo(-4, -56.8, -6, -55.6); ctx.stroke();
      ctx.strokeStyle = 'rgba(254,202,202,0.5)'; ctx.lineWidth = 0.7;    // Glanz oben
      ctx.beginPath(); ctx.moveTo(-3.5, -56.5); ctx.quadraticCurveTo(0, -58.6, 4.5, -58.2); ctx.stroke();
      // Bommel am Zipfelende
      ctx.fillStyle = ball(-12.2 + sw2, -50.4, 2.3, '#ffffff', '#f1f5f9', '#cbd5e1');
      ctx.beginPath(); ctx.arc(-12.2 + sw2, -50.4, 2.3, 0, Math.PI * 2); ctx.fill();
      // Fellrand folgt der Kopfrundung, flauschige Unterkante
      const fur = ctx.createLinearGradient(0, -53, 0, -47.5);
      fur.addColorStop(0, '#ffffff'); fur.addColorStop(1, '#d6dbe4');
      ctx.fillStyle = fur;
      ctx.beginPath();
      ctx.moveTo(-9.2, -48.4);
      ctx.quadraticCurveTo(0.5, -54.2, 10.2, -49.6);
      ctx.lineTo(10, -46.6);
      const qb = (t, a, c, b) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * c + t * t * b;   // Punkt auf der Unterkanten-Kurve
      let px0 = 10, py0 = -46.6;
      for (let k = 1; k <= 6; k++) {                                    // Unterkante in kleinen, flauschigen Bögen
        const t = k / 6, px = qb(t, 10, 0.5, -9.2), py = qb(t, -46.6, -50.8, -45.4);
        ctx.quadraticCurveTo((px0 + px) / 2, (py0 + py) / 2 + 1, px, py);
        px0 = px; py0 = py;
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(30,27,75,0.25)'; ctx.lineWidth = 0.6; ctx.stroke(); ctx.fill();
      ctx.restore();
    }
    // Maske
    ctx.fillStyle = INDIGO;
    rr(-6.5, -47, 15.5, 5.6, 2.8); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-6, -46); ctx.lineTo(-10, -48 + fl * 0.4); ctx.lineTo(-9.5, -43.5 + fl * 0.4); ctx.lineTo(-6, -43);
    ctx.fill();
    // Augen
    ctx.fillStyle = '#ffffff';
    if (blink) {
      ctx.fillRect(0, -44.6, 3.6, 1.2);
      ctx.fillRect(5, -44.6, 3.6, 1.2);
    } else {
      const ey2 = pose && pose.watch ? -43.6 : -44.2;
      ctx.beginPath(); ctx.ellipse(2, ey2, 2, 1.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(6.8, ey2, 2, 1.7, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Lächeln
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(4, -40, 2.4, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();

    if (mug) {   // Tasse aus den Levels, in der Hand: ohne Henkel und ohne Schweben
      ctx.save();
      ctx.translate(mug.x, mug.y); ctx.rotate(mug.a); ctx.scale(0.42, 0.42);
      drawItem({ type: 'coffee', x: 0, y: 0, t: time, held: true });
      ctx.restore();
    }

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Zeichnen: Gegner
  // ---------------------------------------------------------------------------
  // Verlauf wie bei einer von oben links beleuchteten Kugel
  function ball(x, y, r, light, mid, dark, lx = 1) {   // lx = -1: Licht von rechts (für gespiegelte Zeichnungen)
    const g = ctx.createRadialGradient(x - r * 0.35 * lx, y - r * 0.4, r * 0.1, x, y, r * 1.1);
    g.addColorStop(0, light); g.addColorStop(0.55, mid); g.addColorStop(1, dark);
    return g;
  }
  function eyes(xs, y, look, rx = 3.2, ry = 3.8, angry = true) {
    for (const ex of xs) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(ex, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fill();
      ctx.fillStyle = '#111111';
      ctx.beginPath(); ctx.arc(ex + look, y + 0.6, rx * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';               // Glanzpunkt
      ctx.beginPath(); ctx.arc(ex + look - rx * 0.2, y - ry * 0.1, rx * 0.2, 0, Math.PI * 2); ctx.fill();
    }
    if (angry) {
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(xs[0] - rx - 1, y - ry - 2); ctx.lineTo(xs[0] + rx, y - ry + 0.5);
      ctx.moveTo(xs[1] + rx + 1, y - ry - 2); ctx.lineTo(xs[1] - rx, y - ry + 0.5);
      ctx.stroke();
    }
  }

  // Feuer aus Licht: Flammenzungen, aufsteigende Glut, heißer Kern, Funken; additiv gemischt.
  // Basis bei y = 12 (lokal), size skaliert von dort aus. Genutzt von Incident und Major-Incident-Boss.
  function drawFire(t, size, wide = 1) {
    const gl = ctx.createRadialGradient(0, 3, 2, 0, 3, 17 * size * wide);
    gl.addColorStop(0, 'rgba(251,146,60,' + (0.4 + Math.sin(t * 13) * 0.08) + ')');
    gl.addColorStop(1, 'rgba(251,146,60,0)');
    ctx.fillStyle = gl;
    ctx.beginPath(); ctx.arc(0, 3, 17 * size * wide, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(0, 12); ctx.scale(size * wide, size); ctx.translate(0, -12);       // skaliert, Basis bleibt am Boden
    // Flammenzungen: unregelmäßig, flackern einzeln
    for (let k = 0; k < 5; k++) {
      const bx = (k - 2) * 3.2;
      const h = 15 + Math.sin(t * 9 + k * 1.7) * 3 + (k === 2 ? 5 : 0);
      const tip = Math.sin(t * 7 + k * 2.3) * 3 + bx * 0.4;
      const w = 4.5 - Math.abs(k - 2) * 0.6;
      const fg = ctx.createLinearGradient(0, 12, 0, 12 - h - 8);
      fg.addColorStop(0, 'rgba(254,240,138,0.55)');
      fg.addColorStop(0.35, 'rgba(249,115,22,0.45)');
      fg.addColorStop(0.75, 'rgba(220,38,38,0.25)');
      fg.addColorStop(1, 'rgba(127,29,29,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(bx - w, 10);
      ctx.bezierCurveTo(bx - w * 1.2, 2, tip - w * 0.6 + Math.sin(t * 11 + k) * 1.2, 4 - h * 0.6, tip, 10 - h - 8);
      ctx.bezierCurveTo(tip + w * 0.6 + Math.sin(t * 12 + k) * 1.2, 4 - h * 0.6, bx + w * 1.2, 2, bx + w, 10);
      ctx.quadraticCurveTo(bx, 13, bx - w, 10);
      ctx.fill();
    }
    // aufsteigende Glut: wird kleiner und kühlt von Gelb über Orange nach Rot ab
    for (let k = 0; k < 9; k++) {
      const ph = (t * 1.5 + k / 9) % 1;
      const px = Math.sin(k * 2.3 + t * 3) * 4 * (1 - ph * 0.5);
      const py = 7 - ph * 22;
      const r = 7 * (1 - ph) + 1.5;
      const col = ph < 0.35 ? '253,224,71' : ph < 0.7 ? '249,115,22' : '220,38,38';
      const pg = ctx.createRadialGradient(px, py, 0, px, py, r);
      pg.addColorStop(0, 'rgba(' + col + ',' + (0.4 * (1 - ph)) + ')');
      pg.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    }
    // heißer Kern unten
    const core = ctx.createRadialGradient(0, 6, 0, 0, 6, 8);
    core.addColorStop(0, 'rgba(255,255,240,0.85)');
    core.addColorStop(0.5, 'rgba(253,224,71,0.45)');
    core.addColorStop(1, 'rgba(249,115,22,0)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.ellipse(0, 6, 8, 7, 0, 0, Math.PI * 2); ctx.fill();
    // Funken
    for (let k = 0; k < 3; k++) {
      const ph = (t * 0.9 + k * 0.37) % 1;
      ctx.fillStyle = 'rgba(254,215,170,' + (0.9 * (1 - ph)) + ')';
      ctx.beginPath(); ctx.arc(Math.sin(k * 4 + t * 5) * 6 * ph + (k - 1) * 3, -6 - ph * 18, 0.9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawEnemy(e) {
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    if (!e.alive) {
      const k = clamp(e.deadT / 0.45, 0, 1);
      ctx.globalAlpha = k;
      if (e.stomped) { ctx.translate(0, e.h * 0.4 * (1 - k)); ctx.scale(1 + (1 - k) * 0.6, 0.35 + k * 0.3); }
      else ctx.scale(1 + (1 - k), 1 + (1 - k));
    }
    if (e.hitT > 0) ctx.translate((Math.random() - 0.5) * 4, 0);
    const t = e.t;
    const look = P ? clamp((P.x - e.x) / 60, -1.5, 1.5) : 0;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (e.kind === 'bug') {
      // Software-Bug: Marienkäfer, möglichst echt: Gliederbeine, gewölbte Deckflügel mit Glanz,
      // schwarzer Halsschild mit weißen Flecken, kleiner Kopf (Kopf zeigt in Laufrichtung)
      ctx.save();
      const m = -e.dir;   // Spiegelung; Licht und Glanz bleiben trotzdem oben links
      ctx.scale(m, 1);
      // Beine: Hüfte -> Knie -> Fuß, abwechselnder Schritt; die der abgewandten Seite dunkler dahinter
      const leg = (hx, ph, col, w) => {
        const sw = Math.sin(t * 16 + ph) * 2.4;
        const lift = Math.max(0, -Math.cos(t * 16 + ph)) * 1.2;   // Fuß oben beim Vorschwingen, am Boden schiebt er nach hinten
        ctx.strokeStyle = col; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(hx, 3); ctx.lineTo(hx + sw * 0.5 - 2.4, 6.5 - lift); ctx.lineTo(hx + sw - 1.5, 10 - lift); ctx.stroke();
      };
      for (let i = -1; i <= 1; i++) leg(i * 6 + 2, i * 2 + Math.PI, '#3f3f46', 1.3);
      for (let i = -1; i <= 1; i++) leg(i * 6, i * 2, '#0c0a09', 1.6);
      // kurze Fühler mit Keule
      ctx.strokeStyle = '#0c0a09'; ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-13.5, -4); ctx.quadraticCurveTo(-16.5, -7.5, -18.5, -8.5);
      ctx.moveTo(-15, -2.5); ctx.quadraticCurveTo(-18, -4.5, -20, -4.8);
      ctx.stroke();
      ctx.fillStyle = '#0c0a09';
      ctx.beginPath(); ctx.arc(-18.7, -8.7, 1, 0, Math.PI * 2); ctx.arc(-20.2, -4.9, 1, 0, Math.PI * 2); ctx.fill();
      // Kopf: groß genug für die großen Augen
      ctx.fillStyle = ball(-11.5, -0.5, 5.6, '#52525b', '#18181b', '#000000', m);
      ctx.beginPath(); ctx.ellipse(-11.5, -0.3, 5.6, 5.2, 0, 0, Math.PI * 2); ctx.fill();
      // Seitenansicht: Unterseite als schwarzer Streifen unter dem Panzer
      ctx.fillStyle = '#0c0a09';
      ctx.beginPath(); ctx.ellipse(3, 3.6, 11, 2.4, 0, 0, Math.PI * 2); ctx.fill();
      // Halsschild: kleine schwarze Kuppel vor dem Panzer, ein weißer Seitenfleck
      ctx.fillStyle = ball(-7.5, -1, 5, '#3f3f46', '#111111', '#000000', m);
      ctx.beginPath(); ctx.ellipse(-7.5, 2, 4.6, 6.4, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f5f5f4';
      ctx.beginPath(); ctx.ellipse(-8.8, -1.6, 1.7, 1.3, -0.3, 0, Math.PI * 2); ctx.fill();
      // Deckflügel von der Seite: Kuppel (obere Hälfte einer Ellipse) mit leicht gewölbter Unterkante
      const shell = new Path2D();
      shell.moveTo(-8.5, 3);
      shell.ellipse(3, 3, 11.5, 11.5, 0, Math.PI, Math.PI * 2);
      shell.quadraticCurveTo(3, 5.4, -8.5, 3);
      shell.closePath();
      ctx.fillStyle = ball(3, -2, 12, '#fca5a5', '#dc2626', '#7f1d1d', m);
      ctx.fill(shell);
      ctx.save();
      ctx.clip(shell);
      // Punkte auf der sichtbaren Seite, oben (wo die Kuppel wegkippt) gestaucht
      ctx.fillStyle = '#0c0a09';
      for (const [dx, dy, r] of [[-3.5, -1.2, 2.1], [3, -5.8, 1.8], [9.8, -2.2, 2], [3.2, 0.9, 2.2], [-6.4, -4.4, 1.2], [12.6, 1.4, 1.3], [8.4, -7.2, 1.1]]) {
        const up = clamp((3 - dy) / 11.5, 0, 1);       // 0 = Unterkante, 1 = Scheitel
        ctx.beginPath(); ctx.ellipse(dx, dy, r * (1 - up * 0.15), r * (1 - up * 0.5), 0, 0, Math.PI * 2); ctx.fill();
      }
      // Kante der Deckflügel unten etwas dunkler
      ctx.strokeStyle = 'rgba(69,10,10,0.6)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-8.5, 3); ctx.quadraticCurveTo(3, 5.4, 14.5, 3); ctx.stroke();
      // Glanz: weicher Bogen oben links + harter Lichtpunkt
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); if (m > 0) ctx.ellipse(3, 3, 9.2, 9.2, 0, Math.PI * 1.18, Math.PI * 1.45);
      else ctx.ellipse(3, 3, 9.2, 9.2, 0, -Math.PI * 0.45, -Math.PI * 0.18); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.ellipse(3 - 3.6 * m, -5.4, 1.4, 0.7, -0.6 * m, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // große, böse Augen am Kopf (ungespiegelt)
      ctx.save();
      ctx.translate(11 * e.dir, -0.5);
      eyes([-2.6, 2.6], -0.5, look * 0.4, 2.4, 2.8);
      ctx.restore();
    } else if (e.kind === 'vuln') {
      // Schwachstelle: offenes Vorhängeschloss mit Flügeln und Riss
      const f = Math.sin(t * 25) * 0.5;
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.rotate(s * (0.4 + f));
        const wg = ctx.createRadialGradient(s * 11, -6, 1, s * 15, -6, 10);
        wg.addColorStop(0, 'rgba(255,237,213,0.9)'); wg.addColorStop(1, 'rgba(254,215,170,0.45)');
        ctx.fillStyle = wg;
        ctx.beginPath(); ctx.ellipse(s * 15, -6, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(154,52,18,0.35)'; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.moveTo(s * 8, -6); ctx.lineTo(s * 21, -6.5); ctx.stroke();   // Flügelader
        ctx.restore();
      }
      // Bügel aus Metall: dunkle Röhre mit heller Kante
      const shackle = () => { ctx.beginPath(); ctx.arc(-1, -6, 6.5, Math.PI, Math.PI * 1.95); ctx.moveTo(-7.5, -6); ctx.lineTo(-7.5, -2); };
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 3.6; shackle(); ctx.stroke();
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(-1.4, -6.4, 6.3, Math.PI * 1.1, Math.PI * 1.6); ctx.stroke();
      ctx.fillStyle = ball(0, 4, 12, '#fdba74', '#f97316', '#c2410c');
      rr(-11, -3, 22, 16, 4);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      rr(-9, -1.5, 9, 2.2, 1.1); ctx.fill();                  // Glanzkante oben
      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(6, -3); ctx.lineTo(3, 2); ctx.lineTo(6, 6); ctx.lineTo(3, 12); ctx.stroke();
      eyes([-4.5, 2.5], 4, look * 0.6, 2.6, 3);
    } else if (e.kind === 'incident') {
      // IT-Incident: hüpfendes Feuer (gleiches Feuer wie der Boss)
      ctx.translate(0, 2);
      drawFire(t, 1.3);
      // kleineres Gesicht im hellen Kern, damit das Feuer sichtbar bleibt
      eyes([-3, 3], 3.5, look * 0.45, 1.9, 2.2);
      ctx.fillStyle = 'rgba(127,29,29,0.85)';
      ctx.beginPath(); ctx.ellipse(0, 8, 2.1, 1.2, 0, 0, Math.PI * 2); ctx.fill();
    } else if (e.kind === 'finding') {
      // Revisionsfeststellung: Prüfer mit Klemmbrett
      const hurtd = e.hp < e.maxHp;
      const l = Math.sin(t * 8) * 3;
      ctx.scale(e.dir, 1);
      const legs = () => { ctx.beginPath(); ctx.moveTo(-3, 8); ctx.lineTo(-3 + l, 18); ctx.moveTo(4, 8); ctx.lineTo(4 - l, 18); };
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 5.2; legs(); ctx.stroke();
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 4; legs(); ctx.stroke();
      const suit = ctx.createLinearGradient(-9, 0, 9, 0);
      suit.addColorStop(0, '#94a3b8'); suit.addColorStop(0.55, '#64748b'); suit.addColorStop(1, '#475569');
      ctx.fillStyle = suit;
      rr(-9, -6, 18, 16, 4);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(-3, -6); ctx.lineTo(0, 0); ctx.lineTo(3, -6); ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(1.5, 2); ctx.lineTo(0, 5); ctx.lineTo(-1.5, 2); ctx.fill();
      // Klemmbrett
      const wood = ctx.createLinearGradient(5, -4, 16, 10);
      wood.addColorStop(0, '#b45309'); wood.addColorStop(1, '#78350f');
      ctx.fillStyle = wood;
      rr(5, -4, 11, 14, 1.5);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.stroke(); ctx.fill();
      ctx.fillStyle = 'rgba(15,13,46,0.25)';
      ctx.fillRect(7, -1.5, 8, 10.5);                         // Schatten unter dem Blatt
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(6.5, -2, 8, 10.5);
      ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(8, 1); ctx.lineTo(13, 6); ctx.moveTo(13, 1); ctx.lineTo(8, 6); ctx.stroke();
      // Kopf
      ctx.fillStyle = ball(0, -12, 7, '#fde1c8', '#e8b892', '#c08a62');
      ctx.beginPath(); ctx.arc(0, -12, 7, 0, Math.PI * 2);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.1; ctx.stroke(); ctx.fill();
      ctx.fillStyle = ball(0, -15, 7.2, '#78716c', '#57534e', '#292524');
      ctx.beginPath(); ctx.arc(0, -13.5, 7.2, Math.PI, Math.PI * 2); ctx.fill();
      if (!hurtd) {
        // Hut
        const hat = ctx.createLinearGradient(-9, 0, 9, 0);
        hat.addColorStop(0, '#4b5563'); hat.addColorStop(0.5, '#1f2937'); hat.addColorStop(1, '#111827');
        ctx.fillStyle = hat;
        rr(-9, -19, 18, 2.5, 1.2); ctx.fill();
        rr(-5.5, -25, 11, 7, 1.5); ctx.fill();
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(-5.5, -20.4, 11, 1.4);                   // Hutband
      }
      // Brille
      ctx.strokeStyle = '#111111'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(-0.5, -11.5, 2.6, 0, Math.PI * 2); ctx.moveTo(6.1, -11.5); ctx.arc(3.5, -11.5, 2.6, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#111111';
      ctx.beginPath(); ctx.arc(0, -11.3, 1.1, 0, Math.PI * 2); ctx.arc(4, -11.3, 1.1, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7f1d1d';
      ctx.beginPath(); ctx.moveTo(-1, -7); ctx.lineTo(4, -7.5); ctx.stroke();
    } else if (e.kind === 'checklist') {
      // Checkliste: offene Punkte, die abgehakt werden wollen
      const sq = 1 + Math.sin(t * 3) * 0.03;
      ctx.scale(1, sq);
      ctx.fillStyle = '#1f2937';
      rr(-9.5, 13, 5, 5, 1.5); ctx.fill(); rr(4.5, 13, 5, 5, 1.5); ctx.fill();
      // Holzbrett mit Fase
      const wood = ctx.createLinearGradient(-15, -16, 15, 16);
      wood.addColorStop(0, '#c2410c'); wood.addColorStop(0.35, '#b45309'); wood.addColorStop(1, '#78350f');
      ctx.fillStyle = wood;
      rr(-15, -16, 30, 32, 3);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-14, 14); ctx.lineTo(-14, -13); ctx.quadraticCurveTo(-14, -15, -12, -15); ctx.lineTo(13, -15); ctx.stroke();
      // Blatt mit Schatten und leichtem Papierverlauf
      ctx.fillStyle = 'rgba(15,13,46,0.3)';
      ctx.fillRect(-11, -11, 24, 26);
      const paper = ctx.createLinearGradient(0, -12, 0, 14);
      paper.addColorStop(0, '#ffffff'); paper.addColorStop(1, '#e2e8f0');
      ctx.fillStyle = paper;
      ctx.fillRect(-12, -12, 24, 26);
      // Metallklammer
      const clip = ctx.createLinearGradient(0, -19, 0, -13);
      clip.addColorStop(0, '#f1f5f9'); clip.addColorStop(0.5, '#94a3b8'); clip.addColorStop(1, '#64748b');
      ctx.fillStyle = clip;
      rr(-6, -19, 12, 6, 2);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 0.9; ctx.stroke(); ctx.fill();
      const done = e.maxHp - e.hp;
      for (let i = 0; i < 3; i++) {
        const by = -2 + i * 5.5;
        ctx.strokeStyle = '#475569'; ctx.lineWidth = 1;
        ctx.strokeRect(-9.5, by - 2, 4, 4);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-3.5, by - 0.8, 12, 1.6);
        if (i < done) drawCheck(-7.3, by - 0.5, 6, GREEN, null);
      }
      eyes([-4, 4], -7, look * 0.5, 2.4, 2.6);
    }
    ctx.restore();
  }

  function drawEshot(q) {
    ctx.save();
    ctx.translate(q.x + q.w / 2, q.y + q.h / 2);
    if (q.kind === 'paper') {
      // Mängelzettel
      ctx.rotate(q.rain ? Math.sin(q.t * 3) * 0.5 : q.t * 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-7, -6, 14, 12);
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
      ctx.strokeRect(-7, -6, 14, 12);
      ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-3, -3); ctx.lineTo(3, 3); ctx.moveTo(3, -3); ctx.lineTo(-3, 3); ctx.stroke();
    } else if (q.kind === 'fire') {
      // Feuerball: glühender Kern, Schweif aus abkühlender Glut entgegen der Flugrichtung
      const ang = Math.atan2(q.vy || 0, q.vx || 0);
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 15);
      glow.addColorStop(0, 'rgba(251,146,60,0.5)'); glow.addColorStop(1, 'rgba(251,146,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.rotate(ang);
      for (let k = 0; k < 8; k++) {
        const ph = (q.t * 3 + k / 8) % 1;
        const px = -ph * 16, py = Math.sin(k * 2.1 + q.t * 20) * 2.4 * ph;
        const r = 6.5 * (1 - ph) + 1.2;
        const col = ph < 0.3 ? '253,224,71' : ph < 0.65 ? '249,115,22' : '220,38,38';
        const pg = ctx.createRadialGradient(px, py, 0, px, py, r);
        pg.addColorStop(0, 'rgba(' + col + ',' + (0.5 * (1 - ph)) + ')');
        pg.addColorStop(1, 'rgba(' + col + ',0)');
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      }
      const core = ctx.createRadialGradient(1, 0, 0, 1, 0, 7 + Math.sin(q.t * 30) * 0.8);
      core.addColorStop(0, 'rgba(255,255,240,0.95)');
      core.addColorStop(0.45, 'rgba(253,224,71,0.7)');
      core.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = core;
      ctx.beginPath(); ctx.arc(1, 0, 8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else {
      // Exploit
      ctx.rotate(q.t * 6);
      ctx.fillStyle = '#a21caf';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2, r = i % 2 ? 4 : 9;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f0abfc';
      ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawBoss(b) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    if (b.dead) {
      const k = clamp(b.deadT / 1.4, 0, 1);
      if (k <= 0) { ctx.restore(); return; }
      ctx.globalAlpha = k;
      ctx.rotate((1 - k) * 0.6);
      ctx.scale(0.5 + k * 0.5, 0.5 + k * 0.5);
    }
    if (b.hitT > 0) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 3);
    if (b.inv > 0 && Math.floor(time * 20) % 2 === 0) ctx.globalAlpha *= 0.55;
    const look = P ? clamp((P.x - b.x) / 80, -2, 2) : 0;
    const t = b.t;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (b.kind === 'incident') {
      // Major Incident: dasselbe Feuer wie die Incidents, nur groß; Gesicht klein und tief im Kern
      const fl = Math.sin(t * 14) * 2;
      ctx.save();
      ctx.translate(0, 18);                         // Feuerbasis (lokal y = 12) auf den Boden des Bosses
      drawFire(t, 3, 1.1);                          // füllt die Hitbox (64 x 60)
      ctx.restore();
      eyes([-8.5, 8.5], 6, look * 0.8, 5, 5.6);
      ctx.fillStyle = 'rgba(127,29,29,0.85)';
      ctx.beginPath(); ctx.moveTo(-8, 18); ctx.quadraticCurveTo(0, 12 + fl, 8, 18); ctx.quadraticCurveTo(0, 24, -8, 18); ctx.fill();
      text('P1', 0, -50, 11, '#ffffff', 'center', '#7f1d1d');
    } else if (b.kind === 'zeroday') {
      let a = 1;
      if (b.mode === 'out') a = 1 - clamp(b.modeT / 0.45, 0, 1);
      if (b.mode === 'in') a = clamp(b.modeT / 0.45, 0, 1);
      ctx.globalAlpha *= a;
      // Glitch-Versatz
      const gx = (b.mode !== 'hover' || Math.sin(t * 17) > 0.9) ? (Math.random() - 0.5) * 8 : 0;
      ctx.translate(gx, 0);
      // pulsierende Aura
      const ar = 38 + Math.sin(t * 4) * 4;
      const aura = ctx.createRadialGradient(0, 0, 18, 0, 0, ar);
      aura.addColorStop(0, 'rgba(217,70,239,0.45)'); aura.addColorStop(1, 'rgba(162,28,175,0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(0, 0, ar, 0, Math.PI * 2); ctx.fill();
      // Glitch: farbige Geisterbilder (Cyan/Magenta) neben der Kugel
      if (gx) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(34,211,238,0.35)';
        ctx.beginPath(); ctx.arc(-gx * 0.8 - 3, 0, 25, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(236,72,153,0.35)';
        ctx.beginPath(); ctx.arc(gx * 0.8 + 3, 0, 25, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // Hörner: dunkel, zur Spitze hin glühend
      for (const s of [-1, 1]) {
        const hg = ctx.createLinearGradient(s * 14, -18, s * 22, -34);
        hg.addColorStop(0, '#1e1b2e'); hg.addColorStop(0.6, '#581c87'); hg.addColorStop(1, '#f0abfc');
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.moveTo(s * 11, -19); ctx.quadraticCurveTo(s * 15, -30, s * 22, -35); ctx.quadraticCurveTo(s * 21, -24, s * 20, -15); ctx.closePath();
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fill();
      }
      // Kugel: dunkel glänzend, magentafarbenes Randlicht
      ctx.fillStyle = ball(0, 0, 25, '#4c1d95', '#1e1b2e', '#0b0a14');
      ctx.beginPath(); ctx.arc(0, 0, 25, 0, Math.PI * 2); ctx.fill();
      const rim = ctx.createRadialGradient(0, 0, 19, 0, 0, 25.5);
      rim.addColorStop(0, 'rgba(217,70,239,0)'); rim.addColorStop(1, 'rgba(217,70,239,0.75)');
      ctx.fillStyle = rim; ctx.fill();
      ctx.strokeStyle = 'rgba(240,171,252,0.9)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(0, 0, 24.5, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();      // Lichtkante unten
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.ellipse(-9, -13, 7, 3.5, -0.6, 0, Math.PI * 2); ctx.fill();         // Glanz
      // ein großes Auge: glänzende Iris, Schlitzpupille, Lichtpunkt
      ctx.fillStyle = ball(0, -4, 10, '#ffffff', '#fdf4ff', '#e9d5ff');
      ctx.beginPath(); ctx.ellipse(0, -4, 10, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ball(look * 2, -4, 4.8, '#fca5a5', '#dc2626', '#7f1d1d');
      ctx.beginPath(); ctx.arc(look * 2, -4, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111111';
      ctx.beginPath(); ctx.ellipse(look * 2, -4, 1.5, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(look * 2 - 1.8, -6, 1.2, 0, Math.PI * 2); ctx.fill();
      ctx.font = '900 11px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = '#d946ef'; ctx.shadowBlur = 6;
      ctx.fillStyle = '#f0abfc';
      ctx.fillText('0-DAY', 0, 13);
      ctx.shadowBlur = 0;
    } else {
      // Der Prüfer: Dreiviertelansicht wie der Held. Sakko mit Schultern, Hals, kleinerer Kopf mit
      // Glatze und grauem Haarkranz, Arme mit Ellbogen: hinten hält er das Klemmbrett, vorn den Stempel
      const l = Math.sin(t * 7) * (Math.abs(b.vx) > 1 ? 4 : 0);
      const stamp = Math.max(0, Math.sin(t * 5));
      ctx.scale(P && P.x + P.w / 2 < cx ? -1 : 1, 1);
      const SUIT = '#334155', SKIN = '#e8b892';
      const stroke2 = (path, w, col) => {            // Linie mit weichem Umriss
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = w + 1.6; path(); ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = w; path(); ctx.stroke();
      };
      // Beine (Hose) und Schuhe
      for (const [hx, sw] of [[5, -l], [-5, l]]) {
        stroke2(() => { ctx.beginPath(); ctx.moveTo(hx, 12); ctx.lineTo(hx + sw * 0.4, 24); ctx.lineTo(hx + sw, 35); }, 8, '#1f2937');
        const fx = hx + sw + 2.5;
        ctx.fillStyle = ball(fx, 36, 7, '#4b5563', '#111827', '#030712');
        ctx.beginPath(); ctx.ellipse(fx, 37, 7.5, 3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.ellipse(fx + 2, 35.8, 2.4, 0.8, 0, 0, Math.PI * 2); ctx.fill();
      }
      // Sakko: Schultern, zur Hüfte leicht schmaler
      const jacket = new Path2D();
      jacket.moveTo(-10, -17);
      jacket.quadraticCurveTo(-18, -16.5, -18, -9);
      jacket.lineTo(-15, 15);
      jacket.quadraticCurveTo(0, 17, 15, 15);
      jacket.lineTo(18, -9);
      jacket.quadraticCurveTo(18, -16.5, 10, -17);
      jacket.closePath();
      const suit = ctx.createLinearGradient(-18, 0, 18, 0);
      suit.addColorStop(0, '#64748b'); suit.addColorStop(0.45, SUIT); suit.addColorStop(1, '#1e293b');
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke(jacket);
      ctx.fillStyle = suit; ctx.fill(jacket);
      // Hemd, Krawatte, Revers, Knöpfe
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.moveTo(-4.5, -17); ctx.lineTo(1, -2); ctx.lineTo(6.5, -17); ctx.fill();
      const tie = ctx.createLinearGradient(-2, 0, 4, 0);
      tie.addColorStop(0, '#ef4444'); tie.addColorStop(1, '#991b1b');
      ctx.fillStyle = tie;
      ctx.beginPath(); ctx.moveTo(-0.6, -16); ctx.lineTo(2.6, -16); ctx.lineTo(1.8, -13.5); ctx.lineTo(3.4, -3); ctx.lineTo(1, -0.5); ctx.lineTo(-1.4, -3); ctx.lineTo(0.2, -13.5); ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.7)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-4.5, -17); ctx.lineTo(-7, -12); ctx.lineTo(1, -2); ctx.moveTo(6.5, -17); ctx.lineTo(9, -12); ctx.lineTo(1, -2); ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      for (const by of [3, 9]) { ctx.beginPath(); ctx.arc(1.5, by, 1.1, 0, Math.PI * 2); ctx.fill(); }
      // Klemmbrett vor dem hinteren Arm, Hand hält es an der linken Kante, Kreuze rechts
      const cbx = -27, cby = -5;
      const cb = ctx.createLinearGradient(cbx, cby, cbx + 15, cby + 21);
      cb.addColorStop(0, '#b45309'); cb.addColorStop(1, '#78350f');
      stroke2(() => { ctx.beginPath(); ctx.moveTo(-14, -12); ctx.lineTo(-21, -2); ctx.lineTo(-25.5, 6); }, 6.5, SUIT);
      ctx.fillStyle = cb;
      rr(cbx, cby, 15, 21, 2);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fill();
      ctx.fillStyle = 'rgba(15,13,46,0.3)'; ctx.fillRect(cbx + 2.5, cby + 3.5, 11, 16);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(cbx + 2, cby + 3, 11, 16);
      const clip = ctx.createLinearGradient(0, cby - 2, 0, cby + 2.5);
      clip.addColorStop(0, '#f1f5f9'); clip.addColorStop(1, '#64748b');
      ctx.fillStyle = clip; rr(cbx + 4.5, cby - 2, 6, 4.5, 1.5); ctx.fill();
      ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) { const y0 = cby + 6 + i * 4.5; ctx.beginPath(); ctx.moveTo(cbx + 8.5, y0); ctx.lineTo(cbx + 11.5, y0 + 3); ctx.moveTo(cbx + 11.5, y0); ctx.lineTo(cbx + 8.5, y0 + 3); ctx.stroke(); }
      ctx.fillStyle = ball(-26.5, 6, 3, '#fde1c8', SKIN, '#c08a62');                         // Hand an der linken Kante
      ctx.beginPath(); ctx.arc(-26.5, 6, 2.8, 0, Math.PI * 2); ctx.fill();
      // vorderer Arm mit Stempel (stempelt auf und ab)
      const hy = -5 - stamp * 9;
      stroke2(() => { ctx.beginPath(); ctx.moveTo(14, -12); ctx.lineTo(19, -3 - stamp * 3); ctx.lineTo(25, hy); }, 6.5, SUIT);
      const wood = ctx.createLinearGradient(24, 0, 30, 0);
      wood.addColorStop(0, '#d97706'); wood.addColorStop(1, '#78350f');
      ctx.fillStyle = wood;
      ctx.beginPath(); ctx.ellipse(28, hy - 6.5, 3.6, 2.4, 0, 0, Math.PI * 2); ctx.fill();          // Knauf
      ctx.fillRect(26.6, hy - 5, 2.8, 6);                                                          // Griff
      ctx.fillStyle = '#475569'; rr(23, hy + 1, 10, 2.6, 1); ctx.fill();                           // Platte
      ctx.fillStyle = ball(28, hy + 4, 5, '#f87171', '#b91c1c', '#7f1d1d'); rr(23.4, hy + 3.4, 9.2, 2.8, 1); ctx.fill();  // Gummi
      ctx.fillStyle = ball(25.5, hy, 3, '#fde1c8', SKIN, '#c08a62');
      ctx.beginPath(); ctx.arc(25.5, hy - 0.5, 3, 0, Math.PI * 2); ctx.fill();                   // Hand am Griff
      // Hals und Kopf
      ctx.fillStyle = '#d9a37c'; ctx.fillRect(-2.5, -20, 7, 4);
      ctx.fillStyle = ball(1.5, -29, 11.5, '#fde1c8', SKIN, '#c08a62');
      ctx.beginPath(); ctx.arc(1.5, -29, 11.5, 0, Math.PI * 2);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke(); ctx.fill();
      ctx.fillStyle = '#d9a37c';
      ctx.beginPath(); ctx.ellipse(-7.5, -27.5, 2.2, 3, 0, 0, Math.PI * 2); ctx.fill();          // Ohr
      // grauer Haarkranz hinten/seitlich, glänzende Glatze oben
      ctx.fillStyle = ball(-6, -30, 8, '#f5f5f4', '#d6d3d1', '#a8a29e');
      ctx.beginPath(); ctx.moveTo(-4.5, -37.5); ctx.quadraticCurveTo(-11.5, -35, -10.2, -24); ctx.quadraticCurveTo(-8, -26.5, -9.2, -31); ctx.quadraticCurveTo(-7, -33.5, -3.5, -34.5); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(9.5, -34); ctx.quadraticCurveTo(12.6, -31.5, 12.4, -28.5); ctx.quadraticCurveTo(11, -31, 8.6, -32.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(-1, -37, 4, 1.6, -0.25, 0, Math.PI * 2); ctx.fill();
      // Brille mit Glas-Reflex
      ctx.fillStyle = 'rgba(186,230,253,0.25)';
      ctx.beginPath(); ctx.arc(1.5, -29, 4, 0, Math.PI * 2); ctx.arc(9.5, -29, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111111';
      ctx.beginPath(); ctx.arc(2.3, -28.6, 1.6, 0, Math.PI * 2); ctx.arc(10, -28.6, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#111111'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(1.5, -29, 4, 0, Math.PI * 2); ctx.moveTo(13.1, -29); ctx.arc(9.5, -29, 3.6, 0, Math.PI * 2);
      ctx.moveTo(5.5, -29.5); ctx.lineTo(5.9, -29.5); ctx.moveTo(-2.5, -29.5); ctx.lineTo(-6.5, -28.5); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.arc(1.5, -29, 2.8, Math.PI * 1.1, Math.PI * 1.45);
      ctx.moveTo(9.5 + 2.5 * Math.cos(Math.PI * 1.1), -29 + 2.5 * Math.sin(Math.PI * 1.1)); ctx.arc(9.5, -29, 2.5, Math.PI * 1.1, Math.PI * 1.45); ctx.stroke();
      // Nase vor der Brille: die Brille sitzt auf dem Nasenrücken
      // etwas zur Blickseite versetzt; das vordere (linke) Glas liegt wieder davor
      ctx.fillStyle = ball(7, -25.4, 2.6, '#fde1c8', '#e0ac84', '#b07c56');
      ctx.beginPath(); ctx.ellipse(7, -25.2, 2.1, 2.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#111111'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(1.5, -29, 4, 0, Math.PI * 2); ctx.moveTo(5.5, -29.5); ctx.lineTo(5.9, -29.5); ctx.stroke();
      // böse Brauen (je Phase grimmiger) und herabgezogener Mund
      ctx.strokeStyle = '#78716c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-2.5, -35.5 + (b.phase - 1) * 0.8); ctx.lineTo(4.5, -33.8); ctx.moveTo(7, -33.8); ctx.lineTo(12.5, -35.5 + (b.phase - 1) * 0.8); ctx.stroke();
      ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(3, -21.5); ctx.quadraticCurveTo(6.5, -23.5 + b.phase * 0.6, 10, -21.5); ctx.stroke();
    }
    ctx.restore();
  }

  function drawTestat(x) {
    const top = GROUND_Y - 200;
    // Ständer
    ctx.fillStyle = '#cbd5e1';
    rr(x - 5, top + 30, 10, GROUND_Y - top - 26, 4); ctx.fill();
    ctx.fillStyle = '#94a3b8';
    rr(x - 26, GROUND_Y - 8, 52, 12, 5); ctx.fill();
    // Bänder
    ctx.fillStyle = INDIGO;
    ctx.beginPath(); ctx.moveTo(x - 16, top + 20); ctx.lineTo(x - 26, top + 74); ctx.lineTo(x - 16, top + 66); ctx.lineTo(x - 8, top + 76); ctx.lineTo(x - 2, top + 24); ctx.fill();
    ctx.fillStyle = VIOLET;
    ctx.beginPath(); ctx.moveTo(x + 16, top + 20); ctx.lineTo(x + 26, top + 74); ctx.lineTo(x + 16, top + 66); ctx.lineTo(x + 8, top + 76); ctx.lineTo(x + 2, top + 24); ctx.fill();
    // Siegel mit Zacken
    ctx.save();
    ctx.translate(x, top);
    ctx.rotate(Math.sin(time * 1.5) * 0.08);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    for (let i = 0; i < 32; i++) {
      const a = i / 32 * Math.PI * 2, r = i % 2 ? 31 : 36;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
    drawLogo(0, -3, 26, INDIGO, 1.3);
    ctx.fillStyle = INDIGO;
    ctx.font = '900 7px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('GEPRÜFT', 0, 14);
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const a = time * 1.5 + i * 1.6;
      const s = 4 + Math.sin(time * 5 + i) * 3;
      if (s > 1) drawSparkle(x + Math.cos(a) * 46, top + 20 + Math.sin(a) * 50, s, '#ffffff');
    }
    // Schild
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    rr(x + 12, top + 92, 64, 22, 6);
    ctx.fill();
    text('TESTAT', x + 44, top + 103.5, 13, INDIGO, 'center', null);
  }

  // Oberkante der nächsten Fläche unter (x, y), null über einer Grube
  function groundBelow(x, y) {
    let best = null;
    for (const s of lv.solids) {
      if (x >= s.x && x <= s.x + s.w && s.y >= y - 1 && (best === null || s.y < best)) best = s.y;
    }
    return best;
  }
  // weicher Schatten, wird mit der Höhe über dem Boden kleiner und blasser
  function drawShadow(x, gy, h, k) {
    const f = clamp(1 - h / 140, 0.3, 1);
    ctx.fillStyle = 'rgba(15,13,46,' + (0.35 * f) + ')';
    ctx.beginPath(); ctx.ellipse(x, gy, 13 * k * f, 3 * k * f, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawWorld() {
    const x0 = camX - 80, x1 = camX + viewW + 80;
    const bottom = viewH - worldOY;
    const th = lv.theme;
    if (lv.goalOpen) drawTestat(lv.goalX);
    if (lv.room) {   // Schattenarchiv: Messingschild am Eingang, Ausgang rechts
      ctx.font = '800 13px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      const sw2 = ctx.measureText('Schattenarchiv').width + 24;
      const sg = ctx.createLinearGradient(0, GROUND_Y - 170, 0, GROUND_Y - 146);
      sg.addColorStop(0, '#fde68a'); sg.addColorStop(1, '#b45309');
      ctx.fillStyle = sg; rr(60, GROUND_Y - 170, sw2, 24, 4); ctx.fill();
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.5; ctx.stroke();
      text('Schattenarchiv', 60 + sw2 / 2, GROUND_Y - 157.5, 13, '#451a03', 'center', null);
      text('Ausgang →', lv.len - 60, GROUND_Y - 70, 12, '#86efac', 'center');
    }
    for (const s of lv.solids) {
      if (s.x + s.w < x0 || s.x > x1) continue;
      if (s.type === 'block') drawBlock(s, th);
      else if (s.type === 'plat') drawPlat(s, th);
    }
    for (const s of lv.solids) {
      if (s.type !== 'ground' || s.x + s.w < x0 || s.x > x1) continue;
      drawGround(s, bottom, th);
    }
    for (const it of lv.items) if (!it.taken && it.x > x0 && it.x < x1) drawItem(it);
    for (const e of lv.enemies) {
      if (e.x < x0 || e.x > x1) continue;
      if (e.alive) {
        const gy = groundBelow(e.x + e.w / 2, e.y + e.h);
        if (gy !== null) drawShadow(e.x + e.w / 2, gy, gy - (e.y + e.h), e.w / 24);
      }
      drawEnemy(e);
    }
    if (lv.boss) {
      const b = lv.boss;
      if (!b.dead) {
        const gy = groundBelow(b.x + b.w / 2, b.y + b.h);
        if (gy !== null) drawShadow(b.x + b.w / 2, gy, gy - (b.y + b.h), b.w / 22);
      }
      drawBoss(b);
    }

    // Haken-Geschosse
    for (const s of shots) {
      ctx.save();
      ctx.translate(s.x + 7, s.y + 6);
      // in Flugrichtung neigen, dazu ein leichtes Wackeln
      ctx.rotate(Math.atan2(s.vy, Math.abs(s.vx)) * Math.sign(s.vx) + Math.sin(s.t * 30) * 0.1);
      drawCheck(0, 0, 14, GREEN, '#ffffff');
      ctx.restore();
    }
    for (const q of eshots) drawEshot(q);

    const gy = groundBelow(P.x + P.w / 2, P.y + P.h);
    if (gy !== null) drawShadow(P.x + P.w / 2, gy, gy - (P.y + P.h), 1);
    const idle = P.still > 10 && state === 'play';   // Osterei: nach 10 s Stillstand schaut er auf die Uhr
    if (!(P.inv > 0 && Math.floor(time * 16) % 2 === 0)) {
      drawHero(P.x + P.w / 2, P.y + P.h, P.face, P.sx, P.sy, P.run,
               P.onGround && Math.abs(P.vx) > 20, P.blink < 0, 1, P.shootT, !P.onGround, idle ? { watch: true } : null);
    }
    if (idle) {
      ctx.globalAlpha = clamp((P.still - 10) * 3, 0, 1);
      ctx.font = '700 10px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      const str = 'Prüfung läuft' + '...'.slice(0, 1 + Math.floor(time * 2) % 3), bw = ctx.measureText('Prüfung läuft...').width + 14;
      const bx = P.x + P.w / 2 - bw / 2, byy = P.y - 34;
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; rr(bx, byy, bw, 18, 9); ctx.fill();
      ctx.beginPath(); ctx.moveTo(P.x + P.w / 2 - 3, byy + 17); ctx.lineTo(P.x + P.w / 2 + 3, byy + 17); ctx.lineTo(P.x + P.w / 2, byy + 22); ctx.fill();
      ctx.fillStyle = INDIGO_D; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(str, bx + 7, byy + 9.5);
      ctx.textAlign = 'center';
      ctx.globalAlpha = 1;
    }

    for (const p of particles) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      if (p.type === 'spark') {
        drawSparkle(p.x, p.y, p.r * 1.6, p.color);
      } else if (p.type === 'dust') {
        ctx.globalAlpha = a * 0.55;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + (1 - a) * 1.4), 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.8, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (const p of popups) {
      ctx.globalAlpha = clamp(p.life / 0.4, 0, 1);
      text(p.str, p.x, p.y, 13, p.color);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------------------
  // Zeichnen: HUD & Menüs
  // ---------------------------------------------------------------------------
  let btnPress = null;   // kurzes Eindrücken als Rückmeldung beim Tippen
  function drawIconButton(b) {
    const { x, y, r, kind } = b;
    const pt = btnPress && btnPress.kind === kind ? (performance.now() - btnPress.t) / 160 : 1;
    const k = pt < 1 ? 0.88 + 0.12 * pt : 1;
    ctx.save();
    ctx.translate(x, y); ctx.scale(k, k);
    // Glasknopf: dunkle Füllung, feiner heller Ring, Glanz oben
    ctx.fillStyle = pt < 1 ? 'rgba(79,70,229,0.75)' : 'rgba(15,12,46,0.55)';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    const gl = ctx.createLinearGradient(0, -r, 0, 0);
    gl.addColorStop(0, 'rgba(255,255,255,0.18)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, r - 1, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(224,231,255,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (kind === 'pause' && state === 'pause') {
      // pausiert: Play-Dreieck zum Weiterspielen
      ctx.beginPath(); ctx.moveTo(-3.5, -7); ctx.lineTo(7, 0); ctx.lineTo(-3.5, 7); ctx.closePath();
      ctx.lineJoin = 'round'; ctx.lineWidth = 2; ctx.strokeStyle = ctx.fillStyle; ctx.stroke(); ctx.fill();
    } else if (kind === 'pause') {
      rr(-5, -6.5, 3.6, 13, 1.5); ctx.fill();
      rr(1.4, -6.5, 3.6, 13, 1.5); ctx.fill();
    } else if (kind === 'sound') {
      ctx.globalAlpha = muted ? 0.55 : 1;
      ctx.beginPath();
      ctx.moveTo(-8, -3); ctx.lineTo(-4.5, -3); ctx.lineTo(0, -7); ctx.lineTo(0, 7); ctx.lineTo(-4.5, 3); ctx.lineTo(-8, 3);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      if (muted) {
        ctx.strokeStyle = '#fca5a5';
        ctx.moveTo(3, -3.5); ctx.lineTo(9, 3.5); ctx.moveTo(9, -3.5); ctx.lineTo(3, 3.5);
      } else {
        ctx.arc(0.5, 0, 4.5, -0.8, 0.8);
        ctx.moveTo(0.5 + Math.cos(-0.85) * 8.5, Math.sin(-0.85) * 8.5); ctx.arc(0.5, 0, 8.5, -0.85, 0.85);
      }
      ctx.stroke();
    } else if (kind === 'fs') {
      // Ecken zeigen nach außen (Vollbild an) bzw. nach innen (Vollbild aus)
      const o = isFullscreen() ? -1 : 1;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const cx = sx * (o > 0 ? 7 : 2.5), cy = sy * (o > 0 ? 7 : 2.5);
        ctx.moveTo(cx - sx * 4 * o, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy - sy * 4 * o);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Glaskarte im Stil der runden Knöpfe: dunkle Füllung, Glanz oben, feiner Ring
  function glassPanel(x, y, w, h, r) {
    ctx.fillStyle = 'rgba(15,12,46,0.55)'; rr(x, y, w, h, r); ctx.fill();
    const g = ctx.createLinearGradient(0, y, 0, y + h * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,0.13)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; rr(x + 1, y + 1, w - 2, h * 0.5, Math.max(1, r - 1)); ctx.fill();
    ctx.strokeStyle = 'rgba(224,231,255,0.3)'; ctx.lineWidth = 1; rr(x + 0.5, y + 0.5, w - 1, h - 1, r); ctx.stroke();
  }
  // glänzende Füllleiste mit Spur
  function hudBar(x, y, w, h, frac, c0, c1) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(x, y, w, h, h / 2); ctx.fill();
    const fw = Math.max(0, w * clamp(frac, 0, 1));
    if (fw < 1) return;
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, c0); g.addColorStop(1, c1);
    ctx.fillStyle = g; rr(x, y, Math.max(h, fw), h, h / 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; rr(x + h / 2, y + 1, Math.max(0, fw - h), Math.max(1, h * 0.22), 1); ctx.fill();
  }
  let hudScore = 0, hudPopUntil = 0;
  // Lebensschild: Wappenform aus Metall mit Facette links und AGP-Logo; verlorenes Leben nur als Umriss
  function hudShield(x, y, alive) {
    const hw = 10, h = 23;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + hw * 0.5, y + 2.2, x + hw, y + 1.6);
      ctx.lineTo(x + hw, y + h * 0.45);
      ctx.quadraticCurveTo(x + hw, y + h * 0.85, x, y + h);
      ctx.quadraticCurveTo(x - hw, y + h * 0.85, x - hw, y + h * 0.45);
      ctx.lineTo(x - hw, y + 1.6);
      ctx.quadraticCurveTo(x - hw * 0.5, y + 2.2, x, y);
      ctx.closePath();
    };
    if (!alive) {
      path(); ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill();
      ctx.strokeStyle = 'rgba(224,231,255,0.3)'; ctx.lineWidth = 1.2; ctx.stroke();
      return;
    }
    path();
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#a5b4fc'); g.addColorStop(0.45, '#6366f1'); g.addColorStop(1, '#3730a3');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(15,12,46,0.7)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.save(); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(x - hw, y, hw, h);      // Facette: linke Hälfte im Licht
    ctx.restore();
    drawLogo(x, y + h * 0.47, 13, '#ffffff', 1.2);   // mittig; etwas unter der halben Höhe, weil das Schild oben breiter ist
  }

  function drawHUD() {
    // Links: Leben und Kapazität auf einer Glaskarte
    const nL = Math.max(3, P.lives), lw = Math.max(118, 18 + nL * 25);
    glassPanel(8, 8, lw, 52, 12);
    for (let i = 0; i < nL; i++) hudShield(24 + i * 25, 13, i < P.lives);
    // Kaffeetasse als Symbol für die Kapazität
    const mx = 17, my = 45;
    ctx.fillStyle = '#e0e7ff'; rr(mx - 4, my - 4, 8, 9, 2); ctx.fill();
    ctx.strokeStyle = '#e0e7ff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(mx + 4.5, my + 0.5, 2.5, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    ctx.fillStyle = '#7c4a1e'; ctx.fillRect(mx - 3, my - 3, 6, 2);
    const low = P.cap < 25, blinkLow = low && Math.sin(time * 8) > 0;
    hudBar(28, my - 4, lw - 28, 9, P.cap / 100,
        low ? '#ef4444' : '#818cf8', low ? (blinkLow ? '#fecaca' : '#f87171') : '#c7d2fe');

    // Mitte: Punkte mit Münze, kurz aufploppend; darunter Fortschritt bzw. Boss-Leiste
    if (score !== hudScore) { if (score > hudScore) hudPopUntil = time + 0.25; hudScore = score; }
    const pop = clamp((hudPopUntil - time) / 0.25, 0, 1);
    const sStr = String(score);
    ctx.font = '900 18px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    const sw = ctx.measureText(sStr).width, pw0 = sw + 38, px0 = viewW / 2 - pw0 / 2;
    glassPanel(px0, 8, pw0, 26, 13);
    ctx.fillStyle = ball(px0 + 14, 21, 7, '#fef9c3', '#facc15', '#a16207');
    ctx.beginPath(); ctx.arc(px0 + 14, 21, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(px0 + 10.8, 21.2); ctx.lineTo(px0 + 13.2, 23.6); ctx.lineTo(px0 + 17.4, 18.4); ctx.stroke();
    ctx.save();
    ctx.translate(px0 + 26 + sw / 2, 21.5); ctx.scale(1 + pop * 0.25, 1 + pop * 0.25);
    text(sStr, 0, 0, 18, pop > 0 ? '#ffffff' : '#fef08a', 'center', null);
    ctx.restore();
    const b = lv.boss;
    if (b && !b.dead) {
      const bw = Math.min(200, viewW * 0.36), bx = viewW / 2 - bw / 2, by = 42;
      hudBar(bx, by, bw, 9, b.hp / b.maxHp, b.hp > b.maxHp / 3 ? '#b91c1c' : '#c2410c', b.hp > b.maxHp / 3 ? '#f87171' : '#fb923c');
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      for (let i = 1; i < 10; i++) ctx.fillRect(bx + bw * i / 10, by + 1, 1, 7);   // Abschnitte
      text(b.name, viewW / 2, by + 20, 11, '#fecaca');
    } else if (!b) {
      const bw = Math.min(160, viewW * 0.3), bx = viewW / 2 - bw / 2, by = 42;
      const prog = clamp(P.x / lv.goalX, 0, 1);
      hudBar(bx, by, bw, 6, prog, INDIGO, INDIGO_L);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INDIGO; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(bx + Math.max(3, bw * prog), by + 3, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#e0e7ff'; ctx.lineWidth = 1.2;                               // Zielfahne
      ctx.beginPath(); ctx.moveTo(bx + bw + 6, by + 8); ctx.lineTo(bx + bw + 6, by - 5); ctx.stroke();
      ctx.fillStyle = GREEN; ctx.beginPath(); ctx.moveTo(bx + bw + 6.5, by - 5); ctx.lineTo(bx + bw + 13, by - 2.5); ctx.lineTo(bx + bw + 6.5, by); ctx.fill();
    }

    // Rechts: Level als Kapsel neben den Knöpfen (schmal: darunter)
    const hb = hudButtons();
    const lStr = 'Level ' + lv.n;
    ctx.font = '900 12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    const lpw = ctx.measureText(lStr).width + 20;
    const narrow = viewW < 600;
    const lpx = narrow ? viewW - 9 - lpw : hb[hb.length - 1].x - hb[0].r - 8 - lpw, lpy = narrow ? 50 : 15;
    glassPanel(lpx, lpy, lpw, 22, 11);
    text(lStr, lpx + lpw / 2, lpy + 11.5, 12, '#ffffff', 'center', null);
    hb.forEach(drawIconButton);

    // Boss-Ankündigung
    if (b && lv.introT > 0) {
      const a = clamp(Math.min(lv.introT, 2.6 - lv.introT) * 4, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(127,29,29,0.85)';
      ctx.fillRect(0, viewH * 0.3, viewW, 64);
      ctx.fillStyle = '#fbbf24';
      for (let x = -40 + (time * 60) % 40; x < viewW; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, viewH * 0.3); ctx.lineTo(x + 20, viewH * 0.3); ctx.lineTo(x + 14, viewH * 0.3 + 6); ctx.lineTo(x - 6, viewH * 0.3 + 6); ctx.fill();
      }
      text('⚠ BOSS: ' + b.name, viewW / 2, viewH * 0.3 + 28, 22, '#ffffff', 'center', '#450a0a');
      text(b.sub, viewW / 2, viewH * 0.3 + 50, 12, '#fecaca', 'center', '#450a0a');
      ctx.globalAlpha = 1;
    }
  }

  // Touch-Steuerung im Glas-Stil: Links/Rechts in einer gemeinsamen Kapsel, Springen indigo, Werfen grün;
  // gedrückt wird der Knopf kleiner, heller und leuchtet
  function drawControls() {
    const inp = inputState();
    const L = btns.left, R = btns.right;
    // Kapsel hinter Links/Rechts
    const pad = 5;
    ctx.fillStyle = 'rgba(15,12,46,0.3)';
    rr(L.x - L.r - pad, L.y - L.r - pad, R.x - L.x + 2 * (L.r + pad), 2 * (L.r + pad), L.r + pad); ctx.fill();
    ctx.strokeStyle = 'rgba(224,231,255,0.15)'; ctx.lineWidth = 1; ctx.stroke();

    const btn = (b, on, tint, icon) => {
      ctx.save();
      ctx.translate(b.x, b.y);
      if (on) ctx.scale(0.92, 0.92);
      const r = b.r;
      ctx.fillStyle = on ? `rgba(${tint},0.6)` : 'rgba(15,12,46,0.45)';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      const inner = ctx.createRadialGradient(0, r * 0.3, 0, 0, r * 0.3, r);
      inner.addColorStop(0, `rgba(${tint},${on ? 0.35 : 0.22})`); inner.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = inner; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      const gl = ctx.createLinearGradient(0, -r, 0, 0);
      gl.addColorStop(0, 'rgba(255,255,255,0.2)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.ellipse(0, -r * 0.42, r * 0.78, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      if (on) { ctx.shadowColor = `rgba(${tint},0.9)`; ctx.shadowBlur = 18; }
      ctx.strokeStyle = on ? 'rgba(255,255,255,0.85)' : 'rgba(224,231,255,0.4)';
      ctx.lineWidth = on ? 2 : 1.5;
      ctx.beginPath(); ctx.arc(0, 0, r - 1, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = on ? 1 : 0.92;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(3, r * 0.13); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      icon(r);
      ctx.restore();
    };
    const chevron = (dx, dy) => r => {
      const s = r * 0.26;
      ctx.beginPath();
      ctx.moveTo(-dx * s * 0.6 + dy * s, -dy * s * 0.6 + dx * s);
      ctx.lineTo(dx * s * 0.9, dy * s * 0.9);
      ctx.lineTo(-dx * s * 0.6 - dy * s, -dy * s * 0.6 - dx * s);
      ctx.stroke();
    };
    btn(L, inp.left, '129,140,248', chevron(-1, 0));
    btn(R, inp.right, '129,140,248', chevron(1, 0));
    btn(btns.jump, inp.jump, '99,102,241', r => {
      chevron(0, -1)(r * 1.05);
      ctx.globalAlpha *= 0.5; ctx.translate(0, r * 0.3); chevron(0, -1)(r * 0.8);
    });
    btn(btns.shoot, inp.shoot, '34,197,94', r => drawCheck(0, 2, r * 0.8, '#ffffff', null));

  }

  // Text, der notfalls kleiner wird, damit er in maxW passt
  function fitText(str, x, y, size, color, maxW) {
    ctx.font = `900 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    const w = ctx.measureText(str).width;
    text(str, x, y, w > maxW ? size * maxW / w : size, color, 'center', null);
  }

  // Rundes Abzeichen mit Lichthof: grüner Haken (bestanden) oder rotes Kreuz (verweigert)
  function drawBadge(x, y, ok) {
    const [c0, c1, glow] = ok ? ['#4ade80', '#15803d', '74,222,128'] : ['#f87171', '#b91c1c', '248,113,113'];
    const halo = ctx.createRadialGradient(x, y, 0, x, y, 50);
    halo.addColorStop(0, `rgba(${glow},0.35)`); halo.addColorStop(1, `rgba(${glow},0)`);
    ctx.fillStyle = halo; ctx.fillRect(x - 50, y - 50, 100, 100);
    const r = 24 * (1 + 0.03 * Math.sin(time * 3));
    const g = ctx.createLinearGradient(0, y - r, 0, y + r);
    g.addColorStop(0, c0); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.ellipse(x - r * 0.25, y - r * 0.45, r * 0.55, r * 0.28, -0.4, 0, Math.PI * 2); ctx.fill();
    if (ok) {
      drawCheck(x - 1, y + 1, r * 0.95, '#ffffff', null);
      for (let i = 0; i < 4; i++) {   // Funkeln kreist um das Abzeichen
        const a = time * 0.9 + i * Math.PI / 2, tw = 0.5 + 0.5 * Math.sin(time * 4 + i * 1.7);
        drawSparkle(x + Math.cos(a) * (r + 13), y + Math.sin(a) * (r + 9), 2.5 + tw * 3, `rgba(254,240,138,${0.4 + tw * 0.6})`);
      }
    } else {
      const k = r * 0.38;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - k, y - k); ctx.lineTo(x + k, y + k); ctx.moveTo(x + k, y - k); ctx.lineTo(x - k, y + k); ctx.stroke();
    }
  }

  // Punktzahl mit Münze, mittig
  function drawScoreLine(cx, y, extra) {
    const str = String(score);
    ctx.font = '900 22px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    const tw = ctx.measureText(str).width, x0 = cx - (tw + 24) / 2;
    ctx.save(); ctx.translate(x0 + 9, y); ctx.scale(0.95, 0.95);
    drawItem({ type: 'point', x: 0, y: 0, t: 0 });
    ctx.restore();
    text(str, x0 + 24 + tw / 2, y + 1, 22, '#fef08a', 'center', null);
    if (extra) text(extra, cx, y + 22, 11, INDIGO_LL, 'center', null);
  }

  // Pause, Level bestanden, Spiel verloren: abgedunkelte Szene mit Vignette und Glaskarte
  // Gummistempel: gerahmter Text, schräg; knallt kurz nach dem Erscheinen der Karte auf
  function drawStamp(x, y, str, color, rot, age) {
    const k = clamp((age - 0.5) / 0.18, 0, 1);
    if (k <= 0) return;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(1.8 - 0.8 * k, 1.8 - 0.8 * k);
    ctx.globalAlpha *= k * 0.9;
    ctx.font = '900 10px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.letterSpacing = '1px';
    const w = ctx.measureText(str).width + 12;
    ctx.strokeStyle = color; ctx.lineWidth = 1.6;
    rr(-w / 2, -9, w, 18, 3); ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(str, 0, 0.5);
    ctx.letterSpacing = '0px';
    ctx.restore();
  }

  function drawCard() {
    const vg = ctx.createRadialGradient(viewW / 2, viewH / 2, 0, viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.7);
    vg.addColorStop(0, 'rgba(11,10,38,0.55)'); vg.addColorStop(1, 'rgba(11,10,38,0.88)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, viewW, viewH);

    let title, tColor, tGlow, sub, bodyH, body, prompt;
    if (state === 'pause') {
      title = 'PAUSE'; tColor = '#ffffff'; tGlow = 'rgba(129,140,248,0.8)'; sub = 'Kurze Kaffeepause';
      bodyH = 30;
      body = (mx, y) => text('Level ' + lv.n + ' · ' + THEMES[lv.theme].name + '   ·   ' + score + ' Punkte', mx, y + 4, 12, INDIGO_LL, 'center', null);
      prompt = showTouch ? 'Tippen zum Weiterspielen' : 'Leertaste oder P zum Weiterspielen';
    } else if (state === 'clear') {
      title = 'LEVEL ' + lv.n + ' BESTANDEN'; tColor = '#ffffff'; tGlow = 'rgba(74,222,128,0.7)';
      sub = lv.boss ? 'Testat erteilt – ' + lv.boss.name + ' ist erledigt!' : 'Uneingeschränkter Bestätigungsvermerk';
      bodyH = 94;
      body = (mx, y, w) => {
        // Boni als kleine Kapseln
        const pills = [['Level', clearInfo.levelBonus], ['Leben', clearInfo.lifeBonus], ['Kapazität', clearInfo.capBonus]];
        ctx.font = '700 11px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
        const ws = pills.map(([l, v]) => ctx.measureText(l + ' +' + v).width + 16);
        const tot = ws.reduce((a, b) => a + b, 0) + 6 * (ws.length - 1);
        const k = Math.min(1, (w - 24) / tot);
        let px = mx - tot * k / 2;
        ctx.save(); ctx.translate(px, y + 4); ctx.scale(k, k); px = 0;
        pills.forEach(([l, v], i) => {
          ctx.fillStyle = 'rgba(74,222,128,0.14)'; rr(px, -10, ws[i], 20, 10); ctx.fill();
          ctx.strokeStyle = 'rgba(134,239,172,0.4)'; ctx.lineWidth = 1; ctx.stroke();
          text(l + ' +' + v, px + ws[i] / 2, 0.5, 11, '#bbf7d0', 'center', null);
          px += ws[i] + 6;
        });
        ctx.restore();
        drawScoreLine(mx, y + 40, newRecord ? 'Neuer Rekord!' : 'Rekord: ' + best);
      };
      prompt = (showTouch ? 'Tippen' : 'Leertaste') + ' für Level ' + (lv.n + 1) + (isBossLevel(lv.n + 1) ? ' (Boss!)' : '');
    } else {
      title = 'TESTAT VERWEIGERT'; tColor = '#fecaca'; tGlow = 'rgba(248,113,113,0.7)';
      sub = 'Die Feststellungen haben gewonnen … diesmal.';
      bodyH = 90;
      body = (mx, y) => {
        drawScoreLine(mx, y + 12);
        if (newRecord) {
          ctx.font = '800 11px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
          const bw = ctx.measureText('NEUER REKORD!').width + 18;
          const g = ctx.createLinearGradient(0, y + 26, 0, y + 46);
          g.addColorStop(0, '#fde047'); g.addColorStop(1, '#f59e0b');
          ctx.fillStyle = g; rr(mx - bw / 2, y + 30, bw, 18, 9); ctx.fill();
          text('NEUER REKORD!', mx, y + 39.5, 11, '#451a03', 'center', null);
        } else text('Rekord: ' + best, mx, y + 38, 11, INDIGO_LL, 'center', null);
        text('Erreicht: Level ' + lv.n + ' · ' + THEMES[lv.theme].name, mx, y + 58, 11, INDIGO_LL, 'center', null);
      };
      prompt = (showTouch ? 'Tippen' : 'Leertaste') + ': Neustart ab Level ' + startLevel;
    }

    const w = Math.min(340, viewW - 32), h = 186 + bodyH;
    const mx = viewW / 2, x = mx - w / 2, y = Math.max(54, viewH / 2 - h / 2);
    // Karte springt kurz auf
    const age = (performance.now() - stateTime) / 1000;
    const pop = age < 0.25 ? 1 - Math.pow(1 - age / 0.25, 3) : 1;
    ctx.save();
    ctx.globalAlpha = pop;
    ctx.translate(mx, y + h / 2); ctx.scale(0.94 + 0.06 * pop, 0.94 + 0.06 * pop); ctx.translate(-mx, -(y + h / 2));
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
    ctx.fillStyle = 'rgba(15,12,46,0.6)'; rr(x, y, w, h, 18); ctx.fill();
    ctx.restore();
    glassPanel(x, y, w, h, 18);

    const iy = y + 52;
    if (state === 'pause') {
      // Tasse mit warmem Lichthof
      const halo = ctx.createRadialGradient(mx, iy, 0, mx, iy, 46);
      halo.addColorStop(0, 'rgba(251,191,36,0.22)'); halo.addColorStop(1, 'rgba(251,191,36,0)');
      ctx.fillStyle = halo; ctx.fillRect(mx - 46, iy - 46, 92, 92);
      ctx.save(); ctx.translate(mx, iy); ctx.scale(1.9, 1.9);
      drawItem({ type: 'coffee', x: 0, y: 0, t: time });
      ctx.restore();
    } else drawBadge(mx, iy, state === 'clear');
    if (state === 'clear') {   // Ostereier: ohne Münzen bzw. ohne Treffer durchs Level
      if (clearInfo.frugal) drawStamp(x + 62, iy - 6, 'DATENSPARSAM', '#a5b4fc', -0.2, age);
      if (clearInfo.flawless) drawStamp(x + w - 62, iy - 6, 'ZERO FINDINGS', '#4ade80', 0.2, age + 0.15);
    }

    // Titel gesperrt und leuchtend, schrumpft auf schmalen Karten
    ctx.save();
    const sp = title.length > 6 ? 3 : 6;
    ctx.letterSpacing = sp + 'px';
    ctx.font = '900 30px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    const tw = ctx.measureText(title).width;
    ctx.shadowColor = tGlow; ctx.shadowBlur = 18;
    text(title, mx + sp / 2, y + 112, Math.min(30, 30 * (w - 32) / tw), tColor, 'center', null);
    ctx.restore();
    ctx.letterSpacing = '0px';
    fitText(sub, mx, y + 138, 13, INDIGO_L, w - 32);

    ctx.fillStyle = 'rgba(224,231,255,0.15)'; ctx.fillRect(x + 24, y + 156, w - 48, 1);
    body(mx, y + 168, w);

    // Hinweis erst nach kurzer Sperre (gegen versehentliches Weitertippen), pulsiert sanft
    if (state === 'pause' || age > 0.45) {
      ctx.globalAlpha = pop * (0.6 + 0.4 * (0.5 + 0.5 * Math.sin(time * 3.5)));
      fitText(prompt, mx, y + h - 20, 13, '#ffffff', w - 24);
    }
    ctx.restore();
    if (state === 'pause') hudButtons().forEach(drawIconButton);   // Knöpfe bleiben über dem Schleier bedienbar
  }

  // Titel-Schriftzug: AGP-Logo aus Glaskacheln + zweifarbiger Chrom-Schriftzug, kursiv wie das Logo
  function drawWordmark(cx, cy, fs) {
    const font = `900 ${fs}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    ctx.font = font;
    const mA = ctx.measureText('AGP'), wM = ctx.measureText('MAN').width;
    const asc = mA.actualBoundingBoxAscent, desc = mA.actualBoundingBoxDescent;   // Baseline 'middle'
    const capH = asc + desc, LOGO_H = 22.1;
    const lw = capH * LOGO_W / LOGO_H, gap = fs * 0.2;
    const total = lw + gap + mA.width + wM;
    const k = Math.min(1, (viewW - 40) / total);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(k, k);
    let x = -total / 2;
    const midY = (desc - asc) / 2;

    // Logo: Originalform (nur die Kachel oben rechts gefüllt), leuchtende Konturen
    const lk = capH / LOGO_H;
    ctx.save();
    ctx.translate(x + lw / 2, midY);
    ctx.scale(lk, lk);
    ctx.translate(-LOGO_CX, -LOGO_CY);
    ctx.lineJoin = 'miter';
    ctx.shadowColor = 'rgba(129,140,248,0.9)';
    for (const p of LOGO) {
      ctx.shadowBlur = p.fill ? 18 : 10;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.3; ctx.stroke(p.path);
      if (p.fill) { ctx.shadowBlur = 0; ctx.fillStyle = '#ffffff'; ctx.fill(p.path); }
    }
    ctx.restore();
    x += lw + gap;

    // Schriftzug, leicht geneigt wie die Logokacheln
    ctx.transform(1, 0, -0.14, 1, 0, 0);
    ctx.font = font; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const words = [
      ['AGP', x, ['#e0e7ff', '#c7d2fe', '#818cf8', '#6366f1']],
      ['MAN', x + mA.width, ['#ffffff', '#eef2ff', '#c7d2fe', '#e0e7ff']],
    ];
    // Tiefe: gestaffelte dunkle Ebenen nach unten
    for (let i = 6; i >= 1; i--) {
      ctx.fillStyle = i > 3 ? '#1e1b4b' : '#312e81';
      for (const [w, wx] of words) ctx.fillText(w, wx + i * 0.3, i);
    }
    ctx.shadowColor = 'rgba(99,102,241,0.65)'; ctx.shadowBlur = 22;
    ctx.strokeStyle = INDIGO_DD; ctx.lineWidth = fs / 12;
    for (const [w, wx] of words) ctx.strokeText(w, wx, 0);
    ctx.shadowBlur = 0;
    // Chrom: harter Lichtwechsel in der Mitte
    for (const [w, wx, c] of words) {
      const g = ctx.createLinearGradient(0, -asc, 0, desc);
      g.addColorStop(0, c[0]); g.addColorStop(0.5, c[1]); g.addColorStop(0.52, c[2]); g.addColorStop(1, c[3]);
      ctx.fillStyle = g; ctx.fillText(w, wx, 0);
    }
    ctx.restore();
  }

  function drawTitle() {
    const th = themeOf(startLevel);   // Kulisse passend zum gewählten Start-Level
    drawBackground(time * 30, th);
    const cy = worldOY + GROUND_Y;
    // Bühne
    ctx.save();
    ctx.translate(0, worldOY);
    drawBlock({ type: 'block', x: viewW / 2 - 28, y: GROUND_Y - 46, w: 56, h: 46, seed: 2 }, th);
    drawGround({ type: 'ground', x: -20, y: GROUND_Y, w: viewW + 40, h: 400, seed: 1 }, viewH - worldOY, th);
    ctx.restore();

    // Osterei: nach einer Minute ohne Eingabe setzt er sich auf den Aktenschrank und trinkt Kaffee
    if (performance.now() - lastInput > 60000 && !outroT) {
      const top = cy - 46, dk = clamp(Math.sin(time * 0.9) * 3 - 1.6, 0, 1);   // ab und zu ein Schluck
      titleHero.x = viewW / 2; titleHero.y = top - 30;
      drawHero(viewW / 2 - 4, top + 13.5 * 1.6, 1, 1, 1, 0, false, Math.sin(time * 1.3) > 0.97, 1.6, 0, false, { sit: true, drink: dk });
    } else {
    // AGPMan springt hin und her über den Aktenschrank, landet, federt und dreht um
    const cyc = time * 0.9;
    const dir = Math.floor(cyc) % 2 ? -1 : 1;
    const u = cyc % 1, AIR = 0.75;
    const p = Math.min(1, u / AIR);
    const jump = u < AIR ? 4 * p * (1 - p) : 0;                       // Parabel statt Sinus
    const squash = u < AIR ? 0 : Math.sin((u - AIR) / (1 - AIR) * Math.PI) * 0.14;
    const tx = viewW / 2 + dir * (p * 160 - 80);
    const onBlock = Math.abs(tx - viewW / 2) < 28;
    drawShadow(tx, onBlock ? cy - 46 : cy, jump * 80 - (onBlock ? 46 : 0), 1.6);
    titleHero.x = tx; titleHero.y = cy - jump * 80 - 35;
    drawHero(tx, cy - jump * 80, dir, 1 - jump * 0.08 + squash, 1 + jump * 0.08 - squash,
             time * 12, u < AIR, false, 1.6, 0, jump > 0.05);
    }

    // Gegner: aufgeräumt links und rechts auf der Bühne, weg vom Titeltext
    const savedP = P; P = null;
    const sp = Math.min(1, (viewW / 2 - 24) / 215);   // auf schmalen Bildschirmen enger zusammen
    drawEnemy({ kind: 'incident', x: viewW / 2 - 215 * sp, y: cy - 26 - Math.abs(Math.sin(time * 3)) * 10, w: 24, h: 26, alive: true, t: time, hitT: 0 });
    drawEnemy({ kind: 'vuln', x: viewW / 2 - 150 * sp, y: cy - 78 + Math.sin(time * 2) * 6, w: 28, h: 26, alive: true, t: time + 1, hitT: 0 });
    // Käfer schaut immer in Laufrichtung und dreht an den Wendepunkten um
    drawEnemy({ kind: 'bug', x: viewW / 2 + (130 + Math.sin(time) * 20) * sp, y: cy - 20, w: 28, h: 20, dir: Math.cos(time) < 0 ? -1 : 1, alive: true, t: time, hitT: 0 });
    drawEnemy({ kind: 'checklist', x: viewW / 2 + 200 * sp, y: cy - 36, w: 30, h: 36, hp: 3, maxHp: 3, alive: true, t: time, hitT: 0 });
    // Osterei AUDIT: Der Prüfer kommt von rechts, stempelt das Logo und geht links wieder hinaus
    const at = (performance.now() - auditT) / 1000;
    if (at < 8) {
      const stopX = viewW / 2 + 120;
      const bx = at < 2.5 ? viewW + 40 - (viewW + 40 - stopX) * (at / 2.5) : at < 3.6 ? stopX : stopX - (stopX + 60) * ((at - 3.6) / 4.4);
      if (at > 3.05) stamped = true;
      const walking = at < 2.5 || at > 3.6;
      ctx.save();
      ctx.translate(bx, 0); ctx.scale(-1, 1); ctx.translate(-bx, 0);   // schaut nach links
      drawBoss({ kind: 'pruefer', x: bx - 23, y: cy - 78, w: 46, h: 78, vx: walking ? 2 : 0, t: walking ? at * 1.4 : 0.31 + (at - 2.5) * 1.3,
                 hitT: 0, inv: 0, phase: 1, dead: false });
      ctx.restore();
    }
    P = savedP;

    // Titelblock auf einem weichen Schleier, damit er sich von der Skyline abhebt
    const top = Math.max(30, worldOY * 0.5 + 40);
    const scrim = ctx.createLinearGradient(0, 0, 0, top + 150);
    scrim.addColorStop(0, 'rgba(11,10,38,0.8)'); scrim.addColorStop(0.6, 'rgba(11,10,38,0.5)'); scrim.addColorStop(1, 'rgba(11,10,38,0)');
    ctx.fillStyle = scrim; ctx.fillRect(0, 0, viewW, top + 150);
    drawWordmark(viewW / 2, top + 16, 56);
    if (stamped) {   // bleibt bis zum Neuladen
      ctx.save();
      ctx.translate(viewW / 2 + Math.min(150, viewW * 0.3), top + 30); ctx.rotate(-0.22);
      ctx.globalAlpha = 0.85;
      ctx.font = '900 13px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'; ctx.letterSpacing = '2px';
      const sw2 = ctx.measureText('GEPRÜFT').width + 16;
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2.2; rr(-sw2 / 2, -12, sw2, 24, 4); ctx.stroke();
      ctx.fillStyle = '#ef4444'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('GEPRÜFT', 1, 1);
      ctx.letterSpacing = '0px';
      ctx.restore();
    }
    ctx.letterSpacing = '3px';
    text('DER COMPLIANCE-HELD', viewW / 2, top + 58, 13, INDIGO_L, 'center', null);
    ctx.letterSpacing = '0px';

    // Steuerung als Tastenkappen in einer Zeile
    const groups = showTouch
      ? [[['Links'], 'laufen'], [['Rechts'], 'springen'], [['✓'], 'werfen']]
      : [[['←', '→'], 'laufen'], [['Leertaste'], 'springen'], [['X'], 'werfen']];
    const capFont = '800 11px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    const lblFont = '600 12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    const parts = [];
    let total = 0;
    for (const [keys, label] of groups) {
      for (const k of keys) { ctx.font = capFont; const kw = Math.max(18, ctx.measureText(k).width + 12); parts.push({ k, w: kw }); total += kw + 3; }
      ctx.font = lblFont; const lw = ctx.measureText(label).width; parts.push({ label, w: lw }); total += lw + 18;
    }
    total -= 18;
    let kx = viewW / 2 - total / 2;
    const ky = top + 86;
    ctx.textBaseline = 'middle';
    for (const pt of parts) {
      if (pt.k) {
        ctx.fillStyle = 'rgba(15,12,46,0.6)'; rr(kx, ky - 8, pt.w, 19, 4); ctx.fill();
        ctx.fillStyle = 'rgba(224,231,255,0.14)'; rr(kx, ky - 9, pt.w, 18, 4); ctx.fill();
        ctx.strokeStyle = 'rgba(224,231,255,0.4)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.font = capFont; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
        ctx.fillText(pt.k, kx + pt.w / 2, ky);
        kx += pt.w + 3;
      } else {
        ctx.font = lblFont; ctx.textAlign = 'left'; ctx.fillStyle = INDIGO_LL;
        ctx.fillText(pt.label, kx + 3, ky);
        kx += pt.w + 18;
      }
    }
    if (best > 0) text('Rekord: ' + best, viewW / 2, top + 114, 12, '#fef08a', 'center', null);

    // Unter der Bodenkante sind im Querformat nur ~60px Platz: Levelwahl als Kapsel + Starttext kompakt
    let ty = cy + 40;
    if (maxLevel > 1) {
      const lx = viewW / 2, ly = cy + LEVEL_PICK_DY;
      ctx.fillStyle = 'rgba(11,10,38,0.7)'; rr(lx - 108, ly - 12, 216, 24, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(165,180,252,0.35)'; ctx.lineWidth = 1; ctx.stroke();
      text('◀', lx - 90, ly, 14, startLevel > 1 ? '#ffffff' : INDIGO_D, 'center', null);
      text('Level ' + startLevel + (isBossLevel(startLevel) ? ' · Boss' : ''), lx, ly, 14, '#fef08a', 'center', null);
      text('▶', lx + 90, ly, 14, startLevel < maxLevel ? '#ffffff' : INDIGO_D, 'center', null);
      ty = cy + 48;
    }
    // Starttext pulsiert sanft statt zu blinken
    ctx.globalAlpha = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(time * 3.5));
    text(showTouch ? 'Tippen zum Starten' : 'Leertaste oder Klick zum Starten', viewW / 2, ty, 17, '#ffffff', 'center', INDIGO_DD);
    ctx.globalAlpha = 1;
    if (viewH > viewW) text('Tipp: Handy quer halten!', viewW / 2, ty + 30, 12, INDIGO_LL, 'center', null);
    hudButtons().forEach(drawIconButton);
  }

  function drawFsHint() {
    ctx.fillStyle = 'rgba(15,13,46,0.95)';
    ctx.fillRect(0, 0, viewW, viewH);
    const ios = /iP(hone|od|ad)/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const cy = viewH / 2;
    text('Vollbild', viewW / 2, cy - 92, 30, INDIGO_L);
    if (ios) {
      text('Safari erlaubt auf dem iPhone kein Vollbild per Knopf.', viewW / 2, cy - 50, 13, '#ffffff');
      text('So geht es trotzdem:', viewW / 2, cy - 22, 15, '#fef08a');
      text('1.  Unten auf das Teilen-Symbol tippen (Quadrat mit Pfeil)', viewW / 2, cy + 6, 13, INDIGO_LL);
      text('2.  „Zum Home-Bildschirm“ wählen', viewW / 2, cy + 28, 13, INDIGO_LL);
      text('3.  AGPMan über das neue Symbol starten: ohne Adressleiste!', viewW / 2, cy + 50, 13, INDIGO_LL);
    } else {
      text('Dein Browser unterstützt hier kein Vollbild.', viewW / 2, cy - 30, 14, '#ffffff');
      text('Tipp: Im Browser-Menü „Zum Startbildschirm hinzufügen“', viewW / 2, cy, 13, INDIGO_LL);
      text('und AGPMan von dort starten.', viewW / 2, cy + 22, 13, INDIGO_LL);
    }
    if (performance.now() - stateTime > 300) text('Tippen zum Schließen', viewW / 2, cy + 96, 15, INDIGO_L);
  }

  // Übergang vom Titel ins Level: ein Kreis schließt sich um den Titel-AGPMan, dann öffnet er sich um AGPMan im Level
  let introT = -1e9, outroT = 0;
  const titleHero = { x: 0, y: 0 };
  const OUTRO = 700, INTRO = 1000;
  function iris(cx, cy, e) {   // schwarz mit weicher, unscharfer Kreiskante
    const F = 28, r = e * (Math.hypot(Math.max(cx, viewW - cx), Math.max(cy, viewH - cy)) + F);
    if (r < 1) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, viewW, viewH); return; }
    const g = ctx.createRadialGradient(cx, cy, Math.max(0, r - F), cx, cy, r);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, '#000');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);
  }
  const ease = k => k * k * (3 - 2 * k);
  function drawIntro() {
    const k = (performance.now() - introT) / INTRO;
    if (k < 1) iris(P.x + P.w / 2 - camX, worldOY + P.y + P.h / 2, ease(k));
  }
  function drawOutro() {
    const k = Math.min(1, (performance.now() - outroT) / OUTRO);
    iris(titleHero.x, titleHero.y, ease(1 - k));
  }

  function render() {
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    if (outroT && performance.now() - outroT >= OUTRO) { outroT = 0; startGame(); }
    if (state === 'title') { drawTitle(); if (outroT) drawOutro(); if (fsHint) drawFsHint(); return; }
    drawBackground(camX, lv.theme);
    ctx.save();
    const sh = shake > 0 ? shake * 14 : 0;
    ctx.translate(-camX + (Math.random() - 0.5) * sh, worldOY + (Math.random() - 0.5) * sh);
    drawWorld();
    ctx.restore();
    drawHUD();
    if (showTouch && state === 'play') drawControls();
    drawIntro();
    if (state === 'pause' || state === 'clear' || state === 'over') drawCard();
    if (fsHint) drawFsHint();
  }

  // ---------------------------------------------------------------------------
  // Hauptschleife
  // ---------------------------------------------------------------------------
  let last = performance.now();
  let acc = 0;
  let lastError = '';
  let raf = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    try { tick(now); } catch (err) {
      lastError = String(err && err.message || err);
      if (window.console) console.error(err);
    }
    if (lastError) {
      try {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillRect(0, 0, cv.width, 28 * dpr);
        ctx.fillStyle = '#fecaca';
        ctx.font = (12 * dpr) + 'px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('Fehler: ' + lastError, 8 * dpr, 14 * dpr);
      } catch (e2) { /* nichts mehr zu tun */ }
    }
  }
  function tick(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.1) dt = 0.1;
    if (state === 'play') {
      acc += dt;
      while (acc >= STEP && state === 'play') { update(STEP); acc -= STEP; }
    } else {
      acc = 0;
      time += dt;
      if (lv) updateFx(dt);
    }
    music();
    render();
  }
  raf = requestAnimationFrame(frame);
  if (isPage) cv.focus({ preventScroll: true });
  // Titelmusik so früh wie möglich: sofort versuchen (klappt, wenn die Seite schon eine Nutzer-Interaktion hatte),
  // sonst bei der ersten Interaktion irgendwo auf der Seite – Browser erlauben Ton erst nach einer Geste.
  audioInit();
  for (const t of ['pointerdown', 'keydown', 'touchend']) on(document, t, audioInit, { capture: true, passive: true });
  if (!greeted) {
    greeted = true;
    console.log('%c AGPMan %c Compliance-Held gesucht? Wir stellen ein.',
      'background:#4f46e5;color:#fff;font-weight:900;padding:2px 6px;border-radius:4px',
      'color:#4f46e5;font-weight:700');
  }

  function destroy() {
    cancelAnimationFrame(raf);
    cleanups.forEach(fn => fn());
    cleanups.length = 0;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl && (fsEl === container || fsEl === document.documentElement && isPage)) {
      try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* egal */ }
    }
    if (ac) { try { ac.close(); } catch (e) { /* egal */ } ac = null; }
    cv.remove();
  }

  return { destroy };
}

window.AGPMan = { mount };
})();
