/* ==========================================================================
   js/codec.js — Multi-Medium Art Codec & Renderers
   Supports:
     1. Pixel Paintings (Wall big 16/24/32 or Easel small 12/16)
     2. 3D Voxel Sculptures (8x8x8 shaded turntable renderer)
     3. Pixel Videos / Animations (16x16 multi-frame looping cinema)
     4. Interpretive Art (Expressive Brush/Watercolor/Spray/Shapes & Kinetic Light)
   ========================================================================== */

window.PixelCodec = (() => {
  const VALID_SIZES = [12, 16, 24, 32];
  const VOXEL_SIZE = 8;
  const SYM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij';

  const CURATED_PALETTE = [
    '#1b1a1d', '#3e3a42', '#6f6a73', '#a8a2ab', '#dad5cc', '#faf7f0', '#ffffff', '#e9dec9',
    '#4a2511', '#7d4427', '#b56e3f', '#e0a46e', '#f2cf9b', '#c84b31', '#e86a46', '#f4a259',
    '#f6d55c', '#9eb83b', '#4d8b55', '#275942', '#173832', '#66c2b4', '#388697', '#26547c',
    '#1b2f4d', '#5c8de0', '#9ec5f8', '#cfe8ff', '#7b4b7a', '#b5658e', '#e49ab0', '#f7cfd8',
  ];

  const SCULPT_MATERIALS = [
    { name: 'Carrara Marble', hex: '#ece7dc' },
    { name: 'Warm Clay', hex: '#c86a4b' },
    { name: 'Cast Bronze', hex: '#8c6943' },
    { name: 'Gilded Gold', hex: '#dfb44b' },
    { name: 'Celadon Jade', hex: '#63a68c' },
    { name: 'Obsidian', hex: '#2a2a32' },
    { name: 'Cobalt Glass', hex: '#3d6fb8' },
    { name: 'Rose Quartz', hex: '#dca0b2' },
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

  const KINETIC_MODES = [
    { id: 'waves', label: 'Rippling Waves' },
    { id: 'orbits', label: 'Orbital Rings' },
    { id: 'constellation', label: 'Constellation' },
    { id: 'pendulum', label: 'Lissajous' },
    { id: 'mosaic', label: 'Chromatic Loom' },
    { id: 'aurora', label: 'Breathing Aurora' },
  ];

  const VALID_FRAME_SET = new Set(FRAMES.map((f) => f.id));
  const VALID_KINDS = new Set(['painting', 'sculpture', 'video', 'interpretive']);
  const VALID_DISPLAYS = new Set(['wall', 'easel', 'pedestal', 'screen']);
  const VALID_KINETICS = new Set(KINETIC_MODES.map((k) => k.id));

  function normHex(h, fallback = '#faf7f0') {
    if (typeof h !== 'string') return fallback;
    const m = h.trim().match(/^#?([0-9a-f]{6})$/i);
    return m ? '#' + m[1].toLowerCase() : fallback;
  }

  function validSize(sz) {
    const n = Number(sz);
    return VALID_SIZES.includes(n) ? n : 16;
  }

  function validFrame(f) {
    return VALID_FRAME_SET.has(f) ? f : 'oak';
  }

  function validKind(k) {
    return VALID_KINDS.has(k) ? k : 'painting';
  }

  function validDisplay(d, kind) {
    if (kind === 'sculpture') return 'pedestal';
    if (kind === 'video') return 'screen';
    if (VALID_DISPLAYS.has(d) && (d === 'wall' || d === 'easel')) return d;
    return 'wall';
  }

  function hexToRgb(hex) {
    const h = normHex(hex, '#808080');
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function shadeHex(hex, factor) {
    const [r, g, b] = hexToRgb(hex);
    const cl = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return `rgb(${cl(r * factor)}, ${cl(g * factor)}, ${cl(b * factor)})`;
  }

  function nearestColorIndex(hex, pal) {
    const [r, g, b] = hexToRgb(hex);
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < pal.length; i++) {
      if (!pal[i]) continue;
      const [pr, pg, pb] = hexToRgb(pal[i]);
      const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /* ------------------------------------------------------------------------
     Unambiguous RLE Codec (digits = run count, A-Z/a-j = palette index)
     ------------------------------------------------------------------------ */

  function encodeIndices(indices) {
    let out = '';
    let i = 0;
    const total = indices.length;
    while (i < total) {
      const c = indices[i];
      let run = 1;
      while (i + run < total && indices[i + run] === c) run++;
      out += (run > 1 ? String(run) : '') + SYM[c];
      i += run;
    }
    return out;
  }

  function decodeIndices(rle, total) {
    const out = new Uint8Array(total);
    if (typeof rle !== 'string' || !rle) return out;
    let pos = 0;
    let num = 0;
    for (let i = 0; i < rle.length && pos < total; i++) {
      const code = rle.charCodeAt(i);
      if (code >= 48 && code <= 57) {
        num = num * 10 + (code - 48);
      } else {
        const ci = SYM.indexOf(rle[i]);
        const run = Math.min(total - pos, num > 0 ? num : 1);
        num = 0;
        if (ci >= 0) {
          for (let k = 0; k < run; k++) out[pos++] = ci;
        }
      }
    }
    return out;
  }

  function encodeGrid(grid, size) {
    const sz = validSize(size);
    const total = sz * sz;
    const pal = [];
    const idxMap = Object.create(null);
    const indices = new Uint8Array(total);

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
    return { pal, px: encodeIndices(indices) };
  }

  function decodeGrid(pal, px, size) {
    const sz = validSize(size);
    const total = sz * sz;
    const cleanPal = Array.isArray(pal) && pal.length
      ? pal.slice(0, SYM.length).map((c) => normHex(c))
      : ['#faf7f0'];
    const indices = decodeIndices(px, total);
    const out = new Array(total);
    for (let i = 0; i < total; i++) {
      out[i] = cleanPal[indices[i]] || cleanPal[0];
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
      grid = decodeGrid(gridOrArt.pal, gridOrArt.px, sz);
    }
    const dim = sz * pixelScale;
    if (canvas.width !== dim) canvas.width = dim;
    if (canvas.height !== dim) canvas.height = dim;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < sz; y++) {
      const row = y * sz;
      for (let x = 0; x < sz; x++) {
        ctx.fillStyle = grid[row + x];
        ctx.fillRect(x * pixelScale, y * pixelScale, pixelScale, pixelScale);
      }
    }
  }

  /* ------------------------------------------------------------------------
     Multi-Frame Pixel Video Codec (shared palette + array of RLE frames)
     ------------------------------------------------------------------------ */

  function encodeVideo(frameGrids, size) {
    const sz = validSize(size);
    const total = sz * sz;
    const pal = [];
    const idxMap = Object.create(null);
    const frames = [];

    for (const fg of frameGrids) {
      const indices = new Uint8Array(total);
      for (let i = 0; i < total; i++) {
        const hex = normHex(fg[i]);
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
      frames.push(encodeIndices(indices));
    }
    return { pal, frames };
  }

  function decodeVideoFrames(pal, frames, size) {
    const sz = validSize(size);
    if (!Array.isArray(frames) || !frames.length) return [new Array(sz * sz).fill('#1b1e2e')];
    return frames.map((rle) => decodeGrid(pal, rle, sz));
  }

  /* ------------------------------------------------------------------------
     3D Voxel Sculpture Codec & True Isometric Turntable Shaded Renderer
     voxels[y * 64 + z * 8 + x] = '' (empty) or '#rrggbb'
     ------------------------------------------------------------------------ */

  function encodeVoxels(voxels) {
    const N = VOXEL_SIZE;
    const total = N * N * N;
    const pal = []; // pal[0] is reserved for empty air implicitly (SYM[0] = 'A' -> empty!)
    const idxMap = Object.create(null);
    const indices = new Uint8Array(total);

    for (let i = 0; i < total; i++) {
      const raw = voxels[i];
      if (!raw) {
        indices[i] = 0;
        continue;
      }
      const hex = normHex(raw);
      let ci = idxMap[hex];
      if (ci === undefined) {
        if (pal.length < SYM.length - 1) {
          pal.push(hex);
          ci = pal.length; // 1-based!
          idxMap[hex] = ci;
        } else {
          ci = nearestColorIndex(hex, pal) + 1;
        }
      }
      indices[i] = ci;
    }
    return { pal, vx: encodeIndices(indices) };
  }

  function decodeVoxels(pal, vx) {
    const N = VOXEL_SIZE;
    const total = N * N * N;
    const cleanPal = Array.isArray(pal) ? pal.slice(0, SYM.length - 1).map((c) => normHex(c)) : [];
    const indices = decodeIndices(vx, total);
    const out = new Array(total).fill('');
    for (let i = 0; i < total; i++) {
      const ci = indices[i];
      if (ci > 0 && cleanPal[ci - 1]) out[i] = cleanPal[ci - 1];
    }
    return out;
  }

  function countVoxels(voxels) {
    let n = 0;
    for (let i = 0; i < voxels.length; i++) if (voxels[i]) n++;
    return n;
  }

  /**
   * Render an 8x8x8 3D voxel sculpture at turntable yaw angle (radians) with
   * true painter's depth sorting, directional 3-face lighting & soft plinth shadow.
   */
  function renderSculptureToCanvas(canvas, voxelsOrArt, yawRad = 0.65, bgFill = null) {
    const voxels = Array.isArray(voxelsOrArt)
      ? voxelsOrArt
      : decodeVoxels(voxelsOrArt.pal, voxelsOrArt.vx);
    const N = VOXEL_SIZE;
    const W = canvas.width;
    const H = canvas.height;
    const ctx = canvas.getContext('2d');

    if (bgFill) {
      ctx.fillStyle = bgFill;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.clearRect(0, 0, W, H);
    }

    const pitch = 0.48; // ~27.5 deg gallery viewing angle
    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const scale = Math.min(W, H) / 13.6;
    const cx = W * 0.5;
    const cy = H * 0.72;

    function proj(wx, wy, wz) {
      // Rotate around Y (vertical) axis
      const rx = wx * cosY - wz * sinY;
      const rz = wx * sinY + wz * cosY;
      // Tilt by pitch
      const sx = cx + rx * scale;
      const sy = cy - (wy * cosP - rz * sinP) * scale;
      const depth = rz * cosP + wy * sinP;
      return [sx, sy, depth];
    }

    // Soft ambient floor shadow ellipse on top of marble pedestal
    ctx.save();
    ctx.fillStyle = 'rgba(34, 26, 18, 0.14)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + scale * 0.55, scale * 3.4, scale * 1.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const half = (N - 1) / 2;
    const cubes = [];
    for (let y = 0; y < N; y++) {
      for (let z = 0; z < N; z++) {
        for (let x = 0; x < N; x++) {
          const hex = voxels[y * N * N + z * N + x];
          if (!hex) continue;
          const wx = x - half;
          const wy = y + 0.5;
          const wz = z - half;
          const p = proj(wx, wy, wz);
          cubes.push({ x, y, z, wx, wy, wz, hex, depth: p[2] });
        }
      }
    }

    // Back-to-front painter's sort
    cubes.sort((a, b) => a.depth - b.depth);

    const hasVox = (x, y, z) => {
      if (x < 0 || y < 0 || z < 0 || x >= N || y >= N || z >= N) return false;
      return Boolean(voxels[y * N * N + z * N + x]);
    };

    // Outward face descriptors: normal, 4 local corner offsets, lighting multiplier
    const faces = [
      { n: [0, 1, 0], shade: 1.12, c: [[-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]] }, // +Y top
      { n: [1, 0, 0], shade: 0.92, c: [[0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [0.5, -0.5, 0.5]] }, // +X
      { n: [-1, 0, 0], shade: 0.78, c: [[-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-0.5, -0.5, -0.5]] }, // -X
      { n: [0, 0, 1], shade: 0.98, c: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]] }, // +Z
      { n: [0, 0, -1], shade: 0.72, c: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]] }, // -Z
    ];

    // Camera view direction in rotated space is (0, +sinP, +cosP) looking toward origin
    for (const q of cubes) {
      for (const f of faces) {
        if (hasVox(q.x + f.n[0], q.y + f.n[1], q.z + f.n[2])) continue;
        // Rotate normal into camera space to backface-cull cleanly
        const rnx = f.n[0] * cosY - f.n[2] * sinY;
        const rnz = f.n[0] * sinY + f.n[2] * cosY;
        const viewDot = rnz * cosP + f.n[1] * sinP;
        if (viewDot <= -0.02) continue;

        // Dynamic light direction from top-front-left museum spotlight
        const light = Math.max(0.62, Math.min(1.16, 0.84 + f.n[1] * 0.24 - rnx * 0.14 + rnz * 0.08));
        ctx.fillStyle = shadeHex(q.hex, light);
        ctx.strokeStyle = shadeHex(q.hex, light * 0.86);
        ctx.lineWidth = Math.max(0.6, scale * 0.04);

        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const [ox, oy, oz] = f.c[k];
          const [sx, sy] = proj(q.wx + ox, q.wy + oy, q.wz + oz);
          if (k === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  /* ------------------------------------------------------------------------
     Interpretive Art Renderers:
       A) Expressive Mixed-Media Vector Ops (brush, watercolor, spray, shapes)
       B) Live Kinetic Light Installations (6 procedural animated artworks)
     ------------------------------------------------------------------------ */

  function seededRand(seed) {
    let s = (seed | 0) || 1337;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      return ((s >>> 0) / 4294967296);
    };
  }

  function renderExpressiveToCanvas(canvas, data) {
    const W = canvas.width;
    const H = canvas.height;
    const ctx = canvas.getContext('2d');
    const bg = normHex(data && data.bg, '#faf7f0');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const ops = Array.isArray(data && data.ops) ? data.ops : [];
    for (const op of ops) {
      if (!op || !op.t) continue;
      const col = normHex(op.c, '#1b1a1d');
      const alpha = typeof op.a === 'number' ? Math.max(0.05, Math.min(1, op.a)) : 1;
      const w = (Number(op.w) || 0.03) * W;

      ctx.save();
      ctx.globalAlpha = alpha;

      if (op.t === 'brush' || op.t === 'wash') {
        const pts = op.pts || [];
        if (pts.length >= 2) {
          ctx.strokeStyle = col;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.lineWidth = op.t === 'wash' ? w * 2.2 : w;
          if (op.t === 'wash') {
            ctx.globalAlpha = alpha * 0.34;
            ctx.shadowColor = col;
            ctx.shadowBlur = w * 0.9;
          }
          ctx.beginPath();
          ctx.moveTo(pts[0] * W, pts[1] * H);
          for (let i = 2; i < pts.length; i += 2) {
            ctx.lineTo(pts[i] * W, pts[i + 1] * H);
          }
          if (pts.length === 2) {
            ctx.lineTo(pts[0] * W + 0.2, pts[1] * H + 0.2);
          }
          ctx.stroke();
        }
      } else if (op.t === 'spray') {
        const pts = op.pts || [];
        const rnd = seededRand(op.sd || 42);
        ctx.fillStyle = col;
        const rad = w * 1.65;
        for (let i = 0; i < pts.length; i += 2) {
          const cx = pts[i] * W;
          const cy = pts[i + 1] * H;
          for (let k = 0; k < 14; k++) {
            const ang = rnd() * Math.PI * 2;
            const r = Math.sqrt(rnd()) * rad;
            const dot = Math.max(1, (0.004 + rnd() * 0.007) * W);
            ctx.fillRect(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, dot, dot);
          }
        }
      } else if (op.t === 'circle') {
        const cx = (op.x0 + op.x1) * 0.5 * W;
        const cy = (op.y0 + op.y1) * 0.5 * H;
        const rx = Math.max(2, Math.abs(op.x1 - op.x0) * 0.5 * W);
        const ry = Math.max(2, Math.abs(op.y1 - op.y0) * 0.5 * H);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (op.t === 'rect') {
        const x = Math.min(op.x0, op.x1) * W;
        const y = Math.min(op.y0, op.y1) * H;
        const rw = Math.max(2, Math.abs(op.x1 - op.x0) * W);
        const rh = Math.max(2, Math.abs(op.y1 - op.y0) * H);
        ctx.fillStyle = col;
        ctx.fillRect(x, y, rw, rh);
      } else if (op.t === 'tri') {
        const x0 = op.x0 * W, y0 = op.y0 * H;
        const x1 = op.x1 * W, y1 = op.y1 * H;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo((x0 + x1) * 0.5, Math.min(y0, y1));
        ctx.lineTo(Math.max(x0, x1), Math.max(y0, y1));
        ctx.lineTo(Math.min(x0, x1), Math.max(y0, y1));
        ctx.closePath();
        ctx.fill();
      } else if (op.t === 'line') {
        ctx.strokeStyle = col;
        ctx.lineCap = 'round';
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(op.x0 * W, op.y0 * H);
        ctx.lineTo(op.x1 * W, op.y1 * H);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  function renderKineticToCanvas(canvas, cfg, timeSec = 0) {
    const W = canvas.width;
    const H = canvas.height;
    const ctx = canvas.getContext('2d');
    const mode = VALID_KINETICS.has(cfg && cfg.mode) ? cfg.mode : 'waves';
    const pal = Array.isArray(cfg && cfg.pal) && cfg.pal.length >= 3
      ? cfg.pal.map((c) => normHex(c))
      : ['#1b2f4d', '#c84b31', '#f6d55c', '#66c2b4'];
    const speed = Math.max(0.2, Math.min(3, Number(cfg && cfg.speed) || 1));
    const density = Math.max(3, Math.min(18, Number(cfg && cfg.density) || 8));
    const seed = (Number(cfg && cfg.seed) || 17) | 0;
    const t = timeSec * speed;

    ctx.fillStyle = pal[0];
    ctx.fillRect(0, 0, W, H);

    if (mode === 'waves') {
      const bands = Math.round(density);
      for (let b = 0; b < bands; b++) {
        const frac = (b + 1) / (bands + 1);
        ctx.fillStyle = pal[1 + (b % (pal.length - 1))];
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += Math.max(4, W / 36)) {
          const nx = x / W;
          const y =
            H * frac +
            Math.sin(nx * Math.PI * (2 + (b % 3)) + t * (0.9 + b * 0.14) + seed + b) * (H * 0.085) +
            Math.cos(nx * Math.PI * 3.5 - t * 0.7 + b * 1.7) * (H * 0.035);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (mode === 'orbits') {
      const rings = Math.round(density);
      const cx = W * 0.5;
      const cy = H * 0.5;
      for (let i = 0; i < rings; i++) {
        const r = (W * 0.1) + (i / Math.max(1, rings - 1)) * (W * 0.36);
        const col = pal[1 + (i % (pal.length - 1))];
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = Math.max(1.2, W * 0.008);
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * (0.58 + 0.25 * Math.sin(t * 0.4 + i)), t * 0.18 * (i % 2 ? 1 : -1) + i, 0, Math.PI * 2);
        ctx.stroke();

        const ang = t * (0.7 + i * 0.16) * (i % 2 ? 1 : -1) + seed + i * 1.4;
        const ox = cx + Math.cos(ang) * r;
        const oy = cy + Math.sin(ang) * r * (0.58 + 0.25 * Math.sin(t * 0.4 + i));
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(ox, oy, Math.max(2.8, W * 0.028), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (mode === 'constellation') {
      const rnd = seededRand(seed * 97 + 13);
      const count = Math.round(density * 2.2);
      const pts = [];
      for (let i = 0; i < count; i++) {
        const bx = 0.1 + rnd() * 0.8;
        const by = 0.1 + rnd() * 0.8;
        const ph = rnd() * Math.PI * 2;
        const r = 0.03 + rnd() * 0.05;
        pts.push({
          x: (bx + Math.cos(t * 0.65 + ph) * r) * W,
          y: (by + Math.sin(t * 0.55 + ph * 1.3) * r) * H,
          col: pal[1 + (i % (pal.length - 1))],
        });
      }
      const maxD = W * 0.34;
      ctx.lineWidth = Math.max(1, W * 0.006);
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
          if (d < maxD) {
            ctx.strokeStyle = pts[i].col;
            ctx.globalAlpha = (1 - d / maxD) * 0.55;
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[j].x, pts[j].y);
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;
      for (const p of pts) {
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(2.2, W * 0.018), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mode === 'pendulum') {
      const a = 2 + (Math.abs(seed) % 4);
      const b = 3 + (Math.round(density) % 4);
      ctx.lineWidth = Math.max(1.5, W * 0.012);
      for (let layer = 0; layer < pal.length - 1; layer++) {
        ctx.strokeStyle = pal[1 + layer];
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
          const u = (i / 180) * Math.PI * 2;
          const x = W * (0.5 + 0.37 * Math.sin(a * u + t * 0.55 + layer * 0.6));
          const y = H * (0.5 + 0.37 * Math.sin(b * u - t * 0.4 + layer * 0.9));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (mode === 'mosaic') {
      const cells = Math.max(5, Math.min(14, Math.round(density)));
      const cw = W / cells;
      const ch = H / cells;
      for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
          const v = Math.sin(x * 0.7 + t + seed) + Math.cos(y * 0.7 - t * 0.8) + Math.sin((x + y) * 0.4 + t * 0.5);
          const ci = Math.floor(((v + 3) / 6) * pal.length) % pal.length;
          ctx.fillStyle = pal[Math.abs(ci)];
          const pad = cw * 0.1;
          ctx.fillRect(x * cw + pad, y * ch + pad, cw - pad * 2, ch - pad * 2);
        }
      }
    } else if (mode === 'aurora') {
      const ribbons = Math.max(3, Math.min(10, Math.round(density * 0.6)));
      for (let r = 0; r < ribbons; r++) {
        const col = pal[1 + (r % (pal.length - 1))];
        const yBase = H * (0.22 + (r / ribbons) * 0.56);
        const grad = ctx.createLinearGradient(0, yBase - H * 0.22, 0, yBase + H * 0.22);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.5, col);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.moveTo(0, yBase + H * 0.2);
        for (let x = 0; x <= W; x += Math.max(5, W / 28)) {
          const wave = Math.sin((x / W) * 4.5 + t * (0.7 + r * 0.15) + seed + r * 2) * (H * 0.11);
          ctx.lineTo(x, yBase + wave);
        }
        ctx.lineTo(W, yBase + H * 0.25);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  /**
   * Unified snapshot / frame renderer for ANY exhibit kind!
   */
  function renderExhibitFrame(canvas, work, { timeSec = 0, yawRad = 0.65, frameIdx = null, bgFill = null } = {}) {
    const kind = validKind(work.kind);
    if (kind === 'sculpture') {
      renderSculptureToCanvas(canvas, work, yawRad, bgFill);
    } else if (kind === 'video') {
      const sz = validSize(work.sz);
      const frames = decodeVideoFrames(work.pal, work.frames, sz);
      const fps = Math.max(2, Math.min(12, Number(work.fps) || 5));
      const idx = frameIdx != null ? ((frameIdx % frames.length) + frames.length) % frames.length : Math.floor(timeSec * fps) % frames.length;
      const scale = Math.max(4, Math.floor(canvas.width / sz));
      renderToCanvas(canvas, frames[idx], scale);
    } else if (kind === 'interpretive') {
      if (work.interpMode === 'kinetic' && work.kinetic) {
        renderKineticToCanvas(canvas, work.kinetic, timeSec);
      } else {
        renderExpressiveToCanvas(canvas, work.expr || {});
      }
    } else {
      const sz = validSize(work.sz);
      const scale = Math.max(4, Math.floor(canvas.width / sz));
      renderToCanvas(canvas, work, scale);
    }
  }

  function exportPngDataUrl(work, targetPx = 512) {
    const c = document.createElement('canvas');
    c.width = targetPx;
    c.height = targetPx;
    renderExhibitFrame(c, work, {
      timeSec: 0,
      yawRad: 0.65,
      bgFill: work.kind === 'sculpture' ? '#f5f1e8' : null,
    });
    return c.toDataURL('image/png');
  }

  /* ------------------------------------------------------------------------
     Handcrafted Multi-Medium Demo Museum Collection (?demo=N ONLY!)
     Showcases Wall Painting, Easel Painting, 3D Sculptures, Pixel Video,
     Expressive Interpretive Art, and Kinetic Light Installation!
     ------------------------------------------------------------------------ */

  function fromAscii(rows, legend) {
    const sz = rows.length;
    const grid = [];
    for (let y = 0; y < sz; y++) {
      const line = rows[y].padEnd(sz, '.');
      for (let x = 0; x < sz; x++) grid.push(legend[line[x]] || legend['.'] || '#faf7f0');
    }
    return { sz, ...encodeGrid(grid, sz) };
  }

  function buildDemoSculpture(type) {
    const N = VOXEL_SIZE;
    const v = new Array(N * N * N).fill('');
    const set = (x, y, z, c) => {
      if (x >= 0 && y >= 0 && z >= 0 && x < N && y < N && z < N) v[y * 64 + z * 8 + x] = c;
    };

    if (type === 'arch') {
      // Modernist Carrara marble & gilded gold museum arch
      for (let z = 3; z <= 4; z++) {
        for (let x = 1; x <= 6; x++) set(x, 0, z, '#ece7dc');
        for (let y = 1; y <= 5; y++) {
          set(1, y, z, '#ece7dc');
          set(2, y, z, '#ece7dc');
          set(5, y, z, '#ece7dc');
          set(6, y, z, '#ece7dc');
        }
        for (let x = 2; x <= 5; x++) set(x, 6, z, '#ece7dc');
        set(3, 7, z, '#dfb44b');
        set(4, 7, z, '#dfb44b');
      }
      // Floating gilded orb in center of arch
      set(3, 3, 3, '#dfb44b');
      set(4, 3, 3, '#dfb44b');
      set(3, 3, 4, '#dfb44b');
      set(4, 3, 4, '#dfb44b');
      set(3, 4, 3, '#dfb44b');
      set(4, 4, 3, '#dfb44b');
      set(3, 4, 4, '#dfb44b');
      set(4, 4, 4, '#dfb44b');
    } else {
      // Potted Bonsai Terracotta & Celadon Jade Tree Sculpture
      for (let x = 2; x <= 5; x++) {
        for (let z = 2; z <= 5; z++) {
          set(x, 0, z, '#c86a4b');
          set(x, 1, z, '#c86a4b');
        }
      }
      for (let y = 2; y <= 4; y++) {
        set(3, y, 3, '#7d4427');
        set(4, y, 4, '#7d4427');
      }
      for (let y = 4; y <= 6; y++) {
        for (let x = 1; x <= 6; x++) {
          for (let z = 1; z <= 6; z++) {
            const d = Math.hypot(x - 3.5, (y - 5.2) * 1.4, z - 3.5);
            if (d < 2.4) set(x, y, z, (x + y + z) % 3 === 0 ? '#63a68c' : '#4d8b55');
          }
        }
      }
      set(3, 7, 3, '#9eb83b');
      set(4, 7, 4, '#9eb83b');
    }
    return encodeVoxels(v);
  }

  function buildDemoVideo() {
    // 6-frame looping Rising Sun & Gentle Waves pixel film (16x16)
    const frames = [];
    for (let f = 0; f < 6; f++) {
      const g = new Array(256).fill('#1b2f4d');
      const sunY = 9 - Math.round(Math.sin((f / 6) * Math.PI) * 5);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (y < 10) {
            g[y * 16 + x] = y < 4 ? '#1b2f4d' : y < 7 ? '#7b4b7a' : '#e86a46';
            if (Math.hypot(x - 7.5, y - sunY) < 2.6) g[y * 16 + x] = '#f6d55c';
          } else {
            const wave = ((x + f * 2 + y) % 5 === 0);
            g[y * 16 + x] = wave ? '#f6d55c' : y % 2 === 0 ? '#26547c' : '#1b2f4d';
          }
        }
      }
      frames.push(g);
    }
    return { sz: 16, fps: 5, ...encodeVideo(frames, 16) };
  }

  function buildDemoWorks(count = 7) {
    const now = Date.now();
    const lighthouse = fromAscii(
      [
        'ssssssssssssssss', 'ssssssssssyyssss', 'sssssssyyyyyysss', 'ssssssyyyyyyysss',
        'sssssggyyggsssss', 'ssssssgrrgssssss', 'ssssssgwwgssssss', 'ssssssgrrgssssss',
        'ssssssgwwgssssss', 'sssssgrrrrgsssss', 'sssssgwwwwgsssss', 'ddddgddddddgdddd',
        'bbbbbbbbbbbbbbbb', 'bbbbbllllbbbbbbb', 'bbbbbbbbbblllbbb', 'bbbbbbbbbbbbbbbb',
      ],
      { s: '#1b2f4d', y: '#f6d55c', g: '#3e3a42', r: '#c84b31', w: '#faf7f0', d: '#4a2511', b: '#26547c', l: '#9ec5f8' }
    );
    const cat = fromAscii(
      [
        '............', '.o........o.', '.opo....opo.', '.oooooooooo.',
        '.ooooddoooo.', '.oobooooboo.', '.ooooppoooo.', '..oowwwwoo..',
        '.oooooooooo.', '..oooooomm..', '...cc..cc...', '............',
      ],
      { '.': '#faf7f0', o: '#e86a46', d: '#c84b31', p: '#e49ab0', b: '#1b1a1d', w: '#ffffff', m: '#f4a259', c: '#dad5cc' }
    );
    const archVox = buildDemoSculpture('arch');
    const bonsaiVox = buildDemoSculpture('bonsai');
    const vid = buildDemoVideo();

    const list = [
      {
        kind: 'painting',
        display: 'wall',
        title: 'Harbor Lighthouse',
        artist: 'Clara',
        note: 'Hung large on the west wall — a foggy evening walk along the Pacific headlands.',
        frame: 'gold',
        ...lighthouse,
      },
      {
        kind: 'painting',
        display: 'easel',
        title: 'Marmalade Study',
        artist: 'Milo',
        note: 'A tiny 12×12 study resting on a studio oak easel.',
        frame: 'oak',
        ...cat,
      },
      {
        kind: 'sculpture',
        display: 'pedestal',
        title: 'Sun Inside Arch',
        artist: 'Elena',
        note: 'Carrara marble portal holding a suspended gilded sphere.',
        frame: 'ivory',
        ...archVox,
      },
      {
        kind: 'video',
        display: 'screen',
        title: 'Tide & Dawn (Loop)',
        artist: 'Kenji',
        note: 'Six-frame twilight loop of the sun breathing over gentle water.',
        frame: 'ebony',
        ...vid,
      },
      {
        kind: 'interpretive',
        display: 'wall',
        interpMode: 'kinetic',
        title: 'Breathing Horizon',
        artist: 'Sora',
        note: 'Interpretive light study — memory moves in overlapping currents rather than straight lines.',
        frame: 'ebony',
        pal: ['#1b2f4d', '#c84b31', '#f4a259', '#66c2b4'],
        kinetic: { mode: 'waves', pal: ['#1b2f4d', '#c84b31', '#f4a259', '#66c2b4'], speed: 1.0, density: 7, seed: 23 },
      },
      {
        kind: 'sculpture',
        display: 'pedestal',
        title: 'Winter Bonsai',
        artist: 'June',
        note: 'Terracotta basin sculpted layer by layer with celadon leaves.',
        frame: 'oak',
        ...bonsaiVox,
      },
      {
        kind: 'interpretive',
        display: 'easel',
        interpMode: 'expressive',
        title: 'Silence in Ochre',
        artist: 'Nadia',
        note: 'Watercolor washes and geometric balance — painted without lifting the brush.',
        frame: 'terracotta',
        pal: ['#faf7f0', '#c84b31', '#f4a259', '#1b2f4d', '#275942'],
        expr: {
          bg: '#faf7f0',
          ops: [
            { t: 'circle', c: '#f4a259', a: 0.72, x0: 0.24, y0: 0.16, x1: 0.74, y1: 0.66 },
            { t: 'wash', c: '#388697', a: 0.9, w: 0.08, pts: [0.12, 0.62, 0.34, 0.56, 0.62, 0.66, 0.88, 0.58] },
            { t: 'tri', c: '#1b2f4d', a: 0.88, x0: 0.18, y0: 0.52, x1: 0.62, y1: 0.88 },
            { t: 'line', c: '#c84b31', a: 0.95, w: 0.025, x0: 0.14, y0: 0.78, x1: 0.86, y1: 0.28 },
            { t: 'spray', c: '#f6d55c', a: 0.85, w: 0.06, sd: 11, pts: [0.68, 0.34, 0.72, 0.40] },
          ],
        },
      },
    ];

    const out = [];
    for (let i = 0; i < count; i++) {
      const spec = list[i % list.length];
      out.push({
        id: `demo_${i + 1}`,
        n: i + 1,
        ts: now - (count - i) * 3600 * 1000 * 4,
        ...spec,
      });
    }
    return out;
  }

  return {
    VALID_SIZES,
    VOXEL_SIZE,
    CURATED_PALETTE,
    SCULPT_MATERIALS,
    CANVAS_BGS,
    FRAMES,
    KINETIC_MODES,
    normHex,
    validSize,
    validFrame,
    validKind,
    validDisplay,
    encodeGrid,
    decodeGrid,
    isBlankGrid,
    renderToCanvas,
    encodeVideo,
    decodeVideoFrames,
    encodeVoxels,
    decodeVoxels,
    countVoxels,
    renderSculptureToCanvas,
    renderExpressiveToCanvas,
    renderKineticToCanvas,
    renderExhibitFrame,
    exportPngDataUrl,
    buildDemoWorks,
  };
})();
