#!/usr/bin/env python3
"""End-to-end Playwright verification + visual screenshot capture for Pixel Art Gallery (v2 Walkable Museum)."""

import functools
import http.server
import os
import socketserver
import sys
import threading
import time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/4fb94050-232b-4b60-ae8d-c21d413f9373/scratch/pixel_gallery_shots_v2"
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
            browser = p.chromium.launch(headless=True, args=["--disable-dev-shm-usage"])

            # 0. Empty Museum Hall on Wide 1920x1080 Monitor (?local=1) — edge-to-edge wall/floor + interactive open stations!
            ctx_wide = browser.new_context(viewport={"width": 1920, "height": 1080})
            pw = ctx_wide.new_page()
            wide_errs = []
            pw.on("console", lambda m: wide_errs.append(m.text) if m.type == "error" else None)
            pw.on("pageerror", lambda e: wide_errs.append(str(e)))
            pw.goto(f"{base}?local=1", wait_until="networkidle")
            pw.wait_for_selector(".open-station-bay", timeout=8000)
            time.sleep(0.35)
            wide_geom = pw.evaluate("""() => {
              const cor = document.getElementById('museum-corridor').getBoundingClientRect();
              const fl = document.querySelector('.arch-floor').getBoundingClientRect();
              const btn = document.getElementById('open-studio-btn').getBoundingClientRect();
              return {
                vw: window.innerWidth,
                corW: Math.round(cor.width),
                floorRight: Math.round(fl.right),
                btnRight: Math.round(btn.right),
                stations: document.querySelectorAll('.open-station-bay').length,
              };
            }""")
            check(
                wide_geom["corW"] >= 1920 and wide_geom["floorRight"] >= 1920 and wide_geom["btnRight"] <= 1910 and wide_geom["stations"] == 5 and len(wide_errs) == 0,
                "Wide 1920x1080 empty museum spans 100% edge-to-edge with 5 interactive open stations and zero clipping",
                f"geom={wide_geom}",
            )
            pw.screenshot(path=os.path.join(SHOTS_DIR, "00_empty_1920x1080.png"))

            # Verify filtered empty wing STILL spans 100% edge-to-edge on 1920px wide screen!
            pw.click('.wing-pill[data-wing="sculpture"]')
            time.sleep(0.2)
            wing_floor_r = pw.evaluate("() => Math.round(document.querySelector('.arch-floor').getBoundingClientRect().right)")
            check(wing_floor_r >= 1920, "Filtered empty wing on 1920px wide monitor still spans 100% edge-to-edge", f"floorRight={wing_floor_r}")
            pw.click('.wing-pill[data-wing="all"]')
            time.sleep(0.2)

            # Clicking the Open Wooden Easel station opens Studio straight to Small on Easel!
            pw.locator('.open-station-bay.bay-easel .exhibit-trigger').click()
            pw.wait_for_selector("#studio-modal:not([hidden])", timeout=4000)
            easel_preselected = pw.locator("#preview-easel-legs").is_visible()
            check(easel_preselected, "Clicking the Open Wooden Easel station opens Studio preselected to Small on Easel")
            ctx_wide.close()

            # 1. Entrance Atrium & Walkable Sunlit Museum Hall (?demo=7)
            ctx = browser.new_context(viewport={"width": 1366, "height": 860})
            page = ctx.new_page()
            console_errors = []
            page_errors = []
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))

            page.goto(f"{base}?demo=7", wait_until="networkidle")
            page.wait_for_selector(".exhibit-bay", timeout=8000)
            time.sleep(0.35)

            title_ok = page.title() == "Pixel Art Gallery"
            bays_cnt = page.locator(".exhibit-bay").count()
            wall_cnt = page.locator(".exhibit-bay.bay-wall").count()
            easel_cnt = page.locator(".exhibit-bay.bay-easel").count()
            pedestal_cnt = page.locator(".exhibit-bay.bay-pedestal").count()
            screen_cnt = page.locator(".exhibit-bay.bay-screen").count()
            atrium_vis = page.locator("#atrium-bay").is_visible()
            visitor_vis = page.locator("#visitor-sprite").is_visible()
            no_doc_overflow = page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth")

            check(
                title_ok and atrium_vis and visitor_vis and no_doc_overflow,
                "Museum Entrance Atrium & visitor silhouette render cleanly with exact title",
                f"title='{page.title()}', bays={bays_cnt}",
            )
            check(
                bays_cnt == 7 and wall_cnt >= 2 and easel_cnt >= 2 and pedestal_cnt == 2 and screen_cnt == 1,
                "All 4 physical display types mount in the hall (Wall, Wooden Easel, Marble Pedestal, Cinema Screen)",
                f"wall={wall_cnt}, easel={easel_cnt}, pedestal={pedestal_cnt}, screen={screen_cnt}",
            )
            page.screenshot(path=os.path.join(SHOTS_DIR, "01_entrance_atrium.png"))

            # Walk right into the museum hall so Wall, Easel, Pedestal Sculpture & Cinema Screen are visible
            page.click("#walk-in-btn")
            time.sleep(0.75)
            scroll_after_walk = page.evaluate("() => document.getElementById('museum-viewport').scrollLeft")
            check(scroll_after_walk > 100, "Clicking 'Walk Into Hall ->' smoothly strolls visitor into the corridor", f"scrollLeft={int(scroll_after_walk)}")

            # Position corridor specifically so Wall Painting, Wooden Easel, Marble Pedestal Sculpture & Cinema Screen appear together
            page.evaluate("() => window.__gallery.scrollTo(620)")
            time.sleep(0.45)
            pos_label = page.locator("#hall-position-label").text_content()
            check(pos_label != "Entrance Atrium", "Stroll indicator updates live to current exhibit while walking", f"label='{pos_label}'")
            page.screenshot(path=os.path.join(SHOTS_DIR, "02_museum_hall_exhibits.png"))

            # Also scroll further down the hall to inspect Cinema Screen, Kinetic Light & Expressive Easel + Open Wall
            page.evaluate("() => window.__gallery.scrollTo(1750)")
            time.sleep(0.45)
            page.screenshot(path=os.path.join(SHOTS_DIR, "02b_hall_video_kinetic_end.png"))

            # 2. Wing filter pills + Museum Directory jump
            page.click('.wing-pill[data-wing="sculpture"]')
            time.sleep(0.25)
            sc_only = page.locator(".exhibit-bay").count()
            check(sc_only == 2, "Wing filter 'Sculptures' filters corridor to 3D marble pedestal sculptures", f"count={sc_only}")

            page.click('.wing-pill[data-wing="all"]')
            time.sleep(0.25)

            page.click("#directory-btn")
            page.wait_for_selector("#directory-modal:not([hidden])", timeout=4000)
            page.fill("#directory-search", "Sun Inside")
            time.sleep(0.2)
            dir_hits = page.locator(".dir-card").count()
            check(dir_hits == 1, "Museum Directory searches across exhibits accurately", f"matches={dir_hits}")
            # Click result to jump straight to 3D Sculpture Step-Closer Lightbox
            page.locator(".dir-card").first.click()
            page.wait_for_selector("#inspect-modal:not([hidden])", timeout=4000)
            time.sleep(0.35)

            ins_title = page.locator("#inspect-title").text_content()
            ins_med = page.locator("#inspect-medium").text_content()
            ped_cap_vis = page.locator("#inspect-pedestal-cap").is_visible()
            media_ctrl_vis = page.locator("#inspect-media-controls").is_visible()
            check(
                "Sun Inside Arch" in ins_title and "3D Sculpture" in ins_med and ped_cap_vis and media_ctrl_vis,
                "Step-Closer Inspection Lightbox opens 3D Sculpture on marble plinth with 360° spin & Pause",
                f"title='{ins_title}', med='{ins_med}'",
            )
            page.screenshot(path=os.path.join(SHOTS_DIR, "06_inspect_3d_sculpture.png"))

            # Pause / Resume toggle
            page.click("#inspect-play-btn")
            paused_txt = page.locator("#inspect-play-btn").text_content()
            page.click("#inspect-play-btn")
            check(paused_txt == "Resume", "Lightbox Pause/Resume control toggles cleanly")
            page.click("#inspect-close-btn")
            time.sleep(0.15)

            # 3. Studio Test A — Small Painting on Wooden Easel
            page.click("#open-studio-btn")
            page.wait_for_selector("#studio-modal:not([hidden])", timeout=4000)
            page.click('#painting-display-seg .seg-opt[data-display="easel"]')
            page.click('#size-pills .seg-opt[data-size="12"]')
            page.evaluate("""() => {
              const st = window.__gallery.getStudio();
              st.paintPixels([[4,3],[5,3],[6,3],[7,3],[3,4],[8,4],[3,5],[5,5],[6,5],[8,5],[4,6],[7,6],[5,7],[6,7]], '#c84b31');
              st.paintPixels([[5,8],[6,8],[5,9],[6,9],[4,9],[7,9]], '#275942');
            }""")
            page.click('.frame-choice[data-frame="terracotta"]')
            page.fill("#art-title-input", "Red Tulip Study")
            page.fill("#art-artist-input", "Landry")
            page.fill("#art-note-input", "A small tabletop painting resting on an oak easel.")
            time.sleep(0.25)

            easel_legs_vis = page.locator("#preview-easel-legs").is_visible()
            eyebrow_txt = page.locator("#preview-eyebrow").text_content()
            check(
                easel_legs_vis and "Easel" in eyebrow_txt,
                "Studio 'Small on Easel' swaps live preview onto a wooden A-frame easel",
                f"eyebrow='{eyebrow_txt}'",
            )
            page.screenshot(path=os.path.join(SHOTS_DIR, "03_studio_easel_painting.png"))

            page.click("#publish-btn")
            page.wait_for_selector("#inspect-modal:not([hidden])", timeout=5000)
            added_easel = page.evaluate("() => window.__gallery.getWorks().some(w => w.title === 'Red Tulip Study' && w.display === 'easel')")
            check(added_easel, "Small Easel Painting signs & mounts as an easel bay in the museum")
            page.click("#inspect-close-btn")

            # 4. Studio Test B — 3D Voxel Sculpture
            page.click("#open-studio-btn")
            page.wait_for_selector("#studio-modal:not([hidden])", timeout=4000)
            page.click('.medium-tab[data-medium="sculpture"]')
            time.sleep(0.2)
            page.click("#sculpt-preset-btn")
            page.fill("#art-title-input", "Sunlit Obelisk")
            page.fill("#art-artist-input", "Landry")
            time.sleep(0.35)

            ped_preview_vis = page.locator("#preview-pedestal-base").is_visible()
            check(ped_preview_vis, "Studio 3D Sculpture tab renders voxel slice editor + rotating 3D marble pedestal preview")
            page.screenshot(path=os.path.join(SHOTS_DIR, "04_studio_3d_sculpture.png"))

            page.click("#publish-btn")
            page.wait_for_selector("#inspect-modal:not([hidden])", timeout=5000)
            added_sculpt = page.evaluate("() => window.__gallery.getWorks().some(w => w.title === 'Sunlit Obelisk' && w.kind === 'sculpture' && w.display === 'pedestal')")
            check(added_sculpt, "3D Voxel Sculpture publishes onto a marble museum pedestal")
            page.click("#inspect-close-btn")

            # 5. Studio Test C — Multi-Frame Pixel Video
            page.click("#open-studio-btn")
            page.wait_for_selector("#studio-modal:not([hidden])", timeout=4000)
            page.click('.medium-tab[data-medium="video"]')
            time.sleep(0.2)
            page.evaluate("""() => {
              const st = window.__gallery.getStudio();
              st.paintPixels([[6,6],[7,6],[8,6],[9,6],[6,7],[9,7],[6,8],[9,8],[6,9],[7,9],[8,9],[9,9]], '#f6d55c');
            }""")
            page.click("#vid-dup-frame-btn")
            page.evaluate("""() => {
              const st = window.__gallery.getStudio();
              st.paintPixels([[7,7],[8,7],[7,8],[8,8]], '#e06d53');
            }""")
            page.fill("#art-title-input", "Pulse Beacon")
            page.fill("#art-artist-input", "Landry")
            time.sleep(0.3)

            frames_cnt = page.locator(".frame-thumb-btn").count()
            check(frames_cnt == 2, "Video Studio timeline duplicates frames & animates live cinema monitor preview", f"frames={frames_cnt}")
            page.screenshot(path=os.path.join(SHOTS_DIR, "05_studio_video.png"))

            page.click("#publish-btn")
            page.wait_for_selector("#inspect-modal:not([hidden])", timeout=5000)
            added_vid = page.evaluate("() => window.__gallery.getWorks().some(w => w.title === 'Pulse Beacon' && w.kind === 'video' && w.display === 'screen')")
            check(added_vid, "Pixel Video publishes onto a live looping museum cinema screen")
            page.click("#inspect-close-btn")

            # 6. Studio Test D — Interpretive Art (Expressive Canvas + Kinetic Light)
            page.click("#open-studio-btn")
            page.wait_for_selector("#studio-modal:not([hidden])", timeout=4000)
            page.click('.medium-tab[data-medium="interpretive"]')
            time.sleep(0.2)
            # First test Expressive Canvas stroke
            page.evaluate("""() => {
              const st = window.__gallery.getStudio();
              st.addExpressiveOp({ t: 'wash', c: '#388697', a: 0.85, w: 0.08, pts: [0.15,0.75, 0.4,0.45, 0.72,0.55, 0.88,0.25] });
              st.addExpressiveOp({ t: 'circle', c: '#d87a4a', a: 0.9, w: 0.03, x0: 0.5, y0: 0.45, x1: 0.68, y1: 0.45 });
            }""")
            # Now switch to Kinetic Light mode & screenshot + publish
            page.click('#interp-mode-seg .seg-opt[data-imode="kinetic"]')
            time.sleep(0.35)
            page.click('#kinetic-modes .frame-choice[data-kmode="orbits"]')
            page.fill("#art-title-input", "Solar Orbitals")
            page.fill("#art-artist-input", "Landry")
            page.fill("#art-note-input", "Concentric light paths echoing the quiet rhythm of time.")
            time.sleep(0.3)
            page.screenshot(path=os.path.join(SHOTS_DIR, "05b_studio_interpretive.png"))

            page.click("#publish-btn")
            page.wait_for_selector("#inspect-modal:not([hidden])", timeout=5000)
            added_interp = page.evaluate("() => window.__gallery.getWorks().some(w => w.title === 'Solar Orbitals' && w.kind === 'interpretive' && w.interpMode === 'kinetic')")
            check(added_interp, "Interpretive Kinetic Light installation publishes live into the museum")
            page.click("#inspect-close-btn")

            # 7. Codec round-trip sanity across Pixels (12/16/24/32), 3D Voxels (8x8x8), and Video (multi-frame)
            codec_ok = page.evaluate("""() => {
              const C = window.PixelCodec;
              for (const sz of [12, 16, 24, 32]) {
                const g = Array.from({ length: sz * sz }, (_, i) => C.CURATED_PALETTE[i % C.CURATED_PALETTE.length]);
                const enc = C.encodeGrid(g, sz);
                const dec = C.decodeGrid(enc.pal, enc.px, sz);
                if (dec.length !== g.length) return 'grid_len_' + sz;
                for (let i = 0; i < g.length; i++) if (dec[i] !== g[i]) return 'grid_val_' + sz;
              }
              const vox = new Array(512).fill('');
              vox[0] = '#e9e4da'; vox[63] = '#d89b3c'; vox[256] = '#2d7a64'; vox[511] = '#3b6ca8';
              const ev = C.encodeVoxels(vox);
              const dv = C.decodeVoxels(ev.pal, ev.vx);
              for (let i = 0; i < 512; i++) if (dv[i] !== vox[i]) return 'vox_' + i;

              const f0 = new Array(256).fill('#1b2f4d');
              const f1 = new Array(256).fill('#1b2f4d');
              f0[10] = '#f6d55c'; f1[22] = '#c84b31';
              const evid = C.encodeVideo([f0, f1], 16);
              const dvid = C.decodeVideoFrames(evid.pal, evid.frames, 16);
              if (dvid.length !== 2 || dvid[0][10] !== '#f6d55c' || dvid[1][22] !== '#c84b31') return 'video';
              return true;
            }""")
            check(codec_ok is True, "Lossless RLE codecs verified for 12/16/24/32 paintings, 8x8x8 3D sculptures & multi-frame videos", f"res={codec_ok}")

            # 8. Real Shared textdb.dev Multi-Visitor Test (?store=test) — 3D Sculpture across two independent contexts!
            ctx_a = browser.new_context(viewport={"width": 1280, "height": 800})
            page_a = ctx_a.new_page()
            page_a.goto(f"{base}?store=test", wait_until="networkidle")
            page_a.wait_for_function("() => window.__gallery && window.__gallery.getMode() !== undefined", timeout=10000)
            mode_a = page_a.evaluate("() => window.__gallery.getMode()")

            unique_title = f"Marble Arch {int(time.time()) % 10000}"
            page_a.click("#open-studio-btn")
            page_a.wait_for_selector("#studio-modal:not([hidden])", timeout=4000)
            page_a.click('.medium-tab[data-medium="sculpture"]')
            page_a.click("#sculpt-preset-btn")
            page_a.fill("#art-title-input", unique_title)
            page_a.fill("#art-artist-input", "SculptorA")
            page_a.click("#publish-btn")
            page_a.wait_for_selector("#inspect-modal:not([hidden])", timeout=12000)
            time.sleep(0.6)

            ctx_b = browser.new_context(viewport={"width": 1280, "height": 800})
            page_b = ctx_b.new_page()
            page_b.goto(f"{base}?store=test", wait_until="networkidle")
            page_b.wait_for_selector(".exhibit-bay.bay-pedestal", timeout=12000)
            b_sees_it = page_b.evaluate(
                "(t) => window.__gallery.getWorks().some(w => w.title === t && w.artist === 'SculptorA' && w.kind === 'sculpture')",
                unique_title,
            )
            b_id = page_b.evaluate("(t) => (window.__gallery.getWorks().find(w => w.title === t) || {}).id", unique_title)
            if b_id:
                page_b.evaluate("(id) => window.__gallery.openInspect(id)", b_id)
                time.sleep(0.25)
            b_cannot_delete = not page_b.locator("#inspect-remove-btn").is_visible()
            check(
                mode_a == "remote" and b_sees_it and b_cannot_delete,
                "Real shared textdb.dev sync: Visitor A's 3D Sculpture appears on marble plinth for Visitor B (who cannot delete it)",
                f"mode={mode_a}, title='{unique_title}'",
            )

            # Visitor A cleans up test exhibit cleanly
            page_a.click("#inspect-remove-btn")
            time.sleep(1.2)
            a_cleaned = page_a.evaluate("(t) => !window.__gallery.getWorks().some(w => w.title === t)", unique_title)
            check(a_cleaned, "Creator 'Remove Mine' removes test sculpture cleanly from shared bucket")

            ctx_a.close()
            ctx_b.close()

            check(len(console_errors) == 0 and len(page_errors) == 0, "Desktop zero console/page errors", f"console={console_errors}, page={page_errors}")
            ctx.close()

            # 9. Mobile 390x844 check (museum hall + studio)
            mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            mpage = mctx.new_page()
            m_errs = []
            mpage.on("pageerror", lambda e: m_errs.append(str(e)))
            mpage.goto(f"{base}?demo=7", wait_until="networkidle")
            mpage.wait_for_selector(".exhibit-bay", timeout=8000)
            mpage.evaluate("() => window.__gallery.scrollTo(520)")
            time.sleep(0.4)
            m_over = mpage.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
            check(not m_over and len(m_errs) == 0, "Mobile 390x844 walkable museum: zero doc overflow & zero errors", f"errs={m_errs}")
            mpage.screenshot(path=os.path.join(SHOTS_DIR, "07_mobile_museum.png"))

            mpage.click("#open-studio-btn")
            mpage.wait_for_selector("#studio-modal:not([hidden])", timeout=4000)
            time.sleep(0.25)
            m_studio_over = mpage.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
            check(not m_studio_over, "Mobile 390x844 Multi-Medium Studio fits cleanly with zero horizontal overflow")
            mpage.screenshot(path=os.path.join(SHOTS_DIR, "08_mobile_studio.png"))

            mctx.close()
            browser.close()
    finally:
        httpd.shutdown()

    print(f"\nSUMMARY: {passed} passed, {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
