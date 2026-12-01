#!/usr/bin/env python3
"""
KANGHEE-CHU VOLLEYBALL — 실제 브라우저 검증 (Playwright Chromium)

  python3 tests/browser_test.py            # 검증 + 스크린샷
  PLAYWRIGHT_BROWSERS_PATH=... LD_LIBRARY_PATH=... 필요할 수 있음

검증 항목
  · 콘솔 에러 0건 / 페이지 에러 0건
  · 타이틀: 표정 4종 캔버스가 실제로 그려졌는가
  · 시작 → 이동/점프/공격/스파이크/득점/세트/경기 종료
  · 2P 로컬 대전 키 분리
  · 모바일 터치 조작
  · 일시정지/재개/음소거/재시작
"""
import asyncio
import json
import os
import sys

from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + os.path.join(ROOT, "index.html")
SHOT_DIR = os.environ.get("SHOT_DIR", "/workspace/browser")
os.makedirs(SHOT_DIR, exist_ok=True)

results = []
errors = []


def ok(name, cond, detail=""):
    results.append((bool(cond), name, detail))
    print(("  ✅ " if cond else "  ❌ ") + name + (("  — " + str(detail)) if detail and not cond else ""))


def section(text):
    print("\n▶ " + text)


def attach(page, label):
    page.on("console", lambda m: errors.append(f"{label} console.{m.type}: {m.text}")
            if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errors.append(f"{label} pageerror: {e}"))


async def state(page):
    return await page.evaluate("window.__kanghee.describe()")


async def shot(page, name, full=False):
    path = os.path.join(SHOT_DIR, name)
    await page.screenshot(path=path, full_page=full)
    return path


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        page = await ctx.new_page()
        attach(page, "desktop")

        # ────────────────────────── 로드
        section("타이틀 화면")
        await page.goto(URL)
        await page.wait_for_timeout(1200)
        ok("페이지 로드", await page.title() != "")
        ok("타이틀 노출", await page.locator("#screen-title").is_visible())
        faces = await page.locator("canvas.face").count()
        ok("표정 미리보기 4종", faces == 4, f"{faces}개")

        painted = await page.evaluate("""() => {
          const cs = [...document.querySelectorAll('canvas.face')];
          return cs.map(c => {
            const x = c.getContext('2d');
            const d = x.getImageData(0, 0, c.width, c.height).data;
            let nonBg = 0;
            for (let i = 0; i < d.length; i += 4 * 37) {
              if (d[i+3] > 0 && (d[i] < 200 || d[i+1] < 200 || d[i+2] < 200)) nonBg++;
            }
            return nonBg;
          });
        }""")
        ok("표정 캔버스가 실제로 그려짐", all(v > 40 for v in painted), painted)

        canvas_px = await page.evaluate("""() => {
          const c = document.getElementById('game');
          const x = c.getContext('2d');
          const d = x.getImageData(0, 0, Math.min(c.width, 300), Math.min(c.height, 300)).data;
          let nonEmpty = 0;
          for (let i = 0; i < d.length; i += 4 * 101) if (d[i+3] > 0) nonEmpty++;
          return nonEmpty;
        }""")
        ok("게임 캔버스 렌더링", canvas_px > 50, canvas_px)

        await page.screenshot(path=os.path.join(SHOT_DIR, "kanghee_chu_title.png"))
        ok("타이틀 스크린샷", True)
        ok("콘솔 에러 없음(로드)", len(errors) == 0, errors)

        # ────────────────────────── 옵션
        section("모드 선택")
        await page.click("[data-diff='hell']")
        hell_on = await page.locator("[data-diff='hell']").get_attribute("class")
        ok("난이도 선택 반영", "is-active" in (hell_on or ""))
        await page.click("[data-diff='normal']")
        await page.click("[data-target='5']")
        ok("목표 점수 버튼", "is-active" in (await page.locator("[data-target='5']").get_attribute("class") or ""))

        # ────────────────────────── 시작
        section("경기 시작 / 기본 조작")
        await page.click("#btn-start")
        await page.wait_for_timeout(500)
        ok("게임 모드 진입", await page.evaluate("window.__kanghee.app.mode") == "playing")
        st0 = await state(page)
        ok("1P는 왼쪽 코트", st0["players"][0]["x"] < 640, st0["players"][0]["x"])

        x0 = (await state(page))["players"][0]["x"]
        await page.keyboard.down("ArrowRight")
        await page.wait_for_timeout(450)
        await page.keyboard.up("ArrowRight")
        await page.wait_for_timeout(80)
        x1 = (await state(page))["players"][0]["x"]
        ok("오른쪽 이동", x1 > x0 + 25, f"{x0:.0f} → {x1:.0f}")

        await page.keyboard.down("ArrowLeft")
        await page.wait_for_timeout(300)
        await page.keyboard.up("ArrowLeft")
        x2 = (await state(page))["players"][0]["x"]
        ok("왼쪽 이동", x2 < x1, f"{x1:.0f} → {x2:.0f}")

        await page.keyboard.down("KeyW")
        await page.wait_for_timeout(140)
        air = await page.evaluate("!window.__kanghee.game.players[0].onGround")
        y_air = (await state(page))["players"][0]["y"]
        await page.keyboard.up("KeyW")
        await page.wait_for_timeout(700)
        y_land = (await state(page))["players"][0]["y"]
        ok("점프", air and y_air < 600, f"y={y_air:.0f}")
        ok("착지", abs(y_land - 612) < 6, y_land)

        # ────────────────────────── 공격 / 스파이크
        section("스파이크")
        await page.evaluate("""() => {
          const K = window.__kanghee, g = K.game;
          K.forceBall(560, 360, 0, 0);
          g.players[0].x = 540; g.players[0].y = 612; g.players[0].facing = 1;
          g.players[0].y = 556; g.players[0].onGround = false; g.players[0].vy = -520;
          g.players[0].attackTimer = 0.34;
        }""")
        await page.wait_for_timeout(60)
        await page.keyboard.down("Space")
        await page.wait_for_timeout(120)
        await page.keyboard.up("Space")
        await page.wait_for_timeout(60)
        g = await page.evaluate("""() => {
          const g = window.__kanghee.game;
          return {spiked: g.ball.spiked, shake: g.shake, spikes: g.stats.spikes[0],
                  expr: g.players[0].expr, ball: {x: g.ball.x, y: g.ball.y, vx: g.ball.vx}};
        }""")
        ok("스파이크 발생", g["spiked"] or g["spikes"] > 0, g)
        ok("화면 쉐이크", g["shake"] > 1 or g["spikes"] > 0, g["shake"])
        ok("스파이크 표정(열받음)", g["expr"] == "angry", g["expr"])
        await page.screenshot(path=os.path.join(SHOT_DIR, "kanghee_chu_spike.png"))
        await page.wait_for_timeout(900)

        # ────────────────────────── 득점 연출
        section("득점 / 세트 연출")
        await page.evaluate("window.__kanghee.forcePoint(0)")
        await page.wait_for_timeout(420)
        ev = await page.evaluate("""() => {
          const g = window.__kanghee.game;
          return {banner: g.banner && g.banner.text, p0: g.players[0].expr, p1: g.players[1].expr,
                  hearts: g.particles.filter(q => q.type === 'heart' || q.type === 'note').length,
                  score: g.score.slice()};
        }""")
        ok("POINT 배너", ev["banner"] == "POINT!", ev["banner"])
        ok("득점자 애교 표정", ev["p0"] == "happy", ev["p0"])
        ok("실점자 졸림 표정", ev["p1"] == "bad", ev["p1"])
        ok("하트/음표 파티클", ev["hearts"] > 0, ev["hearts"])
        ok("점수 반영", ev["score"][0] >= 1, ev["score"])
        await page.wait_for_timeout(120)
        await page.screenshot(path=os.path.join(SHOT_DIR, "kanghee_chu_point.png"))

        section("세트 종료")
        await page.wait_for_timeout(1400)
        await page.evaluate("""() => {
          const g = window.__kanghee.game;
          g.score = [g.targetScore - 1, 0];
        }""")
        await page.evaluate("window.__kanghee.forcePoint(0)")
        await page.wait_for_timeout(420)
        s = await page.evaluate("""() => {
          const g = window.__kanghee.game;
          return {banner: g.banner && g.banner.text, sets: g.sets.slice(), phase: g.phase};
        }""")
        ok("SET 배너", s["banner"] in ("SET!", "MATCH!"), s["banner"])
        ok("세트 카운트", s["sets"][0] >= 1, s["sets"])
        await page.screenshot(path=os.path.join(SHOT_DIR, "kanghee_chu_set.png"))
        await page.wait_for_timeout(3200)

        # ────────────────────────── 일시정지 / 음소거
        section("일시정지 / 음소거")
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(250)
        ok("일시정지 화면", await page.locator("#screen-pause").is_visible())
        mode_paused = await page.evaluate("window.__kanghee.app.mode")
        ok("일시정지 상태", mode_paused == "paused", mode_paused)
        await page.click("#btn-resume")
        await page.wait_for_timeout(200)
        ok("재개", await page.evaluate("window.__kanghee.app.mode") == "playing")

        await page.click("#btn-sound")
        muted = await page.evaluate("window.__kanghee.app.muted")
        ok("음소거 토글", muted is True, muted)
        await page.click("#btn-sound")

        # ────────────────────────── 경기 종료 화면
        section("경기 종료")
        await page.evaluate("""() => {
          const g = window.__kanghee.game;
          g.sets = [1, 0]; g.score = [g.targetScore - 1, 0];
        }""")
        await page.evaluate("window.__kanghee.forcePoint(0)")
        await page.wait_for_timeout(2600)
        ok("결과 화면", await page.locator("#screen-result").is_visible())
        title = await page.locator("#result-title").inner_text()
        ok("결과 문구", "승리" in title, title)
        score_txt = await page.locator("#result-score-0").inner_text()
        ok("결과 점수", score_txt.isdigit(), score_txt)
        await page.wait_for_timeout(600)
        await page.screenshot(path=os.path.join(SHOT_DIR, "kanghee_chu_result.png"))

        await page.click("#btn-title-result")
        await page.wait_for_timeout(400)
        ok("타이틀로 복귀", await page.evaluate("window.__kanghee.app.mode") == "title")

        # ────────────────────────── 2P
        section("2P 로컬 대전")
        await page.click("[data-mode='2p']")
        await page.click("#btn-start")
        await page.wait_for_timeout(400)
        p1x0 = (await state(page))["players"][1]["x"]
        await page.keyboard.down("KeyJ")
        await page.wait_for_timeout(400)
        await page.keyboard.up("KeyJ")
        p1x1 = (await state(page))["players"][1]["x"]
        ok("2P J키 왼쪽 이동", p1x1 < p1x0 - 20, f"{p1x0:.0f} → {p1x1:.0f}")
        await page.keyboard.down("KeyL")
        await page.wait_for_timeout(350)
        await page.keyboard.up("KeyL")
        p1x2 = (await state(page))["players"][1]["x"]
        ok("2P L키 오른쪽 이동", p1x2 > p1x1, f"{p1x1:.0f} → {p1x2:.0f}")
        p0x = (await state(page))["players"][0]["x"]
        ok("2P에서 1P는 AI가 아님", await page.evaluate("window.__kanghee.game.players[0].ai") is False)
        ok("2P 모드 표시", await page.evaluate("window.__kanghee.game.mode") == "2p")

        # 2P 점수 연출 스크린샷
        await page.evaluate("window.__kanghee.forcePoint(1)")
        await page.wait_for_timeout(500)
        await page.screenshot(path=os.path.join(SHOT_DIR, "kanghee_chu_2p.png"))

        # ────────────────────────── 모바일
        section("모바일 터치")
        m = await browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                   is_mobile=True, has_touch=True)
        attach(m, "mobile")
        await m.goto(URL)
        await m.wait_for_timeout(900)
        await m.screenshot(path=os.path.join(SHOT_DIR, "kanghee_chu_mobile_title.png"))
        await m.click("[data-mode='ai']")
        await m.click("#btn-start")
        await m.wait_for_timeout(600)
        touch_visible = await m.locator("#touch").is_visible()
        ok("터치 패드 노출", touch_visible)
        mx0 = (await state(m))["players"][0]["x"]
        btn = m.locator("[data-touch='right']")
        box = await btn.bounding_box()
        if box:
            await m.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            await m.mouse.down()
            await m.wait_for_timeout(500)
            await m.mouse.up()
        mx1 = (await state(m))["players"][0]["x"]
        ok("터치로 이동", mx1 > mx0 + 10, f"{mx0:.0f} → {mx1:.0f}")
        await m.screenshot(path=os.path.join(SHOT_DIR, "kanghee_chu_mobile.png"))

        # ────────────────────────── 성능
        fps = await page.evaluate("window.__kanghee.fps()")
        ok("프레임레이트(참고)", fps >= 30, f"{fps} fps")

        await browser.close()

    section("결과")
    bad = [r for r in results if not r[0]]
    print(f"\n통과 {len(results) - len(bad)} / 실패 {len(bad)} (총 {len(results)})")
    if errors:
        print("콘솔/페이지 에러 " + str(len(errors)) + "건:")
        for e in errors[:20]:
            print("   " + e)
    if bad:
        for _, name, detail in bad:
            print("   ❌ " + name + " — " + str(detail))
        sys.exit(1)
    if errors:
        sys.exit(1)
    print("✅ 브라우저 검증 통과 (콘솔 에러 0건)\n")


asyncio.run(main())
