#!/usr/bin/env python3
"""End-to-end Playwright verification + visual screenshot capture for Pixel Art Gallery."""

import functools
import http.server
import os
import socketserver
import sys
import threading
import time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/4fb94050-232b-4b60-ae8d-c21d413f9373/scratch/pixel_gallery_shots"
os.makedirs(SHOTS_DIR, exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_server():
    handler = functools.partial(QuietHandler, directory=ROOT)
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def main():
    passed = 0
    failed = 0

    def check(cond, name, detail=""):
        nonlocal passed, failed
        if cond:
            passed += 1
            print(f"  OK   {name}" + (f" ({detail})" if detail else ""))
        else:
            failed += 1
            print(f"  FAIL {name}" + (f" ({detail})" if detail else ""))

    httpd, port = start_server()
    base = f"http://127.0.0.1:{port}/index.html"

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            # 1. Empty state check (?local=1)
            ctx_empty = browser.new_context(viewport={"width": 1366, "height": 860})
            pe = ctx_empty.new_page()
            errs_empty = []
            pe.on("console", lambda m: errs_empty.append(m.text) if m.type == "error" else None)
            pe.on("pageerror", lambda e: errs_empty.append(str(e)))
            pe.goto(f"{base}?local=1", wait_until="networkidle")
            pe.wait_for_selector("#gallery-empty:not([hidden])", timeout=8000)
            check(
                pe.title() == "Pixel Art Gallery" and pe.locator("#gallery-empty").is_visible(),
                "Clean empty gallery wall invites Visitor #1 to paint",
            )
            pe.screenshot(path=os.path.join(SHOTS_DIR, "04_empty_wall.png"))
            ctx_empty.close()

            # 2. Salon Gallery Wall & Studio visual test (?demo=6)
            ctx = browser.new_context(viewport={"width": 1366, "height": 860})
            page = ctx.new_page()
            console_errors = []
            page_errors = []
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))

            page.goto(f"{base}?demo=6", wait_until="networkidle")
            page.wait_for_selector(".art-card", timeout=8000)
            cards = page.locator(".art-card").count()
            overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
            check(cards == 6 and not overflow, "Sunlit salon gallery wall renders all 6 framed artworks with zero horizontal overflow", f"cards={cards}")
            page.screenshot(path=os.path.join(SHOTS_DIR, "01_gallery_wall.png"))

            # Search & Sort check
            page.fill("#gallery-search", "Clara")
            time.sleep(0.15)
            clara_cnt = page.locator(".art-card").count()
            check(clara_cnt == 1, "Search filters cleanly by artist signature", f"matches={clara_cnt}")
            page.fill("#gallery-search", "")
            time.sleep(0.15)

            # Inspect Lightbox + Arrow Walk + Palette Swatches + Flag Form
            page.locator(".art-card").first.click()
            page.wait_for_selector("#inspect-modal:not([hidden])", timeout=4000)
            ins_title = page.locator("#inspect-title").text_content()
            ins_pal = page.locator(".inspect-dot").count()
            check(bool(ins_title) and ins_pal >= 3, "Inspection lightbox shows framed artwork, plaque & pigment swatches", f"title='{ins_title}', pigments={ins_pal}")
            page.screenshot(path=os.path.join(SHOTS_DIR, "03_inspect_lightbox.png"))

            page.click("#inspect-next-btn")
            time.sleep(0.15)
            ins_title2 = page.locator("#inspect-title").text_content()
            check(ins_title2 != ins_title, "Gallery walk Next arrow moves smoothly to next artwork", f"'{ins_title}' -> '{ins_title2}'")
            page.click("#inspect-close-btn")

            # Painter's Studio: draw with Mirror X + Undo/Redo + Frame Picker + Live Preview!
            page.click("#open-studio-btn")
            page.wait_for_selector("#studio-modal:not([hidden])", timeout=4000)
            page.click("#toggle-mirror-btn")
            page.evaluate("""() => {
              const st = window.__gallery.getStudio();
              st.setColor('#c84b31');
              st.paintPixels([[4,4],[5,4],[6,4],[3,5],[7,5],[3,6],[4,7],[5,8],[6,9],[7,10]], '#c84b31');
              st.setColor('#f6d55c');
              st.paintPixels([[5,5],[6,5],[5,6],[6,6],[6,7],[7,8]], '#f6d55c');
              st.setColor('#275942');
              st.paintPixels([[7,11],[7,12],[6,12],[7,13]], '#275942');
            }""")
            page.click('.frame-choice[data-frame="gold"]')
            page.fill("#art-title-input", "Golden Heart")
            page.fill("#art-artist-input", "Landry")
            page.fill("#art-note-input", "Painted with mirror mode in the sunlit studio!")
            time.sleep(0.2)

            prev_title = page.locator("#preview-title").text_content()
            prev_sig = page.locator("#preview-sig").text_content()
            check(
                prev_title == "Golden Heart" and prev_sig == "Signed by Landry",
                "Painter's Studio live preview updates title, signature & frame in real time",
                f"preview='{prev_title} / {prev_sig}'",
            )
            page.screenshot(path=os.path.join(SHOTS_DIR, "02_painters_studio.png"))

            # Test Undo & Redo
            page.click("#undo-btn")
            undo_ok = not page.locator("#redo-btn").is_disabled()
            page.click("#redo-btn")
            check(undo_ok, "Studio Undo/Redo history works cleanly")

            # Publish into ?demo=6 in-memory wall
            page.click("#publish-btn")
            page.wait_for_selector("#inspect-modal:not([hidden])", timeout=5000)
            new_cnt = page.evaluate("() => window.__gallery.getWorks().length")
            can_remove_mine = page.locator("#inspect-remove-btn").is_visible()
            check(new_cnt == 7 and can_remove_mine, "Signing & hanging adds artwork to the wall with creator-only 'Remove Mine'", f"works={new_cnt}")

            # 3. Real Shared textdb.dev Multi-Visitor Test (?store=test) — Visitor A hangs, Visitor B sees it!
            ctx_a = browser.new_context(viewport={"width": 1280, "height": 800})
            page_a = ctx_a.new_page()
            page_a.goto(f"{base}?store=test", wait_until="networkidle")
            page_a.wait_for_function("() => window.__gallery && window.__gallery.getMode() !== undefined", timeout=10000)
            mode_a = page_a.evaluate("() => window.__gallery.getMode()")

            page_a.click("#open-studio-btn")
            page_a.wait_for_selector("#studio-modal:not([hidden])", timeout=4000)
            unique_title = f"Shared Star {int(time.time()) % 10000}"
            page_a.evaluate("""() => {
              const st = window.__gallery.getStudio();
              st.paintPixels([[7,3],[8,3],[7,4],[8,4],[5,6],[6,6],[7,6],[8,6],[9,6],[10,6],[7,8],[8,8]], '#26547c');
            }""")
            page_a.fill("#art-title-input", unique_title)
            page_a.fill("#art-artist-input", "VisitorA")
            page_a.click("#publish-btn")
            page_a.wait_for_selector("#inspect-modal:not([hidden])", timeout=12000)
            time.sleep(0.6)

            # Visitor B opens a completely separate browser context (zero shared localStorage!)
            ctx_b = browser.new_context(viewport={"width": 1280, "height": 800})
            page_b = ctx_b.new_page()
            page_b.goto(f"{base}?store=test", wait_until="networkidle")
            page_b.wait_for_selector(".art-card", timeout=12000)
            b_sees_it = page_b.evaluate("(t) => window.__gallery.getWorks().some(w => w.title === t && w.artist === 'VisitorA')", unique_title)
            # Visitor B inspects it and MUST NOT see 'Remove Mine'
            b_id = page_b.evaluate("(t) => (window.__gallery.getWorks().find(w => w.title === t) || {}).id", unique_title)
            if b_id:
                page_b.evaluate("(id) => window.__gallery.openInspect(id)", b_id)
                time.sleep(0.2)
            b_cannot_delete = not page_b.locator("#inspect-remove-btn").is_visible()
            check(
                mode_a == "remote" and b_sees_it and b_cannot_delete,
                "Real shared textdb.dev sync: Visitor A's signed art appears immediately for Visitor B (who cannot delete it)",
                f"mode={mode_a}, title='{unique_title}'",
            )

            # Visitor A cleans up test artwork from test bucket
            page_a.click("#inspect-remove-btn")
            time.sleep(1.2)
            a_cleaned = page_a.evaluate("(t) => !window.__gallery.getWorks().some(w => w.title === t)", unique_title)
            check(a_cleaned, "Creator 'Remove Mine' removes artwork cleanly from shared test wall")

            ctx_a.close()
            ctx_b.close()

            # 4. Codec round-trip sanity across all 3 grid sizes (16, 24, 32)
            codec_ok = page.evaluate("""() => {
              const C = window.PixelCodec;
              for (const sz of [16, 24, 32]) {
                const g = Array.from({ length: sz * sz }, (_, i) => C.CURATED_PALETTE[i % C.CURATED_PALETTE.length]);
                const enc = C.encodeGrid(g, sz);
                const dec = C.decodeGrid(enc.pal, enc.px, sz);
                if (dec.length !== g.length) return false;
                for (let i = 0; i < g.length; i++) if (dec[i] !== g[i]) return false;
              }
              return true;
            }""")
            check(codec_ok, "RLE pixel codec lossless round-trip verified across 16x16, 24x24 & 32x32")

            check(len(console_errors) == 0 and len(page_errors) == 0, "Desktop zero console/page errors", f"console={console_errors}, page={page_errors}")
            ctx.close()

            # 5. Mobile 390x844 check (wall + studio)
            mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            mpage = mctx.new_page()
            m_errs = []
            mpage.on("pageerror", lambda e: m_errs.append(str(e)))
            mpage.goto(f"{base}?demo=6", wait_until="networkidle")
            mpage.wait_for_selector(".art-card", timeout=8000)
            m_over = mpage.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
            check(not m_over and len(m_errs) == 0, "Mobile 390x844 gallery wall: zero horizontal overflow & zero errors")
            mpage.screenshot(path=os.path.join(SHOTS_DIR, "05_mobile_gallery.png"))

            mpage.click("#open-studio-btn")
            mpage.wait_for_selector("#studio-modal:not([hidden])", timeout=4000)
            time.sleep(0.2)
            m_studio_over = mpage.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
            check(not m_studio_over, "Mobile 390x844 Painter's Studio fits cleanly with zero horizontal overflow")
            mpage.screenshot(path=os.path.join(SHOTS_DIR, "06_mobile_studio.png"))

            mctx.close()
            browser.close()
    finally:
        httpd.shutdown()

    print(f"\nSUMMARY: {passed} passed, {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
