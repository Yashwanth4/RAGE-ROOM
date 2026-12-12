// Rage Room — app flow: setup → arena → cool-down
// G is whichever engine is active: Game (2D, js/game.js) or Game3D (js/game3d.js)
const game3dReady = import('./game3d.js').then((m) => m.default).catch((e) => { console.warn('3D unavailable', e); return null; });
(() => {
  let G = Game, mode = '3d', g3dInit = false;
  const $ = (id) => document.getElementById(id);
  const screens = { setup: $('screen-setup'), arena: $('screen-arena'), calm: $('screen-calm') };
  function show(name) { Object.entries(screens).forEach(([k, el]) => el.classList.toggle('active', k === name)); }

  const ANGER = [
    ['😌', 'Barely annoyed'], ['🙂', 'Mildly irked'], ['😐', 'A bit bothered'], ['😒', 'Irritated'], ['😠', 'Annoyed'],
    ['😤', 'Really frustrated'], ['😡', 'Properly fuming'], ['🤬', 'Seeing red'], ['🌋', 'About to erupt'], ['💥', 'NUCLEAR'],
  ];
  const AFTER = [
    ['😇', 'Totally at peace'], ['😌', 'Calm'], ['🙂', 'Pretty good'], ['😊', 'Lighter'], ['😐', 'Okay-ish'],
    ['😒', 'Still a bit annoyed'], ['😠', 'Still annoyed'], ['😤', 'Frustrated'], ['😡', 'Fuming'], ['🤬', 'Seeing red'], ['🌋', 'Not done yet'],
  ];
  const AFFIRMATIONS = [
    "Their behaviour is about them. Your peace is about you.",
    "You felt it, you let it out, and nobody got hurt. That's strength.",
    "Anger is a messenger, not a master. You heard it. Now you can let it go.",
    "You can't control what they did. You just took back control of how you feel.",
    "Holding on to anger is like holding a hot coal. Look: your hands are free now.",
    "Some people aren't worth a second thought. You just gave them their last one.",
    "Breathe. You handled today. You'll handle tomorrow too.",
    "Feelings are visitors. Let them come, let them go.",
  ];

  // ------------------------------------------------------------ setup: anger slider
  const anger = $('anger');
  function updateAnger() {
    const v = +anger.value, [e, t] = ANGER[v - 1];
    $('anger-face').textContent = e; $('anger-face').style.transform = `scale(${0.9 + v * 0.04}) rotate(${(v - 5) * 2}deg)`;
    $('anger-text').textContent = `${v} / 10 — ${t}`;
  }
  anger.addEventListener('input', updateAnger); updateAnger();

  // ------------------------------------------------------------ setup: photo crop
  const crop = $('crop-canvas'), cctx = crop.getContext('2d');
  let img = null, cz = 1.4, cx = 0, cy = 0, useDummy = true, landmarks = null, detectToken = 0;
  const faceTools = Promise.all([import('./facefit.js'), import('./facemesh.js')]).catch(() => null);
  function setStatus(text, cls) {
    const el = $('face-status');
    el.className = 'face-status ' + (cls || ''); el.textContent = text; el.classList.toggle('hidden', !text);
  }
  // Find the face, then centre and scale the crop so the eyes sit on the guides
  async function autoAlign(im) {
    const token = ++detectToken;
    landmarks = null;
    setStatus('Finding the face…', 'busy');
    try {
      const tools = await faceTools;
      if (!tools) throw new Error('face tools unavailable');
      const [ff, fm] = tools;
      const lms = await ff.detectFace(im);
      if (token !== detectToken) return;
      if (!lms) { setStatus("Couldn't find a face. Drag and zoom to line it up yourself.", 'warn'); return; }
      landmarks = lms;
      const { l, r } = fm.eyeCentres(im, lms);
      const k = 120 / 0.86, eyeGap = 2 * 0.34 * k, eyeY = 120 - 0.12 * k;
      const base = 240 / Math.min(im.width, im.height);
      const sc = eyeGap / Math.max(1, Math.hypot(r.x - l.x, r.y - l.y));
      const mx = (l.x + r.x) / 2, my = (l.y + r.y) / 2;
      cz = Math.min(8, Math.max(0.3, sc / base));
      $('crop-zoom').max = Math.max(4, Math.ceil(cz * 1.5)); $('crop-zoom').min = Math.min(1, cz * 0.7); $('crop-zoom').value = cz;
      cx = (im.width * sc) / 2 - mx * sc; cy = eyeY - my * sc - (120 - (im.height * sc) / 2);
      drawCrop();
      setStatus('✓ Face found and lined up automatically', 'ok');
    } catch (err) {
      console.warn(err);
      if (token === detectToken) setStatus('Face finder unavailable. Drag and zoom to line it up yourself.', 'warn');
    }
  }
  const guide = $('crop-guide').getContext('2d');
  function drawGuides() {
    guide.clearRect(0, 0, 240, 240);
    if (!img) return;
    // matches the 3D head's sculpted features (eyes, nose, mouth)
    const k = 120 / 0.86;
    guide.strokeStyle = 'rgba(255,255,255,.95)'; guide.lineWidth = 2; guide.setLineDash([4, 4]);
    guide.shadowColor = 'rgba(0,0,0,.7)'; guide.shadowBlur = 3;
    for (const sx of [-1, 1]) { guide.beginPath(); guide.ellipse(120 + sx * 0.34 * k, 120 - 0.12 * k, 15, 10, 0, 0, 7); guide.stroke(); }
    guide.beginPath(); guide.moveTo(120, 120 - 0.02 * k); guide.lineTo(120, 120 + 0.16 * k); guide.stroke();
    guide.beginPath(); guide.ellipse(120, 120 + 0.37 * k, 26, 7, 0, 0, 7); guide.stroke();
  }
  function drawCrop() {
    cctx.clearRect(0, 0, 240, 240);
    drawGuides();
    if (!img) return;
    const base = 240 / Math.min(img.width, img.height), sc = base * cz;
    cctx.drawImage(img, 120 - (img.width * sc) / 2 + cx, 120 - (img.height * sc) / 2 + cy, img.width * sc, img.height * sc);
  }
  $('photo-input').addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => {
      img = im; cz = 1.4; cx = 0; cy = 0; useDummy = false; $('crop-zoom').value = cz;
      // guess: faces are usually in the upper-middle of a portrait
      if (im.height > im.width * 1.1) cy = 240 * 0.12 * cz;
      $('crop-empty').classList.add('hidden'); $('crop-controls').classList.remove('hidden');
      $('crop-zoom').min = 1; $('crop-zoom').max = 4;
      drawCrop(); URL.revokeObjectURL(url);
      autoAlign(im);
    };
    im.src = url;
  });
  $('crop-zoom').addEventListener('input', (e) => { cz = +e.target.value; drawCrop(); });
  let drag = null;
  crop.addEventListener('pointerdown', (e) => { if (!img) return; drag = { x: e.clientX, y: e.clientY, cx, cy }; crop.setPointerCapture(e.pointerId); });
  crop.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const k = 240 / crop.clientWidth;
    cx = drag.cx + (e.clientX - drag.x) * k; cy = drag.cy + (e.clientY - drag.y) * k; drawCrop();
  });
  crop.addEventListener('pointerup', () => (drag = null));
  crop.addEventListener('wheel', (e) => { if (!img) return; e.preventDefault(); cz = Math.min(+$('crop-zoom').max, Math.max(+$('crop-zoom').min, cz - e.deltaY * 0.002)); $('crop-zoom').value = cz; drawCrop(); }, { passive: false });
  $('btn-dummy').addEventListener('click', () => {
    img = null; useDummy = true; landmarks = null; detectToken++; setStatus(''); cctx.clearRect(0, 0, 240, 240); drawGuides();
    $('crop-empty').classList.remove('hidden'); $('crop-controls').classList.add('hidden'); $('photo-input').value = '';
    Sound.init(); Sound.play('pop');
  });

  function faceCanvas() {
    if (useDummy || !img) return null;
    const N = 512, f = N / 240, c = document.createElement('canvas'); c.width = c.height = N;
    const base = 240 / Math.min(img.width, img.height), sc = base * cz * f;
    c.getContext('2d').drawImage(img, N / 2 - (img.width * sc) / 2 + cx * f, N / 2 - (img.height * sc) / 2 + cy * f, img.width * sc, img.height * sc);
    return c;
  }

  // mode toggle
  $('mode-seg').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    mode = b.dataset.mode; Sound.init(); Sound.play('click');
    $('mode-seg').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  });

  // ------------------------------------------------------------ arena
  const bar = $('weapon-bar');
  Game.WEAPONS.forEach((w, i) => {
    const b = document.createElement('button');
    b.className = 'weapon' + (i === 0 ? ' active' : ''); b.dataset.id = w.id; b.title = w.name;
    b.innerHTML = `<span class="key">${i + 1}</span>${w.icon}<span class="name">${w.name}</span>`;
    b.addEventListener('click', () => selectWeapon(w.id));
    bar.appendChild(b);
  });
  const micBtn = document.createElement('button');
  micBtn.className = 'weapon'; micBtn.title = 'Scream into your mic';
  micBtn.innerHTML = `<span class="key">0</span>🎤<span class="name">Scream</span>`;
  micBtn.addEventListener('click', toggleMic);
  bar.appendChild(micBtn);

  function selectWeapon(id) {
    Sound.init(); Sound.play('click');
    G.setWeapon(id);
    bar.querySelectorAll('.weapon').forEach((el) => el.classList.toggle('active', el.dataset.id === id));
  }

  let session = null;
  const hooks = {
    onRage(r, max, status) {
      const pct = Math.max(0, (r / 100) * 100);
      const fill = $('rage-fill'); fill.style.width = pct + '%'; fill.classList.toggle('calm', r / max < 0.3);
      $('rage-status').textContent = status;
      const barEl = fill.parentElement; barEl.classList.remove('pulse'); void barEl.offsetWidth; barEl.classList.add('pulse');
      $('hit-count').textContent = G.stats.hits || 0;
      $('best-combo').textContent = G.stats.bestCombo || 0;
    },
    onCombo(n) {
      const el = $('combo');
      if (n < 3) { el.classList.remove('show'); el.style.opacity = 0; return; }
      el.textContent = `${n}x COMBO!`; el.style.opacity = '';
      el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
      $('hit-count').textContent = G.stats.hits;
      $('best-combo').textContent = G.stats.bestCombo;
    },
    onToast(t) {
      const el = $('toast'); el.textContent = t;
      el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    },
    onDepleted() {
      const b = $('btn-done'); b.textContent = 'Cool down 🌿'; b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 700, iterations: 4 });
    },
  };
  Game.init($('game'), hooks);

  async function pickEngine() {
    if (mode !== '3d') return Game;
    const g3 = await game3dReady;
    if (!g3) return Game;
    if (!g3dInit) {
      try { g3.init($('game3d'), hooks); g3dInit = true; }
      catch (err) { console.warn('WebGL failed, using 2D', err); hooks.onToast('3D not supported here, using 2D'); mode = '2d'; return Game; }
    }
    return g3;
  }

  $('btn-enter').addEventListener('click', async () => {
    Sound.init(); Sound.play('punch');
    let faceMesh = null;
    if (mode === '3d' && landmarks && img && !useDummy) {
      try { const tools = await faceTools; faceMesh = tools ? tools[1].buildFaceMesh(img, landmarks) : null; } catch (e) { console.warn(e); }
    }
    session = { name: $('target-name').value, anger: +anger.value, face: faceCanvas(), faceMesh, startedAt: Date.now() };
    $('btn-done').textContent = 'I feel better ✨';
    show('arena');
    $('loading3d').classList.toggle('hidden', mode !== '3d');
    G = await pickEngine();
    screens.arena.classList.toggle('mode3d', G !== Game);
    $('hint').textContent = G !== Game
      ? 'Tap or swipe on them to hit · Fling tool: drag a limb · 1-9 to switch weapons'
      : 'Tap or swipe on them to hit · drag a limb to fling · 1-9 to switch';
    $('hint').style.opacity = '';
    bar.querySelectorAll('.weapon').forEach((el) => el.classList.toggle('active', el.dataset.id === 'slap'));
    G.setWeapon('slap');
    requestAnimationFrame(() => { G.start(session); $('loading3d').classList.add('hidden'); });
    setTimeout(() => $('hint').style.opacity = 0, 9000);
  });

  $('btn-mute').addEventListener('click', toggleMute);
  function toggleMute() { Sound.setMuted(!Sound.muted); $('btn-mute').textContent = Sound.muted ? '🔇' : '🔊'; }
  $('btn-reset').addEventListener('click', () => G.reset());
  $('btn-done').addEventListener('click', () => { stopMic(); G.stop(); startCalm(); });

  window.addEventListener('keydown', (e) => {
    if (!screens.arena.classList.contains('active') || e.target.tagName === 'INPUT') return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= Game.WEAPONS.length) selectWeapon(Game.WEAPONS[n - 1].id);
    else if (e.key === '0') toggleMic();
    else if (e.key === ' ') { e.preventDefault(); Sound.init(); G.autoHit(); }
    else if (e.key === 'm' || e.key === 'M') toggleMute();
    else if (e.key === 'r' || e.key === 'R') G.reset();
  });

  // ------------------------------------------------------------ microphone scream
  let mic = null;
  async function toggleMic() {
    Sound.init();
    if (mic) return stopMic();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
      const src = Sound.ctx.createMediaStreamSource(stream);
      const an = Sound.ctx.createAnalyser(); an.fftSize = 1024; src.connect(an);
      const buf = new Float32Array(an.fftSize);
      mic = { stream, an, buf, raf: 0 };
      micBtn.classList.add('active');
      hooks.onToast('SCREAM IT OUT! 🎤');
      const tick = () => {
        if (!mic) return;
        an.getFloatTimeDomainData(buf);
        let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const level = Math.min(1, Math.sqrt(sum / buf.length) * 5);
        G.scream(level);
        mic.raf = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      hooks.onToast('Mic blocked 🙊');
    }
  }
  function stopMic() {
    if (!mic) return;
    cancelAnimationFrame(mic.raf); mic.stream.getTracks().forEach((t) => t.stop()); mic = null;
    micBtn.classList.remove('active');
  }

  // ------------------------------------------------------------ cool-down
  const calmCv = $('calm-canvas'), calm = calmCv.getContext('2d');
  let calmRaf = 0, motes = [], dust = [];
  function startCalm() {
    show('calm');
    ['stage-release', 'stage-breathe', 'stage-reflect', 'stage-results'].forEach((id) => $(id).classList.add('hidden'));
    $('stage-release').classList.remove('hidden');
    Sound.init(); Sound.startCalm();
    // draw the face (or the dummy) for the release ritual
    const rf = $('release-face'), rc = rf.getContext('2d');
    rc.clearRect(0, 0, 220, 220);
    rc.save(); rc.beginPath(); rc.arc(110, 110, 100, 0, 7); rc.clip();
    if (session.face) rc.drawImage(session.face, 10, 10, 200, 200);
    else { rc.fillStyle = '#f2c49b'; rc.fillRect(0, 0, 220, 220); rc.font = '140px serif'; rc.textAlign = 'center'; rc.textBaseline = 'middle'; rc.fillText('😏', 110, 118); }
    rc.restore();
    rc.lineWidth = 4; rc.strokeStyle = 'rgba(255,255,255,.7)'; rc.beginPath(); rc.arc(110, 110, 100, 0, 7); rc.stroke();
    rf.style.visibility = 'visible';
    $('btn-release').disabled = false;
    // ambient fireflies
    const W = calmCv.width = innerWidth, H = calmCv.height = innerHeight;
    motes = Array.from({ length: 60 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 2 + 0.5, v: Math.random() * 0.3 + 0.1, p: Math.random() * 6 }));
    dust = [];
    cancelAnimationFrame(calmRaf);
    const loop = () => {
      calm.clearRect(0, 0, W, H);
      for (const m of motes) {
        m.y -= m.v; m.p += 0.02; if (m.y < -5) { m.y = H + 5; m.x = Math.random() * W; }
        calm.fillStyle = `rgba(200,255,240,${0.25 + Math.sin(m.p) * 0.2})`;
        calm.beginPath(); calm.arc(m.x + Math.sin(m.p) * 10, m.y, m.r, 0, 7); calm.fill();
      }
      for (const d of dust) {
        d.t += 1; d.vx += (Math.random() - 0.5) * 0.08; d.vy -= 0.012;
        d.x += d.vx; d.y += d.vy;
        const a = Math.max(0, 1 - d.t / d.life);
        calm.fillStyle = `rgba(${d.c},${a})`; calm.fillRect(d.x, d.y, d.s, d.s);
      }
      dust = dust.filter((d) => d.t < d.life);
      calmRaf = requestAnimationFrame(loop);
    };
    loop();
  }

  $('btn-release').addEventListener('click', () => {
    $('btn-release').disabled = true;
    const rf = $('release-face'), r = rf.getBoundingClientRect();
    const data = rf.getContext('2d').getImageData(0, 0, 220, 220).data;
    const step = 4, k = r.width / 220;
    for (let y = 0; y < 220; y += step) for (let x = 0; x < 220; x += step) {
      const i = (y * 220 + x) * 4; if (data[i + 3] < 50) continue;
      dust.push({ x: r.left + x * k, y: r.top + y * k, vx: (Math.random() - 0.5) * 0.6 + 0.3, vy: -Math.random() * 0.5, s: step * k, t: -((220 - y) + x * 0.4) * 0.35 * Math.random(), life: 140 + Math.random() * 120, c: `${data[i]},${data[i + 1]},${data[i + 2]}` });
    }
    dust.forEach((d) => { d.life += Math.max(0, -d.t); });
    rf.style.visibility = 'hidden';
    Sound.play('shatter'); Sound.play('chime');
    setTimeout(() => { $('stage-release').classList.add('hidden'); startBreathing(); }, 2800);
  });

  let breatheTimer = [];
  function startBreathing() {
    $('stage-breathe').classList.remove('hidden');
    const c = $('breathe-circle'), txt = $('breathe-text'), sub = $('breathe-sub');
    const phases = [['Breathe in', 4, 260, 0.75], ['Hold', 4, 260, 0.75], ['Breathe out', 6, 120, 0.25]];
    let t = 1200;
    breatheTimer.forEach(clearTimeout); breatheTimer = [];
    for (let round = 0; round < 3; round++) {
      for (const [label, secs, size, vol] of phases) {
        breatheTimer.push(setTimeout(() => {
          txt.textContent = label;
          sub.textContent = `Breath ${round + 1} of 3`;
          c.style.transitionDuration = secs + 's';
          c.style.width = c.style.height = size + 'px';
          Sound.breath(vol, secs);
        }, t));
        t += secs * 1000;
      }
    }
    breatheTimer.push(setTimeout(endBreathing, t));
  }
  function endBreathing() {
    breatheTimer.forEach(clearTimeout); breatheTimer = [];
    Sound.play('chime');
    $('stage-breathe').classList.add('hidden');
    $('stage-reflect').classList.remove('hidden');
    const after = $('anger-after'); after.value = Math.max(0, Math.min(10, Math.round(session.anger * 0.4))); updateAfter();
  }
  $('btn-skip-breathe').addEventListener('click', endBreathing);

  function updateAfter() {
    const v = +$('anger-after').value, [e, t] = AFTER[v];
    $('anger-after-face').textContent = e; $('anger-after-text').textContent = `${v} / 10 — ${t}`;
  }
  $('anger-after').addEventListener('input', updateAfter);

  $('btn-results').addEventListener('click', () => {
    const before = session.anger, after = +$('anger-after').value;
    const st = G.stats;
    const drop = before > 0 ? Math.round(((before - after) / before) * 100) : 0;
    const fav = Object.entries(st.weapons || {}).sort((a, b) => b[1] - a[1])[0];
    const favW = fav ? Game.WEAPONS.find((w) => w.id === fav[0]) : null;
    const mins = Math.max(1, Math.round((Date.now() - session.startedAt) / 60000));
    $('result-delta').innerHTML = after < before
      ? `${before} → ${after} <small>${drop}% less angry. Nicely done.</small>`
      : after === before ? `${before} → ${after} <small>Still holding on. Want another round?</small>`
      : `${before} → ${after} <small>Okay, that's real. Go again, or take a walk outside.</small>`;
    $('result-grid').innerHTML = `
      <div><b>${st.hits || 0}</b><span>hits landed</span></div>
      <div><b>${st.bestCombo || 0}x</b><span>best combo</span></div>
      <div><b>${favW ? favW.icon + ' ' + favW.name : '—'}</b><span>weapon of choice</span></div>
      <div><b>${mins} min</b><span>of letting go</span></div>`;
    $('affirmation').textContent = '“' + AFFIRMATIONS[(Math.random() * AFFIRMATIONS.length) | 0] + '”';
    $('stage-reflect').classList.add('hidden');
    $('stage-results').classList.remove('hidden');
    Sound.play('chime');
  });

  $('btn-again').addEventListener('click', () => {
    Sound.stopCalm(); cancelAnimationFrame(calmRaf);
    show('arena');
    requestAnimationFrame(() => G.resume());
  });
  $('btn-new').addEventListener('click', () => {
    Sound.stopCalm(); cancelAnimationFrame(calmRaf);
    show('setup');
  });
})();
