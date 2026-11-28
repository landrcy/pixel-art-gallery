# Pixel Art Gallery

A sunlit, walkable community art museum where anyone can stroll through the hall, inspect signed visitor works up close, and create & leave their own art across multiple mediums.

**Live museum:** https://landrcy.github.io/pixel-art-gallery/

## Art Forms & Museum Display

- **Wall Paintings** — Large framed pixel paintings (`16×16`, `24×24`, `32×32`) hung at eye level under overhead brass track spotlights, with 5 gallery frame options (Warm Oak, Gilded Brass, Gallery Ebony, Chalk Ivory, Terracotta).
- **Small Easel Studies** — Intimate paintings (`12×12`, `16×16`) resting on handcrafted wooden A-frame oak easels standing on the gallery floor.
- **3D Voxel Sculptures** — `8×8×8` layer-by-layer 3D sculptures built with Carrara Marble, Warm Clay, Cast Bronze, Gilded Gold, Celadon Jade, Obsidian, Cobalt Glass, Rose Quartz, or any custom color. Sculptures gently turn atop fluted cream-marble pedestals and can be dragged 360° up close.
- **Looping Videos** — `16×16` multi-frame animations (`1–12` frames, `2–12 fps`) with onion-skinning and frame duplication, screened live on museum cinema monitors.
- **Interpretive Art** — Choose between **Expressive Canvas** (freehand brush, watercolor wash, spray/splatter, circles, triangles, blocks, and lines) or **Kinetic Light** (6 live generative museum installations: Rippling Waves, Orbital Rings, Constellation, Lissajous, Chromatic Loom, and Breathing Aurora), displayed on either the wall or an easel with an optional artist statement.

## Strolling Through the Museum

- Enter through the arched **Entrance Atrium** and click **Walk Into Hall →**, use `←` / `→` or `A` / `D`, drag the hall, or scroll horizontally.
- Filter by museum wing (**All Art**, **Paintings**, **Sculptures**, **Videos**, **Interpretive**) or open the **Directory** to search and jump straight to any exhibit.
- Click any piece to step closer, rotate 3D sculptures 360°, pause/resume videos, export a 512×512 PNG, copy a direct `#art-N` link, or remove your own exhibits.

## Architecture & Verification

- **Pure static frontend** (zero build step, zero third-party frameworks): `index.html`, `css/style.css`, `js/codec.js`, `js/store.js`, `js/studio.js`, `js/app.js`.
- **Shared community storage**: Compact RLE-encoded exhibits synced via `textdb.dev` with backwards compatibility for v1 paintings, creator-only removal, and automatic `localStorage` fallback offline.
- **Preview & testing flags**:
  - `?demo=7` — Preview hall populated with all exhibit types (no writes to shared storage).
  - `?local=1` — Local-only sandbox stored in `localStorage`.
  - `?store=test` — Isolated shared `textdb.dev` test bucket.
- Run the end-to-end Playwright suite: `python3 tests/verify.py`.
