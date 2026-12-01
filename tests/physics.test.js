/*!
 * KANGHEE-CHU VOLLEYBALL — 물리 엔진 단위 테스트
 * 실행: node tests/physics.test.js
 * 의존성 없음 (Node 내장 assert 만 사용)
 */
'use strict';

var path = require('path');
var assert = require('assert');
var P = require(path.join(__dirname, '..', 'physics.js'));

var CFG = P.CFG;
var passed = 0, failed = 0;
var failures = [];

function test(name, fn) {
  try { fn(); passed++; console.log('  ✅ ' + name); }
  catch (err) {
    failed++; failures.push(name);
    console.log('  ❌ ' + name + '\n     ' + (err && err.message ? err.message : err));
  }
}
function section(t) { console.log('\n▶ ' + t); }
function near(a, b, tol, msg) {
  assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' (' + a + ' vs ' + b + ', tol ' + tol + ')');
}
function inBounds(st) {
  var b = st.ball;
  assert.ok(b.x >= -1 && b.x <= CFG.W + 1, '공 x 이탈: ' + b.x);
  assert.ok(b.y >= -400 && b.y <= CFG.GROUND + 2, '공 y 이탈: ' + b.y);
  assert.ok(isFinite(b.x) && isFinite(b.y) && isFinite(b.vx) && isFinite(b.vy), '공 좌표 NaN');
}

// 입력이 없는 상태로 n초 진행
function idle(st, seconds, inputs) {
  var n = Math.round(seconds / (1 / 120));
  for (var i = 0; i < n; i++) P.step(st, 1 / 120, inputs || {});
}
function stepWith(st, seconds, inputs) { idle(st, seconds, inputs); }

// 2P 모드에서 AI 없이 실험할 수 있는 상태
function fresh(opts) {
  opts = opts || {};
  opts.mode = '2p';
  return P.createGame(opts);
}
function putBall(st, x, y, vx, vy) {
  var b = st.ball;
  b.x = x; b.y = y; b.vx = vx || 0; b.vy = vy || 0;
  b.owner = -1; b.hitLock = 0; b.hitCount = 2; b.spiked = false; b.trail.length = 0;
  st.phase = 'rally';
  st.phaseTimer = 0;
}
function clearEvents(st) { st.events.length = 0; }

/* ══════════════════════════════════════════════════════════ */
section('초기 상태 / 코트 규격');

test('모듈 API가 모두 노출된다', function () {
  ['CFG', 'DIFF', 'createGame', 'step', 'registerPoint', 'hitBall', 'resetPoint'].forEach(function (k) {
    assert.ok(P[k], k + ' 누락');
  });
});

test('코트 규격이 사이드뷰 배구로 성립한다', function () {
  assert.ok(CFG.W === 1280 && CFG.H === 720);
  assert.ok(CFG.NET_TOP < CFG.GROUND, '네트 상단이 지면보다 위여야 한다');
  assert.ok(CFG.GROUND - CFG.NET_TOP > 150, '네트 높이');
  assert.ok(CFG.NET_X > CFG.W * 0.45 && CFG.NET_X < CFG.W * 0.55, '네트는 중앙');
});

test('기본 게임: 점수 0:0, 3판 2선승, 1P는 왼쪽', function () {
  var st = P.createGame({});
  assert.deepStrictEqual(st.score, [0, 0]);
  assert.deepStrictEqual(st.sets, [0, 0]);
  assert.strictEqual(st.setsToWin, 2);
  assert.strictEqual(st.targetScore, 5);
  assert.ok(st.players[0].x < CFG.NET_X, '1P는 왼쪽 코트');
  assert.ok(st.players[1].x > CFG.NET_X, '2P는 오른쪽 코트');
  assert.strictEqual(st.players[0].side, 0);
  assert.strictEqual(st.players[1].side, 1);
  assert.strictEqual(st.mode, 'ai');
  assert.strictEqual(st.players[1].ai, true, 'AI 모드에서는 2P가 AI');
  assert.strictEqual(st.players[0].ai, false);
});

test('서브는 서버 코트에서 시작하고 지면 위에 있다', function () {
  var st = P.createGame({});
  assert.strictEqual(st.phase, 'serve');
  assert.strictEqual(st.server, 0);
  assert.ok(st.ball.x < CFG.NET_X);
  assert.ok(st.ball.y < CFG.GROUND - 100);
  assert.strictEqual(st.ball.vx, 0);
});

/* ══════════════════════════════════════════════════════════ */
section('플레이어 이동 / 점프');

test('오른쪽 입력으로 이동하고 속도가 상한을 넘지 않는다', function () {
  var st = fresh();
  var x0 = st.players[0].x;
  P.step(st, 1 / 120, { p0: { right: true } });
  for (var i = 0; i < 40; i++) P.step(st, 1 / 120, { p0: { right: true } });
  assert.ok(st.players[0].x > x0 + 30, '오른쪽으로 이동해야 한다');
  assert.ok(Math.abs(st.players[0].vx) <= CFG.PLAYER_SPEED + 1, '최대 속도 초과: ' + st.players[0].vx);
  assert.strictEqual(st.players[0].facing, 1);
});

test('왼쪽 입력으로 이동하고 facing이 뒤집힌다', function () {
  var st = fresh();
  var x0 = st.players[0].x;
  for (var i = 0; i < 30; i++) P.step(st, 1 / 120, { p0: { left: true } });
  assert.ok(st.players[0].x < x0, '왼쪽으로 이동');
  assert.strictEqual(st.players[0].facing, -1);
});

test('선수는 네트를 넘어갈 수 없다 (코트 경계)', function () {
  var st = fresh();
  for (var i = 0; i < 400; i++) P.step(st, 1 / 120, { p0: { right: true } });
  assert.ok(st.players[0].x <= P.courtMax(0) + 0.01, '1P가 네트를 넘었다: ' + st.players[0].x);
  assert.ok(st.players[0].x < CFG.NET_X);
  for (var k = 0; k < 600; k++) P.step(st, 1 / 120, { p1: { left: true } });
  assert.ok(st.players[1].x >= P.courtMin(1) - 0.01, '2P가 네트를 넘었다');
});

test('점프: 최대 높이와 착지, 공중 2단 점프 불가', function () {
  var st = fresh();
  var p = st.players[0];
  var y0 = p.y;
  P.step(st, 1 / 120, { p0: { up: true } });
  assert.strictEqual(p.onGround, false, '점프 후 공중');
  var peak = y0;
  for (var i = 0; i < 200; i++) {
    P.step(st, 1 / 120, { p0: { up: true } }); // 키를 계속 누른 최대 점프
    peak = Math.min(peak, p.y);
    if (p.onGround) break;
  }
  var height = y0 - peak;
  assert.ok(height > 80 && height < 240, '점프 높이 이상: ' + height.toFixed(1));
  assert.strictEqual(p.onGround, true, '결국 착지해야 한다');
  near(p.y, y0, 0.5, '착지 후 원래 발 높이');
  // 공중에서 다시 점프 시도
  P.step(st, 1 / 120, { p0: { up: true } });
  P.step(st, 1 / 120, { p0: { up: false } });
  P.step(st, 1 / 120, { p0: { up: true } });
  var vy = p.vy;
  assert.ok(vy > -CFG.JUMP_V * 0.95, '공중 재점프가 발생했다: vy=' + vy);
});

test('점프 후 착지하면 먼지 파티클이 생긴다', function () {
  var st = fresh();
  var p = st.players[0];
  P.step(st, 1 / 120, { p0: { up: true } });
  for (var i = 0; i < 300 && !p.onGround; i++) P.step(st, 1 / 120, {});
  var dust = st.particles.filter(function (q) { return q.type === 'dust'; });
  assert.ok(dust.length > 0, '착지 먼지 없음');
});

/* ══════════════════════════════════════════════════════════ */
section('공 물리 / 바운스');

test('공은 중력으로 떨어진다', function () {
  var st = fresh();
  putBall(st, 640, 120, 0, 0);
  var y0 = st.ball.y;
  idle(st, 0.3);
  assert.ok(st.ball.y > y0 + 30, '낙하해야 한다');
  assert.ok(st.ball.vy > 0);
});

test('공기 저항으로 수평 속도가 줄어든다', function () {
  var st = fresh();
  putBall(st, 300, 200, 600, -200);
  var vx0 = Math.abs(st.ball.vx);
  idle(st, 0.5);
  assert.ok(Math.abs(st.ball.vx) < vx0, '수평 속도 감소');
});

test('좌우 벽에서 반발하고 화면을 벗어나지 않는다', function () {
  var st = fresh();
  putBall(st, 200, 300, -900, -100);
  var bounced = false;
  for (var i = 0; i < 120; i++) {
    P.step(st, 1 / 120, {});
    if (st.ball.vx > 0) { bounced = true; break; }
  }
  assert.ok(bounced, '왼쪽 벽 반발 없음');
  assert.ok(st.ball.x >= st.ball.r - 1, '벽 밖으로 나감: ' + st.ball.x);
  assert.ok(Math.abs(st.ball.vx) < 900, '반발 후 속도가 줄어야 한다');
  inBounds(st);
});

test('천장(화면 위)에서도 공이 유지된다', function () {
  var st = fresh();
  putBall(st, 900, 200, 0, -2000);
  idle(st, 1.0);
  assert.ok(st.ball.y > -400, '위로 무한히 날아감');
  inBounds(st);
});

test('지면에 닿으면 득점으로 처리된다', function () {
  var st = fresh();
  st.players[0].x = 300;
  putBall(st, 560, 300, 0, 600);
  idle(st, 0.7);
  assert.strictEqual(st.phase, 'point', '지면 접촉 후 포인트 단계');
  assert.deepStrictEqual(st.score, [0, 1], '왼쪽 지면 → 오른쪽 득점');
});

/* ══════════════════════════════════════════════════════════ */
section('네트 충돌');

test('네트 아래쪽으로 날아간 공은 막혀 되돌아온다', function () {
  var st = fresh();
  putBall(st, 500, 560, 900, 0);
  var touched = false, vxAfter = null;
  for (var i = 0; i < 120; i++) {
    P.step(st, 1 / 120, {});
    if (st.events.some(function (e) { return e.type === 'net'; })) { touched = true; }
    if (touched && st.ball.vx < 0) { vxAfter = st.ball.vx; break; }
  }
  assert.ok(touched, '네트 충돌 이벤트가 없다');
  assert.ok(vxAfter !== null && vxAfter < 0, '공이 되돌아오지 않았다');
  assert.ok(st.ball.x < CFG.NET_X, '공이 네트를 통과했다');
});

test('네트 상단보다 높은 공은 그대로 통과한다', function () {
  var st = fresh();
  var y = CFG.NET_TOP - 40;
  putBall(st, 520, y, 900, 0);
  var netHit = false;
  for (var i = 0; i < 40; i++) {
    P.step(st, 1 / 120, {});
    if (st.events.some(function (e) { return e.type === 'net'; })) netHit = true;
    if (st.ball.x > CFG.NET_X + 20) break;
  }
  assert.ok(!netHit, '높은 공이 네트에 걸렸다');
  assert.ok(st.ball.x > CFG.NET_X, '공이 넘어가지 않았다');
});

test('네트 충돌 시 위치가 네트 안으로 파묻히지 않는다', function () {
  var st = fresh();
  putBall(st, 600, 500, 700, 0);
  for (var i = 0; i < 90; i++) P.step(st, 1 / 120, {});
  var gap = Math.abs(st.ball.x - CFG.NET_X);
  assert.ok(gap >= st.ball.r - 2 || st.ball.y < CFG.NET_TOP - st.ball.r + 2,
    '공이 네트 안에 끼었다: x=' + st.ball.x.toFixed(1) + ' y=' + st.ball.y.toFixed(1));
});

test('공은 플레이어의 코트 안에서만 맞을 수 있다', function () {
  var st = fresh();
  // 상대 코트에 있는 공은 1P가 칠 수 없다
  putBall(st, 700, 520, 0, 0);
  var hit = false;
  for (var i = 0; i < 60; i++) {
    P.step(st, 1 / 120, { p0: { right: true, attack: true } });
    if (st.ball.owner === 0) hit = true;
  }
  assert.strictEqual(hit, false, '네트 건너편 공을 쳤다');
});

/* ══════════════════════════════════════════════════════════ */
section('타구 / 스파이크');

test('서 있는 채로 맞으면 상대 코트 방향으로 뜬다', function () {
  var st = fresh();
  var p = st.players[0];
  putBall(st, p.x, p.y - 72, 0, 0);
  P.step(st, 1 / 120, {});
  assert.ok(st.ball.vx > 100, '상대 방향 속도 없음: ' + st.ball.vx);
  assert.ok(st.ball.vy < 0, '위로 뜨지 않았다');
  assert.strictEqual(st.ball.lastHitter, 0);
  assert.ok(st.stats.hits[0] >= 1);
});

test('점프 + 공격 + 네트 위 공 = 스파이크 (불꽃/쉐이크/이벤트)', function () {
  var st = fresh();
  var p = st.players[0];
  p.x = 590; p.y = 470; p.onGround = false; p.vy = -100; p.attackTimer = 0.3;
  putBall(st, 590, CFG.NET_TOP - 60, 0, 20);
  clearEvents(st);
  P.step(st, 1 / 120, { p0: { attack: true } });
  assert.strictEqual(st.ball.spiked, true, 'spiked 플래그 없음');
  var ev = st.events.filter(function (e) { return e.type === 'spike'; })[0];
  assert.ok(ev, 'spike 이벤트 없음');
  assert.strictEqual(ev.side, 0);
  assert.ok(st.shake > 3, '화면 쉐이크 없음');
  assert.ok(st.ball.trail !== undefined, '잔상 배열 없음');
  assert.ok(Math.abs(st.ball.vx) > CFG.BUMP_SPEED * 1.1, '스파이크가 일반 타구보다 강해야 한다');
  assert.ok(st.stats.spikes[0] === 1);
});

test('아래 방향키를 함께 누르면 스파이크 각도가 더 급해진다', function () {
  function spikeVy(input) {
    var st = fresh();
    var p = st.players[0];
    p.x = 590; p.y = 470; p.onGround = false; p.vy = -100; p.attackTimer = 0.3;
    putBall(st, 590, CFG.NET_TOP - 60, 0, 20);
    P.step(st, 1 / 120, { p0: input });
    return st.ball.vy;
  }
  var flat = spikeVy({ attack: true, up: true });
  var steep = spikeVy({ attack: true, down: true });
  assert.ok(steep > flat + 100, '아래 조준이 더 내리찍어야 한다 (flat=' + flat.toFixed(0) + ', steep=' + steep.toFixed(0) + ')');
});

test('공중에서 공을 맞히면 공격으로 처리된다', function () {
  var st = fresh();
  var p = st.players[0];
  p.x = 420; p.y = 520; p.onGround = false; p.vy = 40; p.attackTimer = 0;
  putBall(st, 420, 470, 0, 0);
  P.step(st, 1 / 120, {});
  assert.ok(st.ball.vx > 100);
  assert.strictEqual(st.ball.lastHitter, 0);
});

test('네트에 걸리는 낮은 타구는 넘어가도록 각도가 보정된다', function () {
  var st = fresh();
  var p = st.players[0];
  p.x = 500; p.y = CFG.GROUND;
  putBall(st, 500, CFG.GROUND - 40, 0, 0); // 아주 낮은 공
  P.step(st, 1 / 120, {});
  assert.ok(st.ball.vy < 0, '보정 후에도 위로 뜨지 않으면 네트에 걸린다');
  var crossed = false;
  for (var i = 0; i < 240; i++) {
    P.step(st, 1 / 120, {});
    if (st.ball.x > CFG.NET_X + 10) { crossed = true; break; }
  }
  assert.ok(crossed, '낮은 타구가 네트를 넘지 못했다');
});

test('타구 직후 같은 선수가 연속으로 또 치지 않는다 (히트 락)', function () {
  var st = fresh();
  var p = st.players[0];
  putBall(st, p.x, p.y - 72, 0, 0);
  P.step(st, 1 / 120, {});
  var hits = st.stats.hits[0];
  for (var i = 0; i < 5; i++) P.step(st, 1 / 120, {});
  assert.strictEqual(st.stats.hits[0], hits, '연속 타구 발생');
});

/* ══════════════════════════════════════════════════════════ */
section('서브');

test('서브는 1.7초 뒤 자동으로 넘어가고 랠리가 시작된다', function () {
  var st = P.createGame({ mode: '2p' });
  st.players[1].ai = false;
  idle(st, 1.6);
  assert.strictEqual(st.phase, 'serve', '아직 서브 단계여야 한다');
  idle(st, 0.6);
  assert.strictEqual(st.phase, 'rally', '자동 서브 후 랠리');
  assert.ok(st.ball.vx > 100, '서브 공이 상대 코트로');
  assert.ok(st.ball.hitCount >= 1);
});

test('서브 공은 네트를 넘어 상대 코트에 떨어진다', function () {
  var st = P.createGame({ mode: '2p' });
  st.players[1].ai = false;
  idle(st, 2.4);
  var landed = null;
  for (var i = 0; i < 400; i++) {
    P.step(st, 1 / 120, {});
    if (st.phase === 'point') { landed = st.lastPointReason; break; }
  }
  assert.strictEqual(landed, 'ground', '서브가 지면에 떨어져 득점: ' + landed);
  assert.strictEqual(st.score[0], 1, '서버가 득점해야 한다(상대 미반환)');
});

test('서브 중 공을 직접 치면 스파이크가 아니라 서브가 된다', function () {
  var st = P.createGame({ mode: '2p' });
  var p = st.players[0];
  idle(st, 0.4);
  st.ball.x = p.x; st.ball.y = p.y - 80;
  P.step(st, 1 / 120, { p0: { attack: true } });
  assert.strictEqual(st.ball.spiked, false, '서브가 스파이크가 되었다');
  assert.strictEqual(st.players[0].onGround, true);
  assert.ok(st.ball.vx > 200, '서브 방향 속도');
});

/* ══════════════════════════════════════════════════════════ */
section('득점 / 세트 / 경기');

test('지면에 떨어진 쪽의 반대편이 득점한다 (양쪽)', function () {
  var st = fresh();
  putBall(st, 560, CFG.GROUND - 30, 0, 400);
  idle(st, 0.25);
  assert.deepStrictEqual(st.score, [0, 1], '왼쪽 지면 → 2P 득점');

  var st2 = fresh();
  putBall(st2, 760, CFG.GROUND - 30, 0, 400);
  idle(st2, 0.25);
  assert.deepStrictEqual(st2.score, [1, 0], '오른쪽 지면 → 1P 득점');
});

test('득점하면 POINT 배너와 표정(승리 애교 / 실점 졸림)이 바뀐다', function () {
  var st = fresh();
  putBall(st, 560, CFG.GROUND - 20, 0, 300);
  idle(st, 0.25);
  assert.ok(st.banner && st.banner.text === 'POINT!');
  assert.strictEqual(st.players[1].expr, 'happy', '득점자는 애교 표정');
  assert.strictEqual(st.players[0].expr, 'bad', '실점자는 졸림 표정');
  var hearts = st.particles.filter(function (q) { return q.type === 'heart' || q.type === 'note'; });
  assert.ok(hearts.length > 0, '하트/음표 파티클 없음');
});

test('한 번의 지면 접촉은 한 점만 준다', function () {
  var st = fresh();
  putBall(st, 560, CFG.GROUND - 5, 0, 300);
  idle(st, 1.2);
  assert.deepStrictEqual(st.score, [0, 1]);
});

test('서버는 득점한 쪽으로 바뀐다', function () {
  var st = fresh();
  assert.strictEqual(st.server, 0);
  putBall(st, 560, 560, 0, 300);
  idle(st, 0.35);
  assert.strictEqual(st.server, 1, '득점한 2P가 서브');
});

test('목표 점수 도달 + 2점 차 → 세트 종료', function () {
  var st = fresh({ targetScore: 3 });
  st.score = [2, 0];
  st.phase = 'rally';
  var ev = P.registerPoint(st, 0, 'ground');
  assert.ok(ev.setEnded, '세트 종료 플래그 없음');
  assert.deepStrictEqual(st.sets, [1, 0]);
  assert.strictEqual(st.phase, 'point');
  idle(st, 1.5);
  assert.strictEqual(st.phase, 'setEnd', '세트 종료 연출 단계');
});

test('2점 차가 아니면 세트가 끝나지 않는다 (듀스)', function () {
  var st = fresh({ targetScore: 3 });
  st.score = [2, 2];
  st.phase = 'rally';
  P.registerPoint(st, 0, 'ground');
  assert.strictEqual(st.score[0], 3);
  assert.deepStrictEqual(st.sets, [0, 0], '3-2 에서 세트가 끝나면 안 된다');
  assert.strictEqual(st.phase, 'point');
});

test('상한(목표+3)에 닿으면 2점 차가 아니어도 세트 종료', function () {
  var st = fresh({ targetScore: 3 });
  st.score = [5, 5];
  st.phase = 'rally';
  P.registerPoint(st, 0, 'ground');
  assert.deepStrictEqual(st.sets, [1, 0], '상한 규칙 미적용');
});

test('세트 종료 후 점수 초기화, 세트 번호 증가, 서브 재개', function () {
  var st = fresh({ targetScore: 3 });
  st.score = [2, 0];
  st.phase = 'rally';
  P.registerPoint(st, 0, 'ground');
  idle(st, 1.5);           // point → setEnd
  assert.strictEqual(st.phase, 'setEnd');
  idle(st, 2.8);           // setEnd → 다음 세트
  assert.strictEqual(st.phase, 'serve');
  assert.deepStrictEqual(st.score, [0, 0], '점수 초기화');
  assert.strictEqual(st.setNumber, 2);
  assert.deepStrictEqual(st.sets, [1, 0], '세트 스코어는 유지');
});

test('3판 2선승: 두 세트를 먼저 따면 경기 종료', function () {
  var st = fresh({ targetScore: 2 });
  st.sets = [1, 0];
  st.score = [1, 0];
  st.phase = 'rally';
  var ev = P.registerPoint(st, 0, 'ground');
  assert.ok(ev.matchEnded, '경기 종료 플래그 없음');
  assert.strictEqual(st.winner, 0);
  idle(st, 1.5);
  assert.strictEqual(st.phase, 'matchEnd');
  assert.deepStrictEqual(st.sets, [2, 0]);
});

test('경기 종료 후에는 득점이 더 들어가지 않는다', function () {
  var st = fresh({ targetScore: 2 });
  st.sets = [1, 0];
  st.score = [1, 0];
  st.phase = 'rally';
  P.registerPoint(st, 0, 'ground');
  idle(st, 2.0);
  var before = st.score.slice();
  var ev = P.registerPoint(st, 1, 'ground');
  assert.strictEqual(ev, null);
  assert.deepStrictEqual(st.score, before);
});

/* ══════════════════════════════════════════════════════════ */
section('표정 상태');

test('스파이크/다이빙 중에는 열받은 표정', function () {
  var st = fresh();
  var p = st.players[0];
  p.x = 590; p.y = 470; p.onGround = false; p.attackTimer = 0.3;
  putBall(st, 590, CFG.NET_TOP - 60, 0, 20);
  P.step(st, 1 / 120, { p0: { attack: true } });
  assert.strictEqual(p.expr, 'angry');
});

test('내 코트로 공이 떨어지기 직전이면 위기 표정', function () {
  var st = fresh();
  st.players[0].expr = 'idle'; st.players[0].exprTimer = 0;
  putBall(st, 400, CFG.GROUND - 120, 0, 260);
  P.step(st, 1 / 120, {});
  assert.strictEqual(st.players[0].expr, 'angry');
});

test('가만히 있으면 기본(시크) 표정', function () {
  var st = fresh();
  var p = st.players[0];
  p.expr = 'angry'; p.exprTimer = 0;
  putBall(st, 900, 200, 0, 0);
  idle(st, 0.1);
  assert.strictEqual(p.expr, 'idle');
});

/* ══════════════════════════════════════════════════════════ */
section('AI');

test('AI가 있는 경기는 반드시 끝까지 진행된다 (난이도별)', function () {
  ['easy', 'normal', 'hell'].forEach(function (d) {
    var st = P.createGame({ difficulty: d, targetScore: 3, seed: 4242, aiBoth: true });
    var t = 0;
    while (st.phase !== 'matchEnd' && t < 420) {
      P.step(st, 1 / 120, {});
      st.events.length = 0;
      t += 1 / 120;
      if (!isFinite(st.ball.x)) throw new Error(d + ': 공 좌표 NaN at ' + t.toFixed(1));
      inBounds(st);
    }
    assert.strictEqual(st.phase, 'matchEnd', d + ': 경기가 끝나지 않았다 (t=' + t.toFixed(0) + 's)');
    assert.ok(st.winner === 0 || st.winner === 1);
    assert.deepStrictEqual(st.sets[st.winner], 2);
    assert.ok(st.stats.maxRally >= 1, d + ': 랠리가 없다');
  });
});

test('AI는 공을 실제로 받아넘긴다 (양쪽 히트 수 > 0)', function () {
  var st = P.createGame({ difficulty: 'normal', targetScore: 3, seed: 777, aiBoth: true });
  for (var i = 0; i < 120 * 80 && st.phase !== 'matchEnd'; i++) {
    P.step(st, 1 / 120, {});
    st.events.length = 0;
  }
  assert.ok(st.stats.hits[0] > 3 && st.stats.hits[1] > 3,
    '한쪽이 거의 치지 않았다: ' + st.stats.hits.join(':'));
  assert.ok(st.stats.maxRally >= 3, '랠리가 너무 짧다: ' + st.stats.maxRally);
});

test('같은 시드는 같은 결과를 낸다 (결정론)', function () {
  function play(seed) {
    var st = P.createGame({ difficulty: 'normal', targetScore: 3, seed: seed, aiBoth: true });
    for (var i = 0; i < 120 * 200 && st.phase !== 'matchEnd'; i++) {
      P.step(st, 1 / 120, {});
      st.events.length = 0;
    }
    return JSON.stringify([st.score, st.sets, st.winner, Math.round(st.ball.x * 10)]);
  }
  assert.strictEqual(play(2026), play(2026));
  assert.notStrictEqual(play(2026), play(999));
});

test('난이도가 높을수록 더 강하다 (지옥 AI vs 쉬움 AI 직접 대결)', function () {
  function headToHead(seed) {
    var st = P.createGame({ difficulty: 'normal', targetScore: 3, seed: seed });
    st.players[0].ai = true;
    st.players[0].diff = 'easy';
    st.players[1].ai = true;
    st.players[1].diff = 'hell';
    st.cfg.difficulty = 'normal';
    var t = 0;
    while (st.phase !== 'matchEnd' && t < 600) {
      P.step(st, 1 / 120, {});
      st.events.length = 0;
      t += 1 / 120;
    }
    return st.sets[1] === 2 ? 1 : 0;
  }
  var hellWins = headToHead(31) + headToHead(32) + headToHead(33);
  assert.ok(hellWins >= 2, '지옥 AI가 쉬움 AI에게 ' + (3 - hellWins) + '패');
});

test('난이도별 AI 튜닝 값이 단조롭다', function () {
  assert.ok(P.DIFF.easy.speed < P.DIFF.normal.speed && P.DIFF.normal.speed < P.DIFF.hell.speed);
  assert.ok(P.DIFF.easy.errX > P.DIFF.normal.errX && P.DIFF.normal.errX > P.DIFF.hell.errX);
  assert.ok(P.DIFF.easy.react > P.DIFF.normal.react && P.DIFF.normal.react > P.DIFF.hell.react);
});

/* ══════════════════════════════════════════════════════════ */
section('장시간 안정성');

test('5분 연속 랜덤 입력에도 상태가 깨지지 않는다', function () {
  var st = P.createGame({ mode: '2p', difficulty: 'normal', targetScore: 15, seed: 88 });
  var seed = 1;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  var dt = 1 / 120;
  for (var i = 0; i < 120 * 300; i++) {
    var a = { left: rnd() < 0.2, right: rnd() < 0.35, up: rnd() < 0.12, down: rnd() < 0.08, attack: rnd() < 0.25 };
    var b = { left: rnd() < 0.3, right: rnd() < 0.2, up: rnd() < 0.1, down: rnd() < 0.05, attack: rnd() < 0.2 };
    P.step(st, dt, { p0: a, p1: b });
    st.events.length = 0;
    if (i % 600 === 0) {
      inBounds(st);
      assert.ok(st.ball.y > -420, '공이 위로 사라졌다');
      st.players.forEach(function (p) {
        assert.ok(p.x >= P.courtMin(p.side) - 1 && p.x <= P.courtMax(p.side) + 1, '선수가 코트를 벗어남');
        assert.ok(p.y <= CFG.GROUND + 1 && p.y >= -400, '선수 y 이상: ' + p.y);
      });
    }
  }
  assert.ok(st.particles.length < 800, '파티클 누수: ' + st.particles.length);
  assert.ok(st.ball.trail.length <= 40, '잔상 누수');
});

test('dt가 0이거나 음수여도 안전하다', function () {
  var st = fresh();
  P.step(st, 0, {});
  P.step(st, -1, {});
  assert.ok(isFinite(st.ball.x));
});

test('큰 dt가 들어와도 한 번에 너무 많이 진행하지 않는다', function () {
  var st = fresh();
  var x0 = st.ball.x, y0 = st.ball.y;
  P.step(st, 5, {});
  assert.ok(Math.abs(st.ball.y - y0) < 60, '큰 dt가 그대로 적용됐다');
  assert.ok(isFinite(st.ball.x));
});

/* ══════════════════════════════════════════════════════════ */
console.log('\n──────────────────────────────');
console.log('통과 ' + passed + ' / 실패 ' + failed + '  (총 ' + (passed + failed) + ')');
if (failed) {
  console.log('실패 목록: ' + failures.join(' | '));
  process.exit(1);
}
console.log('✅ 모든 물리 테스트를 통과했습니다.\n');
