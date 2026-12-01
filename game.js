/*!
 * KANGHEE-CHU VOLLEYBALL — game.js
 * 게임 루프 · 입력(키보드/터치) · UI · Web Audio 합성 효과음
 */
(function () {
  'use strict';

  var P = window.PVPhysics;
  var R = window.PVRenderer;
  if (!P || !R) { console.error('physics.js / renderer.js 로드 실패'); return; }

  var W = R.W, H = R.H, STEP = 1 / 120, SS = 1;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d', { alpha: false });

  /* ───────────── 배경 캐시 ───────────── */
  var bgCanvas = document.createElement('canvas');
  bgCanvas.width = W; bgCanvas.height = H;
  (function bakeBackground() {
    var bctx = bgCanvas.getContext('2d');
    R.drawSky(bctx);
    R.drawSun(bctx, 0);
    R.drawSea(bctx, 0);
    R.drawSand(bctx, 0);
  })();

  /* ───────────── 캔버스 해상도 (CSS 크기 × DPR, 성능에 맞춰 자동 조정) ───────────── */
  var scale = 1;
  var qualityCap = Math.min(2, window.devicePixelRatio || 1);
  var perfGraceUntil = 0;
  function resizeCanvas() {
    var rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    var dpr = Math.min(window.devicePixelRatio || 1, qualityCap);
    var bw = Math.round(Math.min(1920, rect.width * dpr));
    var bh = Math.round(bw * H / W);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    scale = bw / W;
  }
  window.addEventListener('resize', resizeCanvas);

  /* ───────────── 상태 ───────────── */
  var app = {
    mode: 'title',           // title | playing | paused | over
    muted: false,
    playing: null,           // 현재 매치 상태
    showcase: null,          // 타이틀 배경
    last: 0,
    t: 0,
    acc: 0,
    resultTimer: 0,
    resultShown: false,
    playStart: 0,
    hintUntil: 0,
    fps: 0, frames: 0, fpsAt: 0
  };

  var opts = { mode: 'ai', difficulty: 'normal', targetScore: 5 };
  var keys = Object.create(null);
  var touch = { left: false, right: false, jump: false, attack: false };
  var input = {
    p0: { left: false, right: false, up: false, down: false, attack: false },
    p1: { left: false, right: false, up: false, down: false, attack: false }
  };

  /* ───────────── Web Audio ───────────── */
  var Audio = (function () {
    var ac = null, master = null, ready = false, noiseBuf = null, muted = false;

    function ensure() {
      if (ready) { if (ac && ac.state === 'suspended') { try { ac.resume(); } catch (e) {} } return true; }
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.32;
        master.connect(ac.destination);
        var len = Math.floor(ac.sampleRate * 0.6);
        noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        ready = true;
        return true;
      } catch (e) { ready = false; return false; }
    }

    function tone(f1, f2, dur, type, gain, delay) {
      if (!ready || muted) return;
      try {
        var t0 = ac.currentTime + (delay || 0);
        var o = ac.createOscillator();
        var g = ac.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(f1, t0);
        if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain || 0.25), t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(master);
        o.start(t0); o.stop(t0 + dur + 0.02);
      } catch (e) {}
    }

    function noise(dur, gain, fc, q, delay) {
      if (!ready || muted || !noiseBuf) return;
      try {
        var t0 = ac.currentTime + (delay || 0);
        var s = ac.createBufferSource();
        s.buffer = noiseBuf;
        var f = ac.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.setValueAtTime(fc || 900, t0);
        f.Q.value = q || 1.2;
        var g = ac.createGain();
        g.gain.setValueAtTime(gain || 0.2, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        s.connect(f); f.connect(g); g.connect(master);
        s.start(t0); s.stop(t0 + dur + 0.02);
      } catch (e) {}
    }

    var sfx = {
      hit: function () { noise(0.09, 0.22, 1400, 0.9); tone(260, 130, 0.1, 'sine', 0.22); },
      smash: function () { noise(0.12, 0.28, 900, 0.8); tone(200, 90, 0.16, 'square', 0.12); },
      spike: function () {
        noise(0.26, 0.4, 2600, 0.6);
        tone(1100, 120, 0.28, 'sawtooth', 0.16);
        tone(150, 55, 0.34, 'sine', 0.4);
        tone(880, 1320, 0.1, 'triangle', 0.12);
      },
      dive: function () { noise(0.16, 0.14, 1800, 1.6); tone(520, 700, 0.1, 'sine', 0.08); },
      jump: function () { tone(420, 720, 0.11, 'sine', 0.14); },
      land: function () { noise(0.1, 0.14, 380, 1.1); tone(140, 90, 0.09, 'sine', 0.12); },
      net: function () { noise(0.1, 0.16, 1200, 2.2); tone(320, 200, 0.1, 'triangle', 0.08); },
      wall: function () { tone(300, 180, 0.07, 'sine', 0.08); },
      serve: function () { tone(520, 780, 0.12, 'triangle', 0.12); },
      point: function () {
        [523, 659, 784, 1046].forEach(function (f, i) { tone(f, f, 0.16, 'triangle', 0.16, i * 0.075); });
      },
      setWin: function () {
        [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, f, 0.22, 'triangle', 0.2, i * 0.1); });
        tone(262, 262, 0.6, 'sine', 0.14, 0.05);
      },
      lose: function () {
        [440, 392, 330, 262].forEach(function (f, i) { tone(f, f * 0.98, 0.24, 'sine', 0.14, i * 0.11); });
      },
      win: function () {
        [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) { tone(f, f, 0.3, 'triangle', 0.2, i * 0.12); });
      },
      ui: function () { tone(660, 880, 0.07, 'sine', 0.1); }
    };

    return {
      ensure: ensure,
      play: function (name) { if (!ready) ensure(); if (muted) return; if (sfx[name]) sfx[name](); },
      setMuted: function (m) { muted = m; if (master) master.gain.value = m ? 0 : 0.32; },
      isMuted: function () { return muted; }
    };
  })();

  /* ───────────── 타이틀 쇼케이스 ───────────── */
  function makeShowcase() {
    var s = P.createGame({ mode: 'ai', difficulty: 'normal', targetScore: 5, seed: 7 });
    s.players[0].x = 430;
    s.players[0].y = P.CFG.GROUND;
    s.players[0].facing = 1;
    s.players[0].expr = 'idle';
    s.players[1].x = 850;
    s.players[1].y = P.CFG.GROUND;
    s.players[1].facing = -1;
    s.players[1].expr = 'idle';
    s.ball.x = 640;
    s.ball.y = 252;
    s.ball.vx = 0; s.ball.vy = 0;
    s.phase = 'showcase';
    s.banner = null;
    return s;
  }

  /* ───────────── 시작/종료 ───────────── */
  function startGame(override) {
    var o = override || opts;
    Audio.ensure();
    app.playing = P.createGame({
      mode: o.mode,
      difficulty: o.difficulty,
      targetScore: Number(o.targetScore) || 5,
      seed: (Date.now() % 100000) + 13
    });
    app.mode = 'playing';
    app.resultShown = false;
    app.resultTimer = 0;
    app.acc = 0;
    app.playStart = performance.now();
    app.hintUntil = performance.now() + 9000;
    perfGraceUntil = performance.now() + 4000;
    document.getElementById('stage').classList.add('is-playing');
    hideScreens();
    updateTouchVisibility();
    Audio.play('serve');
    input.p0.left = input.p0.right = input.p0.up = input.p0.down = input.p0.attack = false;
  }

  function goTitle() {
    app.mode = 'title';
    app.playing = null;
    app.showcase = makeShowcase();
    document.getElementById('stage').classList.remove('is-playing');
    document.getElementById('screen-title').classList.remove('is-hidden');
    document.getElementById('screen-pause').classList.add('is-hidden');
    document.getElementById('screen-result').classList.add('is-hidden');
    updateTouchVisibility();
  }

  /* ───────────── 화면 토글 ───────────── */
  function hideScreens() {
    ['screen-title', 'screen-pause', 'screen-result'].forEach(function (id) {
      document.getElementById(id).classList.add('is-hidden');
    });
  }
  function togglePause(force) {
    if (app.mode === 'playing') {
      app.mode = 'paused';
      document.getElementById('screen-pause').classList.remove('is-hidden');
    } else if (app.mode === 'paused' && force !== true) {
      app.mode = 'playing';
      document.getElementById('screen-pause').classList.add('is-hidden');
      app.last = performance.now();
    }
  }

  function updateTouchVisibility() {
    var el = document.getElementById('touch');
    var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    var small = window.innerWidth < 900;
    var show = app.mode === 'playing' && opts.mode === 'ai' && (coarse || small);
    el.classList.toggle('is-hidden', !show);
  }

  function showToast(text) {
    var t = document.getElementById('toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.style.cssText = 'position:absolute;left:50%;top:112px;transform:translateX(-50%);' +
        'background:rgba(28,54,74,0.78);color:#fff;font-weight:800;font-size:14px;padding:9px 18px;' +
        'border-radius:999px;z-index:6;pointer-events:none;transition:opacity .4s ease;white-space:nowrap;' +
        'font-family:-apple-system,system-ui,sans-serif;letter-spacing:-0.01em;';
      document.getElementById('stage').appendChild(t);
    }
    t.textContent = text;
    t.style.opacity = '1';
    clearTimeout(showToast._h);
    showToast._h = setTimeout(function () { t.style.opacity = '0'; }, 1500);
  }

  /* ───────────── 입력 ───────────── */
  var KEYMAP = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
    Space: 'attack', Enter: 'attack', KeyZ: 'attack'
  };
  var KEY2P = { KeyJ: 'left', KeyL: 'right', KeyI: 'up', KeyK: 'attack', KeyU: 'down' };

  function readInput() {
    var a = input.p0, b = input.p1;
    a.left = !!(keys.ArrowLeft || keys.KeyA || touch.left);
    a.right = !!(keys.ArrowRight || keys.KeyD || touch.right);
    a.up = !!(keys.ArrowUp || keys.KeyW || touch.jump);
    a.down = !!(keys.ArrowDown || keys.KeyS);
    a.attack = !!(keys.Space || keys.Enter || keys.KeyZ || touch.attack);
    b.left = !!keys.KeyJ;
    b.right = !!keys.KeyL;
    b.up = !!keys.KeyI;
    b.down = !!keys.KeyU;
    b.attack = !!keys.KeyK;
  }

  function onKey(e, down) {
    var code = e.code;
    if (down) Audio.ensure();
    if (code in KEYMAP || code in KEY2P || code === 'Escape' || code === 'KeyM' || code === 'KeyR' || code === 'KeyF') {
      if (code === 'Space' || code.indexOf('Arrow') === 0) e.preventDefault();
    }
    keys[code] = down;
    if (!down) return;
    if (code === 'Escape') { if (app.mode === 'playing' || app.mode === 'paused') togglePause(); }
    if (code === 'KeyM') toggleSound();
    if (code === 'KeyR') { if (app.mode === 'playing' || app.mode === 'paused' || app.mode === 'over') startGame(); }
    if (code === 'KeyF' && document.fullscreenElement == null) {
      var st = document.getElementById('stage');
      if (st.requestFullscreen) st.requestFullscreen().catch(function () {});
    }
    if (code === 'Enter' && (app.mode === 'title')) { startGame(); }
  }
  window.addEventListener('keydown', function (e) { if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; } onKey(e, true); });
  window.addEventListener('keyup', function (e) { onKey(e, false); });
  window.addEventListener('blur', function () { keys = Object.create(null); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && app.mode === 'playing') togglePause();
  });

  /* 터치 패드 */
  (function wireTouch() {
    var root = document.getElementById('touch');
    root.addEventListener('pointerdown', function (e) {
      var btn = e.target.closest('[data-touch]');
      if (!btn) return;
      e.preventDefault();
      Audio.ensure();
      var k = btn.getAttribute('data-touch');
      touch[k] = true;
      btn.classList.add('is-down');
      btn.setPointerCapture && btn.setPointerCapture(e.pointerId);
    });
    function release(e) {
      var btn = e.target.closest ? e.target.closest('[data-touch]') : null;
      if (!btn) return;
      touch[btn.getAttribute('data-touch')] = false;
      btn.classList.remove('is-down');
    }
    root.addEventListener('pointerup', release);
    root.addEventListener('pointercancel', release);
    root.addEventListener('pointerleave', release);
    root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  })();

  /* ───────────── 오디오 토글 ───────────── */
  function toggleSound() {
    app.muted = !app.muted;
    Audio.setMuted(app.muted);
    var b = document.getElementById('btn-sound');
    b.textContent = app.muted ? '🔇' : '🔊';
    b.setAttribute('aria-label', app.muted ? '소리 켜기' : '소리 끄기');
  }

  /* ───────────── 이벤트 → 사운드 ───────────── */
  var eventCooldown = {};
  function drainEvents(st, withSound) {
    for (var i = 0; i < st.events.length; i++) {
      var ev = st.events[i];
      if (withSound) {
        if (ev.type === 'hit') Audio.play('hit');
        else if (ev.type === 'smash') Audio.play('smash');
        else if (ev.type === 'spike') Audio.play('spike');
        else if (ev.type === 'dive' || ev.type === 'dash') Audio.play('dive');
        else if (ev.type === 'jump') Audio.play('jump');
        else if (ev.type === 'land') { if (ev.power > 260) Audio.play('land'); }
        else if (ev.type === 'net') Audio.play('net');
        else if (ev.type === 'wall') Audio.play('wall');
        else if (ev.type === 'serve') Audio.play('serve');
        else if (ev.type === 'point') {
          var myWin = ev.side === 0;
          var vsAI = opts.mode === 'ai';
          if (ev.matchEnded) { setTimeout(function () { Audio.play(myWin ? 'win' : 'lose'); }, 260); }
          else if (ev.setEnded) { setTimeout(function () { Audio.play(myWin ? 'setWin' : 'lose'); }, 200); }
          else Audio.play('point');
          Audio.play(vsAI && myWin ? 'point' : 'point');
        }
      }
    }
    st.events.length = 0;
  }

  /* ───────────── 결과 화면 ───────────── */
  function showResult(st) {
    app.mode = 'over';
    app.resultShown = true;
    document.getElementById('stage').classList.remove('is-playing');
    document.getElementById('touch').classList.add('is-hidden');
    var w = st.winner === 0 ? 0 : 1;
    var isAI = opts.mode === 'ai';
    var win = w === 0;
    var title = document.getElementById('result-title');
    var eyebrow = document.getElementById('result-eyebrow');
    var sub = document.getElementById('result-sub');
    if (isAI) {
      title.textContent = win ? '승리! ⚡' : '패배… 💤';
      eyebrow.textContent = win ? 'MATCH WINNER' : 'MATCH OVER';
      sub.textContent = win
        ? (opts.difficulty === 'hell' ? '지옥 난이도마저 정복한 강희츄!' : '강희츄, 코트를 지배하다')
        : '강희츄가 하품을 한다… 다시 한 판?';
    } else {
      title.textContent = win ? '1P 승리! ⚡' : '2P 승리! 🔵';
      eyebrow.textContent = 'MATCH WINNER';
      sub.textContent = win ? '강희츄의 완승' : '라이벌의 스파이크가 빛났다';
    }
    document.getElementById('result-score-0').textContent = st.score[0];
    document.getElementById('result-score-1').textContent = st.score[1];
    var stats = document.getElementById('result-stats');
    stats.innerHTML = '';
    var rows = [
      ['세트 스코어', st.sets[0] + ' : ' + st.sets[1]],
      ['최장 랠리', st.stats.maxRally + '회'],
      ['스파이크', st.stats.spikes[0] + ' : ' + st.stats.spikes[1]],
      ['총 랠리', st.stats.rallies + '회']
    ];
    rows.forEach(function (r) {
      var d = document.createElement('div');
      var dt = document.createElement('dt'); dt.textContent = r[0];
      var dd = document.createElement('dd'); dd.textContent = r[1];
      d.appendChild(dt); d.appendChild(dd);
      stats.appendChild(d);
    });
    document.getElementById('screen-result').classList.remove('is-hidden');
  }

  /* ───────────── 루프 ───────────── */
  function frame(ts) {
    var dt = (ts - app.last) / 1000;
    app.last = ts;
    if (!isFinite(dt) || dt <= 0) dt = 1 / 60;
    dt = Math.min(dt, 0.05);
    app.t += dt;

    if (app.mode === 'playing' && app.playing) {
      app.acc += dt;
      var guard = 0;
      while (app.acc >= STEP && guard++ < 12) {
        readInput();
        P.step(app.playing, STEP, input);
        app.acc -= STEP;
      }
      drainEvents(app.playing, true);
      if (app.playing.phase === 'matchEnd') {
        app.resultTimer += dt;
        if (app.resultTimer > 1.15) showResult(app.playing);
      }
    } else if (app.mode === 'title') {
      if (!app.showcase) app.showcase = makeShowcase();
      var sh = app.showcase;
      sh.ball.y = 252 + Math.sin(app.t * 1.6) * 10;
      sh.ball.spin = app.t * 0.6;
      sh.players[0].blink = 0;
      sh.time = app.t;
    }

    render();
    requestAnimationFrame(frame);
  }

  function render() {
    if (!scale || canvas.width !== Math.round(canvas.getBoundingClientRect().width * Math.min(window.devicePixelRatio || 1, 2))) resizeCanvas();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, W, H);

    if (app.mode === 'title') {
      var sh = app.showcase;
      if (sh) {
        R.drawScene(ctx, sh, app.t, { bg: bgCanvas });
      }
      drawFaces();
      return;
    }

    var st = app.playing;
    if (!st) return;
    R.drawScene(ctx, st, app.t, { bg: bgCanvas });
    var label = opts.mode === 'ai'
      ? (P.DIFF[opts.difficulty] ? P.DIFF[opts.difficulty].name + ' 난이도' : '')
      : '2P 로컬 대전';
    R.drawScoreboard(ctx, st, app.t, label);
    drawHint(st);
  }

  function drawHint(st) {
    var now = performance.now();
    if (now > app.hintUntil || app.mode !== 'playing') return;
    var touchUI = !document.getElementById('touch').classList.contains('is-hidden');
    if (touchUI) return;
    var k = Math.min(1, (app.hintUntil - now) / 900);
    ctx.save();
    ctx.globalAlpha = 0.85 * k;
    ctx.textAlign = 'center';
    ctx.font = '700 13px "Noto Sans CJK KR", sans-serif';
    ctx.fillStyle = 'rgba(28,52,70,0.62)';
    var txt = opts.mode === 'ai'
      ? 'A / D 이동 · W 점프 · SPACE 스파이크 · S 강타'
      : '1P: A D W SPACE   ·   2P: J L I K';
    var w = ctx.measureText(txt).width + 34;
    Rr(ctx, W / 2 - w / 2, H - 52, w, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#FFFDF4';
    ctx.fillText(txt, W / 2, H - 32);
    ctx.restore();
  }
  function Rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  /* ───────────── 표정 미리보기 ───────────── */
  var faceCanvases = [];
  (function initFaces() {
    var list = document.querySelectorAll('canvas.face');
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      var cssW = 130, cssH = 150;
      c.width = Math.round(cssW * dpr);
      c.height = Math.round(cssH * dpr);
      faceCanvases.push({
        el: c,
        ctx: c.getContext('2d'),
        expr: c.getAttribute('data-expr'),
        dpr: dpr,
        w: cssW, h: cssH
      });
    }
  })();

  function drawFaces() {
    for (var i = 0; i < faceCanvases.length; i++) {
      var f = faceCanvases[i];
      var c = f.ctx;
      c.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
      c.clearRect(0, 0, f.w, f.h);
      // 배경
      var g = c.createLinearGradient(0, 0, 0, f.h);
      if (f.expr === 'angry') { g.addColorStop(0, '#5E1B16'); g.addColorStop(1, '#2A0E0C'); }
      else if (f.expr === 'happy') { g.addColorStop(0, '#FFF1F6'); g.addColorStop(1, '#FFE3EE'); }
      else if (f.expr === 'bad') { g.addColorStop(0, '#DCEFF8'); g.addColorStop(1, '#B9DCEC'); }
      else { g.addColorStop(0, '#F2FBFF'); g.addColorStop(1, '#DFF2FB'); }
      c.fillStyle = g;
      c.fillRect(0, 0, f.w, f.h);

      // 얼굴이 카드에 꽉 차도록 머리 중심을 기준으로 확대
      var scale = Math.min(0.46, (f.h - 16) / 300);
      var zoom = 1.14;
      var bob = Math.sin(app.t * 2 + i) * 1.2;
      R.drawChu(c, {
        x: f.w / 2,
        y: f.h * 0.48 + 152 * scale * zoom + bob,
        scale: scale,
        zoom: zoom,
        facing: 1,
        theme: 'p1',
        expr: f.expr,
        t: app.t + i * 0.7,
        run: 0,
        rival: false
      });
    }
  }

  /* ───────────── UI 배선 ───────────── */
  function segWire(id, attr, onChange) {
    var root = document.getElementById(id);
    root.addEventListener('click', function (e) {
      var btn = e.target.closest('button[' + attr + ']');
      if (!btn) return;
      var kids = root.querySelectorAll('button');
      for (var i = 0; i < kids.length; i++) kids[i].classList.remove('is-active');
      btn.classList.add('is-active');
      Audio.ensure();
      Audio.play('ui');
      onChange(btn.getAttribute(attr));
    });
  }

  segWire('seg-mode', 'data-mode', function (v) {
    opts.mode = v;
    document.getElementById('seg-diff').classList.toggle('is-disabled', v === '2p');
    document.getElementById('seg-diff').setAttribute('aria-disabled', v === '2p' ? 'true' : 'false');
    updateTouchVisibility();
  });
  segWire('seg-diff', 'data-diff', function (v) { opts.difficulty = v; });
  segWire('seg-target', 'data-target', function (v) { opts.targetScore = Number(v); });

  document.getElementById('btn-start').addEventListener('click', function () { startGame(); });
  document.getElementById('btn-sound').addEventListener('click', toggleSound);
  document.getElementById('btn-pause').addEventListener('click', function () { togglePause(); });
  document.getElementById('btn-resume').addEventListener('click', function () { togglePause(); });
  document.getElementById('btn-restart-pause').addEventListener('click', function () { startGame(); });
  document.getElementById('btn-title-pause').addEventListener('click', goTitle);
  document.getElementById('btn-rematch').addEventListener('click', function () { startGame(); });
  document.getElementById('btn-title-result').addEventListener('click', goTitle);
  window.addEventListener('resize', updateTouchVisibility);

  window.addEventListener('pointerdown', function () { Audio.ensure(); }, { once: true });

  /* ───────────── 디버그/테스트 API ───────────── */
  window.__kanghee = {
    get app() { return app; },
    get game() { return app.playing; },
    opts: opts,
    start: function (o) { if (o) Object.assign(opts, o); startGame(); return app.playing; },
    title: goTitle,
    pause: function () { togglePause(true); },
    resume: function () { if (app.mode === 'paused') togglePause(); },
    describe: function () { return app.playing ? P.describeState(app.playing) : null; },
    setInput: function (side, obj) {
      var t = side === 0 ? input.p0 : input.p1;
      Object.assign(t, obj);
      // physics는 readInput으로 덮어쓰므로, 가상 키로도 반영
      if (side === 0) {
        keys.KeyA = !!obj.left; keys.KeyD = !!obj.right; keys.KeyW = !!obj.up;
        keys.KeyS = !!obj.down; keys.Space = !!obj.attack;
      } else {
        keys.KeyJ = !!obj.left; keys.KeyL = !!obj.right; keys.KeyI = !!obj.up;
        keys.KeyU = !!obj.down; keys.KeyK = !!obj.attack;
      }
    },
    key: function (code, down) { keys[code] = !!down; if (down) readInput(); },
    forceBall: function (x, y, vx, vy) {
      if (!app.playing) return;
      var b = app.playing.ball;
      b.x = x; b.y = y; b.vx = vx || 0; b.vy = vy || 0;
      b.trail.length = 0;
      b.spiked = false; b.hitLock = 0; b.hitCount = 2;
      if (app.playing.phase === 'serve') { app.playing.phase = 'rally'; }
    },
    forcePoint: function (side) {
      var st = app.playing;
      if (!st || st.phase === 'matchEnd') return null;
      st.phase = 'rally'; st.phaseTimer = 0;
      st.pending = { setEnded: false, matchEnded: false };
      st.ball.x = 1200; st.ball.y = 90; st.ball.vx = 0; st.ball.vy = 0; st.ball.hitLock = 5;
      st.rally = Math.max(st.rally, 3);
      return P.registerPoint(st, side, 'test');
    },
    forcePhase: function (ph) { if (app.playing) { app.playing.phase = ph; app.playing.phaseTimer = 0; } },
    step: function (seconds) {
      if (!app.playing) return;
      var n = Math.round((seconds || 0.1) / STEP);
      for (var i = 0; i < n; i++) { readInput(); P.step(app.playing, STEP, input); }
      drainEvents(app.playing, false);
    },
    fps: function () { return app.fps; },
    version: '1.0.0'
  };

  /* ───────────── 부트 ───────────── */
  resizeCanvas();
  goTitle();
  app.last = performance.now();
  requestAnimationFrame(frame);

  // fps 계측
  app.fpsAt = performance.now();
  setInterval(function () {
    var now = performance.now();
    var dtms = now - app.fpsAt;
    app.fps = dtms > 50 ? Math.round(app.frames * 1000 / dtms) : 0;
    app.frames = 0;
    app.fpsAt = now;
    // 성능이 낮으면 해상도를 한 단계 낮춰 부드럽게 (가시 상태에서만)
    if (app.mode === 'playing' && now > perfGraceUntil && app.fps > 0 && app.fps < 45 &&
        qualityCap > 1 && document.visibilityState === 'visible') {
      qualityCap = Math.max(1, qualityCap - 0.5);
      resizeCanvas();
    }
  }, 1000);
  (function countFrame() { app.frames++; requestAnimationFrame(countFrame); })();
})();
