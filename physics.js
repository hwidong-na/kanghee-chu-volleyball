/*!
 * KANGHEE-CHU VOLLEYBALL — physics.js
 * 강희츄 배구 · 2D 사이드뷰 배구 물리 · AI · 득점/세트 엔진
 *
 * 외부 의존성 없음. 브라우저에서는 window.PVPhysics,
 * Node(단위 테스트)에서는 module.exports 로 노출된다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PVPhysics = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ─────────────────────────── 코트 규격 ─────────────────────────── */
  var CFG = {
    W: 1280,
    H: 720,
    GROUND: 612,          // 모래바닥 y (선수 발 위치)
    NET_X: 640,           // 네트 중심 x
    NET_TOP: 420,         // 네트 상단 y (지면에서 192 위)
    NET_HALF: 5,          // 네트 두께 절반
    BALL_R: 15,
    BALL_GRAV: 1450,
    BALL_DRAG: 0.06,      // 초당 공기저항
    BALL_WALL_REST: 0.66, // 좌우 벽 반발
    BALL_NET_REST: 0.42,
    PLAYER_GRAV: 2100,
    PLAYER_SPEED: 318,
    PLAYER_ACCEL: 2600,
    PLAYER_AIR_ACCEL: 1500,
    PLAYER_FRICTION: 3000,
    JUMP_V: 792,
    DIVE_VX: 430,
    HIT_LOCK: 0.16,
    SPIKE_SPEED: 1080,
    BUMP_SPEED: 870
  };

  var DIFF = {
    easy: { key: 'easy', name: '쉬움', speed: 196, accel: 1250, react: 0.30, errX: 92, jumpErr: 0.22, spike: 0.34, predict: 0.55, home: 0.60, reach: 62, aggro: 0.55 },
    normal: { key: 'normal', name: '보통', speed: 258, accel: 1900, react: 0.15, errX: 46, jumpErr: 0.10, spike: 0.66, predict: 0.80, home: 0.58, reach: 70, aggro: 0.8 },
    hell: { key: 'hell', name: '지옥', speed: 330, accel: 3400, react: 0.02, errX: 9, jumpErr: 0.012, spike: 0.97, predict: 0.99, home: 0.55, reach: 80, aggro: 1.0 }
  };

  /* ─────────────────────────── 유틸 ─────────────────────────── */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(st) {
    // xorshift32 — 시드 고정 결정론적 난수
    var x = st.rng | 0;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    st.rng = x >>> 0;
    return (st.rng % 100000) / 100000;
  }
  function chance(st, p) { return rnd(st) < p; }
  function sideDir(side) { return side === 0 ? 1 : -1; }
  function courtMin(side) { return side === 0 ? 182 : CFG.NET_X + 38; }
  function courtMax(side) { return side === 0 ? CFG.NET_X - 38 : CFG.W - 182; }

  /* ─────────────────────────── 생성 ─────────────────────────── */
  function makePlayer(st, side) {
    return {
      side: side,
      x: side === 0 ? 300 : 980,
      y: CFG.GROUND,
      vx: 0,
      vy: 0,
      onGround: true,
      facing: side === 0 ? 1 : -1,
      expr: 'idle',        // idle | angry | happy | bad
      exprTimer: 0,
      attackTimer: 0,
      attackHeld: false,
      attackCd: 0,
      diveTimer: 0,
      jumpCut: false,
      ai: false,
      diff: null,
      aiTimer: 0,
      aiTarget: side === 0 ? 300 : 980,
      aiJumpCd: 0,
      aiPlan: null,
      squash: 1,
      lean: 0,
      runPhase: 0,
      land: 0,
      hitFlash: 0,
      blink: 0,
      serveHold: 0,
      input: { left: false, right: false, up: false, down: false, attack: false }
    };
  }

  function createGame(opts) {
    opts = opts || {};
    var st = {
      cfg: Object.assign({}, CFG),
      targetScore: opts.targetScore || 5,
      setsToWin: opts.setsToWin || 2,
      difficulty: DIFF[opts.difficulty] ? opts.difficulty : 'normal',
      mode: opts.mode === '2p' ? '2p' : 'ai',
      seed: (opts.seed || 20261201) >>> 0,
      rng: ((opts.seed || 20261201) >>> 0) || 1,
      time: 0,
      phase: 'serve',       // serve | rally | point | setEnd | matchEnd
      phaseTimer: 0,
      serveTimer: 0,
      score: [0, 0],
      sets: [0, 0],
      setNumber: 1,
      server: 0,
      winner: -1,
      lastPointBy: -1,
      lastPointReason: '',
      pending: { setEnded: false, matchEnded: false },
      rally: 0,
      bestRally: 0,
      ball: {
        x: 320, y: 300, vx: 0, vy: 0, r: CFG.BALL_R,
        spiked: false, spikeAge: 0, trail: [], owner: -1, hitLock: 0,
        netTouch: 0, lastHitter: -1, hitCount: 0, spin: 0
      },
      players: [],
      events: [],
      particles: [],
      shake: 0,
      flash: 0,
      hitStop: 0,
      slowmo: 0,
      stats: { spikes: [0, 0], hits: [0, 0], points: [0, 0], rallies: 0, maxRally: 0, aces: [0, 0] },
      banner: null
    };
    st.cfg.difficulty = st.difficulty;
    st.players = [makePlayer(st, 0), makePlayer(st, 1)];
    st.players[0].diff = st.difficulty;
    st.players[1].diff = st.difficulty;
    st.players[1].ai = st.mode === 'ai';
    if (opts.aiBoth) st.players[0].ai = true;
    resetPoint(st, 0);
    return st;
  }

  function resetPoint(st, server) {
    st.server = server;
    st.phase = 'serve';
    st.phaseTimer = 0;
    st.serveTimer = 0;
    st.rally = 0;
    st.pending = st.pending || { setEnded: false, matchEnded: false };
    var b = st.ball;
    var dir = sideDir(server);
    b.x = clamp(server === 0 ? 300 : 980, 90, CFG.W - 90);
    b.y = 322;
    b.vx = 0;
    b.vy = 0;
    b.spiked = false;
    b.spikeAge = 0;
    b.trail.length = 0;
    b.owner = -1;
    b.hitLock = 0;
    b.lastHitter = -1;
    b.hitCount = 0;
    b.netTouch = 0;
    b.spin = 0;
    st.players.forEach(function (p, i) {
      p.x = i === 0 ? 300 : 980;
      p.y = CFG.GROUND;
      p.vx = 0; p.vy = 0;
      p.onGround = true;
      p.attackTimer = 0;
      p.diveTimer = 0;
      p.attackCd = 0;
      p.land = 0;
      p.squash = 1;
      p.aiTimer = 0;
      p.aiPlan = null;
      p.aiJumpCd = 0;
      p.expr = i === server ? 'idle' : 'idle';
      p.exprTimer = 0;
    });
    // 서브: 공이 천천히 떨어지고, 서브한 쪽이 쳐야 한다.
    b.vy = 10;
    st.banner = null;
  }

  /* ─────────────────────────── 입력 ─────────────────────────── */
  function applyInputs(st, inputs) {
    inputs = inputs || {};
    for (var i = 0; i < 2; i++) {
      var p = st.players[i];
      var src = inputs[i] || inputs['p' + i] || (i === 1 && st.mode === '2p' ? inputs.p1 : null);
      if (p.ai) { continue; }
      if (!src) { src = { left: false, right: false, up: false, down: false, attack: false }; }
      p.input.left = !!src.left;
      p.input.right = !!src.right;
      p.input.up = !!src.up;
      p.input.down = !!src.down;
      p.input.attack = !!src.attack;
    }
  }

  /* ─────────────────────────── 플레이어 ─────────────────────────── */
  function updatePlayer(st, p, dt) {
    var inp = p.input;
    var accel = p.onGround ? CFG.PLAYER_ACCEL : CFG.PLAYER_AIR_ACCEL;
    var maxSpd = CFG.PLAYER_SPEED;

    p.attackCd = Math.max(0, p.attackCd - dt);
    p.attackTimer = Math.max(0, p.attackTimer - dt);
    p.diveTimer = Math.max(0, p.diveTimer - dt);
    p.land = Math.max(0, p.land - dt * 4);
    p.hitFlash = Math.max(0, p.hitFlash - dt * 4);
    p.squash += (1 - p.squash) * Math.min(1, dt * 10);

    // 공격(스파이크/다이빙) 시작
    if (inp.attack && !p.attackHeld && p.attackCd <= 0) {
      p.attackHeld = true;
      p.attackCd = 0.24;
      p.attackTimer = 0.34;
      if (!p.onGround) {
        var dir = (inp.left ? -1 : 0) + (inp.right ? 1 : 0);
        if (dir === 0) dir = p.facing;
        p.vx = dir * Math.max(Math.abs(p.vx), CFG.DIVE_VX);
        p.vy = Math.min(p.vy, 120);
        p.diveTimer = 0.26;
        st.events.push({ type: 'dive', side: p.side });
      } else {
        // 지면 대시 다이브
        var d2 = (inp.left ? -1 : 0) + (inp.right ? 1 : 0);
        if (d2 === 0) d2 = p.facing;
        p.vx = d2 * 360;
        p.diveTimer = 0.2;
        st.events.push({ type: 'dash', side: p.side });
      }
    }
    if (!inp.attack) p.attackHeld = false;

    // 좌우 이동
    var want = (inp.left ? -1 : 0) + (inp.right ? 1 : 0);
    if (p.diveTimer > 0) {
      // 다이빙 중에는 관성 유지
    } else if (want !== 0) {
      p.vx += want * accel * dt;
      p.vx = clamp(p.vx, -maxSpd, maxSpd);
      p.facing = want;
    } else if (p.onGround) {
      var f = CFG.PLAYER_FRICTION * dt;
      if (Math.abs(p.vx) <= f) p.vx = 0;
      else p.vx -= Math.sign(p.vx) * f;
    } else {
      p.vx *= (1 - 0.7 * dt);
    }

    // 점프
    if (inp.up && p.onGround) {
      p.vy = -CFG.JUMP_V;
      p.onGround = false;
      p.jumpCut = false;
      p.squash = 0.86;
      p.land = 0;
      st.events.push({ type: 'jump', side: p.side });
    }
    if (!inp.up && !p.onGround && p.vy < -220) {
      if (!p.jumpCut) { p.vy *= 0.62; p.jumpCut = true; }
    }

    // 중력
    if (!p.onGround) {
      var gscale = p.attackTimer > 0 ? 0.86 : 1;
      p.vy += CFG.PLAYER_GRAV * gscale * dt;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // 착지
    if (p.y >= CFG.GROUND) {
      if (!p.onGround) {
        p.land = Math.min(1, Math.abs(p.vy) / 900);
        p.squash = 1 + Math.min(0.22, Math.abs(p.vy) / 3600);
        st.events.push({ type: 'land', side: p.side, power: Math.abs(p.vy) });
        spawnDust(st, p.x, CFG.GROUND, Math.min(7, 2 + Math.abs(p.vy) / 260));
      }
      p.y = CFG.GROUND;
      p.vy = 0;
      p.onGround = true;
    }

    // 코트 경계(네트 통과 불가)
    var min = courtMin(p.side), max = courtMax(p.side);
    if (p.x < min) { p.x = min; if (p.vx < 0) p.vx = 0; }
    if (p.x > max) { p.x = max; if (p.vx > 0) p.vx = 0; }
    p.x = clamp(p.x, min, max);

    // 달리기 애니메이션 위상
    if (p.onGround) p.runPhase += Math.abs(p.vx) * dt * 0.055;
    p.lean += ((p.onGround ? p.vx / CFG.PLAYER_SPEED : p.vx / 900) - p.lean) * Math.min(1, dt * 8);
    p.blink -= dt;
    if (p.blink < -2.6) p.blink = 0.14;

    // 표정 우선순위
    if (p.exprTimer > 0) p.exprTimer -= dt;
    else p.expr = autoExpr(st, p);
  }

  function autoExpr(st, p) {
    var b = st.ball;
    if (st.phase === 'point' || st.phase === 'setEnd' || st.phase === 'matchEnd') return p.expr;
    if (p.attackTimer > 0 || p.diveTimer > 0) return 'angry';
    var ballOnMySide = (b.x < CFG.NET_X) === (p.side === 0);
    if (ballOnMySide && b.y > CFG.GROUND - 250 && b.vy > 60) return 'angry';
    return 'idle';
  }

  /* ─────────────────────────── 공 ─────────────────────────── */
  function stepBall(st, dt) {
    var b = st.ball;
    b.hitLock = Math.max(0, b.hitLock - dt);
    b.spikeAge += dt;
    if (b.spiked && b.spikeAge > 1.2) b.spiked = false;
    if (b.netTouch > 0) b.netTouch -= dt;

    var gB = (st.phase === 'serve' && b.hitCount === 0) ? 120 : CFG.BALL_GRAV;
    b.vy += gB * dt;
    b.vx *= (1 - CFG.BALL_DRAG * dt);
    b.vy *= (1 - CFG.BALL_DRAG * 0.4 * dt);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.spin += b.vx * dt * 0.02;

    // 좌우 벽 반발
    if (b.x - b.r < 0) {
      b.x = b.r;
      if (b.vx < 0) { b.vx = Math.abs(b.vx) * CFG.BALL_WALL_REST; b.vy *= 0.94; st.events.push({ type: 'wall', x: b.x }); }
    } else if (b.x + b.r > CFG.W) {
      b.x = CFG.W - b.r;
      if (b.vx > 0) { b.vx = -Math.abs(b.vx) * CFG.BALL_WALL_REST; b.vy *= 0.94; st.events.push({ type: 'wall', x: b.x }); }
    }
    // 천장(화면 위) 은 부드럽게 막는다
    if (b.y - b.r < -160) {
      b.y = -160 + b.r;
      if (b.vy < 0) b.vy = -b.vy * 0.35;
    }

    collideNet(st);

    // 스파이크 중 불꽃 잔불
    if (b.spiked && b.spikeAge < 0.9 && Math.floor(st.time * 60) % 2 === 0) {
      st.particles.push({
        type: 'flame', x: b.x - b.vx * 0.012, y: b.y - b.vy * 0.012,
        vx: (rnd(st) - 0.5) * 60, vy: -40 - rnd(st) * 60,
        r: b.r * (0.5 + rnd(st) * 0.35), life: 0.22 + rnd(st) * 0.16, max: 0.38,
        color: '#FFB040'
      });
    }
  }

  // 원-사각형(네트) 충돌
  function collideNet(st) {
    var b = st.ball, c = st.cfg;
    var half = c.NET_HALF;
    var rx0 = c.NET_X - half, rx1 = c.NET_X + half;
    var ry0 = c.NET_TOP, ry1 = c.GROUND;
    var nx = clamp(b.x, rx0, rx1);
    var ny = clamp(b.y, ry0, ry1);
    var dx = b.x - nx, dy = b.y - ny;
    var d2 = dx * dx + dy * dy;
    if (d2 >= b.r * b.r) return;

    var d = Math.sqrt(d2) || 0.0001;
    var nX = dx / d, nY = dy / d;
    if (d2 < 0.0001) {
      // 중심이 네트 안: 더 가까운 쪽으로 밀어낸다
      nX = b.x < c.NET_X ? -1 : 1; nY = 0;
    }
    // 위치 보정
    var push = b.r - d;
    b.x += nX * push;
    b.y += nY * push;

    var vn = b.vx * nX + b.vy * nY;
    if (vn < 0) {
      var rest = c.BALL_NET_REST;
      b.vx -= (1 + rest) * vn * nX;
      b.vy -= (1 + rest) * vn * nY;
      b.vx *= 0.92;
      b.vy *= 0.92;
      b.netTouch = 0.25;
      b.hitCount++;
      st.events.push({ type: 'net', x: b.x, y: b.y, power: Math.abs(vn) });
      if (Math.abs(vn) > 300) {
        st.shake = Math.max(st.shake, 2.2);
      }
    }
    b.x = clamp(b.x, b.r, c.W - b.r);
  }

  /* ─────────────────────────── 공-플레이어 판정 ─────────────────────────── */
  function playerReach(p, cfg) {
    var reach = 58;
    if (p.attackTimer > 0) reach += 24;
    if (p.diveTimer > 0) reach += 12;
    if (p.ai) reach = (DIFF[p.diff] || DIFF[cfg.difficulty] || DIFF.normal).reach;
    return reach;
  }

  function tryHits(st) {
    var b = st.ball;
    if (b.hitLock > 0) return;
    for (var i = 0; i < 2; i++) {
      var p = st.players[i];
      var cx = p.x, cy = p.y - 72;
      var reach = playerReach(p, st.cfg);
      var dx = b.x - cx;
      var dy = b.y - cy;
      // 타원 판정(가로 reach, 세로 reach*1.12)
      var ex = dx / (reach + 6), ey = dy / (reach * 1.12);
      if (ex * ex + ey * ey > 1) continue;
      // 자기 코트에 있는 공만 (네트 건너편은 못 침)
      if ((b.x < CFG.NET_X) !== (p.side === 0)) continue;
      // 서브는 의도적으로 쳐야 한다(몸에 맞아 자동으로 넘어가지 않게)
      if (st.phase === 'serve' && p.onGround && !p.input.attack) continue;

      // 서브는 반드시 서브(로브)로 — 스파이크 서브 금지
      if (st.phase === 'serve') { serveBall(st, p); return; }
      var kind;
      if (p.attackTimer > 0 && !p.onGround && b.y < CFG.NET_TOP - 6) kind = 'spike';
      else if (!p.onGround) kind = 'air';
      else if (p.attackTimer > 0) kind = 'drive';
      else kind = 'bump';

      // 공이 몸 아래쪽에 있으면 스파이크 대신 살려 올리는 타구
      if (kind === 'spike' && b.y > p.y - 40) kind = 'air';

      hitBall(st, p, kind);
      return;
    }
  }

  // 이 궤적이 네트 상단을 넘는가?
  function clearsNet(x, y, vx, vy) {
    if (Math.abs(vx) < 1) return false;
    var t = (CFG.NET_X - x) / vx;
    if (t <= 0) return true;
    var yy = y + vy * t + 0.5 * CFG.BALL_GRAV * t * t;
    return (yy + CFG.BALL_R) < CFG.NET_TOP - 14;
  }

  // 자동 서브 — 네트를 확실히 넘기는 로브
  function serveBall(st, p) {
    var b = st.ball;
    var dir = sideDir(p.side);
    b.x = clamp(b.x + dir * 12, 60, CFG.W - 60);
    b.y = Math.min(b.y, p.y - 90);
    b.vx = dir * 520;
    b.vy = -640;
    b.owner = p.side; b.lastHitter = p.side;
    b.hitLock = 0.18; b.hitCount++; b.spiked = false;
    b.trail.length = 0;
    p.hitFlash = 1; p.expr = 'idle'; p.exprTimer = 0.3;
    p.squash = 0.96;
    st.events.push({ type: 'serve', side: p.side });
    st.events.push({ type: 'hit', side: p.side, x: b.x, y: b.y, power: 0.4 });
    spawnDust(st, b.x, b.y, 3);
  }

  function hitBall(st, p, kind) {
    var b = st.ball;
    var dir = sideDir(p.side);
    var inp = p.input;
    var speed, ang; // ang: 수평 기준 위로 뜨는 각(rad)

    if (kind === 'spike') {
      speed = CFG.SPIKE_SPEED + Math.abs(p.vx) * 0.22 + Math.min(180, Math.abs(b.vy) * 0.25);
      // 네트 상단보다 높은 공만 내리찍는다. 낮은 공은 강하게 밀어 넣는 드라이브.
      var aboveNet = b.y < CFG.NET_TOP - 12;
      ang = aboveNet ? -0.26 : 0.30;
      if (inp.up) ang = aboveNet ? 0.10 : 0.62;
      if (inp.down) ang = aboveNet ? -0.66 : 0.06;
    } else if (kind === 'drive') {
      speed = 980; ang = 0.02;
      if (inp.up) ang = 0.55;
      if (inp.down) ang = -0.18;
    } else if (kind === 'air') {
      speed = 850; ang = 0.46;
      if (inp.up) ang = 0.78;
      if (inp.down) ang = 0.12;
    } else {
      speed = CFG.BUMP_SPEED; ang = 0.80;
      if (inp.up) ang = 1.02;
      if (inp.down) ang = 0.30;
    }
    // 좌우 입력으로 각도 살짝 조절 (앞으로 밀면 낮게, 뒤로 빼면 높게)
    if (inp.right) ang += dir * -0.07;
    if (inp.left) ang += dir * 0.07;
    ang = clamp(ang, -0.95, 1.35);

    var vx = dir * Math.cos(ang) * speed;
    var vy = -Math.sin(ang) * speed;
    // 네트 클리어 보정: 각도가 낮아 네트에 걸리는 궤적이면 각도를 올려 준다
    var tNet = (CFG.NET_X - b.x) / (vx || 0.001);
    if (tNet < 0.035 && b.y > CFG.NET_TOP - 4) { // 네트 코앞의 낮은 공은 살짝 띄워 넘긴다
      ang = Math.max(ang, 0.95);
      vx = dir * Math.cos(ang) * speed;
      vy = -Math.sin(ang) * speed;
    }
    if (!clearsNet(b.x, b.y, vx, vy)) {
      for (var k = 0; k < 10; k++) {
        ang = Math.min(1.28, ang + 0.09);
        vx = dir * Math.cos(ang) * speed;
        vy = -Math.sin(ang) * speed;
        if (clearsNet(b.x, b.y, vx, vy)) break;
      }
      b.assisted = true;
    }
    b.vx = vx + p.vx * 0.38;
    b.vy = vy;
    if (b.vy < -1250) b.vy = -1250;
    b.owner = p.side;
    b.lastHitter = p.side;
    b.hitLock = CFG.HIT_LOCK;
    b.hitCount++;
    if (st.phase === 'rally') st.rally++;
    b.spiked = kind === 'spike';
    b.spikeAge = 0;
    b.trail.length = 0;
    // 공이 몸 안에 끼지 않게 살짝 밀어낸다
    b.x = clamp(b.x + dir * 10, b.r, CFG.W - b.r);
    b.y = Math.min(b.y, p.y - 30);

    p.hitFlash = 1;
    p.attackTimer = Math.max(p.attackTimer, kind === 'spike' ? 0.4 : 0.16);
    p.expr = kind === 'spike' || kind === 'drive' ? 'angry' : (kind === 'air' ? 'angry' : 'idle');
    p.exprTimer = kind === 'spike' ? 0.7 : 0.3;
    p.squash = kind === 'spike' ? 0.88 : 0.95;

    var power = kind === 'spike' ? 1 : kind === 'drive' ? 0.72 : kind === 'air' ? 0.6 : 0.45;
    st.stats.hits[p.side]++;
    if (kind === 'spike') {
      st.stats.spikes[p.side]++;
      st.shake = Math.max(st.shake, 7.5);
      st.flash = Math.max(st.flash, 0.55);
      st.hitStop = Math.max(st.hitStop, 0.055);
      spawnSparks(st, b.x, b.y, 16, p.side);
      spawnRing(st, b.x, b.y, 46, '#FFD84A');
      st.events.push({ type: 'spike', side: p.side, x: b.x, y: b.y, power: power, speed: speed });
    } else if (kind === 'drive') {
      st.shake = Math.max(st.shake, 3.6);
      spawnSparks(st, b.x, b.y, 7, p.side);
      st.events.push({ type: 'smash', side: p.side, x: b.x, y: b.y, power: power });
    } else {
      st.shake = Math.max(st.shake, 2.0);
      spawnDust(st, b.x, b.y, 4);
      st.events.push({ type: 'hit', side: p.side, x: b.x, y: b.y, power: power });
    }
  }

  /* ─────────────────────────── 파티클 ─────────────────────────── */
  function spawnDust(st, x, y, n) {
    for (var i = 0; i < n; i++) {
      st.particles.push({
        type: 'dust', x: x + (rnd(st) - 0.5) * 26, y: y - 2,
        vx: (rnd(st) - 0.5) * 190, vy: -60 - rnd(st) * 150,
        r: 5 + rnd(st) * 9, life: 0.45 + rnd(st) * 0.35, max: 0.8,
        color: 'rgba(255,240,208,0.85)'
      });
    }
  }
  function spawnSparks(st, x, y, n, side) {
    for (var i = 0; i < n; i++) {
      var a = rnd(st) * Math.PI * 2;
      var sp = 220 + rnd(st) * 620;
      st.particles.push({
        type: 'spark', x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        r: 2 + rnd(st) * 3, life: 0.22 + rnd(st) * 0.3, max: 0.55,
        color: side === 1 ? '#7FD8FF' : (rnd(st) > 0.5 ? '#FFE14D' : '#FF6B4A')
      });
    }
  }
  function spawnRing(st, x, y, r, color) {
    st.particles.push({ type: 'ring', x: x, y: y, r: r * 0.3, rmax: r, life: 0.35, max: 0.35, color: color, w: 4 });
  }
  function spawnHearts(st, p) {
    for (var i = 0; i < 8; i++) {
      st.particles.push({
        type: rnd(st) > 0.45 ? 'heart' : 'note',
        x: p.x + (rnd(st) - 0.5) * 90, y: p.y - 150 - rnd(st) * 60,
        vx: (rnd(st) - 0.5) * 90, vy: -70 - rnd(st) * 90,
        r: 9 + rnd(st) * 9, life: 1.0 + rnd(st) * 0.8, max: 1.8,
        rot: (rnd(st) - 0.5) * 0.9, vr: (rnd(st) - 0.5) * 1.6,
        color: rnd(st) > 0.35 ? '#FF8FB4' : '#FFC2D8', side: p.side
      });
    }
  }
  function spawnZzz(st, p) {
    for (var i = 0; i < 4; i++) {
      st.particles.push({
        type: 'zzz', x: p.x + 26 + i * 12, y: p.y - 168 - i * 8,
        vx: 22 + rnd(st) * 18, vy: -38 - rnd(st) * 24,
        r: 11 + rnd(st) * 5, life: 1.1 + i * 0.22, max: 1.9,
        rot: -0.2, vr: 0, color: '#FFFFFF', side: p.side, delay: i * 0.16
      });
    }
  }

  function updateParticles(st, dt) {
    var arr = st.particles;
    for (var i = arr.length - 1; i >= 0; i--) {
      var q = arr[i];
      if (q.delay > 0) { q.delay -= dt; continue; }
      q.life -= dt;
      if (q.life <= 0) { arr.splice(i, 1); continue; }
      if (q.type === 'dust') {
        q.vy += 340 * dt;
        q.vx *= (1 - 1.6 * dt);
        q.x += q.vx * dt; q.y += q.vy * dt;
      } else if (q.type === 'spark') {
        q.vy += 900 * dt;
        q.vx *= (1 - 2.2 * dt);
        q.x += q.vx * dt; q.y += q.vy * dt;
      } else if (q.type === 'ring') {
        q.r += (q.rmax - q.r) * Math.min(1, dt * 9);
      } else if (q.type === 'heart' || q.type === 'note' || q.type === 'zzz') {
        q.vy -= 8 * dt;
        q.vx *= (1 - 0.6 * dt);
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        if (q.vr) q.rot += q.vr * dt;
      }
      if (q.type === 'dust' && q.y > CFG.GROUND + 8) q.life = 0;
    }
    // 공 잔상
    var b = st.ball;
    for (var k = b.trail.length - 1; k >= 0; k--) {
      b.trail[k].life -= dt;
      if (b.trail[k].life <= 0) b.trail.splice(k, 1);
    }
  }

  /* ─────────────────────────── AI ─────────────────────────── */
  function predictAtY(st, targetY, maxT) {
    var b = st.ball;
    var x = b.x, y = b.y, vx = b.vx, vy = b.vy;
    var h = 1 / 120, t = 0;
    maxT = maxT || 3.2;
    while (t < maxT) {
      vy += st.cfg.BALL_GRAV * h;
      vx *= (1 - st.cfg.BALL_DRAG * h);
      x += vx * h; y += vy * h;
      if (x - b.r < 0) { x = b.r; vx = Math.abs(vx) * st.cfg.BALL_WALL_REST; }
      if (x + b.r > CFG.W) { x = CFG.W - b.r; vx = -Math.abs(vx) * st.cfg.BALL_WALL_REST; }
      // 네트 통과는 무시(예측용 근사)
      t += h;
      if (vy > 0 && y >= targetY) return { x: x, y: targetY, t: t, vx: vx, vy: vy };
      if (y > CFG.GROUND - b.r) return { x: x, y: CFG.GROUND - b.r, t: t, vx: vx, vy: vy };
    }
    return null;
  }

  function aiThink(st, p, dt) {
    var cfg = DIFF[p.diff] || DIFF[st.cfg.difficulty] || DIFF.normal;
    p.aiTimer -= dt;
    p.aiJumpCd = Math.max(0, p.aiJumpCd - dt);
    p.input.left = p.input.right = p.input.up = p.input.down = p.input.attack = false;
    if (st.phase === 'point' || st.phase === 'setEnd' || st.phase === 'matchEnd') return;

    var b = st.ball;
    var dir = sideDir(p.side);
    var mySide = p.side;
    var ballMine = (b.x < CFG.NET_X) === (mySide === 0);
    var homeX = mySide === 0 ? CFG.NET_X * cfg.home : CFG.NET_X + (CFG.W - CFG.NET_X) * (1 - cfg.home);

    // 목표 위치 결정 — 한 번 정하면 잠깐 유지(리액션 지연)
    if (p.aiTimer <= 0) {
      p.aiTimer = cfg.react + 0.02;
      var tx;
      if (st.phase === 'serve') {
        tx = b.x + sideDir(st.server) * 34;
      } else if (ballMine) {
        var pred = predictAtY(st, p.y - 132, 2.6);
        var useX = pred ? pred.x : b.x;
        if (cfg.predict < 1 && pred) useX = b.x + (pred.x - b.x) * cfg.predict;
        var err = (rnd(st) * 2 - 1) * cfg.errX;
        tx = useX + err;
      } else {
        tx = homeX + (rnd(st) * 2 - 1) * 30;
      }
      p.aiTarget = clamp(tx, courtMin(mySide) + 6, courtMax(mySide) - 6);
    }

    var dx = p.aiTarget - p.x;
    if (Math.abs(dx) > 8) {
      if (dx > 0) p.input.right = true; else p.input.left = true;
    }

    // 점프 판단
    if (!p.onGround) { /* 공중 */ }
    var canJump = p.onGround && p.aiJumpCd <= 0;
    if (canJump) {
      var close = Math.abs(b.x - p.x) < 118;
      var above = b.y < p.y - 120 && b.y > -20;
      var descending = b.vy > -60;
      if (st.phase === 'serve' && mySide === st.server) {
        if (Math.abs(b.x - p.x) < 60 && b.y > p.y - 220) {
          p.input.up = true; p.aiJumpCd = 0.35;
        }
      } else if (ballMine && close && above && descending) {
        var jitter = (rnd(st) < cfg.jumpErr) ? 1 : 0; // 가끔 헛점프/늦점프
        if (!jitter) { p.input.up = true; p.aiJumpCd = 0.4 + cfg.jumpErr; }
      } else if (ballMine && b.y < p.y - 300 && Math.abs(b.x - p.x) < 90) {
        p.input.up = true; p.aiJumpCd = 0.5;
      }
    }

    // 공격 판단
    var reachX = Math.abs(b.x - p.x);
    var reachY = Math.abs(b.y - (p.y - 72));
    var inRange = reachX < cfg.reach + 6 && reachY < (cfg.reach + 6) * 1.1;
    if (inRange && ballMine) {
      var wantSpike = !p.onGround && b.y < p.y - 50;
      if (wantSpike) {
        if (rnd(st) < cfg.spike) p.input.attack = true;
      } else if (!p.onGround) {
        p.input.attack = true;
      } else {
        if (rnd(st) < cfg.aggro * 0.9) p.input.attack = true;
      }
      // 조준: 상대 코트의 빈 곳
      var opp = st.players[1 - mySide];
      if (opp.x < CFG.NET_X ? mySide === 1 : mySide === 0) {
        // 상대가 앞쪽 → 뒤쪽으로 길게
        p.input.up = true;
      } else {
        p.input.down = true;
      }
      if (rnd(st) < 0.15) { p.input.up = false; p.input.down = false; }
    }

    // 서브 토스 맞추기: 공 아래로 이동
    if (st.phase === 'serve' && mySide === st.server && b.x < CFG.NET_X === (mySide === 0)) {
      if (Math.abs(b.x - p.x) > 8) { p.input.right = b.x > p.x; p.input.left = b.x < p.x; }
    }
  }

  /* ─────────────────────────── 득점 / 세트 ─────────────────────────── */
  function registerPoint(st, side, reason) {
    if (st.phase === 'matchEnd' || st.phase === 'point' || st.phase === 'setEnd') return null;
    side = side === 0 ? 0 : 1;
    var other = 1 - side;
    st.score[side]++;
    st.stats.points[side]++;
    st.lastPointBy = side;
    st.lastPointReason = reason || '';
    st.server = side;
    st.stats.maxRally = Math.max(st.stats.maxRally, st.rally);
    st.bestRally = st.stats.maxRally;
    st.stats.rallies++;

    var winnerP = st.players[side], loserP = st.players[other];
    winnerP.expr = 'happy'; winnerP.exprTimer = 2.2;
    loserP.expr = 'bad'; loserP.exprTimer = 2.0;
    spawnHearts(st, winnerP);
    spawnZzz(st, loserP);
    st.shake = Math.max(st.shake, 6);
    st.flash = Math.max(st.flash, 0.35);

    var tgt = st.targetScore;
    var a = st.score[side], b2 = st.score[other];
    var setWon = (a >= tgt && a - b2 >= 2) || a >= tgt + 3;
    st.pending = { setEnded: false, matchEnded: false };
    var ev = { type: 'point', side: side, reason: reason || '', score: st.score.slice(), sets: st.sets.slice() };
    if (setWon) {
      st.sets[side]++;
      st.pending.setEnded = true;
      ev.setEnded = true;
      ev.sets = st.sets.slice();
      st.events.push({ type: 'setEnd', side: side, sets: st.sets.slice(), score: st.score.slice() });
      if (st.sets[side] >= st.setsToWin) {
        st.pending.matchEnded = true;
        st.winner = side;
        ev.matchEnded = true;
        st.events.push({ type: 'matchEnd', side: side, sets: st.sets.slice() });
      }
    }
    st.events.push(ev);
    st.phase = 'point';
    st.phaseTimer = 0;
    st.banner = setWon
      ? { text: st.pending.matchEnded ? 'MATCH!' : 'SET!', sub: (side === 0 ? '강희츄' : '라이벌') + ' 세트 획득', t: 0, life: 2.4, color: side === 0 ? '#FFE45C' : '#A6ECFF', color2: side === 0 ? '#F08C00' : '#4FB8FF' }
      : { text: 'POINT!', sub: side === 0 ? '강희츄 득점' : '라이벌 득점', t: 0, life: 1.1, color: side === 0 ? '#FFE45C' : '#A6ECFF', color2: side === 0 ? '#F08C00' : '#4FB8FF' };
    return ev;
  }

  /* ─────────────────────────── 스텝 ─────────────────────────── */
  function step(st, dt, inputs) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 1 / 30);

    st.time += dt;
    if (st.banner) { st.banner.t += dt; if (st.banner.t > st.banner.life) st.banner = null; }
    st.shake *= Math.pow(0.02, dt);
    if (st.shake < 0.05) st.shake = 0;
    st.flash = Math.max(0, st.flash - dt * 3.2);
    if (st.hitStop > 0) {
      st.hitStop -= dt;
      updateParticles(st, dt * 0.25);
      return;
    }

    applyInputs(st, inputs);
    for (var ai = 0; ai < 2; ai++) {
      if (st.players[ai].ai) aiThink(st, st.players[ai], dt);
    }

    for (var i = 0; i < 2; i++) updatePlayer(st, st.players[i], dt);

    if (st.phase === 'serve' || st.phase === 'rally') {
      // 자동 서브: 1.8초 동안 서버가 건드리지 않으면 살살 넘긴다(첫 서브 낙담 방지)
      if (st.phase === 'serve' && st.phaseTimer > 1.7 && st.ball.hitCount === 0) {
        var srv = st.players[st.server];
        var b0 = st.ball;
        var dx0 = srv.x - b0.x;
        if (Math.abs(dx0) < 200) {
          srv.x = clamp(b0.x, courtMin(srv.side), courtMax(srv.side));
          srv.y = CFG.GROUND;
          serveBall(st, srv);
        }
      }
      stepBall(st, dt);
      // 잔상
      var b = st.ball;
      if (b.spiked || Math.abs(b.vx) > 900 || Math.abs(b.vy) > 900) {
        b.trail.push({ x: b.x, y: b.y, life: 0.22 });
        if (b.trail.length > 26) b.trail.shift();
      }
      tryHits(st);

      // 바닥 → 득점
      if (b.y + b.r >= CFG.GROUND) {
        var landSide = b.x < CFG.NET_X ? 0 : 1;
        b.y = CFG.GROUND - b.r;
        b.vy = 0; b.vx *= 0.3;
        spawnDust(st, b.x, CFG.GROUND, 8);
        st.shake = Math.max(st.shake, 3);
        var reason = st.phase === 'serve' ? 'fault' : 'ground';
        if (st.phase === 'serve' && landSide !== st.server) reason = 'serve-point';
        registerPoint(st, 1 - landSide, reason);
      } else if (st.phase === 'serve' && b.hitCount > 0) {
        st.phase = 'rally';
        st.phaseTimer = 0;
        st.events.push({ type: 'serve', side: st.server });
      }
    }

    // 단계 타이머
    st.phaseTimer += dt;
    if (st.phase === 'point') {
      if (st.phaseTimer > 1.35) {
        if (st.pending.matchEnded) {
          st.phase = 'matchEnd';
          st.phaseTimer = 0;
          st.events.push({ type: 'matchOver', side: st.winner });
        } else if (st.pending.setEnded) {
          st.phase = 'setEnd';
          st.phaseTimer = 0;
        } else {
          resetPoint(st, st.server);
        }
      }
    } else if (st.phase === 'setEnd') {
      if (st.phaseTimer > 2.6) {
        st.score = [0, 0];
        st.setNumber++;
        st.pending = { setEnded: false, matchEnded: false };
        resetPoint(st, st.server);
      }
    }

    updateParticles(st, dt);
  }

  /* ─────────────────────────── 조회용 ─────────────────────────── */
  function leading(st) {
    if (st.score[0] === st.score[1]) return -1;
    return st.score[0] > st.score[1] ? 0 : 1;
  }
  function describeState(st) {
    return {
      phase: st.phase, score: st.score.slice(), sets: st.sets.slice(),
      setNumber: st.setNumber, server: st.server, winner: st.winner,
      ball: { x: +st.ball.x.toFixed(2), y: +st.ball.y.toFixed(2), vx: +st.ball.vx.toFixed(2), vy: +st.ball.vy.toFixed(2) },
      players: st.players.map(function (p) {
        return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), expr: p.expr, onGround: p.onGround, facing: p.facing };
      })
    };
  }

  return {
    CFG: CFG,
    DIFF: DIFF,
    createGame: createGame,
    resetPoint: resetPoint,
    step: step,
    registerPoint: registerPoint,
    hitBall: hitBall,
    predictAtY: predictAtY,
    describeState: describeState,
    leading: leading,
    courtMin: courtMin,
    courtMax: courtMax
  };
});
