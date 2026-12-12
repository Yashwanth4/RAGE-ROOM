// Rage Room — arena: Matter.js ragdoll on a spring, weapons, juicy effects
const Game = (() => {
  const { Engine, Bodies, Body, Composite, Constraint, Events, Query, Vector } = Matter;

  const WEAPONS = [
    { id: 'slap',    icon: '👋', name: 'Slap',   type: 'melee', power: 15, dmg: 3,   sound: 'slap',   words: ['SLAP!', 'WHAP!', 'SMACK!', 'THWACK!'], color: '#ff4d6d', decal: 'hand', shake: 6 },
    { id: 'punch',   icon: '👊', name: 'Punch',  type: 'melee', power: 22, dmg: 4,   sound: 'punch',  words: ['POW!', 'BAM!', 'WHAM!', 'KAPOW!'], color: '#ffd23f', shake: 11, hitstop: 70 },
    { id: 'hammer',  icon: '🔨', name: 'Bonk',   type: 'melee', power: 27, dmg: 5,   sound: 'bonk',   words: ['BONK!', 'DOINK!', 'CLONK!'], color: '#7ee8c6', shake: 15, hitstop: 100, squish: 1.6 },
    { id: 'chicken', icon: '🐔', name: 'Chicken',type: 'melee', power: 13, dmg: 2.5, sound: 'squeak', words: ['SQUEAK!', 'BWAK!', 'HONK!'], color: '#ffb347', shake: 5, feathers: '#fff3d6' },
    { id: 'teddy',   icon: '🧸', name: 'Teddy',  type: 'melee', power: 11, dmg: 2,   sound: 'thud',   words: ['FLUMP!', 'FWOMP!', 'BOOF!'], color: '#c98b5a', shake: 4, feathers: '#ffffff' },
    { id: 'tomato',  icon: '🍅', name: 'Tomato', type: 'throw', power: 10, dmg: 3,   sound: 'splat',  words: ['SPLAT!', 'SPLORT!', 'SQUELCH!'], color: '#ff6a3d', decal: 'tomato', shake: 5 },
    { id: 'pie',     icon: '🥧', name: 'Pie',    type: 'throw', power: 13, dmg: 4,   sound: 'splat',  words: ['SPLOOSH!', "PIE'D!", 'CREAMED!'], color: '#fff3e0', decal: 'cream', shake: 7 },
    { id: 'egg',     icon: '🥚', name: 'Egg',    type: 'throw', power: 8,  dmg: 2.5, sound: 'splat',  words: ['CRACK!', 'EGGED!', 'YOLK!'], color: '#ffc928', decal: 'yolk', shake: 4 },
    { id: 'grab',    icon: '✋', name: 'Fling',  type: 'grab' },
  ];

  const TAUNTS = ['Is that all?', 'Meh.', 'Yawn…', 'You missed a spot', 'Too slow!', '😏', 'Try harder', 'Was that a slap?', 'Tickles!', "I'm still here"];
  const OUCH = ['OW!', 'Hey!', 'Okay, okay!', 'Not the face!', 'I deserved that', 'Sorry!!', 'Mercy!', 'Ouch…'];

  let canvas, ctx, W, H, dpr, s, floorY;
  let engine, parts = {}, partList = [], walls = [], baseSpring, uprightSpring;
  let bgCanvas, splatCanvas, splatCtx;
  let faceImg = null, targetName = '';
  let running = false, raf = 0, lastT = 0, acc = 0;
  let particles = [], texts = [], projectiles = [], swings = [];
  let shake = 0, hitStop = 0, flash = 0, slowmo = 0, koTimer = 0;
  let headSquish = { x: 1, y: 1, v: 0, a: 0 };
  let dizzy = 0, bruise = 0, lastHitAt = 0, idleTaunt = 0, bubble = null;
  let weapon = WEAPONS[0];
  let rage = 70, rageStart = 70, depleted = false, milestones = {};
  let stats = {};
  let pointer = null, grab = null;
  let screamDir = 1;
  const hooks = {};

  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------------------------------------------------------- setup
  function init(cnv, h) {
    canvas = cnv; ctx = canvas.getContext('2d');
    Object.assign(hooks, h);
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    let rt;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => running && buildWorld(), 200); });
  }

  function start({ face, name, anger }) {
    faceImg = face; targetName = (name || '').trim().toUpperCase();
    rageStart = rage = anger * 10;
    depleted = false; milestones = {};
    stats = { hits: 0, combo: 0, bestCombo: 0, comboTimer: 0, weapons: {}, start: performance.now(), thrown: 0, flings: 0 };
    bruise = 0; dizzy = 0;
    running = true;
    buildWorld();
    hooks.onRage && hooks.onRage(rage, rageStart, statusFor(rage));
    lastT = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
    say(pick(['Go on then.', 'Bring it.', 'Oh, hi 😏', "What'd I do?"]), 2.2);
  }

  function resume() {
    running = true; lastT = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  function stop() { running = false; cancelAnimationFrame(raf); }

  function buildWorld() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    s = clamp(Math.min(H / 720, W / 420), 0.55, 1.45);
    floorY = H - (W < 640 ? 100 : 115);

    engine = Engine.create();
    engine.gravity.y = 1;
    engine.positionIterations = 8; engine.velocityIterations = 6;

    const t = 200;
    walls = [
      Bodies.rectangle(W / 2, floorY + t / 2, W * 3, t, { isStatic: true, label: 'floor', friction: 0.8 }),
      Bodies.rectangle(-t / 2, H / 2, t, H * 3, { isStatic: true, label: 'wall' }),
      Bodies.rectangle(W + t / 2, H / 2, t, H * 3, { isStatic: true, label: 'wall' }),
      Bodies.rectangle(W / 2, -H - t / 2, W * 3, t, { isStatic: true, label: 'wall' }),
    ];
    Composite.add(engine.world, walls);
    buildDummy();

    Events.on(engine, 'collisionStart', onCollision);

    bgCanvas = document.createElement('canvas');
    bgCanvas.width = W * dpr; bgCanvas.height = H * dpr;
    drawBackground(bgCanvas.getContext('2d'));
    splatCanvas = document.createElement('canvas');
    splatCanvas.width = W * dpr; splatCanvas.height = H * dpr;
    splatCtx = splatCanvas.getContext('2d'); splatCtx.scale(dpr, dpr);
    particles = []; texts = []; projectiles = []; swings = [];
  }

  function buildDummy() {
    const group = Body.nextGroup(true);
    const cx = W / 2;
    const legLen = 128 * s, torsoH = 120 * s, headR = 48 * s;
    const hipY = floorY - legLen - 70 * s;           // pelvis floats above the spring
    const torsoY = hipY - torsoH / 2 + 6 * s;
    const headY = torsoY - torsoH / 2 - headR + 4 * s;
    const opt = (extra) => Object.assign({ collisionFilter: { group }, frictionAir: 0.025, friction: 0.5, restitution: 0.25, density: 0.0018 }, extra);
    const rect = (x, y, w, h, kind, extra) => {
      const b = Bodies.rectangle(x, y, w, h, opt(Object.assign({ chamfer: { radius: Math.min(w, h) * 0.45 } }, extra)));
      b.plugin = { w, h, kind, decals: [] }; return b;
    };

    const head = Bodies.circle(cx, headY, headR, opt({ density: 0.0016, restitution: 0.4 }));
    head.plugin = { r: headR, kind: 'head', decals: [] };
    const torso = rect(cx, torsoY, 80 * s, torsoH, 'torso', { density: 0.0024 });
    const ua = 58 * s, la = 54 * s, th = 64 * s, sh = 64 * s;
    const shoulderY = torsoY - torsoH / 2 + 14 * s;
    const uArmL = rect(cx - 50 * s, shoulderY + ua / 2, 22 * s, ua, 'shirtLimb');
    const uArmR = rect(cx + 50 * s, shoulderY + ua / 2, 22 * s, ua, 'shirtLimb');
    const lArmL = rect(cx - 50 * s, shoulderY + ua + la / 2, 19 * s, la, 'arm');
    const lArmR = rect(cx + 50 * s, shoulderY + ua + la / 2, 19 * s, la, 'arm');
    const thighL = rect(cx - 20 * s, hipY + th / 2, 27 * s, th, 'pants');
    const thighR = rect(cx + 20 * s, hipY + th / 2, 27 * s, th, 'pants');
    const shinL = rect(cx - 20 * s, hipY + th + sh / 2, 24 * s, sh, 'shin');
    const shinR = rect(cx + 20 * s, hipY + th + sh / 2, 24 * s, sh, 'shin');

    parts = { head, torso, uArmL, uArmR, lArmL, lArmR, thighL, thighR, shinL, shinR };
    partList = Object.values(parts);

    const j = (a, pa, b, pb, stiffness = 0.9) => Constraint.create({ bodyA: a, pointA: pa, bodyB: b, pointB: pb, length: 0, stiffness, damping: 0.08 });
    const tTop = -torsoH / 2, tBot = torsoH / 2;
    const cons = [
      j(head, { x: 0, y: headR * 0.8 }, torso, { x: 0, y: tTop + 2 * s }, 0.95),
      Constraint.create({ bodyA: head, pointA: { x: 0, y: -headR * 0.5 }, bodyB: torso, pointB: { x: 0, y: tTop - 2 * s }, stiffness: 0.08, damping: 0.05 }),
      j(torso, { x: -36 * s, y: tTop + 14 * s }, uArmL, { x: 0, y: -ua / 2 + 8 * s }),
      j(torso, { x: 36 * s, y: tTop + 14 * s }, uArmR, { x: 0, y: -ua / 2 + 8 * s }),
      j(uArmL, { x: 0, y: ua / 2 - 6 * s }, lArmL, { x: 0, y: -la / 2 + 6 * s }),
      j(uArmR, { x: 0, y: ua / 2 - 6 * s }, lArmR, { x: 0, y: -la / 2 + 6 * s }),
      j(torso, { x: -20 * s, y: tBot - 10 * s }, thighL, { x: 0, y: -th / 2 + 8 * s }),
      j(torso, { x: 20 * s, y: tBot - 10 * s }, thighR, { x: 0, y: -th / 2 + 8 * s }),
      j(thighL, { x: 0, y: th / 2 - 6 * s }, shinL, { x: 0, y: -sh / 2 + 6 * s }),
      j(thighR, { x: 0, y: th / 2 - 6 * s }, shinR, { x: 0, y: -sh / 2 + 6 * s }),
    ];
    // The toy spring: pelvis is held on a coil spring bolted to the floor, plus a soft "stay upright" pull
    baseSpring = Constraint.create({ pointA: { x: cx, y: floorY }, bodyB: torso, pointB: { x: 0, y: tBot }, length: floorY - (torsoY + tBot), stiffness: 0.05, damping: 0.04 });
    uprightSpring = Constraint.create({ pointA: { x: cx, y: torsoY + tTop }, bodyB: torso, pointB: { x: 0, y: tTop }, length: 0, stiffness: 0.012, damping: 0.03 });
    baseSpring.plugin = { stiff: 0.05 }; uprightSpring.plugin = { stiff: 0.012 };
    Composite.add(engine.world, [...partList, ...cons, baseSpring, uprightSpring]);
    headSquish = { x: 1, y: 1, v: 0, a: 0 };
  }

  function reset() {
    if (!running) return;
    const keep = { hits: stats.hits };
    Composite.clear(engine.world, false, true);
    Composite.add(engine.world, walls);
    buildDummy();
    splatCtx.clearRect(0, 0, W, H);
    bruise = 0; dizzy = 0; koTimer = 0;
    Sound.play('stretch');
    say(pick(['Fresh start?', 'Round two!', 'I feel brand new 😏']), 2);
    return keep;
  }

  // ---------------------------------------------------------------- background
  function drawBackground(g) {
    g.scale(dpr, dpr);
    const wall = g.createLinearGradient(0, 0, 0, floorY);
    wall.addColorStop(0, '#2a1f2d'); wall.addColorStop(1, '#3d2a33');
    g.fillStyle = wall; g.fillRect(0, 0, W, floorY);
    // bricks
    const bh = 34 * s + 8, bw = bh * 2.3;
    for (let row = 0, y = 0; y < floorY; row++, y += bh) {
      for (let x = (row % 2) * -bw / 2; x < W; x += bw) {
        const shade = 40 + Math.random() * 18;
        g.fillStyle = `hsl(${350 + Math.random() * 15}, 30%, ${shade * 0.45}%)`;
        g.beginPath(); g.roundRect(x + 3, y + 3, bw - 6, bh - 6, 4); g.fill();
      }
    }
    // graffiti-ish scribbles
    g.save(); g.globalAlpha = 0.12; g.fillStyle = '#ffd23f'; g.font = `${60 * s}px Bangers, Impact`;
    g.translate(W * 0.15, floorY * 0.25); g.rotate(-0.15); g.fillText('LET IT OUT', 0, 0); g.restore();
    g.save(); g.globalAlpha = 0.1; g.fillStyle = '#7ee8c6'; g.font = `${48 * s}px Bangers, Impact`;
    g.translate(W * 0.68, floorY * 0.58); g.rotate(0.12); g.fillText('BREATHE', 0, 0); g.restore();
    // floor
    const fl = g.createLinearGradient(0, floorY, 0, H);
    fl.addColorStop(0, '#4a3b36'); fl.addColorStop(1, '#1d1614');
    g.fillStyle = fl; g.fillRect(0, floorY, W, H - floorY);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2;
    for (let i = -20; i < 20; i++) { g.beginPath(); g.moveTo(W / 2 + i * 60, floorY); g.lineTo(W / 2 + i * 160, H); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, floorY, W, 6);
    // spotlight + vignette
    const sp = g.createRadialGradient(W / 2, floorY * 0.55, 10, W / 2, floorY * 0.55, Math.max(W, H) * 0.6);
    sp.addColorStop(0, 'rgba(255,220,170,.28)'); sp.addColorStop(0.5, 'rgba(255,200,150,.05)'); sp.addColorStop(1, 'rgba(0,0,0,.55)');
    g.fillStyle = sp; g.fillRect(0, 0, W, H);
  }

  // ---------------------------------------------------------------- input
  function toLocal(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function bodyAt(p, radius = 26) {
    const hit = Query.point(partList, p);
    if (hit.length) return hit.includes(parts.head) ? parts.head : hit[0];
    let best = null, bd = radius * s + 10;
    for (const b of partList) {
      const d = Vector.magnitude(Vector.sub(b.position, p)) - (b.plugin.r || Math.min(b.plugin.w, b.plugin.h) / 2);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  function onDown(e) {
    if (!running) return;
    Sound.init();
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    const p = toLocal(e);
    pointer = { id: e.pointerId, x: p.x, y: p.y, sx: p.x, sy: p.y, t: performance.now(), hitDuringDrag: false, lastHit: 0, hist: [{ ...p, t: performance.now() }] };
    if (weapon.type === 'grab') {
      const b = bodyAt(p, 10);
      if (b) {
        const local = Vector.rotate(Vector.sub(p, b.position), -b.angle);
        grab = Constraint.create({ pointA: { ...p }, bodyB: b, pointB: local, stiffness: 0.25, damping: 0.1, length: 0 });
        Composite.add(engine.world, grab);
        Sound.play('stretch');
        if (Math.random() < 0.4) say(pick(['Whoa whoa!', 'Put me down!', 'Hey!!']), 1.2);
      }
    }
  }
  function onMove(e) {
    if (!pointer || e.pointerId !== pointer.id) return;
    const p = toLocal(e), now = performance.now();
    pointer.hist.push({ ...p, t: now }); if (pointer.hist.length > 6) pointer.hist.shift();
    if (grab) { grab.pointA.x = p.x; grab.pointA.y = p.y; }
    else if (weapon.type === 'melee') {
      // swipe-to-hit: fast drags through the dummy land hits along the way
      const dt = Math.max(1, now - (pointer.hist[pointer.hist.length - 2] || pointer).t);
      const vx = (p.x - pointer.x) / dt, vy = (p.y - pointer.y) / dt;
      const speed = Math.hypot(vx, vy);
      if (speed > 0.9 && now - pointer.lastHit > 130) {
        const b = bodyAt(p, 4);
        if (b) {
          const dir = Vector.normalise({ x: vx, y: vy });
          strike(p, b, dir, clamp(speed / 2.2, 0.8, 1.8));
          pointer.lastHit = now; pointer.hitDuringDrag = true;
        }
      }
    }
    pointer.x = p.x; pointer.y = p.y;
  }
  function onUp(e) {
    if (!pointer || e.pointerId !== pointer.id) return;
    const p = toLocal(e);
    const moved = Math.hypot(p.x - pointer.sx, p.y - pointer.sy);
    if (grab) {
      const h = pointer.hist, a = h[0], z = h[h.length - 1];
      const v = Math.hypot(z.x - a.x, z.y - a.y) / Math.max(1, z.t - a.t);
      Composite.remove(engine.world, grab); grab = null;
      if (v > 1.2) { stats.flings++; Sound.play('whoosh'); addText(pick(['YEET!', 'WHEEE!', 'BYE!']), p.x, p.y - 30, '#7ee8c6', 1.1); }
    } else if (weapon.type === 'throw') {
      throwAt(p);
    } else if (weapon.type === 'melee' && !pointer.hitDuringDrag && moved < 30) {
      const b = bodyAt(p);
      if (b) {
        let dir = Vector.sub(b.position, p);
        if (Vector.magnitude(dir) < 8) dir = { x: Math.random() < 0.5 ? -1 : 1, y: -0.2 };
        dir = Vector.normalise({ x: dir.x + (dir.x >= 0 ? 0.6 : -0.6), y: dir.y * 0.6 });
        strike(p, b, dir, 1);
      } else { miss(p); }
    }
    pointer = null;
  }

  function setWeapon(id) { weapon = WEAPONS.find((w) => w.id === id) || WEAPONS[0]; canvas.style.cursor = weapon.type === 'grab' ? 'grab' : 'crosshair'; }

  // ---------------------------------------------------------------- combat
  function strike(p, b, dir, strength) {
    swings.push({ icon: weapon.icon, x: p.x, y: p.y, dir: dir.x >= 0 ? 1 : -1, t: 0, dur: 0.18 });
    applyHit(weapon, b, p, dir, strength);
  }
  function miss(p) {
    swings.push({ icon: weapon.icon, x: p.x, y: p.y, dir: p.x < W / 2 ? 1 : -1, t: 0, dur: 0.18 });
    Sound.play('whoosh');
    if (Math.random() < 0.35) say(pick(['Missed!', 'Ha!', 'Over here!', 'Nope 😏']), 1.1);
  }

  function throwAt(p) {
    const from = { x: W / 2 + rnd(-W * 0.3, W * 0.3), y: H + 40 };
    projectiles.push({ w: weapon, x0: from.x, y0: from.y, x1: p.x, y1: p.y, t: 0, dur: 0.32, rot: rnd(-8, 8) });
    stats.thrown++;
    Sound.play('whoosh');
  }

  function landProjectile(pr) {
    const p = { x: pr.x1, y: pr.y1 };
    const b = bodyAt(p, 6);
    const side = pr.x1 >= pr.x0 ? 1 : -1;
    if (b) applyHit(pr.w, b, p, Vector.normalise({ x: side * rnd(0.6, 1), y: -0.15 }), 1);
    else {
      Sound.play('splat');
      wallSplat(p.x, p.y, pr.w);
      burst(p.x, p.y, pr.w.color, 14, 'drop');
      addText(pick(pr.w.words), p.x, p.y - 20, pr.w.color, 0.8);
      shake = Math.max(shake, 3);
    }
  }

  function applyHit(w, b, p, dir, strength) {
    const pw = w.power * strength * Math.sqrt(s);
    Body.setVelocity(b, { x: clamp(b.velocity.x + dir.x * pw, -45, 45), y: clamp(b.velocity.y + dir.y * pw - pw * 0.2, -45, 45) });
    Body.setAngularVelocity(b, b.angularVelocity + rnd(-0.25, 0.25) * strength);
    const t = parts.torso;
    if (b !== t) Body.setVelocity(t, { x: t.velocity.x + dir.x * pw * 0.35, y: t.velocity.y + dir.y * pw * 0.2 });

    const isHead = b === parts.head;
    // stats & combo
    stats.hits++; stats.combo++; stats.comboTimer = 1.3;
    stats.weapons[w.id] = (stats.weapons[w.id] || 0) + 1;
    if (stats.combo > stats.bestCombo) stats.bestCombo = stats.combo;
    if (stats.combo >= 3) { Sound.play('combo', stats.combo); hooks.onCombo && hooks.onCombo(stats.combo); }
    if (stats.combo === 10) toast('ON FIRE! 🔥');
    if (stats.combo === 20) toast('UNSTOPPABLE! ⚡');
    if (stats.combo === 35) toast('LEGENDARY! 👑');

    // damage → rage drain
    const dmg = w.dmg * strength * (isHead ? 1.25 : 1) * (1 + Math.min(stats.combo, 25) * 0.025);
    drainRage(dmg * 0.45);

    // juice
    Sound.play(w.sound, 1.4);
    if (Math.random() < (isHead ? 0.45 : 0.2) || strength > 1.5) setTimeout(() => Sound.play('oof'), 60);
    shake = Math.max(shake, (w.shake || 5) * Math.min(strength, 1.6));
    if (w.hitstop) hitStop = Math.max(hitStop, w.hitstop / 1000);
    flash = Math.max(flash, w.hitstop ? 0.18 : 0.08);
    burst(p.x, p.y, w.color, 10 + (strength * 6 | 0), 'spark');
    burst(p.x, p.y, '#fff', 4, 'star');
    if (w.feathers) burst(p.x, p.y, w.feathers, 10, 'feather');
    if (w.decal === 'tomato' || w.decal === 'yolk') burst(p.x, p.y, w.color, 16, 'drop');
    if (w.decal === 'cream') burst(p.x, p.y, '#fffaf0', 18, 'drop');
    ring(p.x, p.y, w.color);
    addText(pick(w.words), p.x + rnd(-20, 20), p.y - 40 * s, w.color, 0.9 + Math.min(stats.combo, 20) * 0.02);
    navigator.vibrate && navigator.vibrate(w.hitstop ? 35 : 15);

    if (w.decal && (w.decal !== 'hand' || isHead)) addDecal(b, p, w.decal);
    if (isHead) {
      headSquish.v += (w.squish || 1) * 0.5 * strength;
      bruise = Math.min(1, bruise + 0.035);
      lastHitAt = performance.now();
      if (Math.random() < 0.18) say(pick(OUCH), 1.1);
      if (stats.combo >= 8) dizzy = 2.5;
    }
    idleTaunt = 0;
  }

  function drainRage(amount) {
    if (depleted) return;
    rage = Math.max(0, rage - amount);
    const pct = rage / rageStart;
    [[0.75, 'KEEP GOING! 💪'], [0.5, 'HALFWAY THERE!'], [0.25, 'LET IT ALL OUT!']].forEach(([m, txt]) => {
      if (pct <= m && !milestones[m]) { milestones[m] = true; toast(txt); }
    });
    hooks.onRage && hooks.onRage(rage, rageStart, statusFor(rage));
    if (rage <= 0) knockout();
  }

  function statusFor(r) {
    if (r <= 0) return 'ZEN 🧘';
    if (r > 80) return 'Volcanic 🌋';
    if (r > 60) return 'Fuming 😡';
    if (r > 40) return 'Simmering 😤';
    if (r > 20) return 'Cooling off 😮‍💨';
    return 'Almost zen 😌';
  }

  function knockout() {
    depleted = true;
    toast('K.O.!  RAGE RELEASED 🎉');
    Sound.play('cheer');
    slowmo = 1.4; koTimer = 3.2;
    baseSpring.stiffness = 0; uprightSpring.stiffness = 0;
    const t = parts.torso;
    Body.setVelocity(t, { x: rnd(-8, 8), y: -14 });
    for (let i = 0; i < 120; i++) {
      particles.push({ kind: 'confetti', x: rnd(0, W), y: rnd(-H * 0.3, 0), vx: rnd(-1, 1), vy: rnd(1, 4), life: rnd(3, 5), max: 5, size: rnd(6, 11) * s + 3, color: pick(['#ff3b3b', '#ffd23f', '#7ee8c6', '#4fc3f7', '#ff8a00', '#c77dff']), rot: rnd(0, 6), vr: rnd(-0.2, 0.2), g: 0.03 });
    }
    hooks.onDepleted && hooks.onDepleted();
  }

  // Microphone scream: level 0..1
  function scream(level) {
    if (!running || level < 0.12) return;
    if (Math.random() < 0.02) screamDir = -screamDir;
    const f = level * 0.0035;
    for (const b of partList) Body.applyForce(b, b.position, { x: screamDir * f * b.mass * 6, y: -f * b.mass * 3 });
    drainRage(level * 0.35);
    if (Math.random() < level * 0.5) ring(W / 2, floorY, '#ff8a00', 1.5);
    if (Math.random() < level * 0.15) addText('A' + 'A'.repeat(2 + (level * 8 | 0)) + 'H!', rnd(W * 0.2, W * 0.8), rnd(H * 0.2, H * 0.5), '#ff8a00', 0.7 + level);
    shake = Math.max(shake, level * 8);
    stats.screamed = (stats.screamed || 0) + 1 / 60;
  }

  function onCollision(ev) {
    for (const pair of ev.pairs) {
      const a = pair.bodyA, b = pair.bodyB;
      const part = a.plugin && a.plugin.kind ? a : b.plugin && b.plugin.kind ? b : null;
      const other = part === a ? b : a;
      if (!part || !other.isStatic) continue;
      const sp = Vector.magnitude(part.velocity);
      if (sp > 11 && performance.now() - (part._lastThud || 0) > 150) {
        part._lastThud = performance.now();
        const k = sp / 11;
        Sound.play('thud', k);
        shake = Math.max(shake, Math.min(10, k * 4));
        const pt = pair.collision.supports && pair.collision.supports[0] ? pair.collision.supports[0] : part.position;
        burst(pt.x, pt.y, '#c9b8a8', 8, 'dust');
        if (sp > 16) { addText(pick(['THUD!', 'CRASH!', 'WHUMP!']), pt.x, pt.y - 30, '#ffb347', 0.8); drainRage(Math.min(4, k) * 0.5); }
      }
    }
  }

  // ---------------------------------------------------------------- decals
  function addDecal(b, p, kind) {
    const local = Vector.rotate(Vector.sub(p, b.position), -b.angle);
    const pool = b.plugin.decals;
    pool.push({ x: local.x, y: local.y, rot: rnd(0, Math.PI * 2), kind, size: rnd(0.8, 1.2) * s, seed: Math.random() * 1000, born: performance.now() });
    if (pool.length > 14) pool.shift();
    const hands = pool.filter((d) => d.kind === 'hand');
    if (hands.length > 2) pool.splice(pool.indexOf(hands[0]), 1);
  }
  function wallSplat(x, y, w) {
    if (y > floorY) return;
    const g = splatCtx;
    const c = w.decal === 'cream' ? '#fff6e5' : w.decal === 'yolk' ? '#ffc928' : '#f0522d';
    g.save(); g.translate(x, y); g.globalAlpha = 0.92;
    drawBlob(g, 0, 0, 26 * s, c, Math.random() * 1000);
    for (let i = 0; i < 7; i++) { const a = rnd(0, 6.28), d = rnd(26, 60) * s; drawBlob(g, Math.cos(a) * d, Math.sin(a) * d, rnd(4, 10) * s, c, i); }
    // drips
    if (w.decal === 'cream') { g.fillStyle = c; for (let i = 0; i < 2; i++) { const dx = rnd(-14, 14) * s; g.beginPath(); g.roundRect(dx - 4 * s, 0, 8 * s, rnd(20, 40) * s, 4 * s); g.fill(); } }
    if (w.decal === 'yolk') { g.globalAlpha = 1; drawBlob(g, 0, 0, 12 * s, '#ff9f1c', 3); }
    if (w.decal === 'tomato') {
      g.globalAlpha = 1; drawBlob(g, 4 * s, -4 * s, 11 * s, '#ff8a5c', 7);
      g.fillStyle = '#ffe08a'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(rnd(-18, 18) * s, rnd(-18, 18) * s, 2 * s, 3 * s, rnd(0, 3), 0, 7); g.fill(); }
      g.fillStyle = '#3f9a3a'; g.save(); g.translate(rnd(-10, 10) * s, rnd(-10, 10) * s); for (let i = 0; i < 5; i++) { g.rotate(1.256); g.beginPath(); g.ellipse(6 * s, 0, 6 * s, 2 * s, 0, 0, 7); g.fill(); } g.restore();
    }
    g.restore();
  }
  function drawBlob(g, x, y, r, color, seed) {
    g.fillStyle = color; g.beginPath();
    const n = 12;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = r * (0.75 + 0.35 * Math.abs(Math.sin(seed * 3.7 + i * 1.9)));
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath(); g.fill();
  }
  function drawDecal(g, d) {
    g.save(); g.translate(d.x, d.y); g.rotate(d.rot);
    const age = (performance.now() - d.born) / 1000;
    g.globalAlpha = clamp(1 - (age - 25) / 10, 0, 1) * 0.92;
    const k = d.size;
    if (d.kind === 'hand') {
      g.fillStyle = 'rgba(255, 120, 150, .38)';
      g.beginPath(); g.ellipse(0, 6 * k, 11 * k, 13 * k, 0, 0, 7); g.fill();
      for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(-9 * k + i * 6 * k, -12 * k + Math.abs(i - 1.5) * 2 * k, 2.8 * k, 9 * k, (i - 1.5) * 0.12, 0, 7); g.fill(); }
      g.beginPath(); g.ellipse(13 * k, 4 * k, 2.8 * k, 7 * k, -0.9, 0, 7); g.fill();
    } else if (d.kind === 'tomato') {
      drawBlob(g, 0, 0, 16 * k, '#f0522d', d.seed);
      drawBlob(g, 4 * k, -3 * k, 7 * k, '#ff8a5c', d.seed + 2);
      g.fillStyle = '#f7d774'; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(rnd0(d.seed, i) * 10 * k, rnd0(d.seed, i + 9) * 10 * k, 1.6 * k, 2.4 * k, i, 0, 7); g.fill(); }
    } else if (d.kind === 'cream') {
      drawBlob(g, 0, 0, 26 * k, '#fffaf0', d.seed);
      drawBlob(g, -6 * k, -4 * k, 12 * k, '#ffffff', d.seed + 5);
      g.fillStyle = '#c98b5a'; g.beginPath(); g.ellipse(8 * k, 10 * k, 6 * k, 3 * k, 0.4, 0, 7); g.fill();
      g.fillStyle = '#e63946'; g.beginPath(); g.arc(-2 * k, -8 * k, 4 * k, 0, 7); g.fill();
    } else if (d.kind === 'yolk') {
      drawBlob(g, 0, 0, 18 * k, 'rgba(255,255,240,.85)', d.seed);
      g.fillStyle = '#ffb703'; g.beginPath(); g.arc(2 * k, 1 * k, 8 * k, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(0, -1 * k, 2.5 * k, 0, 7); g.fill();
    }
    g.restore();
  }
  const rnd0 = (seed, i) => Math.sin(seed * 12.9898 + i * 78.233) % 1;

  // ---------------------------------------------------------------- particles & text
  function burst(x, y, color, n, kind) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), v = kind === 'feather' ? rnd(1, 4) : kind === 'dust' ? rnd(0.5, 2.5) : rnd(3, 10);
      particles.push({
        kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (kind === 'drop' ? 3 : 1),
        life: kind === 'feather' ? rnd(1.2, 2) : kind === 'dust' ? rnd(0.4, 0.8) : rnd(0.3, 0.7), max: 1,
        size: (kind === 'star' ? rnd(8, 14) : kind === 'feather' ? rnd(6, 10) : kind === 'dust' ? rnd(6, 14) : rnd(3, 7)) * s + 1,
        color, rot: rnd(0, 6), vr: rnd(-0.3, 0.3), g: kind === 'feather' ? 0.02 : kind === 'dust' ? -0.02 : 0.35,
      });
      particles[particles.length - 1].max = particles[particles.length - 1].life;
    }
  }
  function ring(x, y, color, big = 1) { particles.push({ kind: 'ring', x, y, life: 0.35, max: 0.35, size: 70 * s * big, color }); }
  function addText(text, x, y, color, scale = 1) {
    texts.push({ text, x: clamp(x, 80, W - 80), y: clamp(y, 80, H - 140), color, t: 0, life: 0.75, rot: rnd(-0.25, 0.25), scale, seed: Math.random() * 10 });
    if (texts.length > 8) texts.shift();
  }
  function toast(t) { hooks.onToast && hooks.onToast(t); }
  function say(text, dur) { bubble = { text, t: 0, dur }; }

  // ---------------------------------------------------------------- loop
  function loop(t) {
    if (!running) return;
    let dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
    update(dt);
    render();
    raf = requestAnimationFrame(loop);
  }

  function update(dt) {
    // physics (with hit-stop and slow-motion)
    if (hitStop > 0) hitStop -= dt;
    else {
      const scale = slowmo > 0 ? 0.35 : 1;
      engine.timing.timeScale = scale;
      acc += dt;
      let steps = 0;
      while (acc >= 1 / 60 && steps < 4) { Engine.update(engine, 1000 / 60); acc -= 1 / 60; steps++; }
      if (steps === 4) acc = 0;
    }
    if (slowmo > 0) slowmo -= dt;
    if (koTimer > 0) {
      koTimer -= dt;
      if (koTimer <= 0) {
        baseSpring.stiffness = baseSpring.plugin.stiff; uprightSpring.stiffness = uprightSpring.plugin.stiff;
        Sound.play('bonk'); say(pick(["I'm okay!", "Still standing… barely", 'Okay, you win 🏳️']), 2.2);
      }
    }
    // keep parts sane if they escape
    for (const b of partList) if (b.position.y > H + 200 || b.position.x < -300 || b.position.x > W + 300) { reset(); break; }

    shake *= Math.pow(0.002, dt); if (shake < 0.2) shake = 0;
    flash = Math.max(0, flash - dt * 1.6);
    dizzy = Math.max(0, dizzy - dt);
    bruise = Math.max(0, bruise - dt * 0.004);
    // head squash spring
    headSquish.v += (-headSquish.a * 260 - headSquish.v * 14) * dt;
    headSquish.a += headSquish.v * dt;
    headSquish.x = 1 + headSquish.a * 0.35; headSquish.y = 1 - headSquish.a * 0.3;

    if (stats.comboTimer > 0) { stats.comboTimer -= dt; if (stats.comboTimer <= 0) { stats.combo = 0; hooks.onCombo && hooks.onCombo(0); } }

    idleTaunt += dt;
    if (idleTaunt > 5.5 && !depleted) { idleTaunt = 0; say(pick(TAUNTS), 1.8); }
    if (bubble) { bubble.t += dt; if (bubble.t > bubble.dur) bubble = null; }

    for (const p of particles) {
      p.life -= dt;
      if (p.kind === 'ring') continue;
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      if (p.kind === 'feather') { p.vx *= 0.96; p.vx += Math.sin(p.life * 6) * 0.15; p.vy = Math.min(p.vy, 1.2); }
      if (p.kind === 'confetti') { p.vx += Math.sin(p.life * 4 + p.rot) * 0.05; p.vy = Math.min(p.vy, 3); }
      if (p.kind === 'drop' && p.y > floorY) { p.y = floorY; p.vy *= -0.2; p.vx *= 0.5; }
    }
    particles = particles.filter((p) => p.life > 0);
    for (const tx of texts) tx.t += dt;
    texts = texts.filter((tx) => tx.t < tx.life);
    for (const sw of swings) sw.t += dt;
    swings = swings.filter((sw) => sw.t < sw.dur + 0.1);
    for (const pr of projectiles) { pr.t += dt; if (pr.t >= pr.dur && !pr.done) { pr.done = true; landProjectile(pr); } }
    projectiles = projectiles.filter((pr) => !pr.done);
  }

  // ---------------------------------------------------------------- render
  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    if (shake) ctx.translate(rnd(-shake, shake), rnd(-shake, shake));
    ctx.drawImage(bgCanvas, -10, -10, W + 20, H + 20);
    ctx.drawImage(splatCanvas, 0, 0, W, H);
    drawShadow();
    drawSpring();
    drawDummy();
    drawBubble();
    drawParticles();
    drawSwings();
    drawTexts();
    ctx.restore();
    drawProjectiles();
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.5})`; ctx.fillRect(0, 0, W, H); }
    if (slowmo > 0) { ctx.fillStyle = `rgba(255,210,63,${Math.min(0.12, slowmo * 0.1)})`; ctx.fillRect(0, 0, W, H); }
  }

  function wp(b, lx, ly) { return Vector.add(b.position, Vector.rotate({ x: lx, y: ly }, b.angle)); }

  function drawShadow() {
    const t = parts.torso;
    const h = clamp((floorY - t.position.y) / (H * 0.6), 0.2, 1);
    ctx.fillStyle = `rgba(0,0,0,${0.35 * (1.2 - h)})`;
    ctx.beginPath(); ctx.ellipse(t.position.x, floorY + 4, 90 * s * (1.3 - h * 0.4), 14 * s, 0, 0, 7); ctx.fill();
  }

  function drawSpring() {
    if (koTimer > 0) return;
    const a = baseSpring.pointA, b = wp(parts.torso, 0, parts.torso.plugin.h / 2);
    // base plate
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.ellipse(a.x, a.y, 46 * s, 12 * s, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#555'; ctx.beginPath(); ctx.ellipse(a.x, a.y - 3, 40 * s, 9 * s, 0, 0, 7); ctx.fill();
    const coils = 9, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len, wdt = 16 * s;
    ctx.lineCap = 'round';
    for (const [col, lw] of [['#1a1a1a', 9 * s], ['#b9c2cc', 5 * s], ['#eef3f8', 1.8 * s]]) {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(a.x, a.y - 4);
      for (let i = 1; i <= coils * 2; i++) {
        const k = i / (coils * 2), side = i % 2 ? 1 : -1;
        ctx.lineTo(a.x + dx * k + nx * wdt * side * (i === coils * 2 ? 0 : 1), a.y + dy * k + ny * wdt * side * (i === coils * 2 ? 0 : 1));
      }
      ctx.stroke();
    }
  }

  const SKIN = '#f2c49b', SHIRT = '#e63946', SHIRT_D = '#b81f2c', PANTS = '#2b4c7e', INK = '#15121a';

  function drawLimb(b, fill, extra) {
    const { w, h } = b.plugin;
    ctx.save(); ctx.translate(b.position.x, b.position.y); ctx.rotate(b.angle);
    ctx.fillStyle = fill; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.45); ctx.fill(); ctx.stroke();
    if (extra) extra(w, h);
    for (const d of b.plugin.decals) drawDecal(ctx, d);
    ctx.restore();
  }

  function drawDummy() {
    const P = parts;
    const hand = (w, h) => { ctx.fillStyle = SKIN; ctx.beginPath(); ctx.arc(0, h / 2 + 2 * s, w * 0.75, 0, 7); ctx.fill(); ctx.stroke(); };
    const shoe = (w, h) => { ctx.fillStyle = '#222'; ctx.beginPath(); ctx.ellipse(w * 0.35, h / 2, w * 0.95, w * 0.5, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(-w * 0.4, h / 2 + w * 0.15, w * 1.4, 2.5 * s); };
    drawLimb(P.uArmL, SHIRT_D); drawLimb(P.lArmL, SKIN, hand);
    drawLimb(P.thighL, PANTS); drawLimb(P.shinL, PANTS, shoe);
    drawLimb(P.thighR, PANTS); drawLimb(P.shinR, PANTS, shoe);
    drawLimb(P.torso, SHIRT, (w, h) => {
      ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.beginPath(); ctx.roundRect(-w / 2 + 6, -h / 2 + 6, w * 0.3, h - 12, 10); ctx.fill();
      ctx.fillStyle = PANTS; ctx.beginPath(); ctx.roundRect(-w / 2 + 1.5, h / 2 - 24 * s, w - 3, 22 * s, [0, 0, w * 0.4, w * 0.4]); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(-w / 2 + 2, h / 2 - 26 * s, w - 4, 5 * s);
      if (targetName) {
        ctx.save(); ctx.rotate(-Math.PI / 2 * 0); ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
        let fs = 26 * s; ctx.font = `${fs}px Bangers, Impact`;
        while (ctx.measureText(targetName).width > w * 0.62 && fs > 8) { fs -= 1; ctx.font = `${fs}px Bangers, Impact`; }
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.strokeText(targetName, 0, -h * 0.12); ctx.fillText(targetName, 0, -h * 0.12); ctx.restore();
      }
    });
    drawLimb(P.uArmR, SHIRT); drawLimb(P.lArmR, SKIN, hand);
    drawHead();
  }

  function drawHead() {
    const h = parts.head, r = h.plugin.r;
    ctx.save(); ctx.translate(h.position.x, h.position.y); ctx.rotate(h.angle);
    ctx.scale(headSquish.x, headSquish.y);
    // neck
    ctx.fillStyle = SKIN; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-11 * s, r * 0.6, 22 * s, 22 * s, 5); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
    if (faceImg) {
      ctx.drawImage(faceImg, -r, -r, r * 2, r * 2);
    } else drawCartoonFace(r);
    // bruising / blush
    if (bruise > 0.02) {
      for (const sx of [-1, 1]) {
        const g = ctx.createRadialGradient(sx * r * 0.45, r * 0.2, 1, sx * r * 0.45, r * 0.2, r * 0.45);
        g.addColorStop(0, `rgba(220,40,60,${bruise * 0.55})`); g.addColorStop(1, 'rgba(220,40,60,0)');
        ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
      }
    }
    const since = (performance.now() - lastHitAt) / 1000;
    if (since < 0.15) { ctx.fillStyle = `rgba(255,255,255,${0.5 - since * 3})`; ctx.fillRect(-r, -r, r * 2, r * 2); }
    for (const d of h.plugin.decals) drawDecal(ctx, d);
    ctx.restore();
    ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    // bandage after a beating
    if (stats.hits > 40) {
      ctx.save(); ctx.rotate(-0.5); ctx.fillStyle = '#f5deb3'; ctx.strokeStyle = '#c9a66b'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(-r * 0.25, -r * 0.92, r * 0.5, r * 0.22, 4); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    // dizzy stars orbit
    if (dizzy > 0) {
      const tt = performance.now() / 300;
      ctx.font = `${18 * s + 6}px serif`; ctx.textAlign = 'center';
      for (let i = 0; i < 4; i++) {
        const a = tt + i * Math.PI / 2;
        ctx.globalAlpha = Math.min(1, dizzy);
        ctx.fillText(i % 2 ? '⭐' : '💫', h.position.x + Math.cos(a) * r * 1.2, h.position.y - r * 1.1 + Math.sin(a) * r * 0.3);
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawCartoonFace(r) {
    ctx.fillStyle = SKIN; ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.fillStyle = '#4a2c1a'; ctx.beginPath(); ctx.ellipse(0, -r * 0.85, r * 1.05, r * 0.5, 0, 0, Math.PI * 2); ctx.fill(); // hair
    const since = (performance.now() - lastHitAt) / 1000;
    ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = 3 * s + 1; ctx.lineCap = 'round';
    const ex = r * 0.36, ey = -r * 0.05, es = r * 0.14;
    if (since < 0.5 || depleted) { // X eyes
      for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * ex - es, ey - es); ctx.lineTo(sx * ex + es, ey + es); ctx.moveTo(sx * ex + es, ey - es); ctx.lineTo(sx * ex - es, ey + es); ctx.stroke(); }
      ctx.beginPath(); ctx.ellipse(0, r * 0.48, r * 0.18, r * 0.22, 0, 0, 7); ctx.fill(); // O mouth
    } else if (dizzy > 0) { // spiral eyes
      for (const sx of [-1, 1]) { ctx.beginPath(); for (let a = 0; a < 12; a += 0.3) ctx.lineTo(sx * ex + Math.cos(a + performance.now() / 150) * a * es / 12, ey + Math.sin(a + performance.now() / 150) * a * es / 12); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, r * 0.5, r * 0.2, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else { // smug
      for (const sx of [-1, 1]) {
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(sx * ex, ey, es * 1.3, es, 0, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(sx * ex + es * 0.4, ey + es * 0.2, es * 0.5, 0, 7); ctx.fill();
        ctx.fillStyle = SKIN; ctx.fillRect(sx * ex - es * 1.5, ey - es * 1.3, es * 3, es * 1.1); // half-lidded
        ctx.beginPath(); ctx.moveTo(sx * ex - es * 1.4, ey - es * 0.2); ctx.lineTo(sx * ex + es * 1.4, ey - es * 0.2); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-r * 0.25, r * 0.45); ctx.quadraticCurveTo(r * 0.1, r * 0.55, r * 0.32, r * 0.32); ctx.stroke(); // smirk
    }
  }

  function drawBubble() {
    if (!bubble) return;
    const h = parts.head, r = h.plugin.r;
    const a = Math.min(1, bubble.t * 6, (bubble.dur - bubble.t) * 4);
    const pop = 1 + Math.max(0, 0.25 - bubble.t) * 1.2;
    ctx.save(); ctx.globalAlpha = a;
    ctx.font = `bold ${15 * s + 5}px Nunito, sans-serif`;
    const tw = ctx.measureText(bubble.text).width + 24;
    const side = h.position.x > W / 2 ? -1 : 1;
    let bx = h.position.x + side * (r + 20 + tw / 2), by = h.position.y - r - 18;
    bx = clamp(bx, tw / 2 + 8, W - tw / 2 - 8); by = Math.max(70, by);
    ctx.translate(bx, by); ctx.scale(pop, pop);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-tw / 2, -18, tw, 36, 16); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-side * 10, 16); ctx.lineTo(-side * 26, 32); ctx.lineTo(-side * 22, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(-side * 26, 13, side * 18, 4);
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(bubble.text, 0, 1);
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.save(); ctx.globalAlpha = p.kind === 'confetti' ? Math.min(1, p.life) : a; ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0);
      ctx.fillStyle = p.color;
      switch (p.kind) {
        case 'spark': ctx.fillRect(-p.size, -p.size / 4, p.size * 2.4, p.size / 2); break;
        case 'star': starPath(0, 0, p.size, p.size * 0.45, 5); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke(); break;
        case 'drop': ctx.beginPath(); ctx.arc(0, 0, p.size, 0, 7); ctx.fill(); break;
        case 'feather': ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.35, 0, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-p.size, 0); ctx.lineTo(p.size, 0); ctx.stroke(); break;
        case 'dust': ctx.globalAlpha = a * 0.5; ctx.beginPath(); ctx.arc(0, 0, p.size * (1.5 - a), 0, 7); ctx.fill(); break;
        case 'confetti': ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); break;
        case 'ring': {
          const k = 1 - a; ctx.strokeStyle = p.color; ctx.lineWidth = 6 * a + 1;
          ctx.beginPath(); ctx.arc(0, 0, p.size * (0.3 + k), 0, 7); ctx.stroke(); break;
        }
      }
      ctx.restore();
    }
  }
  function starPath(x, y, R, r, n) {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) { const rr = i % 2 ? r : R, a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath();
  }

  function drawTexts() {
    for (const tx of texts) {
      const k = tx.t / tx.life;
      const pop = k < 0.15 ? 0.4 + (k / 0.15) * 0.9 : k < 0.25 ? 1.3 - ((k - 0.15) / 0.1) * 0.3 : 1;
      const sz = 44 * s * tx.scale + 10;
      ctx.save(); ctx.translate(tx.x, tx.y - k * 30); ctx.rotate(tx.rot); ctx.scale(pop, pop);
      ctx.globalAlpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
      // comic starburst behind
      ctx.font = `${sz}px Bangers, Impact`;
      const tw = ctx.measureText(tx.text).width;
      ctx.fillStyle = tx.color; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath();
      const n = 14;
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2, rr = (i % 2 ? 0.55 : 0.8 + 0.12 * Math.sin(tx.seed + i));
        ctx.lineTo(Math.cos(a) * (tw * 0.5 + 18) * rr * 1.25, Math.sin(a) * sz * rr * 1.1);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.strokeText(tx.text, 0, 2);
      ctx.fillStyle = '#fff'; ctx.fillText(tx.text, 0, 2);
      ctx.restore();
    }
  }

  function drawSwings() {
    for (const sw of swings) {
      const k = clamp(sw.t / sw.dur, 0, 1);
      const ease = 1 - Math.pow(1 - k, 3);
      const x = sw.x - sw.dir * (70 * s) * (1 - ease), y = sw.y - 20 * s * (1 - ease);
      ctx.save(); ctx.translate(x, y); ctx.rotate(sw.dir * (-0.9 + ease * 1.2));
      if (sw.dir < 0) ctx.scale(-1, 1);
      ctx.globalAlpha = sw.t > sw.dur ? 1 - (sw.t - sw.dur) / 0.1 : 1;
      ctx.font = `${64 * s + 14}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(sw.icon, 0, 0);
      // motion lines
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 3;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(-40 * s - 20, i * 14); ctx.lineTo(-70 * s - 20 - (1 - ease) * 30, i * 14); ctx.stroke(); }
      ctx.restore();
    }
  }

  function drawProjectiles() {
    for (const pr of projectiles) {
      const k = clamp(pr.t / pr.dur, 0, 1);
      const x = pr.x0 + (pr.x1 - pr.x0) * k;
      const y = pr.y0 + (pr.y1 - pr.y0) * k - Math.sin(k * Math.PI) * 120 * s;
      const sc = 3.2 - 2.2 * k; // flying away from the camera into the room
      ctx.save(); ctx.translate(x, y); ctx.rotate(pr.rot * k); ctx.scale(sc, sc);
      ctx.font = `${36 * s + 8}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(pr.w.icon, 0, 0);
      ctx.restore();
    }
  }

  // keyboard: random-ish smack on the dummy
  function autoHit() {
    if (!running || weapon.type === 'grab') return;
    const b = Math.random() < 0.5 ? parts.head : pick(partList);
    const p = { x: b.position.x + rnd(-10, 10), y: b.position.y + rnd(-10, 10) };
    if (weapon.type === 'throw') return throwAt(p);
    strike({ x: p.x - (Math.random() < 0.5 ? -1 : 1) * 20, y: p.y }, b, { x: Math.random() < 0.5 ? -1 : 1, y: -0.2 }, 1);
  }

  return {
    WEAPONS, init, start, resume, stop, reset, setWeapon, scream, autoHit,
    get stats() { return stats; }, get rage() { return rage; }, get rageStart() { return rageStart; },
  };
})();
