# Pixel Art Gallery

A shared sunlit community pixel art gallery — inspired by **Sea of Thought**. Anyone can step up to the Painter’s Studio, paint pixel art (`16×16`, `24×24`, or `32×32`), pick a gallery frame, sign their name, and hang their artwork on the shared wall for everyone else to browse, inspect, and download.

Live at: **https://landrcy.github.io/pixel-art-gallery/**

## Features
- **Shared Community Gallery Wall (`js/store.js`)**: Uses the same keyless `textdb.dev` merge-on-write + read-back verification pattern as Sea of Thought, with automatic `localStorage` fallback if offline and a separate review-flag bucket.
  - Production bucket: `https://textdb.dev/api/data/pixel-art-gallery-site-7f4e9b2c81a3`
  - Test bucket (`?store=test`): `https://textdb.dev/api/data/pixel-art-gallery-test-3d8a1e6f4c92`
  - Review queue: `https://textdb.dev/api/data/pixel-art-gallery-reports-9c5b2a7e14f8`
- **Tactile Painter’s Studio (`js/studio.js`)**:
  - `16×16`, `24×24`, and `32×32` canvases with crisp pixel-perfect rendering (`image-rendering: pixelated`).
  - Pencil (Bresenham stroke interpolation), Eraser (+ right-click erase), Flood Fill Bucket, Straight Line with live preview, Eyedropper, Horizontal Mirror Symmetry (`M`), Pixel Grid toggle, Flip Horizontal, and 60-step Undo/Redo (`Ctrl+Z` / `Ctrl+Y`).
  - 32 curated studio pigments + custom color picker + 5 paper background tints + 5 handcrafted gallery frames (*Warm Oak*, *Gilded Brass*, *Gallery Ebony*, *Chalk Ivory*, *Terracotta*) with a live framed preview.
- **Step Closer Inspection Lightbox (`js/app.js`)**:
  - Click any painting on the wall to inspect it up close with its full museum plaque, catalog number (`#1`, `#2`…), artist signature, date, note, pigments used, crisp 512×512 PNG download, shareable `#art-N` link, `←`/`→` gallery walk, creator-only `Remove Mine`, and `Flag for review`.
- **Compact RLE Pixel Codec (`js/codec.js`)**: Compresses pixel grids unambiguously into tiny JSON records (~120–600 bytes per artwork) so hundreds of community works load quickly.

## Query Parameters
- `?demo=6` — Preview the wall with 6 handcrafted in-memory artworks (nothing saved to the shared bucket)
- `?store=test` — Use the isolated test `textdb.dev` bucket
- `?local=1` — Force local-only `localStorage` mode
- `#art-N` — Deep-link straight to artwork `#N`

## Running Locally
Serve the directory over HTTP (`python3 -m http.server 8000`) and open `index.html`.
- Automated verification: `python3 tests/verify.py`
