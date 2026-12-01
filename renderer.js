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
      outline: '#33270F', hair: '#4A3322', hairHi: '#6E4B2E', hairDark: '#35220F',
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
     ═══════════════════════════════════════════════════════════ */
  var HEAD = { cy: -148, rx: 54, ry: 50 };
  var EYE = { y: -152, dx: 20, r: 16 };

  function bodyPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(-19, -14);
    ctx.bezierCurveTo(-42, -16, -50, -46, -49, -68);
    ctx.bezierCurveTo(-48, -92, -45, -104, -47, -118);
    ctx.bezierCurveTo(-57, -140, -59, -172, -40, -190);
    ctx.bezierCurveTo(-24, -204, 24, -204, 40, -190);
    ctx.bezierCurveTo(59, -172, 57, -140, 47, -118);
    ctx.bezierCurveTo(45, -104, 48, -92, 49, -68);
    ctx.bezierCurveTo(50, -46, 42, -16, 19, -14);
    ctx.bezierCurveTo(10, -11, -10, -11, -19, -14);
    ctx.closePath();
  }

  // 머리(실루엣 안쪽) 영역 — 얼굴 홍조/음영용
  function faceEllipse(ctx) {
    ctx.beginPath();
    ctx.ellipse(0, HEAD.cy, HEAD.rx - 6, HEAD.ry - 4, 0, 0, Math.PI * 2);
  }

  function drawEar(ctx, pal, side, flap) {
    ctx.save();
    ctx.translate(side * 27, -188);
    ctx.scale(side, 1);
    ctx.rotate(0.28 + flap);
    ctx.beginPath();
    ctx.moveTo(-15, 10);
    ctx.quadraticCurveTo(-23, -42, -10, -92);
    ctx.quadraticCurveTo(0, -103, 10, -92);
    ctx.quadraticCurveTo(23, -42, 15, 10);
    ctx.closePath();
    var g = ctx.createLinearGradient(-14, 0, 16, -70);
    g.addColorStop(0, pal.body2);
    g.addColorStop(0.45, pal.body);
    g.addColorStop(1, pal.body2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = pal.outline;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // 검은 끝부분
    ctx.save();
    ctx.clip();
    ctx.fillStyle = pal.earTip;
    ctx.beginPath();
    ctx.moveTo(-30, -95);
    ctx.quadraticCurveTo(0, -82, 30, -95);
    ctx.lineTo(30, -130);
    ctx.lineTo(-30, -130);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // 안쪽 결
    ctx.beginPath();
    ctx.moveTo(-6, -12);
    ctx.quadraticCurveTo(-9, -50, -2, -72);
    ctx.strokeStyle = 'rgba(120,80,0,0.18)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  function drawTail(ctx, pal, t, swing, expr) {
    ctx.save();
    ctx.translate(-46, -40);
    ctx.rotate(swing - 0.12);
    ctx.scale(0.86, 0.86);
    ctx.beginPath();
    ctx.moveTo(4, 8);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-10, -14);
    ctx.lineTo(-38, -22);
    ctx.lineTo(-24, -38);
    ctx.lineTo(-56, -46);
    ctx.lineTo(-40, -60);
    ctx.lineTo(-70, -70);
    ctx.lineTo(-50, -82);
    ctx.lineTo(-66, -102);
    ctx.lineTo(-30, -88);
    ctx.lineTo(-44, -74);
    ctx.lineTo(-18, -64);
    ctx.lineTo(-30, -50);
    ctx.lineTo(-4, -40);
    ctx.lineTo(-14, -26);
    ctx.lineTo(10, -16);
    ctx.closePath();
    var g = ctx.createLinearGradient(-70, -100, 0, 10);
    g.addColorStop(0, pal.body2);
    g.addColorStop(0.5, pal.body);
    g.addColorStop(1, pal.body2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = pal.outline;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // 갈색 베이스
    ctx.beginPath();
    ctx.moveTo(4, 8);
    ctx.lineTo(-18, 0);
    ctx.lineTo(-4, -10);
    ctx.lineTo(10, -8);
    ctx.closePath();
    ctx.fillStyle = pal.hairDark;
    ctx.globalAlpha = 0.72;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }


  function drawFeet(ctx, pal, t, run, air) {
    var bob = air ? 0 : Math.sin(run * 2) * 3;
    // 왼발(뒤)
    ctx.save();
    ctx.translate(-20, -9 + (air ? -6 : bob));
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 11, -0.06, 0, Math.PI * 2);
    ctx.fillStyle = pal.body2;
    ctx.fill();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = pal.outline;
    ctx.stroke();
    ctx.restore();
    // 오른발(앞)
    ctx.save();
    ctx.translate(20, -9 + (air ? -10 : -bob));
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 11, 0.06, 0, Math.PI * 2);
    ctx.fillStyle = pal.body;
    ctx.fill();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = pal.outline;
    ctx.stroke();
    // 발가락 홈
    ctx.beginPath();
    ctx.moveTo(-4, 6); ctx.lineTo(-3, 1);
    ctx.moveTo(4, 6); ctx.lineTo(3, 1);
    ctx.strokeStyle = 'rgba(120,80,0,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // 팔 각도: 0 = 아래로 늘어뜨림, 양수 = 앞(+x)쪽, 2.6 ≈ 위로 만세
  function armPose(expr, air, attack, t) {
    if (expr === 'happy') return { near: 2.15, far: -2.10, len: 40 };
    if (expr === 'bad') return { near: 1.30, far: -0.55, len: 34 };
    if (expr === 'angry') return { near: 1.05, far: -0.95, len: 36 };
    if (air) return { near: 1.15, far: -1.0, len: 36 };
    var sw = Math.sin(t * 2.4) * 0.05;
    return { near: 0.40 + sw, far: -0.38 - sw, len: 33 };
  }

  function drawArm(ctx, pal, x, y, ang, len, wdt, pawR) {
    var ex = Math.sin(ang) * len;
    var ey = Math.cos(ang) * len;
    var mx = Math.sin(ang) * len * 0.55 + Math.cos(ang) * 5;
    var my = Math.cos(ang) * len * 0.55 - Math.sin(ang) * 3;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + mx, y + my, x + ex, y + ey);
    ctx.lineWidth = wdt;
    ctx.lineCap = 'round';
    ctx.strokeStyle = pal.outline;
    ctx.stroke();
    ctx.lineWidth = Math.max(2, wdt - 6);
    ctx.strokeStyle = pal.body;
    ctx.stroke();
    // 손(발바닥)
    ctx.beginPath();
    ctx.arc(x + ex, y + ey, pawR, 0, Math.PI * 2);
    ctx.fillStyle = pal.body;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = pal.outline;
    ctx.stroke();
    ctx.restore();
  }

  function drawHair(ctx, pal, t, expr) {
    // 바가지 머리 (덮은 앞머리)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-54, -150);
    ctx.bezierCurveTo(-64, -184, -42, -212, 0, -212);
    ctx.bezierCurveTo(42, -212, 64, -184, 54, -150);
    // 앞머리 끝 — 가운데가 살짝 내려오는 M자
    ctx.lineTo(47, -158);
    ctx.quadraticCurveTo(40, -168, 30, -162);
    ctx.quadraticCurveTo(20, -172, 8, -164);
    ctx.quadraticCurveTo(0, -158, -8, -164);
    ctx.quadraticCurveTo(-20, -172, -30, -162);
    ctx.quadraticCurveTo(-40, -168, -47, -158);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, -216, 0, -155);
    g.addColorStop(0, pal.hairHi);
    g.addColorStop(0.45, pal.hair);
    g.addColorStop(1, pal.hairDark);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = pal.outline;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 관자놀이 사이드 머리 (구레나룻)
    [-1, 1].forEach(function (s) {
      ctx.beginPath();
      ctx.moveTo(s * 49, -180);
      ctx.quadraticCurveTo(s * 55, -164, s * 48, -146);
      ctx.quadraticCurveTo(s * 42, -154, s * 43, -172);
      ctx.closePath();
      ctx.fillStyle = pal.hair;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = pal.outline;
      ctx.stroke();
    });

    // 앞머리 끝 결
    ctx.beginPath();
    ctx.moveTo(-46, -162);
    ctx.quadraticCurveTo(-22, -170, 0, -164);
    ctx.quadraticCurveTo(22, -170, 46, -162);
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 가르마
    ctx.beginPath();
    ctx.moveTo(2, -208);
    ctx.quadraticCurveTo(0, -192, 3, -178);
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 머리카락 결
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2.4;
    for (var i = -2; i <= 2; i++) {
      if (i === 0) continue;
      ctx.beginPath();
      ctx.moveTo(i * 17, -202);
      ctx.quadraticCurveTo(i * 17 + 3, -188, i * 17 + 1, -176);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 윤기
    ctx.beginPath();
    ctx.moveTo(-30, -196);
    ctx.quadraticCurveTo(-8, -207, 16, -200);
    ctx.strokeStyle = 'rgba(255,235,200,0.3)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }


  function drawCheeks(ctx, pal, expr, t) {
    var pulse = 1 + Math.sin(t * 5) * 0.06;
    var r = expr === 'angry' ? 10 * pulse : 8.5;
    [-1, 1].forEach(function (s) {
      var cx = s * 39, cy = -124;
      var g = ctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, r);
      g.addColorStop(0, pal.cheekHi);
      g.addColorStop(0.55, pal.cheek);
      g.addColorStop(1, pal.cheek);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.globalAlpha = expr === 'angry' ? 1 : 0.9;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(120,30,30,0.4)';
      ctx.stroke();
      ctx.globalAlpha = 1;
      // 반짝
      ctx.beginPath();
      ctx.arc(cx - 3, cy - 3, r * 0.26, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fill();
    });
  }

  function drawGlasses(ctx, pal, expr, t, rival) {
    var glint = expr === 'angry' ? 1 : 0;
    [-1, 1].forEach(function (s) {
      var cx = s * EYE.dx, cy = EYE.y;
      ctx.beginPath();
      ctx.arc(cx, cy, EYE.r, 0, Math.PI * 2);
      ctx.fillStyle = rival ? 'rgba(70,110,180,0.30)' : (glint ? 'rgba(255,255,255,0.38)' : pal.lens);
      ctx.fill();
      // 렌즈 반사
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, EYE.r - 1, 0, Math.PI * 2);
      ctx.clip();
      var lg = ctx.createLinearGradient(cx - 14, cy - 14, cx + 12, cy + 12);
      lg.addColorStop(0, 'rgba(255,255,255,0.55)');
      lg.addColorStop(0.45, 'rgba(255,255,255,0.08)');
      lg.addColorStop(1, 'rgba(160,210,255,0.18)');
      ctx.fillStyle = lg;
      ctx.fillRect(cx - 18, cy - 18, 36, 36);
      if (glint) {
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 11, cy + 9);
        ctx.lineTo(cx + 3, cy - 9);
        ctx.moveTo(cx - 2, cy + 11);
        ctx.lineTo(cx + 11, cy - 5);
        ctx.stroke();
      }
      ctx.restore();
      // 테
      ctx.beginPath();
      ctx.arc(cx, cy, EYE.r, 0, Math.PI * 2);
      ctx.lineWidth = rival ? 6 : 4;
      ctx.strokeStyle = pal.glass;
      ctx.stroke();
    });
    // 브릿지
    ctx.beginPath();
    ctx.moveTo(-EYE.dx + EYE.r, EYE.y - 1);
    ctx.quadraticCurveTo(0, EYE.y - 6, EYE.dx - EYE.r, EYE.y - 1);
    ctx.lineWidth = rival ? 6 : 4;
    ctx.strokeStyle = pal.glass;
    ctx.stroke();
    // 다리
    [-1, 1].forEach(function (s) {
      ctx.beginPath();
      ctx.moveTo(s * (EYE.dx + EYE.r), EYE.y - 1);
      ctx.quadraticCurveTo(s * 40, EYE.y - 2, s * 47, EYE.y + 3);
      ctx.lineWidth = 4;
      ctx.strokeStyle = pal.glass;
      ctx.stroke();
    });
    if (rival) {
      // 선글라스 상단 바
      ctx.beginPath();
      ctx.moveTo(-EYE.dx - EYE.r - 1, EYE.y - 6);
      ctx.lineTo(EYE.dx + EYE.r + 1, EYE.y - 6);
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#141419';
      ctx.stroke();
    }
  }

  function drawEyes(ctx, pal, expr, t, blink) {
    var closedHappy = expr === 'happy';
    var sleepy = expr === 'bad';
    [-1, 1].forEach(function (s) {
      var cx = s * EYE.dx, cy = EYE.y;
      if (closedHappy) {
        ctx.beginPath();
        ctx.moveTo(cx - s * 7, cy - 5);
        ctx.lineTo(cx + s * 5, cy);
        ctx.lineTo(cx - s * 7, cy + 5);
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#241A10';
        ctx.stroke();
        return;
      }
      if (sleepy) {
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy - 1);
        ctx.quadraticCurveTo(cx, cy + 5, cx + 7, cy - 1);
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#241A10';
        ctx.stroke();
        return;
      }
      if (blink > 0) {
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy);
        ctx.quadraticCurveTo(cx, cy + 4, cx + 7, cy);
        ctx.lineWidth = 3.6;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#241A10';
        ctx.stroke();
        return;
      }
      if (expr === 'angry') {
        // 부릅뜨는 눈매: 안쪽이 처진 슬릿 + 눈동자 포인트
        ctx.beginPath();
        ctx.moveTo(cx - s * 7, cy + 3);
        ctx.lineTo(cx + s * 7, cy - 2);
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#221A12';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx - s * 1, cy + 1, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fill();
        return;
      }
      // 눈동자
      ctx.beginPath();
      ctx.ellipse(cx, cy + 0.5, 5.2, 6.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#221A12';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx - 1.6, cy - 2.2, 1.7, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fill();
      if (expr === 'idle') {
        // 반쯤 감긴 시크한 눈: 눈꺼풀
        ctx.beginPath();
        ctx.moveTo(cx - 8, cy - 4.5);
        ctx.quadraticCurveTo(cx, cy - 7.5, cx + 8, cy - 4.5);
        ctx.lineTo(cx + 8, cy - 9);
        ctx.lineTo(cx - 8, cy - 9);
        ctx.closePath();
        ctx.fillStyle = pal.body;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx - 8, cy - 4.5);
        ctx.quadraticCurveTo(cx, cy - 7.5, cx + 8, cy - 4.5);
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = '#241A10';
        ctx.stroke();
      }
    });
  }

  function drawBrows(ctx, expr) {
    if (expr === 'happy') return;
    // 안경 렌즈 안쪽 상단에 그리는 눈썹(렌즈 너머로 비침)
    var angry = expr === 'angry';
    [-1, 1].forEach(function (s) {
      ctx.save();
      ctx.translate(s * EYE.dx, EYE.y + (angry ? -9 : -8));
      ctx.rotate(s * (angry ? 0.5 : 0.18));
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.quadraticCurveTo(0, -3, 9, 0);
      ctx.lineWidth = angry ? 5 : 3.4;
      ctx.lineCap = 'round';
      ctx.strokeStyle = angry ? '#2B1F14' : 'rgba(43,31,20,0.65)';
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawMouth(ctx, expr, t, rival) {
    var y = -116;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (expr === 'happy') {
      ctx.beginPath();
      ctx.moveTo(-13, y - 2);
      ctx.quadraticCurveTo(0, y + 18, 13, y - 2);
      ctx.quadraticCurveTo(0, y + 4, -13, y - 2);
      ctx.fillStyle = '#7A2430';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#2B1A12';
      ctx.stroke();
      // 혀
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-9, y + 4);
      ctx.quadraticCurveTo(0, y + 16, 9, y + 4);
      ctx.closePath();
      ctx.fillStyle = '#FF7E93';
      ctx.fill();
      ctx.restore();
    } else if (expr === 'bad') {
      // 하품 크게
      ctx.beginPath();
      ctx.ellipse(0, y + 4, 12, 15, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#6E2029';
      ctx.fill();
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = '#2B1A12';
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, y + 11, 7, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#FF8B9C';
      ctx.fill();
    } else if (expr === 'angry') {
      ctx.beginPath();
      ctx.moveTo(-10, y + 2);
      ctx.quadraticCurveTo(0, y - 2, 10, y + 2);
      ctx.quadraticCurveTo(2, y + 9, -10, y + 2);
      ctx.fillStyle = '#6E2029';
      ctx.fill();
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = '#2B1A12';
      ctx.stroke();
      // 이빨
      ctx.beginPath();
      ctx.moveTo(-6, y + 2);
      ctx.lineTo(-3, y + 5);
      ctx.moveTo(1, y + 3);
      ctx.lineTo(4, y + 6);
      ctx.strokeStyle = '#FFF6E0';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else {
      // 시크: 살짝 삐친 입
      ctx.beginPath();
      ctx.moveTo(-8, y + 2);
      ctx.quadraticCurveTo(-2, y + 5, 3, y + 1);
      ctx.quadraticCurveTo(7, y - 1, 10, y + 2);
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = '#2B1A12';
      ctx.stroke();
    }
  }

  function drawNose(ctx) {
    ctx.beginPath();
    ctx.ellipse(0, -133, 2.8, 2.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3A2A18';
    ctx.fill();
  }

  function drawSparkBursts(ctx, pal, t, expr, rival) {
    if (expr !== 'angry') return;
    var flick = 0.6 + Math.abs(Math.sin(t * 22)) * 0.4;
    [-1, 1].forEach(function (s) {
      ctx.save();
      ctx.translate(s * 44, -128);
      ctx.scale(s, 1);
      ctx.globalAlpha = flick;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      // 번개 줄기
      ctx.beginPath();
      ctx.moveTo(-2, 6);
      ctx.lineTo(12, -2);
      ctx.lineTo(6, 4);
      ctx.lineTo(22, 2);
      ctx.lineTo(13, 9);
      ctx.lineTo(26, 17);
      ctx.lineTo(9, 12);
      ctx.lineTo(14, 6);
      ctx.lineTo(0, 9);
      ctx.closePath();
      ctx.fillStyle = pal.spark[0];
      ctx.strokeStyle = pal.spark[1];
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(2, -8);
      ctx.lineTo(10, -14);
      ctx.lineTo(6, -6);
      ctx.lineTo(16, -2);
      ctx.strokeStyle = pal.spark[2];
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
    });
    // 머리 위 번개 오라
    ctx.save();
    ctx.globalAlpha = 0.55 * flick;
    ctx.strokeStyle = pal.aura;
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    for (var i = 0; i < 3; i++) {
      var a = -Math.PI / 2 + (i - 1) * 0.75 + Math.sin(t * 3 + i) * 0.12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 72, -176 + Math.sin(a) * 52);
      ctx.lineTo(Math.cos(a) * 90 + 6, -176 + Math.sin(a) * 68);
      ctx.lineTo(Math.cos(a) * 104 - 4, -176 + Math.sin(a) * 84);
      ctx.stroke();
    }
    ctx.restore();
  }


  function drawAura(ctx, pal, expr, t) {
    if (expr !== 'angry') return;
    ctx.save();
    var g = ctx.createRadialGradient(0, -120, 20, 0, -120, 150);
    g.addColorStop(0, 'rgba(255,110,50,0.22)');
    g.addColorStop(0.55, 'rgba(255,120,60,0.08)');
    g.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -120, 140, 165, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFireBehind(ctx, t, expr) {
    if (expr !== 'angry') return;
    ctx.save();
    for (var i = 0; i < 9; i++) {
      var ph = (t * 1.6 + i * 0.31) % 1;
      var x = (i - 4) * 30 + Math.sin(t * 3 + i) * 11;
      var base = -34 - (i % 3) * 14;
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
   * o = {x, y, scale, facing, theme, expr, t, run, lean, squash, air, attack, blink, rival}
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

    // 스쿼시 & 스트레치
    var sq = o.squash || 1;
    var breathe = air ? 0 : Math.sin(t * 2.2) * 0.012;
    ctx.translate(0, air ? 0 : Math.sin(t * 2.2) * 0.6);
    ctx.scale(1 / sq * (1 - breathe * 0.4), sq * (1 + breathe));

    // 기울기
    if (o.lean) ctx.rotate(o.lean * 0.10);

    var earFlap = Math.sin(t * 3.2) * 0.035 + (expr === 'happy' ? -0.10 : 0);
    if (expr === 'bad') earFlap = 0.16;

    drawAura(ctx, pal, expr, t);
    drawFireBehind(ctx, t, expr);
    drawTail(ctx, pal, t, Math.sin(t * 2.6) * 0.07 + (air ? -0.1 : 0), expr);
    drawEar(ctx, pal, -1, earFlap);
    drawEar(ctx, pal, 1, -earFlap * 0.8 + (air ? 0.05 : 0));

    drawFeet(ctx, pal, t, run, air);

    // 몸통 + 머리 실루엣
    bodyPath(ctx);
    var bg = ctx.createLinearGradient(-40, -175, 40, -10);
    bg.addColorStop(0, pal.body);
    bg.addColorStop(0.55, pal.body);
    bg.addColorStop(1, pal.body2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = pal.outline;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 배
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, -62, 27, 36, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.belly;
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();

    // 검은 등무늬(피카츄 등 줄무늬)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-47, -82);
    ctx.quadraticCurveTo(-53, -78, -47, -70);
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(90,60,0,0.3)';
    ctx.stroke();
    ctx.restore();

    // 화난 얼굴 홍조
    if (expr === 'angry') {
      ctx.save();
      faceEllipse(ctx);
      ctx.clip();
      var fg2 = ctx.createRadialGradient(0, -140, 10, 0, -140, 80);
      fg2.addColorStop(0, 'rgba(255,90,60,0.22)');
      fg2.addColorStop(0.7, 'rgba(255,90,60,0.14)');
      fg2.addColorStop(1, 'rgba(255,90,60,0)');
      ctx.fillStyle = fg2;
      ctx.fillRect(-70, -210, 140, 130);
      ctx.restore();
    }

    // 팔
    var pose = armPose(expr, air, o.attack, t);
    drawArm(ctx, pal, -34, -112, pose.far, pose.len, 18, 8);
    drawArm(ctx, pal, 34, -112, pose.near, pose.len + 2, 19, 8.5);

    drawHair(ctx, pal, t, expr);

    // 헤어밴드 (라이벌)
    if (pal.headband) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-51, -170);
      ctx.quadraticCurveTo(0, -186, 51, -170);
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.strokeStyle = pal.headband;
      ctx.stroke();
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.moveTo(-47, -174);
      ctx.quadraticCurveTo(0, -189, 47, -174);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      ctx.restore();
    }

    drawCheeks(ctx, pal, expr, t);
    drawEyes(ctx, pal, expr, t, o.blink || 0);
    drawGlasses(ctx, pal, expr, t, !!o.rival);
    drawBrows(ctx, expr);
    drawNose(ctx);
    drawMouth(ctx, expr, t, !!o.rival);
    drawSparkBursts(ctx, pal, t, expr, !!o.rival);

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
        x: p.x, y: p.y, scale: 0.66, facing: p.facing, theme: p.side === 0 ? 'p1' : 'p2',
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
