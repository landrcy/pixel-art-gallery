/* ==========================================================================
   js/codec.js — Compact Pixel Grid RLE Codec, Palette, Frames & Demo Artworks
   ========================================================================== */

window.PixelCodec = (() => {
  const VALID_SIZES = [16, 24, 32];
  const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
  const MAX_COLORS = 36;

  // Curated 32-color warm studio + classic pixel pigment palette
  const CURATED_PALETTE = [
    '#1b1a1d', '#3e3a42', '#6f6a73', '#a8a2ab', '#dad5cc', '#faf7f0', '#ffffff', '#e9dec9',
    '#4a2511', '#7d4427', '#b56e3f', '#e0a46e', '#f2cf9b', '#c84b31', '#e86a46', '#f4a259',
    '#f6d55c', '#9eb83b', '#4d8b55', '#275942', '#173832', '#66c2b4', '#388697', '#26547c',
    '#1b2f4d', '#5c8de0', '#9ec5f8', '#cfe8ff', '#7b4b7a', '#b5658e', '#e49ab0', '#f7cfd8',
  ];

  const CANVAS_BGS = [
    { id: 'cream', label: 'Paper', hex: '#faf7f0' },
    { id: 'white', label: 'White', hex: '#ffffff' },
    { id: 'sky', label: 'Sky', hex: '#cfe8ff' },
    { id: 'sage', label: 'Sage', hex: '#dce7d6' },
    { id: 'night', label: 'Night', hex: '#1b1e2e' },
  ];

  const FRAMES = [
    { id: 'oak', label: 'Warm Oak' },
    { id: 'gold', label: 'Gilded Brass' },
    { id: 'ebony', label: 'Gallery Ebony' },
    { id: 'ivory', label: 'Chalk Ivory' },
    { id: 'terracotta', label: 'Terracotta' },
  ];

  const VALID_FRAME_SET = new Set(FRAMES.map((f) => f.id));

  function normHex(h) {
    if (typeof h !== 'string') return '#faf7f0';
    const m = h.trim().match(/^#?([0-9a-f]{6})$/i);
    return m ? '#' + m[1].toLowerCase() : '#faf7f0';
  }

  function validSize(sz) {
    const n = Number(sz);
    return VALID_SIZES.includes(n) ? n : 16;
  }

  function validFrame(f) {
    return VALID_FRAME_SET.has(f) ? f : 'oak';
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function nearestColorIndex(hex, pal) {
    const [r, g, b] = hexToRgb(hex);
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < pal.length; i++) {
      const [pr, pg, pb] = hexToRgb(pal[i]);
      const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /**
   * Unambiguous RLE Codec:
   * Color codes use UPPERCASE + lowercase letters A-Z (0..25) and a-j (26..35) — NEVER digits!
   * Digits 0-9 are EXCLUSIVELY run-length counts!
   * Example: "256A" = 256 pixels of pal[0]; "3B12CA" = 3 of pal[1], 12 of pal[2], 1 of pal[0].
   */
  const SYM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij';

  function encodeGridSafe(grid, size) {
    const sz = validSize(size);
    const total = sz * sz;
    const pal = [];
    const idxMap = Object.create(null);
    const indices = new Array(total);

    for (let i = 0; i < total; i++) {
      const hex = normHex(grid[i]);
      let ci = idxMap[hex];
      if (ci === undefined) {
        if (pal.length < SYM.length) {
          ci = pal.length;
          pal.push(hex);
          idxMap[hex] = ci;
        } else {
          ci = nearestColorIndex(hex, pal);
        }
      }
      indices[i] = ci;
    }

    let out = '';
    let i = 0;
    while (i < total) {
      const c = indices[i];
      let run = 1;
      while (i + run < total && indices[i + run] === c) run++;
      out += (run > 1 ? String(run) : '') + SYM[c];
      i += run;
    }
    return { pal, px: out };
  }

  function decodeGridSafe(pal, px, size) {
    const sz = validSize(size);
    const total = sz * sz;
    const cleanPal = Array.isArray(pal) && pal.length
      ? pal.slice(0, SYM.length).map(normHex)
      : ['#faf7f0'];
    const fallback = cleanPal[0];
    const out = new Array(total).fill(fallback);
    if (typeof px !== 'string' || !px) return out;

    let pos = 0;
    let num = 0;
    for (let i = 0; i < px.length && pos < total; i++) {
      const code = px.charCodeAt(i);
      if (code >= 48 && code <= 57) {
        num = num * 10 + (code - 48);
      } else {
        const ci = SYM.indexOf(px[i]);
        const run = Math.min(total - pos, num > 0 ? num : 1);
        num = 0;
        if (ci >= 0) {
          const hex = cleanPal[ci] || fallback;
          for (let k = 0; k < run; k++) out[pos++] = hex;
        }
      }
    }
    return out;
  }

  function isBlankGrid(grid) {
    if (!grid || !grid.length) return true;
    const first = normHex(grid[0]);
    for (let i = 1; i < grid.length; i++) {
      if (normHex(grid[i]) !== first) return false;
    }
    return true;
  }

  function renderToCanvas(canvas, gridOrArt, pixelScale = 12) {
    let grid, sz;
    if (Array.isArray(gridOrArt)) {
      grid = gridOrArt;
      sz = Math.round(Math.sqrt(grid.length));
    } else {
      sz = validSize(gridOrArt.sz);
      grid = decodeGridSafe(gridOrArt.pal, gridOrArt.px, sz);
    }
    const dim = sz * pixelScale;
    if (canvas.width !== dim) canvas.width = dim;
    if (canvas.height !== dim) canvas.height = dim;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < sz; y++) {
      const row = y * sz;
      for (let x = 0; x < sz; x++) {
        ctx.fillStyle = grid[row + x];
        ctx.fillRect(x * pixelScale, y * pixelScale, pixelScale, pixelScale);
      }
    }
  }

  function exportPngDataUrl(art, targetPx = 512) {
    const sz = validSize(art.sz);
    const scale = Math.max(8, Math.floor(targetPx / sz));
    const c = document.createElement('canvas');
    renderToCanvas(c, art, scale);
    return c.toDataURL('image/png');
  }

  /* ------------------------------------------------------------------------
     Handcrafted Demo Artworks (ONLY used when ?demo=N is passed!)
     ------------------------------------------------------------------------ */

  function fromAscii(rows, legend) {
    const sz = rows.length;
    const grid = [];
    for (let y = 0; y < sz; y++) {
      const line = rows[y].padEnd(sz, '.');
      for (let x = 0; x < sz; x++) {
        grid.push(legend[line[x]] || legend['.'] || '#faf7f0');
      }
    }
    return { sz, ...encodeGridSafe(grid, sz) };
  }

  const DEMO_SPECS = [
    {
      title: 'Harbor Lighthouse',
      artist: 'Clara',
      note: 'Painted remembering a foggy dusk walk along the Oregon coast.',
      frame: 'gold',
      art: fromAscii(
        [
          'ssssssssssssssss',
          'ssssssssssyyssss',
          'sssssssyyyyyysss',
          'ssssssyyyyyyysss',
          'sssssggyyggsssss',
          'ssssssgrrgssssss',
          'ssssssgwwgssssss',
          'ssssssgrrgssssss',
          'ssssssgwwgssssss',
          'sssssgrrrrgsssss',
          'sssssgwwwwgsssss',
          'ddddgddddddgdddd',
          'bbbbbbbbbbbbbbbb',
          'bbbbbllllbbbbbbb',
          'bbbbbbbbbblllbbb',
          'bbbbbbbbbbbbbbbb',
        ],
        {
          s: '#1b2f4d',
          y: '#f6d55c',
          g: '#3e3a42',
          r: '#c84b31',
          w: '#faf7f0',
          d: '#4a2511',
          b: '#26547c',
          l: '#9ec5f8',
        }
      ),
    },
    {
      title: 'Sleepy Marmalade',
      artist: 'Milo',
      note: 'My cat curled up on the sunny windowsill every single afternoon.',
      frame: 'oak',
      art: fromAscii(
        [
          '................',
          '................',
          '...o........o...',
          '..opo......opo..',
          '..ooo......ooo..',
          '..oooooooooooo..',
          '..ooooddddoooo..',
          '..oooboooobooo..',
          '..oooooppooooo..',
          '...oowwwwwwoo...',
          '..oooooooooooo..',
          '..ooooddddoooo..',
          '..oooooooooooom.',
          '...oooooooooomm.',
          '....cc....cc....',
          '................',
        ],
        {
          '.': '#faf7f0',
          o: '#e86a46',
          d: '#c84b31',
          p: '#e49ab0',
          b: '#1b1a1d',
          w: '#ffffff',
          m: '#f4a259',
          c: '#dad5cc',
        }
      ),
    },
    {
      title: 'Midnight Peaks',
      artist: 'Sora',
      note: 'Snow glowing under a bright crescent moon.',
      frame: 'ebony',
      art: fromAscii(
        [
          'nnnnnnnnnnnnnnnn',
          'nn*nnnnnnnnyynnn',
          'nnnnnnnnnnyyynnn',
          'nnnnn*nnnnyyynnn',
          'nnnnnnnnnnnyynnn',
          'nnnnnnwnnnnnnnnn',
          'nnnnnwwwnnnnnnnn',
          'nnnnwwwwwsnnnnnn',
          'nnnsswwwsssnwnnn',
          'nnssssssssswwwnn',
          'nsssssssssswwwsn',
          'sssssssssssssssn',
          'tttttttttttttttt',
          'tddttttddttttddt',
          'ddddttttddddttdd',
          'dddddddddddddddd',
        ],
        {
          n: '#1b1e2e',
          '*': '#faf7f0',
          y: '#f6d55c',
          w: '#ffffff',
          s: '#388697',
          t: '#275942',
          d: '#173832',
        }
      ),
    },
    {
      title: 'Morning Matcha',
      artist: 'Hana',
      note: 'Quiet Sunday studio warm-up before starting the day.',
      frame: 'ivory',
      art: fromAscii(
        [
          '................',
          '......s..s......',
          '.....s..s.......',
          '......s..s......',
          '................',
          '...wwwwwwwwww...',
          '..wggggggggggw..',
          '..wglggggggggww.',
          '..wggggggggggw.w',
          '..wwwwwwwwwwww.w',
          '..wwwwwwwwwwwwww',
          '..wwwwwwwwwwww..',
          '...wwwwwwwwww...',
          '....dddddddd....',
          '..cccccccccccc..',
          '................',
        ],
        {
          '.': '#f4efe4',
          s: '#dad5cc',
          w: '#ffffff',
          g: '#4d8b55',
          l: '#9eb83b',
          d: '#e9dec9',
          c: '#b56e3f',
        }
      ),
    },
    {
      title: 'Red Sailboat',
      artist: 'Finley',
      note: 'A tiny nod to the Sea of Thought.',
      frame: 'terracotta',
      art: fromAscii(
        [
          'cccccccccccccccc',
          'ccwwwccccccccccc',
          'cwwwwwcccccccccc',
          'cccccccckccccccc',
          'cccccccrrkcccccc',
          'ccccccrrrkcccccc',
          'cccccrrrrkcccccc',
          'ccccrrrrrkccwccc',
          'cccrrrrrrkccwwcc',
          'ccccccccckcccccc',
          'cccbbbbbbbbbbccc',
          'ccccbbbbbbbbcccc',
          'ssssssssssssssss',
          'ssllssssssllssss',
          'ssssssllssssssss',
          'dddddddddddddddd',
        ],
        {
          c: '#cfe8ff',
          w: '#ffffff',
          k: '#4a2511',
          r: '#c84b31',
          b: '#7d4427',
          s: '#388697',
          l: '#9ec5f8',
          d: '#26547c',
        }
      ),
    },
    {
      title: 'Potted Sprout',
      artist: 'June',
      note: 'Finally kept a houseplant alive all winter.',
      frame: 'oak',
      art: fromAscii(
        [
          '................',
          '................',
          '.....gg..gg.....',
          '....gllggllg....',
          '....gllggllg....',
          '.....gggggg.....',
          '.......gg.......',
          '.....g.gg.g.....',
          '......gggg......',
          '.......gg.......',
          '....tttttttt....',
          '....dddddddd....',
          '.....tttttt.....',
          '.....tttttt.....',
          '.....tttttt.....',
          '................',
        ],
        {
          '.': '#faf7f0',
          g: '#275942',
          l: '#4d8b55',
          t: '#c84b31',
          d: '#7d4427',
        }
      ),
    },
  ];

  function buildDemoWorks(count = 6) {
    const now = Date.now();
    const out = [];
    for (let i = 0; i < count; i++) {
      const spec = DEMO_SPECS[i % DEMO_SPECS.length];
      out.push({
        id: `demo_${i + 1}`,
        n: i + 1,
        ts: now - (count - i) * 3600 * 1000 * 5,
        title: i >= DEMO_SPECS.length ? `${spec.title} II` : spec.title,
        artist: spec.artist,
        note: spec.note,
        frame: spec.frame,
        sz: spec.art.sz,
        pal: spec.art.pal,
        px: spec.art.px,
      });
    }
    return out;
  }

  return {
    VALID_SIZES,
    CURATED_PALETTE,
    CANVAS_BGS,
    FRAMES,
    normHex,
    validSize,
    validFrame,
    encodeGrid: encodeGridSafe,
    decodeGrid: decodeGridSafe,
    isBlankGrid,
    renderToCanvas,
    exportPngDataUrl,
    buildDemoWorks,
  };
})();
