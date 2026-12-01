/*!
 * KANGHEE-CHU VOLLEYBALL — renderer.js
 * HTML5 Canvas 벡터 일러스트 렌더러
 *  · 강희츄 4단 표정 (시크 / 열받음 / 애교 / 졸림)
 *  · 해변 코트, 흘러가는 구름, 네트, 그림자, 파티클
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PVRenderer = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var W = 1280, H = 720, GROUND = 612, NET_X = 640, NET_TOP = 420;

  /* ───────────────────── 팔레트 ───────────────────── */
  var PAL = {
    p1: {
      body: '#FFD93B', body2: '#FFC61A', bodyDark: '#EDAE00', belly: '#FFF2AE',
      outline: '#33270F', hair: '#402B1A', hairHi: '#5C3F26', hairDark: '#2A1A0D',
      earTip: '#2A2118', cheek: '#FF4F4F', cheekHi: '#FF8A6B',
      glass: '#3A2A1C', lens: 'rgba(196,228,255,0.30)',
      spark: ['#FFD84A', '#FF6A3D', '#FFF3A8'], aura: '#FFC61A', headband: null
    },
    p2: {
      body: '#FFD23F', body2: '#F5BB12', bodyDark: '#D9A000', belly: '#FFEFAE',
      outline: '#26261F', hair: '#2B1D12', hairHi: '#4A3220', hairDark: '#1A110A',
      earTip: '#1E1A16', cheek: '#4FA9FF', cheekHi: '#9BD8FF',
      glass: '#1B1B22', lens: 'rgba(120,180,255,0.42)',
      spark: ['#8FE3FF', '#4FA9FF', '#DDF6FF'], aura: '#4FB8FF', headband: '#2C74E8'
    }
  };

  /* ───────────────────── 작은 도우미 ───────────────────── */
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

  /* ═══════════════════════════════════════════════════════════
     강희츄 캐릭터 — 로컬 좌표: 발 중앙 (0,0), 위가 음수
      · 통통한 몸통 위에 얹힌 사람 얼굴(머리 비율은 원본처럼 작게)
      · 실사풍 사람 얼굴: 바가지 숏컷 · 가로로 넓은 얇은 타원 안경 ·
        콧대/콧방울이 잡힌 사람 코 · 도톰한 사람 입술
      · 피카츄: 뾰족 귀(끝 검정) · 등 갈색 줄무늬 · 밑동 갈색·
        끝이 넓어지는 굵은 번개 꼬리
     ═══════════════════════════════════════════════════════════ */
  var HEAD = { cy: -146, rx: 58, ry: 66 };
  var GLASS = { y: -143, dx: 24.5, rx: 19, ry: 13.8 };
  var FACE = { nose: -120, mouth: -100, cheek: -110 };

  /* 통통한 몸통 (머리는 위에 따로 얹는다) */
  function bodyPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(0, -132);
    ctx.bezierCurveTo(20, -132, 38, -124, 46, -108);
    ctx.bezierCurveTo(58, -88, 62, -64, 59, -44);
    ctx.bezierCurveTo(56, -24, 44, -8, 28, -3);
    ctx.bezierCurveTo(16, 0, -16, 0, -28, -3);
    ctx.bezierCurveTo(-44, -8, -56, -24, -59, -44);
    ctx.bezierCurveTo(-62, -64, -58, -88, -46, -108);
    ctx.bezierCurveTo(-38, -124, -20, -132, 0, -132);
    ctx.closePath();
  }

  function headPath(ctx) {
    // 둥근 정수리 + 넓은 광대 + 좁아지는 턱
    ctx.beginPath();
    ctx.moveTo(0, -212);
    ctx.bezierCurveTo(26, -212, 50, -200, 56, -176);
    ctx.bezierCurveTo(60, -160, 59, -144, 56, -128);
    ctx.bezierCurveTo(52, -106, 40, -88, 22, -80);
    ctx.bezierCurveTo(14, -76.5, -14, -76.5, -22, -80);
    ctx.bezierCurveTo(-40, -88, -52, -106, -56, -128);
    ctx.bezierCurveTo(-59, -144, -60, -160, -56, -176);
    ctx.bezierCurveTo(-50, -200, -26, -212, 0, -212);
    ctx.closePath();
  }

  /* 머리 그룹 변환: 디자인 좌표(머리중심 -142, rx58/ry52)를
     실제 비율(머리 높이 ≈ 전체의 46%)로 줄여 얹는다 */
  var HEAD_S = 0.82, HEAD_DY = -7;
  function headTransform(ctx) {
    ctx.translate(0, HEAD_DY);
    ctx.translate(0, -142);
    ctx.scale(HEAD_S, HEAD_S);
    ctx.translate(0, 142);
  }

  /* ───────── 사람 귀 + 피카츄 귀 ───────── */
  function drawHumanEar(ctx, pal, side) {
    ctx.save();
    ctx.translate(side * 55.5, -108);
    ctx.scale(side, 1);
    ctx.rotate(0.18);
    ctx.beginPath();
    ctx.ellipse(2, 0, 5.4, 8, 0, 0, Math.PI * 2);
    var g = ctx.createLinearGradient(-6, -10, 8, 10);
    g.addColorStop(0, pal.body);
    g.addColorStop(1, pal.bodyDark);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 3.6;
    ctx.strokeStyle = pal.outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.5, -4);
    ctx.quadraticCurveTo(3.6, 0, 0.5, 4);
    ctx.strokeStyle = 'rgba(120,80,0,0.4)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }

  function drawPikachuEar(ctx, pal, side, droop, flap) {
    ctx.save();
    ctx.translate(side * 29, -178);
    ctx.scale(side, 1);
    ctx.rotate(0.52 + droop + flap);
    ctx.beginPath();
    ctx.moveTo(-16, 12);
    ctx.bezierCurveTo(-19, -20, -13, -50, -8, -70);
    ctx.quadraticCurveTo(0, -83, 8, -70);
    ctx.bezierCurveTo(13, -50, 19, -20, 16, 12);
    ctx.closePath();
    var g = ctx.createLinearGradient(-14, 10, 14, -64);
    g.addColorStop(0, pal.body2);
    g.addColorStop(0.42, pal.body);
    g.addColorStop(1, pal.body2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(-24, -38);
    ctx.quadraticCurveTo(0, -48, 24, -60);
    ctx.lineTo(24, -110);
    ctx.lineTo(-24, -110);
    ctx.closePath();
    ctx.fillStyle = pal.earTip;
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(-16, 12);
    ctx.bezierCurveTo(-19, -20, -13, -50, -8, -70);
    ctx.quadraticCurveTo(0, -83, 8, -70);
    ctx.bezierCurveTo(13, -50, 19, -20, 16, 12);
    ctx.lineWidth = 5;
    ctx.strokeStyle = pal.outline;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-3, -34);
    ctx.quadraticCurveTo(-6, -52, -2, -64);
    ctx.strokeStyle = 'rgba(120,80,0,0.2)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  /* ───────── 꼬리: 밑동 갈색 · 끝이 넓어지는 굵은 번개 ───────── */
  function boltPath(ctx, pts, wid) {
    var L = [], R = [], i, n = pts.length;
    for (i = 0; i < n; i++) {
      var p = pts[i];
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      var dx = b[0] - a[0], dy = b[1] - a[1];
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / d, ny = dx / d;
      L.push([p[0] + nx * wid[i], p[1] + ny * wid[i]]);
      R.push([p[0] - nx * wid[i], p[1] - ny * wid[i]]);
    }
    ctx.beginPath();
    ctx.moveTo(L[0][0], L[0][1]);
    for (i = 1; i < n; i++) ctx.lineTo(L[i][0], L[i][1]);
    for (i = n - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
    ctx.closePath();
  }

  var TAIL_PTS = [[0, 3], [-22, -8], [-10, -26], [-40, -36], [-24, -58], [-56, -70], [-38, -100], [-52, -118]];
  var TAIL_W = [8, 9, 11, 14, 17, 21, 27, 4];

  function drawTail(ctx, pal, t, swing) {
    ctx.save();
    ctx.translate(-46, -34);
    ctx.rotate(swing);
    boltPath(ctx, TAIL_PTS, TAIL_W);
    var g = ctx.createLinearGradient(-70, -110, 6, 6);
    g.addColorStop(0, pal.body2);
    g.addColorStop(0.5, pal.body);
    g.addColorStop(1, pal.body2);
    ctx.fillStyle = g;
    ctx.fill();
    // 구간 경계(짙은 갈색 선)
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(130,80,12,0.35)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, -14);
    ctx.lineTo(-26, -22);
    ctx.moveTo(-16, -36);
    ctx.lineTo(-38, -40);
    ctx.moveTo(-26, -58);
    ctx.lineTo(-46, -58);
    ctx.stroke();
    // 밑동 갈색
    var bg = ctx.createLinearGradient(8, 12, -22, -18);
    bg.addColorStop(0, pal.hairDark);
    bg.addColorStop(0.8, 'rgba(110,70,15,0.55)');
    bg.addColorStop(1, 'rgba(110,70,15,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(18, 18);
    ctx.lineTo(-26, 4);
    ctx.lineTo(-26, 20);
    ctx.lineTo(18, 20);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    boltPath(ctx, TAIL_PTS, TAIL_W);
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = pal.outline;
    ctx.stroke();
    ctx.restore();
  }

  /* ───────── 발 ───────── */
  function drawFeet(ctx, pal, t, run, air) {
    var bob = air ? -4 : Math.sin(run * 2) * 2.2;
    [
      { x: -28, y: -7 + bob, r0: -0.12, sc: 0.94 },
      { x: 28, y: -7 - bob, r0: 0.12, sc: 1.04 }
    ].forEach(function (p) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r0);
      ctx.scale(p.sc, p.sc);
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 9, 0, 0, Math.PI * 2);
      var g = ctx.createLinearGradient(0, -10, 0, 10);
      g.addColorStop(0, pal.body);
      g.addColorStop(1, pal.body2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 4.2;
      ctx.strokeStyle = pal.outline;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-1, 7.5); ctx.quadraticCurveTo(-3.4, 3, -1.4, 0);
      ctx.moveTo(6.5, 6.8); ctx.quadraticCurveTo(4.6, 3, 6.4, 0);
      ctx.strokeStyle = 'rgba(120,80,0,0.32)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    });
  }

  /* ───────── 팔 ───────── */
  function armPose(expr, air, attack, t) {
    if (expr === 'happy') return { near: 2.45, far: -2.42, len: 30, paw: 8.6 };
    if (expr === 'bad') return { near: 0.95, far: -0.2, len: 22, paw: 7.4 };
    if (expr === 'angry') return { near: 0.62, far: -0.55, len: 24, paw: 6.8 };
    if (air) return { near: 0.9, far: -0.8, len: 26, paw: 7.2 };
    var sw = Math.sin(t * 2.4) * 0.04;
    return { near: 0.3 + sw, far: -0.26 - sw, len: 22, paw: 7.2 };
  }

  function drawArm(ctx, pal, x, y, ang, len, wdt, pawR) {
    var ex = Math.sin(ang) * len;
    var ey = Math.cos(ang) * len;
    var mx = Math.sin(ang) * len * 0.5 + Math.cos(ang) * 4;
    var my = Math.cos(ang) * len * 0.5 - Math.sin(ang) * 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + mx, y + my, x + ex, y + ey);
    ctx.lineWidth = wdt + 4;
    ctx.lineCap = 'round';
    ctx.strokeStyle = pal.outline;
    ctx.stroke();
    ctx.lineWidth = wdt;
    ctx.strokeStyle = pal.body;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + ex, y + ey, pawR, 0, Math.PI * 2);
    ctx.fillStyle = pal.body;
    ctx.fill();
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = pal.outline;
    ctx.stroke();
    if (pawR > 7) {
      ctx.beginPath();
      ctx.moveTo(x + ex - pawR * 0.4, y + ey + pawR * 0.55);
      ctx.lineTo(x + ex - pawR * 0.35, y + ey + pawR * 0.1);
      ctx.moveTo(x + ex + pawR * 0.3, y + ey + pawR * 0.6);
      ctx.lineTo(x + ex + pawR * 0.35, y + ey + pawR * 0.1);
      ctx.strokeStyle = 'rgba(120,80,0,0.28)';
      ctx.lineWidth = 1.7;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 하품할 때 입 근처로 오는 손
  function drawYawnHand(ctx, pal) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(36, -78);
    ctx.quadraticCurveTo(44, -100, 32, -116);
    ctx.quadraticCurveTo(25, -122, 18, -121);
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.strokeStyle = pal.outline;
    ctx.stroke();
    ctx.lineWidth = 14;
    ctx.strokeStyle = pal.body;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(11, -123, 9.5, 8.8, -0.3, 0, Math.PI * 2);
    ctx.fillStyle = pal.body;
    ctx.fill();
    ctx.lineWidth = 3.6;
    ctx.strokeStyle = pal.outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(6, -122); ctx.lineTo(6, -127);
    ctx.moveTo(12, -124); ctx.lineTo(12, -130);
    ctx.moveTo(17, -125); ctx.lineTo(18, -130);
    ctx.strokeStyle = 'rgba(120,80,0,0.3)';
    ctx.lineWidth = 1.7;
    ctx.stroke();
    ctx.restore();
  }

  /* ───────── 머리카락: 삐죽삐죽 숏컷 바가지 ───────── */
  function drawHair(ctx, pal, t, expr) {
    ctx.save();
    // 앞머리 덮개 + 삐죽삐죽 결
    ctx.beginPath();
    ctx.moveTo(-58, -152);
    ctx.bezierCurveTo(-61, -176, -56, -197, -32, -207);
    ctx.bezierCurveTo(-20, -211, -10, -212, 0, -212);
    ctx.bezierCurveTo(10, -212, 20, -211, 32, -207);
    ctx.bezierCurveTo(56, -197, 61, -176, 58, -152);
    ctx.lineTo(54, -164);
    ctx.lineTo(50, -178);
    ctx.quadraticCurveTo(47, -170, 44, -166);
    ctx.lineTo(40, -184);
    ctx.quadraticCurveTo(36, -173, 31, -169);
    ctx.lineTo(26, -187);
    ctx.quadraticCurveTo(23, -175, 17, -171);
    ctx.lineTo(11, -189);
    ctx.quadraticCurveTo(9, -177, 3, -172);
    ctx.lineTo(-4, -190);
    ctx.quadraticCurveTo(-6, -178, -12, -173);
    ctx.lineTo(-19, -187);
    ctx.quadraticCurveTo(-21, -176, -27, -172);
    ctx.lineTo(-34, -183);
    ctx.quadraticCurveTo(-36, -173, -42, -169);
    ctx.lineTo(-49, -177);
    ctx.quadraticCurveTo(-51, -170, -54, -164);
    ctx.closePath();
    var g = ctx.createLinearGradient(-10, -212, 10, -150);
    g.addColorStop(0, pal.hairHi);
    g.addColorStop(0.35, pal.hair);
    g.addColorStop(1, pal.hairDark);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 6.2;
    ctx.strokeStyle = pal.outline;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 관자놀이 옆머리
    [-1, 1].forEach(function (s) {
      ctx.beginPath();
      ctx.moveTo(s * 54, -184);
      ctx.quadraticCurveTo(s * 61, -164, s * 54, -140);
      ctx.quadraticCurveTo(s * 46, -154, s * 47, -178);
      ctx.closePath();
      ctx.fillStyle = pal.hair;
      ctx.fill();
      ctx.lineWidth = 4.6;
      ctx.strokeStyle = pal.outline;
      ctx.stroke();
    });

    // 결 가르기
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    [-28, -15, -2, 12, 26, 39].forEach(function (x, i) {
      ctx.beginPath();
      ctx.moveTo(x, -204 + Math.abs(i - 2.5) * 3);
      ctx.quadraticCurveTo(x + 2, -192, x + (i % 2 ? 3 : -2), -176);
      ctx.stroke();
    });
    // 윤기
    ctx.beginPath();
    ctx.moveTo(-34, -199);
    ctx.quadraticCurveTo(-12, -209, 12, -204);
    ctx.strokeStyle = 'rgba(255,232,196,0.32)';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-22, -192);
    ctx.quadraticCurveTo(-6, -199, 10, -195);
    ctx.strokeStyle = 'rgba(255,232,196,0.16)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.restore();
  }

  /* ───────── 볼 ───────── */
  function drawCheeks(ctx, pal, expr, t) {
    if (expr === 'happy') {
      [-1, 1].forEach(function (s) {
        var cx = s * 45, cy = FACE.cheek;
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, 12, 9, s * 0.14, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,105,125,0.55)';
        ctx.fill();
        ctx.clip();
        ctx.strokeStyle = 'rgba(222,48,80,0.6)';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        for (var i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(cx + i * 4.8 - 2.8, cy + 8);
          ctx.lineTo(cx + i * 4.8 + 2.8, cy - 8);
          ctx.stroke();
        }
        ctx.restore();
      });
      return;
    }
    if (expr === 'angry') {
      var pulse = 1 + Math.sin(t * 8) * 0.05;
      [-1, 1].forEach(function (s) {
        var cx = s * 47, cy = -122, r = 10.5 * pulse;
        var g = ctx.createRadialGradient(cx - 2, cy - 3, 1, cx, cy, r);
        g.addColorStop(0, '#FF8B7A');
        g.addColorStop(0.6, '#F2422F');
        g.addColorStop(1, '#C81E14');
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = 'rgba(120,20,10,0.55)';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx - 2.8, cy - 3.6, r * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fill();
      });
    }
  }

  /* ───────── 눈 ───────── */
  function eyeCenter(s) { return { x: s * GLASS.dx, y: GLASS.y + 1 }; }

  function drawEyes(ctx, pal, expr, t, blink, rival) {
    if (rival) return;
    [-1, 1].forEach(function (s) {
      var c = eyeCenter(s);
      var cx = c.x, cy = c.y;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (expr === 'happy') {
        ctx.beginPath();
        ctx.moveTo(cx + s * 8, cy - 8);
        ctx.lineTo(cx - s * 4, cy);
        ctx.lineTo(cx + s * 8, cy + 8);
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#221610';
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + s * 8, cy - 8);
        ctx.lineTo(cx + s * 11, cy - 11);
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = 'rgba(34,22,16,0.5)';
        ctx.stroke();
        ctx.restore();
        return;
      }

      if (expr === 'bad' || blink > 0) {
        var dy = expr === 'bad' ? 3 : 0;
        ctx.beginPath();
        ctx.moveTo(cx - 11, cy - 3);
        ctx.quadraticCurveTo(cx, cy + 5 + dy, cx + 11, cy - 3);
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#221610';
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - s * 11, cy - 3);
        ctx.lineTo(cx - s * 14, cy - 6);
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = 'rgba(34,22,16,0.6)';
        ctx.stroke();
        ctx.restore();
        return;
      }

      // 흰자위
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 1.5);
      ctx.quadraticCurveTo(cx, cy - 7.5, cx + 10, cy - 1.5);
      ctx.quadraticCurveTo(cx + 5.5, cy + 7, cx, cy + 7);
      ctx.quadraticCurveTo(cx - 5.5, cy + 7, cx - 10, cy - 1.5);
      ctx.closePath();
      ctx.fillStyle = '#FFFBEF';
      ctx.fill();

      if (expr === 'angry') {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx - 11, cy - 1.5);
        ctx.quadraticCurveTo(cx, cy - 8.5, cx + 11, cy - 1.5);
        ctx.quadraticCurveTo(cx + 6, cy + 7.5, cx, cy + 7.5);
        ctx.quadraticCurveTo(cx - 6, cy + 7.5, cx - 11, cy - 1.5);
        ctx.closePath();
        ctx.clip();
        ctx.beginPath();
        ctx.moveTo(cx - 15, cy + (s > 0 ? -1 : -4.5));
        ctx.lineTo(cx + 15, cy + (s > 0 ? -4.5 : -1));
        ctx.lineTo(cx + 15, cy - 15);
        ctx.lineTo(cx - 15, cy - 15);
        ctx.closePath();
        ctx.fillStyle = pal.body;
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.ellipse(cx - s * 0.5, cy + 2, 3.6, 4.2, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#20150E';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx - s * 1.6, cy + 0.6, 1, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(200,40,30,0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - 9, cy + 2.8);
        ctx.lineTo(cx - 5, cy + 1.9);
        ctx.moveTo(cx + 5, cy + 1.9);
        ctx.lineTo(cx + 9, cy + 2.8);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(cx + s * 1.6, cy + 1.4, 5.1, 5.7, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#241812';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx - s * 0.4, cy - 0.2, 1.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.fill();
        // 납작하게 내려온 윗눈꺼풀
        ctx.beginPath();
        ctx.moveTo(cx - 11.5, cy + 1.4);
        ctx.quadraticCurveTo(cx, cy - 4.2, cx + 11.5, cy + 1.4);
        ctx.lineTo(cx + 11.5, cy - 15);
        ctx.lineTo(cx - 11.5, cy - 15);
        ctx.closePath();
        ctx.fillStyle = pal.body;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx - 10.5, cy + 0.8);
        ctx.quadraticCurveTo(cx, cy - 3.8, cx + 10.5, cy + 0.8);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#221610';
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + s * 10.5, cy + 0.8);
        ctx.lineTo(cx + s * 13.5, cy - 1.6);
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = 'rgba(34,22,16,0.7)';
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy + 6.8);
        ctx.quadraticCurveTo(cx, cy + 8.6, cx + 7, cy + 6.6);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = 'rgba(34,22,16,0.4)';
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  /* ───────── 안경 / 선글라스 ───────── */
  function drawGlasses(ctx, pal, expr, rival, t) {
    var y = GLASS.y, dx = GLASS.dx, rx = GLASS.rx, ry = GLASS.ry;
    if (rival) {
      [-1, 1].forEach(function (s) {
        ctx.beginPath();
        ctx.ellipse(s * dx, y, rx + 1, ry + 1, 0, 0, Math.PI * 2);
        var g = ctx.createLinearGradient(s * dx - rx, y - ry, s * dx + rx, y + ry);
        g.addColorStop(0, '#2B3340');
        g.addColorStop(0.45, '#101620');
        g.addColorStop(1, '#28303C');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(s * dx - 6, y - 6, 7, 3, -0.4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(150,210,255,0.26)';
        ctx.fill();
      });
      ctx.beginPath();
      ctx.moveTo(-dx + rx, y - 1);
      ctx.quadraticCurveTo(0, y - 7, dx - rx, y - 1);
      ctx.lineWidth = 5.5;
      ctx.strokeStyle = '#141821';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-dx - rx - 1, y - 6.5);
      ctx.lineTo(dx + rx + 1, y - 6.5);
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#141821';
      ctx.stroke();
      [-1, 1].forEach(function (s) {
        ctx.beginPath();
        ctx.moveTo(s * (dx + rx), y - 1);
        ctx.lineTo(s * (HEAD.rx - 6), y + 2);
        ctx.lineWidth = 4.6;
        ctx.strokeStyle = '#141821';
        ctx.stroke();
      });
      return;
    }

    [-1, 1].forEach(function (s) {
      ctx.beginPath();
      ctx.ellipse(s * dx, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(210,236,255,0.14)';
      ctx.fill();
    });
    [-1, 1].forEach(function (s) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(s * dx, y, rx - 1, ry - 1, 0, 0, Math.PI * 2);
      ctx.clip();
      var lg = ctx.createLinearGradient(s * dx - 18, y - 14, s * dx + 12, y + 14);
      lg.addColorStop(0, 'rgba(255,255,255,0.4)');
      lg.addColorStop(0.45, 'rgba(255,255,255,0.05)');
      lg.addColorStop(1, 'rgba(150,200,255,0.12)');
      ctx.fillStyle = lg;
      ctx.fillRect(s * dx - 26, y - 20, 52, 40);
      if (expr === 'angry') {
        ctx.strokeStyle = 'rgba(255,255,255,0.62)';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s * dx - 12, y + 9);
        ctx.lineTo(s * dx - 4, y - 7);
        ctx.moveTo(s * dx + 4, y + 10);
        ctx.lineTo(s * dx + 12, y - 5);
        ctx.stroke();
      }
      ctx.restore();
    });
    [-1, 1].forEach(function (s) {
      ctx.beginPath();
      ctx.ellipse(s * dx, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = pal.glass;
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(-dx + rx, y - 2);
    ctx.quadraticCurveTo(0, y - 8.5, dx - rx, y - 2);
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = pal.glass;
    ctx.stroke();
    [-1, 1].forEach(function (s) {
      ctx.beginPath();
      ctx.moveTo(s * (dx + rx) - s * 0.5, y - 3);
      ctx.quadraticCurveTo(s * (dx + rx + 8), y - 5, s * (HEAD.rx - 7), y - 4);
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = pal.glass;
      ctx.stroke();
    });
  }

  /* ───────── 눈썹 ───────── */
  function drawBrows(ctx, expr) {
    if (expr === 'happy') return;
    var y = -164;
    [-1, 1].forEach(function (s) {
      ctx.save();
      ctx.translate(s * (GLASS.dx + 1), y);
      var rot = 0.12, w = 3, col = 'rgba(48,32,20,0.6)';
      if (expr === 'angry') { rot = s * -0.52; w = 6.2; col = '#2A1C10'; }
      if (expr === 'bad') { rot = s * 0.44; w = 3.4; col = 'rgba(48,32,20,0.68)'; }
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(-12, 2.4);
      ctx.quadraticCurveTo(0, -3.4, 12, 0);
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.strokeStyle = col;
      ctx.stroke();
      ctx.restore();
    });
    if (expr === 'angry') {
      ctx.save();
      ctx.strokeStyle = 'rgba(120,60,10,0.42)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, -172);
      ctx.quadraticCurveTo(-9, -178, -7, -184);
      ctx.moveTo(6, -172);
      ctx.quadraticCurveTo(9, -178, 7, -184);
      ctx.stroke();
      ctx.restore();
    }
  }

  /* ───────── 코 ───────── */
  function drawNose(ctx, expr) {
    var y = FACE.nose;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 콧대 음영 (한 줄)
    ctx.strokeStyle = 'rgba(150,96,14,0.3)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-2.6, -131);
    ctx.quadraticCurveTo(-4.4, -126, -3.6, y + 0.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,248,210,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(2.2, -130);
    ctx.quadraticCurveTo(4, -126, 3.4, y);
    ctx.stroke();
    // 콧방울 · 콧구멍
    ctx.strokeStyle = 'rgba(88,56,16,0.6)';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-6.4, y - 1);
    ctx.quadraticCurveTo(-5, y + 3.6, -1.6, y + 3);
    ctx.moveTo(6.4, y - 1);
    ctx.quadraticCurveTo(5, y + 3.6, 1.6, y + 3);
    ctx.stroke();
    ctx.fillStyle = 'rgba(80,50,14,0.55)';
    ctx.beginPath();
    ctx.ellipse(-4.2, y + 1.4, 1.3, 0.9, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(4.2, y + 1.4, 1.3, 0.9, 0.3, 0, Math.PI * 2);
    ctx.fill();
    // 콧방울 음영
    ctx.fillStyle = 'rgba(172,112,16,0.2)';
    ctx.beginPath();
    ctx.ellipse(-5, y + 1.8, 2.6, 1.9, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(5, y + 1.8, 2.6, 1.9, -0.2, 0, Math.PI * 2);
    ctx.fill();
    if (expr === 'angry') {
      ctx.strokeStyle = 'rgba(120,50,10,0.55)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(7, -136);
      ctx.quadraticCurveTo(16, -132, 17, -124);
      ctx.moveTo(-7, -136);
      ctx.quadraticCurveTo(-16, -132, -17, -124);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ───────── 입술 ───────── */
  function drawMouth(ctx, pal, expr, t) {
    var y = FACE.mouth;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (expr === 'happy') {
      ctx.beginPath();
      ctx.moveTo(-14, y - 5);
      ctx.quadraticCurveTo(-2, y + 19, 14, y - 5);
      ctx.quadraticCurveTo(2, y + 2, -14, y - 5);
      ctx.closePath();
      ctx.fillStyle = '#6B1C25';
      ctx.fill();
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = '#2C1A12';
      ctx.stroke();
      ctx.save();
      ctx.clip();
      ctx.beginPath();
      ctx.ellipse(1, y + 11, 9, 6.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#F46A82';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-11, y - 4);
      ctx.quadraticCurveTo(0, y + 2, 11, y - 4);
      ctx.lineTo(11, y - 10);
      ctx.lineTo(-11, y - 10);
      ctx.closePath();
      ctx.fillStyle = '#FFFBF2';
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(-14, y - 5);
      ctx.quadraticCurveTo(-17, y - 8, -15, y - 11);
      ctx.moveTo(14, y - 5);
      ctx.quadraticCurveTo(17, y - 8, 15, y - 11);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#2C1A12';
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (expr === 'bad') {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(1, y + 1, 10.5, 13.5, -0.05, 0, Math.PI * 2);
      ctx.fillStyle = '#6B1C25';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#2C1A12';
      ctx.stroke();
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(1, y + 1, 10.5, 13.5, -0.05, 0, Math.PI * 2);
      ctx.clip();
      ctx.beginPath();
      ctx.ellipse(2, y + 11, 8.5, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ED6279';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, y - 5, 3.4, 4.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#8E2A33';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-9.5, y - 9);
      ctx.quadraticCurveTo(0, y - 3.5, 9.5, y - 9);
      ctx.lineTo(9.5, y - 16);
      ctx.lineTo(-9.5, y - 16);
      ctx.closePath();
      ctx.fillStyle = '#FFFBF2';
      ctx.fill();
      ctx.restore();
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(-11, y - 10);
      ctx.quadraticCurveTo(-16, y - 2, -14, y + 6);
      ctx.moveTo(12, y - 10);
      ctx.quadraticCurveTo(17, y - 2, 15, y + 6);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(140,90,20,0.45)';
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (expr === 'angry') {
      ctx.beginPath();
      ctx.moveTo(-12, y - 3);
      ctx.quadraticCurveTo(-4, y - 7, 0, y - 4.5);
      ctx.quadraticCurveTo(4, y - 7, 12, y - 3);
      ctx.quadraticCurveTo(6, y + 8.5, 0, y + 8.5);
      ctx.quadraticCurveTo(-6, y + 8.5, -12, y - 3);
      ctx.closePath();
      ctx.fillStyle = '#B85547';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#5A2118';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10, y - 0.6);
      ctx.quadraticCurveTo(0, y + 2.6, 10, y - 0.6);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#4A1712';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, y + 0.9); ctx.lineTo(-6, y + 2.5);
      ctx.moveTo(-1, y + 1.9); ctx.lineTo(-1, y + 3.5);
      ctx.moveTo(4, y + 1.5); ctx.lineTo(4, y + 3.1);
      ctx.strokeStyle = 'rgba(255,250,235,0.85)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-12, y - 3); ctx.lineTo(-14.5, y + 1.5);
      ctx.moveTo(12, y - 3); ctx.lineTo(14.5, y + 1.5);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#5A2118';
      ctx.stroke();
      // 턱 밑 주름
      ctx.beginPath();
      ctx.moveTo(-7, y + 12);
      ctx.quadraticCurveTo(0, y + 15, 7, y + 12);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = 'rgba(150,100,20,0.35)';
      ctx.stroke();
      ctx.restore();
      return;
    }

    // 시크: 도톰한 아랫입술 + 무심하게 다문 윗입술 선
    // 아랫입술
    ctx.beginPath();
    ctx.moveTo(-14, y - 0.6);
    ctx.quadraticCurveTo(-8, y + 8.6, 0, y + 8.6);
    ctx.quadraticCurveTo(8.5, y + 8.6, 13.5, y - 1);
    ctx.quadraticCurveTo(8, y + 2.4, 0, y + 2.2);
    ctx.quadraticCurveTo(-8, y + 2.4, -14, y - 0.6);
    ctx.closePath();
    var lg = ctx.createLinearGradient(0, y + 1, 0, y + 9);
    lg.addColorStop(0, '#EFB92C');
    lg.addColorStop(1, '#F7D268');
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = '#3A2410';
    ctx.stroke();
    // 윗입술 선 (큐피드 보우)
    ctx.beginPath();
    ctx.moveTo(-14, y - 0.6);
    ctx.quadraticCurveTo(-8.5, y - 5.4, -4, y - 3.2);
    ctx.quadraticCurveTo(0, y - 1.4, 4, y - 3.4);
    ctx.quadraticCurveTo(8.5, y - 5.4, 13.5, y - 1);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#3A2410';
    ctx.stroke();
    // 입꼬리
    ctx.beginPath();
    ctx.moveTo(-14, y - 0.6);
    ctx.quadraticCurveTo(-16, y + 0.8, -15.2, y + 2.2);
    ctx.moveTo(13.5, y - 1);
    ctx.quadraticCurveTo(15.5, y + 0.4, 14.8, y + 1.8);
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = '#3A2410';
    ctx.stroke();
    // 아랫입술 윤기
    ctx.beginPath();
    ctx.moveTo(-5, y + 5.4);
    ctx.quadraticCurveTo(1.5, y + 6.6, 6, y + 4.2);
    ctx.strokeStyle = 'rgba(255,250,215,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // 턱 밑 그림자
    ctx.beginPath();
    ctx.moveTo(-12.5, y + 13.5);
    ctx.quadraticCurveTo(0, y + 16.5, 12.5, y + 13.5);
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = 'rgba(150,100,20,0.16)';
    ctx.stroke();
    ctx.restore();
  }

  /* ───────── 열받음 스파크 ───────── */
  function drawSparkBursts(ctx, pal, t, expr) {
    if (expr !== 'angry') return;
    var flick = 0.7 + Math.abs(Math.sin(t * 20)) * 0.3;
    [-1, 1].forEach(function (s) {
      ctx.save();
      ctx.translate(s * 53, -120);
      ctx.scale(s, 1);
      ctx.globalAlpha = flick;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(11, -5.5);
      ctx.lineTo(7.5, 1.8);
      ctx.lineTo(21, 0);
      ctx.lineTo(12.5, 7.5);
      ctx.lineTo(25, 14);
      ctx.lineTo(8.5, 10.5);
      ctx.lineTo(15, 4.2);
      ctx.lineTo(2, 6.5);
      ctx.closePath();
      ctx.fillStyle = pal.spark[0];
      ctx.strokeStyle = pal.spark[1];
      ctx.lineWidth = 1.7;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(3, -8.5);
      ctx.lineTo(10, -15);
      ctx.lineTo(6.5, -6.5);
      ctx.lineTo(16, -3.8);
      ctx.strokeStyle = pal.spark[2];
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
    });
    ctx.save();
    ctx.globalAlpha = 0.45 * flick;
    ctx.strokeStyle = pal.aura;
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    for (var i = 0; i < 4; i++) {
      var a = -Math.PI / 2 + (i - 1.5) * 0.62 + Math.sin(t * 3 + i) * 0.1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 74, HEAD.cy - 24 + Math.sin(a) * 58);
      ctx.lineTo(Math.cos(a) * 94 + 6, HEAD.cy - 24 + Math.sin(a) * 76);
      ctx.lineTo(Math.cos(a) * 108 - 4, HEAD.cy - 24 + Math.sin(a) * 92);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawAura(ctx, pal, expr, t) {
    if (expr !== 'angry') return;
    ctx.save();
    var g = ctx.createRadialGradient(0, -118, 20, 0, -118, 150);
    g.addColorStop(0, 'rgba(255,110,50,0.24)');
    g.addColorStop(0.55, 'rgba(255,120,60,0.09)');
    g.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -118, 140, 168, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFireBehind(ctx, t, expr) {
    if (expr !== 'angry') return;
    ctx.save();
    for (var i = 0; i < 9; i++) {
      var ph = (t * 1.6 + i * 0.31) % 1;
      var x = (i - 4) * 30 + Math.sin(t * 3 + i) * 11;
      var base = -30 - (i % 3) * 14;
      var hgt = 90 + Math.sin(t * 5 + i * 1.7) * 44 + ph * 34;
      var a = 0.26 * (1 - Math.abs(i - 4) / 5.4);
      var g = ctx.createLinearGradient(x, base, x, base - hgt);
      g.addColorStop(0, 'rgba(255,120,20,' + a + ')');
      g.addColorStop(0.6, 'rgba(255,170,40,' + (a * 0.7) + ')');
      g.addColorStop(1, 'rgba(255,210,80,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 18, base);
      ctx.quadraticCurveTo(x - 20, base - hgt * 0.55, x - 3, base - hgt);
      ctx.quadraticCurveTo(x + 14, base - hgt * 0.55, x + 18, base);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * 강희츄 한 마리 그리기
   * o = {x, y, scale, facing, theme, expr, t, run, lean, squash, air, attack, blink, rival, zoom}
   */
  function drawChu(ctx, o) {
    var pal = PAL[o.theme] || PAL.p1;
    var expr = o.expr || 'idle';
    var t = o.t || 0;
    var s = o.scale || 1;
    var facing = o.facing === -1 ? -1 : 1;
    var run = o.run || 0;
    var air = !!o.air;

    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.scale(facing * s, s);

    if (o.zoom) {
      var hy = HEAD.cy * HEAD_S + HEAD_DY;
      ctx.translate(0, hy);
      ctx.scale(o.zoom, o.zoom);
      ctx.translate(0, -hy);
    }

    var sq = o.squash || 1;
    var breathe = air ? 0 : Math.sin(t * 2.2) * 0.012;
    ctx.translate(0, air ? 0 : Math.sin(t * 2.2) * 0.6);
    ctx.scale(1 / sq * (1 - breathe * 0.4), sq * (1 + breathe));

    if (o.lean) ctx.rotate(o.lean * 0.10);

    // 귀 각도: 졸림이면 축 처짐, 애교면 쫑긋
    var droop = expr === 'bad' ? 1.05 : 0;
    var perk = expr === 'happy' ? -0.12 : 0;
    var flap = Math.sin(t * 3.2) * 0.02;
    if (expr === 'angry') flap = Math.sin(t * 16) * 0.03;

    drawAura(ctx, pal, expr, t);
    drawFireBehind(ctx, t, expr);
    drawTail(ctx, pal, t, Math.sin(t * 2.6) * 0.06 + (air ? -0.08 : 0) + (expr === 'bad' ? 0.10 : 0));

    drawPikachuEar(ctx, pal, -1, droop, flap * 0.6 + perk);
    drawPikachuEar(ctx, pal, 1, droop, -flap * 0.6 + perk);

    // 몸통
    bodyPath(ctx);
    var bg = ctx.createLinearGradient(-40, -120, 40, 0);
    bg.addColorStop(0, pal.body);
    bg.addColorStop(0.5, pal.body);
    bg.addColorStop(1, pal.body2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 5.2;
    ctx.strokeStyle = pal.outline;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 등 갈색 줄무늬 2개
    ctx.save();
    bodyPath(ctx);
    ctx.clip();
    ctx.strokeStyle = 'rgba(146,90,8,0.5)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-60, -72);
    ctx.quadraticCurveTo(-46, -68, -36, -61);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-61, -48);
    ctx.quadraticCurveTo(-47, -44, -37, -37);
    ctx.stroke();
    ctx.restore();

    // 배
    ctx.save();
    var bl = ctx.createRadialGradient(-3, -52, 4, 0, -50, 38);
    bl.addColorStop(0, 'rgba(255,247,197,0.6)');
    bl.addColorStop(1, 'rgba(255,242,174,0.1)');
    ctx.beginPath();
    ctx.ellipse(1, -52, 31, 33, 0, 0, Math.PI * 2);
    ctx.fillStyle = bl;
    ctx.fill();
    ctx.restore();

    // 발 (몸 앞 모서리에서 살짝 삐져나옴)
    drawFeet(ctx, pal, t, run, air);

    // 팔
    var pose = armPose(expr, air, o.attack, t);
    if (expr === 'bad') {
      drawArm(ctx, pal, -50, -78, pose.far, pose.len, 13, pose.paw);
      drawYawnHand(ctx, pal);
    } else {
      drawArm(ctx, pal, -50, -78, pose.far, pose.len, 14, pose.paw);
      drawArm(ctx, pal, 50, -78, pose.near, pose.len + 1, 15, pose.paw + 0.5);
    }

    /* ── 머리 (머리 그룹 변환 안에서 그림) ── */
    ctx.save();
    headTransform(ctx);

    // 머리 실루엣
    headPath(ctx);
    var hg = ctx.createLinearGradient(0, HEAD.cy - HEAD.ry, 0, HEAD.cy + HEAD.ry);
    hg.addColorStop(0, '#FFE070');
    hg.addColorStop(0.55, pal.body);
    hg.addColorStop(1, '#FFCA20');
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.lineWidth = 6.6;
    ctx.strokeStyle = pal.outline;
    ctx.stroke();

    // 열받음 얼굴 홍조
    if (expr === 'angry') {
      ctx.save();
      headPath(ctx);
      ctx.clip();
      var fg2 = ctx.createRadialGradient(0, -140, 10, 0, -140, 80);
      fg2.addColorStop(0, 'rgba(255,80,55,0.3)');
      fg2.addColorStop(0.7, 'rgba(255,80,55,0.18)');
      fg2.addColorStop(1, 'rgba(255,80,55,0)');
      ctx.fillStyle = fg2;
      ctx.fillRect(-70, -210, 140, 120);
      ctx.restore();
    }

    drawHair(ctx, pal, t, expr);
    drawHumanEar(ctx, pal, -1);
    drawHumanEar(ctx, pal, 1);

    if (pal.headband) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-56, -180);
      ctx.quadraticCurveTo(0, -198, 56, -180);
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.strokeStyle = pal.headband;
      ctx.stroke();
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(-52, -184);
      ctx.quadraticCurveTo(0, -201, 52, -184);
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = '#EAF6FF';
      ctx.stroke();
      ctx.restore();
    }

    drawCheeks(ctx, pal, expr, t);
    drawEyes(ctx, pal, expr, t, o.blink || 0, !!o.rival);
    drawGlasses(ctx, pal, expr, !!o.rival, t);
    drawBrows(ctx, expr);
    drawNose(ctx, expr);
    drawMouth(ctx, pal, expr, t);
    drawSparkBursts(ctx, pal, t, expr);
    ctx.restore();   // 머리 그룹 끝

    ctx.restore();
  }

  /* ═══════════════════════════════════════════════════════════
     배경 / 코트
     ═══════════════════════════════════════════════════════════ */
  function drawSky(ctx) {
    var g = ctx.createLinearGradient(0, 0, 0, 520);
    g.addColorStop(0, '#7FCBF5');
    g.addColorStop(0.42, '#A9E1FB');
    g.addColorStop(0.72, '#D8F3FF');
    g.addColorStop(1, '#FFF1CE');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 560);
  }

  function drawSun(ctx, t) {
    ctx.save();
    var cx = 1082, cy = 96;
    var g = ctx.createRadialGradient(cx, cy, 6, cx, cy, 150);
    g.addColorStop(0, 'rgba(255,255,235,1)');
    g.addColorStop(0.18, 'rgba(255,246,190,0.95)');
    g.addColorStop(0.45, 'rgba(255,238,160,0.35)');
    g.addColorStop(1, 'rgba(255,238,160,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFBE0';
    ctx.fill();
    // 햇빛 줄기
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = '#FFF6C8';
    ctx.lineWidth = 10;
    for (var i = 0; i < 7; i++) {
      var a = -2.4 + i * 0.16 + Math.sin(t * 0.3 + i) * 0.02;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40);
      ctx.lineTo(cx + Math.cos(a) * 220, cy + Math.sin(a) * 220);
      ctx.stroke();
    }
    ctx.restore();
  }

  function cloudPath(ctx, x, y, sc, seed) {
    ctx.beginPath();
    ctx.arc(x, y, 30 * sc, 0, Math.PI * 2);
    ctx.arc(x + 34 * sc, y - 14 * sc, 34 * sc, 0, Math.PI * 2);
    ctx.arc(x + 74 * sc, y - 2 * sc, 26 * sc, 0, Math.PI * 2);
    ctx.arc(x + 96 * sc, y + 10 * sc, 20 * sc, 0, Math.PI * 2);
    ctx.arc(x + 22 * sc, y + 12 * sc, 24 * sc, 0, Math.PI * 2);
    ctx.arc(x + 60 * sc, y + 14 * sc, 24 * sc, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawClouds(ctx, t) {
    var clouds = [
      { x: 0, y: 118, sc: 1.05, sp: 7, a: 0.88 },
      { x: 340, y: 62, sc: 0.72, sp: 11, a: 0.72 },
      { x: 760, y: 150, sc: 0.92, sp: 9, a: 0.8 },
      { x: 1080, y: 66, sc: 0.6, sp: 13, a: 0.6 }
    ];
    ctx.save();
    clouds.forEach(function (c, i) {
      var total = W + 340;
      var x = ((c.x + t * c.sp) % total) - 120;
      ctx.globalAlpha = c.a * 0.95;
      // 그림자
      ctx.fillStyle = 'rgba(180,214,238,0.75)';
      cloudPath(ctx, x, c.y + 6 * c.sc, c.sc, i);
      ctx.fillStyle = '#FFFFFF';
      cloudPath(ctx, x, c.y, c.sc, i);
    });
    ctx.restore();
  }

  function drawSea(ctx, t) {
    // 바다
    var g = ctx.createLinearGradient(0, 372, 0, 486);
    g.addColorStop(0, '#3E9FCF');
    g.addColorStop(0.5, '#63BEDD');
    g.addColorStop(1, '#A6E4EF');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 412);
    ctx.quadraticCurveTo(W * 0.25, 396, W * 0.5, 408);
    ctx.quadraticCurveTo(W * 0.78, 422, W, 404);
    ctx.lineTo(W, 496);
    ctx.lineTo(0, 496);
    ctx.closePath();
    ctx.fill();

    // 물빛 반짝임
    ctx.save();
    for (var i = 0; i < 26; i++) {
      var x = ((i * 89 + t * (12 + i % 5 * 3)) % (W + 60)) - 30;
      var y = 414 + (i * 37) % 46;
      var a = 0.18 + 0.22 * Math.abs(Math.sin(t * 1.6 + i));
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 14, y);
      ctx.stroke();
    }
    ctx.restore();

    // 파도 거품
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    for (var k = 0; k < 3; k++) {
      var yo = 448 + k * 10;
      ctx.beginPath();
      for (var x2 = -40; x2 <= W + 40; x2 += 26) {
        var yy = yo + Math.sin(x2 * 0.012 + t * (1.1 + k * 0.2) + k) * 4;
        if (x2 === -40) ctx.moveTo(x2, yy); else ctx.lineTo(x2, yy);
      }
      ctx.globalAlpha = 0.45 - k * 0.12;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSand(ctx, t) {
    var g = ctx.createLinearGradient(0, 462, 0, H);
    g.addColorStop(0, '#FBE7B4');
    g.addColorStop(0.35, '#F7DCA0');
    g.addColorStop(1, '#E9C57E');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 474);
    ctx.quadraticCurveTo(W * 0.3, 464, W * 0.62, 476);
    ctx.quadraticCurveTo(W * 0.85, 484, W, 472);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    // 젖은 모래 라인
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#C99E5E';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 486);
    ctx.quadraticCurveTo(W * 0.34, 474, W * 0.66, 488);
    ctx.quadraticCurveTo(W * 0.86, 496, W, 484);
    ctx.stroke();
    ctx.restore();

    // 모래 알갱이
    ctx.save();
    var seed = 1;
    function nr() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < 240; i++) {
      var x = nr() * W;
      var y = 490 + nr() * 220;
      var a = 0.05 + nr() * 0.16;
      ctx.globalAlpha = a;
      ctx.fillStyle = nr() > 0.5 ? '#B98B4C' : '#FFF7DE';
      ctx.beginPath();
      ctx.arc(x, y, 1 + nr() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 코트 라인
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = '#FFFDF2';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    // 베이스라인
    ctx.beginPath();
    ctx.moveTo(70, 620);
    ctx.lineTo(70, 646);
    ctx.moveTo(W - 70, 620);
    ctx.lineTo(W - 70, 646);
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(70, 636);
    ctx.lineTo(W - 70, 636);
    ctx.stroke();
    ctx.restore();

    // 조개/자갈 포인트
    ctx.save();
    ctx.globalAlpha = 0.9;
    [[162, 660, 1], [352, 700, 0.8], [905, 674, 1.1], [1118, 706, 0.9]].forEach(function (sh) {
      ctx.save();
      ctx.translate(sh[0], sh[1]);
      ctx.scale(sh[2], sh[2]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(11, -8, 18, 2);
      ctx.quadraticCurveTo(8, 9, 0, 0);
      ctx.fillStyle = '#FFF1DC';
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,140,90,0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
  }

  function drawNet(ctx, t) {
    var top = NET_TOP, bottom = GROUND;
    var halfW = 170;
    // 그물 그림자
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#5A4020';
    ctx.beginPath();
    ctx.moveTo(NET_X - 40, bottom);
    ctx.lineTo(NET_X + 40, bottom);
    ctx.lineTo(NET_X + 210, bottom + 16);
    ctx.lineTo(NET_X - 210, bottom + 16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 그물망
    ctx.save();
    ctx.beginPath();
    ctx.rect(NET_X - halfW, top, halfW * 2, bottom - top);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.58)';
    ctx.lineWidth = 1.3;
    var step = 18;
    for (var x = NET_X - halfW; x <= NET_X + halfW; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      ctx.stroke();
    }
    for (var y = top; y <= bottom; y += step) {
      ctx.beginPath();
      ctx.moveTo(NET_X - halfW, y);
      ctx.lineTo(NET_X + halfW, y);
      ctx.stroke();
    }
    ctx.restore();

    // 상단 흰 밴드
    ctx.save();
    var g = ctx.createLinearGradient(0, top - 16, 0, top + 4);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(1, '#E4E9EE');
    ctx.fillStyle = g;
    rr(ctx, NET_X - halfW - 3, top - 14, halfW * 2 + 6, 18, 8);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(60,70,80,0.35)';
    ctx.stroke();
    // 밴드 하단 그림자
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#243040';
    ctx.fillRect(NET_X - halfW, top + 4, halfW * 2, 4);
    ctx.restore();

    // 중앙 기둥
    var pg = ctx.createLinearGradient(NET_X - 10, 0, NET_X + 12, 0);
    pg.addColorStop(0, '#8A949E');
    pg.addColorStop(0.35, '#DCE4EA');
    pg.addColorStop(1, '#6E7883');
    ctx.fillStyle = pg;
    rr(ctx, NET_X - 9, top - 20, 18, bottom - top + 26, 9);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(40,50,60,0.45)';
    ctx.stroke();
    // 기둥 상단 캡
    ctx.beginPath();
    ctx.arc(NET_X, top - 22, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#F3F7FA';
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,50,60,0.4)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  function drawShadow(ctx, x, y, w, h, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    var g = ctx.createRadialGradient(x, y, 2, x, y, w);
    g.addColorStop(0, 'rgba(80,55,25,0.55)');
    g.addColorStop(0.6, 'rgba(80,55,25,0.24)');
    g.addColorStop(1, 'rgba(80,55,25,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /* ═══════════════════════════════════════════════════════════
     공 · 이펙트
     ═══════════════════════════════════════════════════════════ */
  function drawBallShadow(ctx, b) {
    var hgt = Math.max(0, GROUND - (b.y + b.r));
    var k = Math.max(0.25, 1 - hgt / 520);
    drawShadow(ctx, b.x, GROUND + 4, b.r * 1.9 * k, b.r * 0.62 * k, 0.55 * k + 0.15);
  }

  function drawBall(ctx, b, t) {
    // 불꽃 잔상
    if (b.trail && b.trail.length > 1) {
      ctx.save();
      for (var i = 0; i < b.trail.length; i++) {
        var tr = b.trail[i];
        var k = 1 - (i / b.trail.length);
        var a = (tr.life / 0.22) * 0.5 * k * k;
        var rad = b.spiked ? b.r * (0.95 + k * 0.55) : b.r * (1.35 + k * 0.9);
        var g = ctx.createRadialGradient(tr.x, tr.y, 1, tr.x, tr.y, rad);
        if (b.spiked) {
          g.addColorStop(0, 'rgba(255,255,225,' + (a * 1.0) + ')');
          g.addColorStop(0.38, 'rgba(255,186,48,' + (a * 0.85) + ')');
          g.addColorStop(0.72, 'rgba(255,110,30,' + (a * 0.45) + ')');
          g.addColorStop(1, 'rgba(255,70,10,0)');
        } else {
          g.addColorStop(0, 'rgba(255,255,255,' + (a * 0.5) + ')');
          g.addColorStop(1, 'rgba(200,230,255,0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    // 스파이크 화염
    if (b.spiked) {
      ctx.save();
      var fl = 1 + Math.sin(t * 30) * 0.12;
      var fg = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, b.r * 1.7 * fl);
      fg.addColorStop(0, 'rgba(255,255,220,0.9)');
      fg.addColorStop(0.35, 'rgba(255,190,60,0.55)');
      fg.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 1.7 * fl, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.spin || 0);
    // 그림자
    var g = ctx.createRadialGradient(-4, -5, 2, 0, 0, b.r);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.7, '#FBF3D8');
    g.addColorStop(1, '#E6D3A6');
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    // 무늬
    ctx.strokeStyle = 'rgba(120,140,190,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-b.r * 0.55, 0, b.r * 0.95, -0.9, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(b.r * 0.55, 0, b.r * 0.95, Math.PI - 0.9, Math.PI + 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-b.r * 0.2, -b.r * 0.95);
    ctx.quadraticCurveTo(0, 0, -b.r * 0.2, b.r * 0.95);
    ctx.stroke();
    // 테두리
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(70,80,110,0.45)';
    ctx.stroke();
    // 하이라이트
    ctx.beginPath();
    ctx.arc(-b.r * 0.35, -b.r * 0.38, b.r * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(ctx, list, t) {
    list.forEach(function (q) {
      if (q.delay > 0) return;
      var a = Math.max(0, Math.min(1, q.life / q.max));
      ctx.save();
      if (q.type === 'dust') {
        ctx.globalAlpha = a * 0.75;
        ctx.fillStyle = q.color;
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.r * (1.2 - a * 0.2), 0, Math.PI * 2);
        ctx.fill();
      } else if (q.type === 'flame') {
        ctx.globalAlpha = a * 0.55;
        var fr = q.r * 1.55;
        var fg = ctx.createRadialGradient(q.x, q.y, 1, q.x, q.y, fr);
        fg.addColorStop(0, 'rgba(255,240,170,0.9)');
        fg.addColorStop(0.45, 'rgba(255,170,40,0.55)');
        fg.addColorStop(1, 'rgba(255,80,20,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(q.x, q.y, fr, 0, Math.PI * 2);
        ctx.fill();
      } else if (q.type === 'spark') {
        ctx.globalAlpha = a;
        ctx.fillStyle = q.color;
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (q.type === 'ring') {
        ctx.globalAlpha = a * 0.8;
        ctx.strokeStyle = q.color;
        ctx.lineWidth = q.w * a + 1;
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (q.type === 'heart') {
        ctx.globalAlpha = a;
        ctx.translate(q.x, q.y);
        ctx.rotate(q.rot || 0);
        var s = q.r / 10;
        ctx.scale(s, s);
        ctx.beginPath();
        ctx.moveTo(0, 4);
        ctx.bezierCurveTo(-11, -4, -6, -12, 0, -6);
        ctx.bezierCurveTo(6, -12, 11, -4, 0, 4);
        ctx.fillStyle = q.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(230,80,130,0.5)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (q.type === 'note') {
        ctx.globalAlpha = a;
        ctx.translate(q.x, q.y);
        ctx.rotate(q.rot || 0);
        var s2 = q.r / 10;
        ctx.scale(s2, s2);
        ctx.fillStyle = q.color;
        ctx.beginPath();
        ctx.ellipse(0, 4, 4.6, 3.4, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(2.6, -8, 2.2, 12);
        ctx.beginPath();
        ctx.moveTo(4.8, -8);
        ctx.quadraticCurveTo(10, -6, 9, -1);
        ctx.lineWidth = 2;
        ctx.strokeStyle = q.color;
        ctx.stroke();
      } else if (q.type === 'zzz') {
        ctx.globalAlpha = a;
        ctx.translate(q.x, q.y);
        ctx.rotate(q.rot || 0);
        ctx.fillStyle = q.color;
        ctx.font = 'bold ' + q.r + 'px "Noto Sans CJK KR", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(40,60,90,0.45)';
        ctx.shadowBlur = 4;
        ctx.fillText('Z', 0, 0);
      }
      ctx.restore();
    });
  }

  /* ═══════════════════════════════════════════════════════════
     HUD / 배너
     ═══════════════════════════════════════════════════════════ */
  function drawScoreboard(ctx, st, t, label) {
    var cx = W / 2, y = 24;
    ctx.save();
    // 패널
    ctx.shadowColor = 'rgba(30,50,70,0.25)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 5;
    var g = ctx.createLinearGradient(cx - 260, y, cx + 260, y + 76);
    g.addColorStop(0, 'rgba(255,255,255,0.94)');
    g.addColorStop(1, 'rgba(238,250,255,0.9)');
    ctx.fillStyle = g;
    rr(ctx, cx - 268, y, 536, 76, 22);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(120,170,200,0.45)';
    ctx.stroke();

    // 이름
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 17px "Noto Sans CJK KR", sans-serif';
    ctx.fillStyle = '#3A6B8A';
    ctx.fillText('강희츄', cx - 168, y + 24);
    ctx.fillStyle = '#2C6E8F';
    ctx.fillText(st.players[1].ai ? 'AI 라이벌' : '2P 라이벌', cx + 168, y + 24);

    // 세트 점수
    ctx.font = '600 12px "Noto Sans CJK KR", sans-serif';
    ctx.fillStyle = 'rgba(70,110,140,0.78)';
    var sub = 'SET ' + st.setNumber + ' · ' + st.targetScore + '점';
    if (label) sub += ' · ' + label;
    if (st.setsToWin > 1) sub += ' · 3판 2선승';
    ctx.fillText(sub, cx, y + 61);

    // 점수
    ctx.font = '900 44px "Noto Sans CJK KR", system-ui, sans-serif';
    ctx.fillStyle = '#1F3B52';
    ctx.fillText(String(st.score[0]), cx - 168, y + 48);
    ctx.fillText(String(st.score[1]), cx + 168, y + 48);

    // 세트 획득 핍
    function pips(x, n, col) {
      for (var i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x + i * 13 - (n - 1) * 6.5, y + 14, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = i < n ? col : 'rgba(140,170,190,0.25)';
        ctx.fill();
      }
    }
    pips(cx - 96, st.sets[0], '#F0B400');
    pips(cx + 96, st.sets[1], '#2E9BD6');

    // 서브 표시
    var srv = st.server === 0 ? cx - 236 : cx + 236;
    ctx.beginPath();
    ctx.arc(srv, y + 38, 7, 0, Math.PI * 2);
    ctx.fillStyle = st.server === 0 ? '#FFC61A' : '#4FB8FF';
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,90,110,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = '700 9px "Noto Sans CJK KR", sans-serif';
    ctx.fillStyle = '#5C7F94';
    ctx.fillText('SERVE', srv, y + 56);

    ctx.restore();
  }

  function drawBanner(ctx, banner, t) {
    if (!banner) return;
    var p = banner.t / banner.life;
    var pop = p < 0.24 ? easeOut(p / 0.24) : 1;
    var fade = p > 0.8 ? 1 - (p - 0.8) / 0.2 : 1;
    var sc = 0.72 + pop * 0.28 + Math.sin(p * Math.PI) * 0.05;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(W / 2, 232);
    ctx.scale(sc, sc);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 68px "Noto Sans CJK KR", system-ui, sans-serif';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(20,45,65,0.45)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    var g = ctx.createLinearGradient(0, -46, 0, 40);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.32, banner.color || '#FFE45C');
    g.addColorStop(1, banner.color2 || '#F08C00');
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(30,48,66,0.55)';
    ctx.strokeText(banner.text, 0, 0);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = g;
    ctx.fillText(banner.text, 0, 0);
    if (banner.sub) {
      ctx.font = '800 21px "Noto Sans CJK KR", sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(28,46,64,0.55)';
      ctx.strokeText(banner.sub, 0, 54);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(banner.sub, 0, 54);
    }
    ctx.restore();
  }


  function drawFlash(ctx, st) {
    if (st.flash > 0.01) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.5, st.flash * 0.55);
      ctx.fillStyle = '#FFF9D0';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  function drawVignette(ctx) {
    var g = ctx.createRadialGradient(W / 2, H / 2, 320, W / 2, H / 2, 780);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(20,45,70,0.28)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  /* ═══════════════════════════════════════════════════════════
     씬 그리기
     ═══════════════════════════════════════════════════════════ */
  function drawScene(ctx, st, t, opt) {
    opt = opt || {};
    ctx.save();
    var shake = st.shake || 0;
    if (shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }

    if (opt.bg) {
      ctx.drawImage(opt.bg, 0, 0, W, H);
    } else {
      drawSky(ctx);
      drawSun(ctx, t);
      drawSea(ctx, t);
      drawSand(ctx, t);
    }
    drawClouds(ctx, t);

    // 선수 그림자
    st.players.forEach(function (p) {
      var hgt = Math.max(0, GROUND - p.y);
      var k = Math.max(0.35, 1 - hgt / 420);
      drawShadow(ctx, p.x, GROUND + 6, 52 * k, 15 * k, 0.4 * k + 0.1);
    });
    drawBallShadow(ctx, st.ball);

    // 뒤쪽 선수(오른쪽) 먼저
    var order = st.players.slice().sort(function (a, b) { return 0; });
    var drawP = function (p) {
      var blink = p.blink > 0 ? 1 : 0;
      drawChu(ctx, {
        x: p.x, y: p.y, scale: 0.72, facing: p.facing, theme: p.side === 0 ? 'p1' : 'p2',
        expr: p.expr, t: t, run: p.runPhase, lean: p.lean,
        squash: p.squash, air: !p.onGround, attack: p.attackTimer > 0,
        blink: blink, rival: p.side === 1
      });
    };
    drawNet(ctx, t);
    drawP(st.players[1]);
    drawP(st.players[0]);
    drawBall(ctx, st.ball, t);
    drawParticles(ctx, st.particles, t);
    drawBanner(ctx, st.banner, t);
    drawFlash(ctx, st);
    drawVignette(ctx);
    ctx.restore();
  }

  return {
    W: W, H: H, GROUND: GROUND, NET_X: NET_X, NET_TOP: NET_TOP,
    PAL: PAL,
    drawChu: drawChu,
    drawScene: drawScene,
    drawScoreboard: drawScoreboard,
    drawBanner: drawBanner,
    drawBall: drawBall,
    drawParticles: drawParticles,
    drawSky: drawSky, drawSun: drawSun, drawClouds: drawClouds,
    drawSea: drawSea, drawSand: drawSand, drawNet: drawNet
  };
});
