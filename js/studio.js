/* ==========================================================================
   js/studio.js — Unified 4-Medium Museum Creator Studio
   1. Painting (Big on Wall 16/24/32 or Small on Easel 12/16)
   2. 3D Sculpture (8x8x8 layer-by-layer voxel sculptor + interactive 3D spin)
   3. Video (16x16 multi-frame pixel animator with onion-skinning & live loop)
   4. Interpretive (Expressive Brush/Watercolor/Spray/Shapes & Kinetic Light)
   ========================================================================== */

window.PixelStudio = (() => {
  const Codec = window.PixelCodec;

  function createStudio(hooks = {}) {
    const el = {
      modal: document.getElementById('studio-modal'),
      closeBtn: document.getElementById('studio-close-btn'),
      cancelBtn: document.getElementById('studio-cancel-btn'),
      mediumTabs: document.getElementById('medium-tabs'),

      panePixel: document.getElementById('pane-pixel'),
      paneSculpture: document.getElementById('pane-sculpture'),
      paneInterpretive: document.getElementById('pane-interpretive'),

      paintingDisplayGroup: document.getElementById('painting-display-group'),
      paintingDisplaySeg: document.getElementById('painting-display-seg'),
      paintingSizeGroup: document.getElementById('painting-size-group'),
      sizePills: document.getElementById('size-pills'),
      videoFpsGroup: document.getElementById('video-fps-group'),
      videoFpsSlider: document.getElementById('video-fps-slider'),
      videoFpsVal: document.getElementById('video-fps-val'),
      onionSkinBtn: document.getElementById('onion-skin-btn'),
      videoTimeline: document.getElementById('video-timeline'),
      timelineFrames: document.getElementById('timeline-frames'),
      vidAddFrameBtn: document.getElementById('vid-add-frame-btn'),
      vidDupFrameBtn: document.getElementById('vid-dup-frame-btn'),
      vidDelFrameBtn: document.getElementById('vid-del-frame-btn'),

      pixelToolBar: document.getElementById('pixel-tool-bar'),
      toggleMirrorBtn: document.getElementById('toggle-mirror-btn'),
      toggleGridBtn: document.getElementById('toggle-grid-btn'),
      undoBtn: document.getElementById('undo-btn'),
      redoBtn: document.getElementById('redo-btn'),
      clearCanvasBtn: document.getElementById('clear-canvas-btn'),
      studioCanvas: document.getElementById('studio-canvas'),
      mirrorAxis: document.getElementById('mirror-axis'),

      sculptLayerPills: document.getElementById('sculpt-layer-pills'),
      sculptLayerLabel: document.getElementById('sculpt-layer-label'),
      sculptSliceCanvas: document.getElementById('sculpt-slice-canvas'),
      sculptCopyBelowBtn: document.getElementById('sculpt-copy-below-btn'),
      sculptMirrorBtn: document.getElementById('sculpt-mirror-btn'),
      sculptPresetBtn: document.getElementById('sculpt-preset-btn'),
      sculptClearBtn: document.getElementById('sculpt-clear-btn'),
      sculptMaterialChips: document.getElementById('sculpt-material-chips'),

      interpModeSeg: document.getElementById('interp-mode-seg'),
      interpDisplaySeg: document.getElementById('interp-display-seg'),
      interpExprPane: document.getElementById('interp-expressive-pane'),
      interpKineticPane: document.getElementById('interp-kinetic-pane'),
      exprToolBar: document.getElementById('expr-tool-bar'),
      exprSizeSlider: document.getElementById('expr-size-slider'),
      exprUndoBtn: document.getElementById('expr-undo-btn'),
      exprClearBtn: document.getElementById('expr-clear-btn'),
      exprCanvas: document.getElementById('expr-canvas'),

      kineticModes: document.getElementById('kinetic-modes'),
      kineticSpeed: document.getElementById('kinetic-speed'),
      kineticDensity: document.getElementById('kinetic-density'),
      kineticSeedBtn: document.getElementById('kinetic-seed-btn'),
      kineticPalSlots: document.getElementById('kinetic-pal-slots'),
      kineticCanvas: document.getElementById('kinetic-canvas'),

      sharedPalettePanel: document.getElementById('shared-palette-panel'),
      activeSwatch: document.getElementById('active-color-swatch'),
      activeHex: document.getElementById('active-color-hex'),
      customColorInput: document.getElementById('custom-color-input'),
      bgPicker: document.getElementById('bg-picker'),
      paletteGrid: document.getElementById('palette-grid'),

      previewEyebrow: document.getElementById('preview-eyebrow'),
      previewMount: document.getElementById('preview-mount'),
      previewFrameShell: document.getElementById('preview-frame-shell'),
      previewCanvas: document.getElementById('preview-canvas'),
      previewEaselLegs: document.getElementById('preview-easel-legs'),
      previewPedestalBase: document.getElementById('preview-pedestal-base'),
      previewTitle: document.getElementById('preview-title'),
      previewSig: document.getElementById('preview-sig'),

      frameFieldGroup: document.getElementById('frame-field-group'),
      frameChoices: document.getElementById('frame-choices'),
      publishForm: document.getElementById('publish-form'),
      titleInput: document.getElementById('art-title-input'),
      artistInput: document.getElementById('art-artist-input'),
      noteInput: document.getElementById('art-note-input'),
      publishBtn: document.getElementById('publish-btn'),
    };

    const pCtx = el.studioCanvas.getContext('2d');
    const sCtx = el.sculptSliceCanvas.getContext('2d');

    // Shared state
    let medium = 'painting'; // painting | sculpture | video | interpretive
    let color = '#1b1a1d';
    let bgColor = Codec.CANVAS_BGS[0].hex;
    let frame = 'oak';
    let publishing = false;
    let animRaf = null;

    // 1. Painting state
    let paintingDisplay = 'wall'; // wall | easel
    let gridSize = 16;
    let pixelGrid = new Array(16 * 16).fill(bgColor);
    let pixelUndo = [];
    let pixelRedo = [];
    let pixelTool = 'pencil';
    let mirrorX = false;
    let showGrid = true;
    let isDrawing = false;
    let drawTool = 'pencil';
    let lastCell = null;
    let lineStart = null;
    let lineHover = null;
    let hoverCell = null;

    // 2. Sculpture state (8x8x8)
    let voxels = new Array(512).fill('');
    let sculptLayer = 0; // 0..7
    let sculptMirror = false;
    let sculptYaw = 0.65;
    let sculptDraggingPreview = false;
    let sculptDragStartX = 0;
    let sculptPresetIdx = 0;
    let sculptDrawing = false;
    let sculptEraseMode = false;

    // 3. Video state (16x16 x 1..12 frames)
    let videoFrames = [new Array(256).fill('#1b2f4d')];
    let videoFrameIdx = 0;
    let videoFps = 5;
    let onionSkin = true;

    // 4. Interpretive state
    let interpMode = 'expressive'; // expressive | kinetic
    let interpDisplay = 'wall';
    let exprTool = 'brush';
    let exprSize = 4;
    let exprOps = [];
    let exprActiveOp = null;
    let exprDragging = false;

    let kineticCfg = {
      mode: 'waves',
      pal: ['#1b2f4d', '#c84b31', '#f6d55c', '#66c2b4'],
      speed: 1.0,
      density: 8,
      seed: 17,
    };
    let activeKineticSlot = 1;

    /* ----------------------------------------------------------------------
       Helpers for Active Pixel Grid (shared cleanly between Painting & Video)
       ---------------------------------------------------------------------- */

    function curGridSize() {
      return medium === 'video' ? 16 : gridSize;
    }

    function curGrid() {
      return medium === 'video' ? videoFrames[videoFrameIdx] : pixelGrid;
    }

    function setCurGrid(next) {
      if (medium === 'video') videoFrames[videoFrameIdx] = next;
      else pixelGrid = next;
    }

    function pushPixelUndo() {
      pixelUndo.push({ m: medium, fi: videoFrameIdx, g: curGrid().slice() });
      if (pixelUndo.length > 50) pixelUndo.shift();
      pixelRedo = [];
      syncHistoryBtns();
    }

    function undoPixel() {
      if (!pixelUndo.length) return;
      const prev = pixelUndo.pop();
      if (prev.m !== medium) return;
      pixelRedo.push({ m: medium, fi: videoFrameIdx, g: curGrid().slice() });
      if (medium === 'video' && videoFrames[prev.fi]) {
        videoFrameIdx = prev.fi;
        videoFrames[videoFrameIdx] = prev.g;
        renderVideoTimeline();
      } else {
        pixelGrid = prev.g;
      }
      syncHistoryBtns();
      renderActiveWorkspace();
    }

    function redoPixel() {
      if (!pixelRedo.length) return;
      const nxt = pixelRedo.pop();
      if (nxt.m !== medium) return;
      pixelUndo.push({ m: medium, fi: videoFrameIdx, g: curGrid().slice() });
      if (medium === 'video' && videoFrames[nxt.fi]) {
        videoFrameIdx = nxt.fi;
        videoFrames[videoFrameIdx] = nxt.g;
        renderVideoTimeline();
      } else {
        pixelGrid = nxt.g;
      }
      syncHistoryBtns();
      renderActiveWorkspace();
    }

    function syncHistoryBtns() {
      el.undoBtn.disabled = !pixelUndo.some((u) => u.m === medium);
      el.redoBtn.disabled = !pixelRedo.some((u) => u.m === medium);
    }

    /* ----------------------------------------------------------------------
       Medium Switching & Preview Mount Styling
       ---------------------------------------------------------------------- */

    function setMedium(next) {
      medium = Codec.validKind(next);
      el.mediumTabs.querySelectorAll('.medium-tab').forEach((t) => {
        const act = t.dataset.medium === medium;
        t.classList.toggle('active', act);
        t.setAttribute('aria-selected', String(act));
      });

      const isPix = medium === 'painting' || medium === 'video';
      el.panePixel.hidden = !isPix;
      el.paneSculpture.hidden = medium !== 'sculpture';
      el.paneInterpretive.hidden = medium !== 'interpretive';

      // Subbars inside pixel pane
      el.paintingDisplayGroup.hidden = medium !== 'painting';
      el.paintingSizeGroup.hidden = medium !== 'painting';
      el.videoFpsGroup.hidden = medium !== 'video';
      el.videoTimeline.hidden = medium !== 'video';

      // Frame selector hidden for sculpture (pedestal) and video (cinema monitor)
      el.frameFieldGroup.hidden = medium === 'sculpture' || medium === 'video';

      // Paper bg picker only relevant for painting & expressive art
      el.bgPicker.hidden = medium === 'sculpture' || (medium === 'interpretive' && interpMode === 'kinetic');

      if (medium === 'sculpture') {
        setColor('#ece7dc'); // marble default
      }
      if (medium === 'video') {
        renderVideoTimeline();
      }

      syncPreviewMount();
      syncHistoryBtns();
      renderActiveWorkspace();
    }

    function syncPreviewMount() {
      let disp = 'wall';
      let label = 'Big Wall Painting';
      if (medium === 'sculpture') {
        disp = 'pedestal';
        label = '3D Sculpture on Marble Pedestal (Drag to spin)';
      } else if (medium === 'video') {
        disp = 'screen';
        label = `Looping Cinema Screen · ${videoFrames.length} frames @ ${videoFps} fps`;
      } else if (medium === 'painting') {
        disp = paintingDisplay;
        label = disp === 'easel' ? 'Small Painting on Oak Easel' : 'Large Framed Wall Painting';
      } else if (medium === 'interpretive') {
        disp = interpDisplay;
        const kindTxt = interpMode === 'kinetic' ? 'Kinetic Light' : 'Interpretive Art';
        label = disp === 'easel' ? `${kindTxt} on Oak Easel` : `${kindTxt} on Wall`;
      }

      el.previewEyebrow.textContent = label;
      el.previewMount.className = `preview-mount mount-${disp}`;
      el.previewEaselLegs.hidden = disp !== 'easel';
      el.previewPedestalBase.hidden = disp !== 'pedestal';

      if (disp === 'pedestal') {
        el.previewFrameShell.className = 'preview-sculpture-stage';
      } else if (disp === 'screen') {
        el.previewFrameShell.className = 'cinema-screen-shell preview-frame';
      } else {
        el.previewFrameShell.className = `frame-shell frame-${frame} preview-frame` + (disp === 'easel' ? ' is-easel' : '');
      }
    }

    function setColor(hex) {
      color = Codec.normHex(hex);
      el.activeSwatch.style.background = color;
      el.activeHex.textContent = color;
      el.customColorInput.value = color;
      el.paletteGrid.querySelectorAll('.pal-swatch').forEach((sw) => {
        const m = sw.dataset.hex === color;
        sw.classList.toggle('active', m);
        sw.setAttribute('aria-checked', String(m));
      });
      if (medium === 'interpretive' && interpMode === 'kinetic') {
        kineticCfg.pal[activeKineticSlot] = color;
        renderKineticPalSlots();
      }
    }

    function setFrame(nextFrame) {
      frame = Codec.validFrame(nextFrame);
      el.frameChoices.querySelectorAll('.frame-choice').forEach((btn) => {
        const m = btn.dataset.frame === frame;
        btn.classList.toggle('active', m);
        btn.setAttribute('aria-checked', String(m));
      });
      syncPreviewMount();
    }

    function syncPreviewPlaque() {
      el.previewTitle.textContent = el.titleInput.value.trim() || 'Untitled';
      el.previewSig.textContent = `Signed by ${el.artistInput.value.trim() || 'Anonymous'}`;
    }

    /* ----------------------------------------------------------------------
       Pixel Drawing Engine (Painting + Video)
       ---------------------------------------------------------------------- */

    function bresenham(x0, y0, x1, y1) {
      const pts = [];
      let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
      let sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx - dy;
      let x = x0, y = y0;
      while (true) {
        pts.push([x, y]);
        if (x === x1 && y === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy) { err -= dy; x += sx; }
        if (e2 < dx) { err += dx; y += sy; }
      }
      return pts;
    }

    function setPx(x, y, hex) {
      const sz = curGridSize();
      const g = curGrid();
      if (x < 0 || y < 0 || x >= sz || y >= sz) return;
      g[y * sz + x] = hex;
      if (mirrorX) g[y * sz + (sz - 1 - x)] = hex;
    }

    function floodFill(sx, sy, fillHex) {
      const sz = curGridSize();
      const g = curGrid();
      const target = g[sy * sz + sx];
      if (target === fillHex) return;
      pushPixelUndo();
      const stack = [[sx, sy]];
      const vis = new Uint8Array(sz * sz);
      while (stack.length) {
        const [x, y] = stack.pop();
        if (x < 0 || y < 0 || x >= sz || y >= sz) continue;
        const i = y * sz + x;
        if (vis[i] || g[i] !== target) continue;
        vis[i] = 1;
        g[i] = fillHex;
        stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
      }
      renderActiveWorkspace();
    }

    function renderPixelEditor() {
      const sz = curGridSize();
      const g = curGrid();
      const W = el.studioCanvas.width;
      const cell = W / sz;
      pCtx.imageSmoothingEnabled = false;

      for (let y = 0; y < sz; y++) {
        const row = y * sz;
        for (let x = 0; x < sz; x++) {
          pCtx.fillStyle = g[row + x];
          pCtx.fillRect(Math.floor(x * cell), Math.floor(y * cell), Math.ceil(cell), Math.ceil(cell));
        }
      }

      // Onion skin previous frame in Video mode
      if (medium === 'video' && onionSkin && videoFrameIdx > 0) {
        const prev = videoFrames[videoFrameIdx - 1];
        const prevBg = prev[0];
        pCtx.save();
        pCtx.globalAlpha = 0.28;
        for (let y = 0; y < sz; y++) {
          const row = y * sz;
          for (let x = 0; x < sz; x++) {
            const c = prev[row + x];
            if (c !== prevBg && g[row + x] === g[0]) {
              pCtx.fillStyle = c;
              pCtx.fillRect(Math.floor(x * cell), Math.floor(y * cell), Math.ceil(cell), Math.ceil(cell));
            }
          }
        }
        pCtx.restore();
      }

      if (isDrawing && drawTool === 'line' && lineStart && lineHover) {
        pCtx.fillStyle = color;
        for (const [x, y] of bresenham(lineStart.x, lineStart.y, lineHover.x, lineHover.y)) {
          pCtx.fillRect(Math.floor(x * cell), Math.floor(y * cell), Math.ceil(cell), Math.ceil(cell));
          if (mirrorX) {
            pCtx.fillRect(Math.floor((sz - 1 - x) * cell), Math.floor(y * cell), Math.ceil(cell), Math.ceil(cell));
          }
        }
      }

      if (showGrid) {
        pCtx.strokeStyle = 'rgba(27, 26, 29, 0.10)';
        pCtx.lineWidth = 1;
        pCtx.beginPath();
        for (let i = 1; i < sz; i++) {
          const pos = Math.round(i * cell) + 0.5;
          pCtx.moveTo(pos, 0);
          pCtx.lineTo(pos, W);
          pCtx.moveTo(0, pos);
          pCtx.lineTo(W, pos);
        }
        pCtx.stroke();
      }

      if (hoverCell && !isDrawing) {
        pCtx.strokeStyle = 'rgba(200, 75, 49, 0.72)';
        pCtx.lineWidth = 1.5;
        pCtx.strokeRect(Math.floor(hoverCell.x * cell) + 0.75, Math.floor(hoverCell.y * cell) + 0.75, Math.ceil(cell) - 1.5, Math.ceil(cell) - 1.5);
      }
    }

    function renderVideoTimeline() {
      el.timelineFrames.innerHTML = '';
      videoFrames.forEach((fg, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'frame-thumb-btn' + (idx === videoFrameIdx ? ' active' : '');
        const c = document.createElement('canvas');
        Codec.renderToCanvas(c, fg, 3);
        btn.appendChild(c);
        const lbl = document.createElement('span');
        lbl.textContent = String(idx + 1);
        btn.appendChild(lbl);
        btn.addEventListener('click', () => {
          videoFrameIdx = idx;
          renderVideoTimeline();
          renderPixelEditor();
        });
        el.timelineFrames.appendChild(btn);
      });
      el.vidAddFrameBtn.disabled = videoFrames.length >= 12;
      el.vidDupFrameBtn.disabled = videoFrames.length >= 12;
      el.vidDelFrameBtn.disabled = videoFrames.length <= 1;
      syncPreviewMount();
    }

    /* ----------------------------------------------------------------------
       3D Voxel Sculpture Slice Editor
       ---------------------------------------------------------------------- */

    function renderSculptSlice() {
      const N = Codec.VOXEL_SIZE;
      const W = el.sculptSliceCanvas.width;
      const cell = W / N;
      sCtx.fillStyle = '#f6f2ea';
      sCtx.fillRect(0, 0, W, W);

      // Ghost of layer directly below for effortless 3D alignment!
      if (sculptLayer > 0) {
        for (let z = 0; z < N; z++) {
          for (let x = 0; x < N; x++) {
            const below = voxels[(sculptLayer - 1) * 64 + z * 8 + x];
            if (below) {
              sCtx.save();
              sCtx.globalAlpha = 0.25;
              sCtx.fillStyle = below;
              sCtx.fillRect(x * cell + 3, z * cell + 3, cell - 6, cell - 6);
              sCtx.restore();
            }
          }
        }
      }

      // Active layer blocks
      for (let z = 0; z < N; z++) {
        for (let x = 0; x < N; x++) {
          const hex = voxels[sculptLayer * 64 + z * 8 + x];
          if (hex) {
            sCtx.fillStyle = hex;
            sCtx.fillRect(x * cell + 1, z * cell + 1, cell - 2, cell - 2);
            sCtx.strokeStyle = 'rgba(0,0,0,0.22)';
            sCtx.strokeRect(x * cell + 1.5, z * cell + 1.5, cell - 3, cell - 3);
          }
        }
      }

      // Crisp 8x8 grid
      sCtx.strokeStyle = 'rgba(27, 26, 29, 0.14)';
      sCtx.lineWidth = 1;
      sCtx.beginPath();
      for (let i = 1; i < N; i++) {
        const p = Math.round(i * cell) + 0.5;
        sCtx.moveTo(p, 0);
        sCtx.lineTo(p, W);
        sCtx.moveTo(0, p);
        sCtx.lineTo(W, p);
      }
      sCtx.stroke();

      el.sculptLayerLabel.textContent = sculptLayer === 0 ? 'Layer 1 (Base)' : sculptLayer === 7 ? 'Layer 8 (Top)' : `Layer ${sculptLayer + 1}`;
      el.sculptLayerPills.querySelectorAll('.layer-pill').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.layer) === sculptLayer);
      });
    }

    function setVoxelCell(x, z, erase) {
      const N = Codec.VOXEL_SIZE;
      if (x < 0 || z < 0 || x >= N || z >= N) return;
      const val = erase ? '' : color;
      voxels[sculptLayer * 64 + z * 8 + x] = val;
      if (sculptMirror) voxels[sculptLayer * 64 + z * 8 + (N - 1 - x)] = val;
      renderSculptSlice();
      renderPreviewNow(performance.now() / 1000);
    }

    function loadStarterSculpture() {
      const presets = ['arch', 'tower', 'heart'];
      const pick = presets[sculptPresetIdx++ % presets.length];
      voxels.fill('');
      const set = (x, y, z, c) => { voxels[y * 64 + z * 8 + x] = c; };
      if (pick === 'arch') {
        for (let z = 3; z <= 4; z++) {
          for (let x = 1; x <= 6; x++) set(x, 0, z, '#ece7dc');
          for (let y = 1; y <= 5; y++) { set(1, y, z, '#ece7dc'); set(6, y, z, '#ece7dc'); }
          for (let x = 1; x <= 6; x++) set(x, 5, z, '#ece7dc');
          set(3, 3, z, '#dfb44b'); set(4, 3, z, '#dfb44b');
        }
      } else if (pick === 'tower') {
        for (let y = 0; y < 7; y++) {
          const r = y < 2 ? 2 : y < 5 ? 1 : 0;
          const col = y % 2 === 0 ? '#c86a4b' : '#ece7dc';
          for (let x = 3 - r; x <= 4 + r; x++) for (let z = 3 - r; z <= 4 + r; z++) set(x, y, z, col);
        }
        set(3, 7, 3, '#dfb44b'); set(4, 7, 4, '#dfb44b');
      } else {
        const pts = [[3,1],[4,1],[2,2],[3,2],[4,2],[5,2],[1,3],[2,3],[3,3],[4,3],[5,3],[6,3],[1,4],[2,4],[3,4],[4,4],[5,4],[6,4],[2,5],[5,5]];
        for (const [x, y] of pts) { set(x, y, 3, '#c84b31'); set(x, y, 4, '#c84b31'); }
      }
      renderSculptSlice();
      renderPreviewNow(performance.now() / 1000);
    }

    /* ----------------------------------------------------------------------
       Interpretive Art (Expressive Canvas + Kinetic Light)
       ---------------------------------------------------------------------- */

    function renderExpressive() {
      const ops = exprActiveOp ? [...exprOps, exprActiveOp] : exprOps;
      Codec.renderExpressiveToCanvas(el.exprCanvas, { bg: bgColor, ops });
      el.exprUndoBtn.disabled = exprOps.length === 0;
    }

    function renderKineticPalSlots() {
      el.kineticPalSlots.innerHTML = '';
      kineticCfg.pal.forEach((hex, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'k-pal-slot' + (idx === activeKineticSlot ? ' active' : '');
        btn.style.background = hex;
        btn.title = idx === 0 ? 'Backdrop color' : `Accent ${idx}`;
        btn.addEventListener('click', () => {
          activeKineticSlot = idx;
          renderKineticPalSlots();
          setColor(hex);
        });
        el.kineticPalSlots.appendChild(btn);
      });
    }

    /* ----------------------------------------------------------------------
       Live Museum Preview Renderer & Animation Loop
       ---------------------------------------------------------------------- */

    function renderPreviewNow(tSec) {
      if (medium === 'sculpture') {
        if (el.previewCanvas.width !== 220) { el.previewCanvas.width = 220; el.previewCanvas.height = 220; }
        Codec.renderSculptureToCanvas(el.previewCanvas, voxels, sculptYaw, null);
      } else if (medium === 'video') {
        const idx = Math.floor(tSec * videoFps) % videoFrames.length;
        const scale = Math.max(4, Math.floor(220 / 16));
        Codec.renderToCanvas(el.previewCanvas, videoFrames[idx], scale);
      } else if (medium === 'interpretive') {
        if (el.previewCanvas.width !== 220) { el.previewCanvas.width = 220; el.previewCanvas.height = 220; }
        if (interpMode === 'kinetic') {
          Codec.renderKineticToCanvas(el.kineticCanvas, kineticCfg, tSec);
          Codec.renderKineticToCanvas(el.previewCanvas, kineticCfg, tSec);
        } else {
          const ops = exprActiveOp ? [...exprOps, exprActiveOp] : exprOps;
          Codec.renderExpressiveToCanvas(el.previewCanvas, { bg: bgColor, ops });
        }
      } else {
        const scale = Math.max(4, Math.floor(220 / gridSize));
        Codec.renderToCanvas(el.previewCanvas, pixelGrid, scale);
      }
    }

    function renderActiveWorkspace() {
      if (medium === 'painting' || medium === 'video') {
        renderPixelEditor();
        if (medium === 'video') renderVideoTimeline();
      } else if (medium === 'sculpture') {
        renderSculptSlice();
      } else if (medium === 'interpretive' && interpMode === 'expressive') {
        renderExpressive();
      }
      renderPreviewNow(performance.now() / 1000);
    }

    function startPreviewLoop() {
      if (animRaf) return;
      let lastTs = performance.now();
      function tick(now) {
        if (el.modal.hidden) {
          animRaf = null;
          return;
        }
        const dt = Math.min(0.1, (now - lastTs) / 1000);
        lastTs = now;
        const tSec = now / 1000;
        if (medium === 'sculpture') {
          if (!sculptDraggingPreview) sculptYaw += dt * 0.55;
          renderPreviewNow(tSec);
        } else if (medium === 'video' || (medium === 'interpretive' && interpMode === 'kinetic')) {
          renderPreviewNow(tSec);
        }
        animRaf = requestAnimationFrame(tick);
      }
      animRaf = requestAnimationFrame(tick);
    }

    /* ----------------------------------------------------------------------
       Build Controls & Wire Events
       ---------------------------------------------------------------------- */

    function buildControls() {
      // 32 pigments
      el.paletteGrid.innerHTML = '';
      for (const hex of Codec.CURATED_PALETTE) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pal-swatch' + (hex === color ? ' active' : '');
        btn.dataset.hex = hex;
        btn.style.background = hex;
        btn.setAttribute('aria-label', `Color ${hex}`);
        btn.addEventListener('click', () => {
          setColor(hex);
          if (pixelTool === 'eraser' || pixelTool === 'eyedropper') setPixelTool('pencil');
        });
        el.paletteGrid.appendChild(btn);
      }

      // Paper background dots
      for (const bg of Codec.CANVAS_BGS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bg-dot' + (bg.hex === bgColor ? ' active' : '');
        btn.dataset.hex = bg.hex;
        btn.style.background = bg.hex;
        btn.title = `${bg.label} paper`;
        btn.addEventListener('click', () => {
          const prev = bgColor;
          bgColor = bg.hex;
          el.bgPicker.querySelectorAll('.bg-dot').forEach((d) => d.classList.toggle('active', d.dataset.hex === bgColor));
          if (medium === 'painting') {
            pushPixelUndo();
            for (let i = 0; i < pixelGrid.length; i++) if (pixelGrid[i] === prev) pixelGrid[i] = bgColor;
          } else if (medium === 'video') {
            pushPixelUndo();
            const fg = videoFrames[videoFrameIdx];
            for (let i = 0; i < fg.length; i++) if (fg[i] === prev) fg[i] = bgColor;
          }
          renderActiveWorkspace();
        });
        el.bgPicker.appendChild(btn);
      }

      // Frame choices
      el.frameChoices.innerHTML = '';
      for (const fr of Codec.FRAMES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'frame-choice' + (fr.id === frame ? ' active' : '');
        btn.dataset.frame = fr.id;
        btn.innerHTML = `<span class="fc-chip fc-${fr.id}"></span><span>${fr.label}</span>`;
        btn.addEventListener('click', () => setFrame(fr.id));
        el.frameChoices.appendChild(btn);
      }

      // Sculpture layer pills 1..8
      el.sculptLayerPills.innerHTML = '';
      for (let i = 0; i < Codec.VOXEL_SIZE; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'layer-pill' + (i === 0 ? ' active' : '');
        btn.dataset.layer = String(i);
        btn.textContent = String(i + 1);
        btn.addEventListener('click', () => {
          sculptLayer = i;
          renderSculptSlice();
        });
        el.sculptLayerPills.appendChild(btn);
      }

      // Sculpture material chips
      el.sculptMaterialChips.innerHTML = '';
      for (const mat of Codec.SCULPT_MATERIALS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mat-chip';
        btn.innerHTML = `<span class="mat-dot" style="background:${mat.hex}"></span><span>${mat.name}</span>`;
        btn.addEventListener('click', () => setColor(mat.hex));
        el.sculptMaterialChips.appendChild(btn);
      }

      // Kinetic modes
      el.kineticModes.innerHTML = '';
      for (const km of Codec.KINETIC_MODES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'frame-choice' + (km.id === kineticCfg.mode ? ' active' : '');
        btn.dataset.kmode = km.id;
        btn.textContent = km.label;
        btn.addEventListener('click', () => {
          kineticCfg.mode = km.id;
          el.kineticModes.querySelectorAll('.frame-choice').forEach((b) => b.classList.toggle('active', b.dataset.kmode === km.id));
        });
        el.kineticModes.appendChild(btn);
      }
      renderKineticPalSlots();
    }

    function setPixelTool(t) {
      pixelTool = t;
      el.pixelToolBar.querySelectorAll('[data-tool]').forEach((b) => {
        const a = b.dataset.tool === t;
        b.classList.toggle('active', a);
        b.setAttribute('aria-pressed', String(a));
      });
    }

    function bindEvents() {
      el.closeBtn.addEventListener('click', close);
      el.cancelBtn.addEventListener('click', close);
      el.modal.addEventListener('click', (e) => { if (e.target === el.modal) close(); });

      // Medium tabs
      el.mediumTabs.addEventListener('click', (e) => {
        const tab = e.target.closest('.medium-tab');
        if (tab) setMedium(tab.dataset.medium);
      });

      // Painting Display (Big on Wall vs Small on Easel)
      el.paintingDisplaySeg.addEventListener('click', (e) => {
        const b = e.target.closest('.seg-opt');
        if (!b) return;
        paintingDisplay = b.dataset.display === 'easel' ? 'easel' : 'wall';
        el.paintingDisplaySeg.querySelectorAll('.seg-opt').forEach((x) => {
          const act = x.dataset.display === paintingDisplay;
          x.classList.toggle('active', act);
          x.setAttribute('aria-pressed', String(act));
        });
        // Gently suggest 12x12 when switching to small easel on a blank canvas
        if (paintingDisplay === 'easel' && Codec.isBlankGrid(pixelGrid) && gridSize > 16) {
          gridSize = 16;
          pixelGrid = new Array(16 * 16).fill(bgColor);
          syncSizePills();
        }
        syncPreviewMount();
        renderActiveWorkspace();
      });

      function syncSizePills() {
        el.sizePills.querySelectorAll('.seg-opt').forEach((x) => {
          const act = Number(x.dataset.size) === gridSize;
          x.classList.toggle('active', act);
          x.setAttribute('aria-pressed', String(act));
        });
      }

      el.sizePills.addEventListener('click', (e) => {
        const b = e.target.closest('.seg-opt');
        if (!b) return;
        const nextSz = Number(b.dataset.size);
        if (nextSz === gridSize) return;
        if (!Codec.isBlankGrid(pixelGrid) && !window.confirm(`Switch to ${nextSz}×${nextSz}? This clears the current canvas.`)) return;
        gridSize = nextSz;
        pixelGrid = new Array(gridSize * gridSize).fill(bgColor);
        pixelUndo = pixelUndo.filter((u) => u.m !== 'painting');
        pixelRedo = [];
        syncSizePills();
        syncHistoryBtns();
        renderActiveWorkspace();
      });

      // Pixel tools
      el.pixelToolBar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-tool]');
        if (b) setPixelTool(b.dataset.tool);
      });
      el.toggleMirrorBtn.addEventListener('click', () => {
        mirrorX = !mirrorX;
        el.toggleMirrorBtn.classList.toggle('active', mirrorX);
        el.toggleMirrorBtn.setAttribute('aria-pressed', String(mirrorX));
        el.mirrorAxis.hidden = !mirrorX;
      });
      el.toggleGridBtn.addEventListener('click', () => {
        showGrid = !showGrid;
        el.toggleGridBtn.classList.toggle('active', showGrid);
        renderPixelEditor();
      });
      el.undoBtn.addEventListener('click', undoPixel);
      el.redoBtn.addEventListener('click', redoPixel);
      el.clearCanvasBtn.addEventListener('click', () => {
        pushPixelUndo();
        const clearHex = medium === 'video' ? curGrid()[0] : bgColor;
        curGrid().fill(clearHex);
        renderActiveWorkspace();
      });

      // Pixel canvas pointer drawing
      const pxCell = (e) => {
        const r = el.studioCanvas.getBoundingClientRect();
        const sz = curGridSize();
        return {
          x: Math.max(0, Math.min(sz - 1, Math.floor(((e.clientX - r.left) / r.width) * sz))),
          y: Math.max(0, Math.min(sz - 1, Math.floor(((e.clientY - r.top) / r.height) * sz))),
        };
      };
      el.studioCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
      el.studioCanvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.studioCanvas.setPointerCapture(e.pointerId);
        const c = pxCell(e);
        drawTool = e.button === 2 ? 'eraser' : pixelTool;
        if (drawTool === 'eyedropper') {
          setColor(curGrid()[c.y * curGridSize() + c.x]);
          setPixelTool('pencil');
          return;
        }
        if (drawTool === 'fill') {
          floodFill(c.x, c.y, color);
          return;
        }
        isDrawing = true;
        if (drawTool === 'line') {
          lineStart = c;
          lineHover = c;
          renderPixelEditor();
          return;
        }
        pushPixelUndo();
        const paintHex = drawTool === 'eraser' ? (medium === 'video' ? '#1b2f4d' : bgColor) : color;
        setPx(c.x, c.y, paintHex);
        lastCell = c;
        renderActiveWorkspace();
      });
      el.studioCanvas.addEventListener('pointermove', (e) => {
        const c = pxCell(e);
        hoverCell = c;
        if (!isDrawing) { renderPixelEditor(); return; }
        if (drawTool === 'line') { lineHover = c; renderPixelEditor(); return; }
        if (lastCell && lastCell.x === c.x && lastCell.y === c.y) return;
        const paintHex = drawTool === 'eraser' ? (medium === 'video' ? '#1b2f4d' : bgColor) : color;
        for (const [x, y] of bresenham(lastCell.x, lastCell.y, c.x, c.y)) setPx(x, y, paintHex);
        lastCell = c;
        renderActiveWorkspace();
      });
      const endPx = () => {
        if (!isDrawing) return;
        if (drawTool === 'line' && lineStart && lineHover) {
          pushPixelUndo();
          for (const [x, y] of bresenham(lineStart.x, lineStart.y, lineHover.x, lineHover.y)) setPx(x, y, color);
          renderActiveWorkspace();
        }
        isDrawing = false;
        lastCell = lineStart = lineHover = null;
      };
      el.studioCanvas.addEventListener('pointerup', endPx);
      el.studioCanvas.addEventListener('pointercancel', endPx);
      el.studioCanvas.addEventListener('pointerleave', () => { hoverCell = null; if (!isDrawing) renderPixelEditor(); });

      // Video timeline controls
      el.videoFpsSlider.addEventListener('input', () => {
        videoFps = Number(el.videoFpsSlider.value) || 5;
        el.videoFpsVal.textContent = `${videoFps} fps`;
        syncPreviewMount();
      });
      el.onionSkinBtn.addEventListener('click', () => {
        onionSkin = !onionSkin;
        el.onionSkinBtn.classList.toggle('active', onionSkin);
        renderPixelEditor();
      });
      el.vidAddFrameBtn.addEventListener('click', () => {
        if (videoFrames.length >= 12) return;
        videoFrames.splice(videoFrameIdx + 1, 0, new Array(256).fill(videoFrames[videoFrameIdx][0] || '#1b2f4d'));
        videoFrameIdx++;
        renderActiveWorkspace();
      });
      el.vidDupFrameBtn.addEventListener('click', () => {
        if (videoFrames.length >= 12) return;
        videoFrames.splice(videoFrameIdx + 1, 0, videoFrames[videoFrameIdx].slice());
        videoFrameIdx++;
        renderActiveWorkspace();
      });
      el.vidDelFrameBtn.addEventListener('click', () => {
        if (videoFrames.length <= 1) return;
        videoFrames.splice(videoFrameIdx, 1);
        videoFrameIdx = Math.max(0, Math.min(videoFrameIdx, videoFrames.length - 1));
        renderActiveWorkspace();
      });

      // Sculpture slice pointer drawing
      const scCell = (e) => {
        const r = el.sculptSliceCanvas.getBoundingClientRect();
        const N = Codec.VOXEL_SIZE;
        return {
          x: Math.max(0, Math.min(N - 1, Math.floor(((e.clientX - r.left) / r.width) * N))),
          z: Math.max(0, Math.min(N - 1, Math.floor(((e.clientY - r.top) / r.height) * N))),
        };
      };
      el.sculptSliceCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
      el.sculptSliceCanvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.sculptSliceCanvas.setPointerCapture(e.pointerId);
        const c = scCell(e);
        const existing = voxels[sculptLayer * 64 + c.z * 8 + c.x];
        sculptEraseMode = e.button === 2 || existing === color;
        sculptDrawing = true;
        setVoxelCell(c.x, c.z, sculptEraseMode);
      });
      el.sculptSliceCanvas.addEventListener('pointermove', (e) => {
        if (!sculptDrawing) return;
        const c = scCell(e);
        setVoxelCell(c.x, c.z, sculptEraseMode);
      });
      el.sculptSliceCanvas.addEventListener('pointerup', () => { sculptDrawing = false; });
      el.sculptSliceCanvas.addEventListener('pointercancel', () => { sculptDrawing = false; });

      el.sculptCopyBelowBtn.addEventListener('click', () => {
        if (sculptLayer <= 0) return;
        for (let i = 0; i < 64; i++) {
          voxels[sculptLayer * 64 + i] = voxels[(sculptLayer - 1) * 64 + i];
        }
        renderSculptSlice();
        renderPreviewNow(performance.now() / 1000);
      });
      el.sculptMirrorBtn.addEventListener('click', () => {
        sculptMirror = !sculptMirror;
        el.sculptMirrorBtn.classList.toggle('active', sculptMirror);
        el.sculptMirrorBtn.setAttribute('aria-pressed', String(sculptMirror));
      });
      el.sculptPresetBtn.addEventListener('click', loadStarterSculpture);
      el.sculptClearBtn.addEventListener('click', () => {
        voxels.fill('');
        renderSculptSlice();
        renderPreviewNow(performance.now() / 1000);
      });

      // Drag live 3D sculpture preview to spin!
      el.previewCanvas.addEventListener('pointerdown', (e) => {
        if (medium !== 'sculpture') return;
        sculptDraggingPreview = true;
        sculptDragStartX = e.clientX;
        el.previewCanvas.setPointerCapture(e.pointerId);
      });
      el.previewCanvas.addEventListener('pointermove', (e) => {
        if (!sculptDraggingPreview) return;
        sculptYaw += (e.clientX - sculptDragStartX) * 0.014;
        sculptDragStartX = e.clientX;
        renderPreviewNow(performance.now() / 1000);
      });
      el.previewCanvas.addEventListener('pointerup', () => { sculptDraggingPreview = false; });
      el.previewCanvas.addEventListener('pointercancel', () => { sculptDraggingPreview = false; });

      // Interpretive controls
      el.interpModeSeg.addEventListener('click', (e) => {
        const b = e.target.closest('.seg-opt');
        if (!b) return;
        interpMode = b.dataset.imode === 'kinetic' ? 'kinetic' : 'expressive';
        el.interpModeSeg.querySelectorAll('.seg-opt').forEach((x) => {
          const act = x.dataset.imode === interpMode;
          x.classList.toggle('active', act);
          x.setAttribute('aria-pressed', String(act));
        });
        el.interpExprPane.hidden = interpMode !== 'expressive';
        el.interpKineticPane.hidden = interpMode !== 'kinetic';
        el.bgPicker.hidden = interpMode === 'kinetic';
        syncPreviewMount();
        renderActiveWorkspace();
      });

      el.interpDisplaySeg.addEventListener('click', (e) => {
        const b = e.target.closest('.seg-opt');
        if (!b) return;
        interpDisplay = b.dataset.display === 'easel' ? 'easel' : 'wall';
        el.interpDisplaySeg.querySelectorAll('.seg-opt').forEach((x) => {
          const act = x.dataset.display === interpDisplay;
          x.classList.toggle('active', act);
          x.setAttribute('aria-pressed', String(act));
        });
        syncPreviewMount();
      });

      el.exprToolBar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-etool]');
        if (!b) return;
        exprTool = b.dataset.etool;
        el.exprToolBar.querySelectorAll('[data-etool]').forEach((x) => {
          const a = x.dataset.etool === exprTool;
          x.classList.toggle('active', a);
          x.setAttribute('aria-pressed', String(a));
        });
      });
      el.exprSizeSlider.addEventListener('input', () => { exprSize = Number(el.exprSizeSlider.value) || 4; });
      el.exprUndoBtn.addEventListener('click', () => { exprOps.pop(); renderActiveWorkspace(); });
      el.exprClearBtn.addEventListener('click', () => { exprOps = []; renderActiveWorkspace(); });

      const normPt = (e) => {
        const r = el.exprCanvas.getBoundingClientRect();
        return [
          Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 1000) / 1000,
          Math.round(Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) * 1000) / 1000,
        ];
      };
      el.exprCanvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.exprCanvas.setPointerCapture(e.pointerId);
        const [x, y] = normPt(e);
        const w = 0.008 + exprSize * 0.009;
        exprDragging = true;
        if (exprTool === 'brush' || exprTool === 'wash' || exprTool === 'spray') {
          exprActiveOp = { t: exprTool, c: color, a: exprTool === 'wash' ? 0.85 : 0.95, w, pts: [x, y] };
          if (exprTool === 'spray') exprActiveOp.sd = (Math.random() * 9999) | 0;
        } else {
          exprActiveOp = { t: exprTool, c: color, a: 0.88, w, x0: x, y0: y, x1: x, y1: y };
        }
        renderActiveWorkspace();
      });
      el.exprCanvas.addEventListener('pointermove', (e) => {
        if (!exprDragging || !exprActiveOp) return;
        const [x, y] = normPt(e);
        if (exprActiveOp.pts) {
          const pts = exprActiveOp.pts;
          const dx = x - pts[pts.length - 2];
          const dy = y - pts[pts.length - 1];
          if (Math.hypot(dx, dy) > 0.018 && pts.length < 160) {
            pts.push(x, y);
            renderActiveWorkspace();
          }
        } else {
          exprActiveOp.x1 = x;
          exprActiveOp.y1 = y;
          renderActiveWorkspace();
        }
      });
      const endExpr = () => {
        if (!exprDragging) return;
        exprDragging = false;
        if (exprActiveOp) {
          exprOps.push(exprActiveOp);
          if (exprOps.length > 100) exprOps.shift();
          exprActiveOp = null;
        }
        renderActiveWorkspace();
      };
      el.exprCanvas.addEventListener('pointerup', endExpr);
      el.exprCanvas.addEventListener('pointercancel', endExpr);

      // Kinetic controls
      el.kineticSpeed.addEventListener('input', () => { kineticCfg.speed = Number(el.kineticSpeed.value) || 1; });
      el.kineticDensity.addEventListener('input', () => { kineticCfg.density = Number(el.kineticDensity.value) || 8; });
      el.kineticSeedBtn.addEventListener('click', () => {
        kineticCfg.seed = 1 + ((Math.random() * 9990) | 0);
      });

      // Custom color & plaque inputs
      el.customColorInput.addEventListener('input', (e) => setColor(e.target.value));
      el.titleInput.addEventListener('input', syncPreviewPlaque);
      el.artistInput.addEventListener('input', syncPreviewPlaque);

      // Keyboard shortcuts inside studio
      document.addEventListener('keydown', (e) => {
        if (el.modal.hidden) return;
        const inField = ['INPUT', 'TEXTAREA'].includes(document.activeElement && document.activeElement.tagName);
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !inField) {
          e.preventDefault();
          if (medium === 'interpretive' && interpMode === 'expressive') { exprOps.pop(); renderActiveWorkspace(); }
          else if (e.shiftKey) redoPixel();
          else undoPixel();
        }
      });

      // Submit & Place in Museum!
      el.publishForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (publishing) return;

        let payload = {
          kind: medium,
          title: el.titleInput.value.trim() || 'Untitled',
          artist: el.artistInput.value.trim() || 'Anonymous',
          note: el.noteInput.value.trim(),
          frame,
        };

        if (medium === 'painting') {
          if (Codec.isBlankGrid(pixelGrid)) {
            hooks.onToast && hooks.onToast('Paint a few pixels first before placing your work!');
            return;
          }
          const enc = Codec.encodeGrid(pixelGrid, gridSize);
          payload = { ...payload, display: paintingDisplay, sz: gridSize, pal: enc.pal, px: enc.px };
        } else if (medium === 'sculpture') {
          if (Codec.countVoxels(voxels) === 0) {
            hooks.onToast && hooks.onToast('Place at least a few blocks on your sculpture first!');
            return;
          }
          const enc = Codec.encodeVoxels(voxels);
          payload = { ...payload, display: 'pedestal', pal: enc.pal, vx: enc.vx };
        } else if (medium === 'video') {
          const allBlank = videoFrames.every((fg) => Codec.isBlankGrid(fg));
          if (allBlank) {
            hooks.onToast && hooks.onToast('Animate a few pixels across your frames first!');
            return;
          }
          const enc = Codec.encodeVideo(videoFrames, 16);
          payload = { ...payload, display: 'screen', sz: 16, fps: videoFps, pal: enc.pal, frames: enc.frames };
        } else if (medium === 'interpretive') {
          payload.display = interpDisplay;
          payload.interpMode = interpMode;
          if (interpMode === 'kinetic') {
            payload.pal = kineticCfg.pal.slice();
            payload.kinetic = { ...kineticCfg, pal: kineticCfg.pal.slice() };
          } else {
            if (!exprOps.length) {
              hooks.onToast && hooks.onToast('Add a brushstroke or shape to your interpretive canvas first!');
              return;
            }
            payload.expr = { bg: bgColor, ops: exprOps.slice() };
          }
        }

        publishing = true;
        el.publishBtn.disabled = true;
        el.publishBtn.textContent = 'Installing in museum…';
        try {
          if (hooks.onPublish) await hooks.onPublish(payload);
          resetCurrentMedium();
          close();
        } catch (_) {
          hooks.onToast && hooks.onToast('Could not install exhibit right now — please try again.');
        } finally {
          publishing = false;
          el.publishBtn.disabled = false;
          el.publishBtn.textContent = 'Sign & Place in Museum';
        }
      });
    }

    function resetCurrentMedium() {
      el.titleInput.value = '';
      el.noteInput.value = '';
      if (medium === 'painting') {
        pixelGrid = new Array(gridSize * gridSize).fill(bgColor);
        pixelUndo = [];
        pixelRedo = [];
      } else if (medium === 'sculpture') {
        voxels.fill('');
        sculptLayer = 0;
      } else if (medium === 'video') {
        videoFrames = [new Array(256).fill('#1b2f4d')];
        videoFrameIdx = 0;
      } else if (medium === 'interpretive') {
        exprOps = [];
      }
      syncPreviewPlaque();
    }

    function open(initialMedium = null, initialDisplay = null) {
      const saved = window.PixelStore.getSavedArtistName();
      if (saved && !el.artistInput.value.trim()) el.artistInput.value = saved;
      el.modal.hidden = false;
      if (initialDisplay === 'easel' || initialDisplay === 'wall') {
        if (initialMedium === 'interpretive') {
          interpDisplay = initialDisplay;
          el.interpDisplaySeg.querySelectorAll('.seg-opt').forEach((x) => {
            const act = x.dataset.display === interpDisplay;
            x.classList.toggle('active', act);
            x.setAttribute('aria-pressed', String(act));
          });
        } else {
          paintingDisplay = initialDisplay;
          el.paintingDisplaySeg.querySelectorAll('.seg-opt').forEach((x) => {
            const act = x.dataset.display === paintingDisplay;
            x.classList.toggle('active', act);
            x.setAttribute('aria-pressed', String(act));
          });
        }
      }
      if (initialMedium) setMedium(initialMedium);
      else setMedium(medium);
      syncPreviewPlaque();
      startPreviewLoop();
    }

    function close() {
      el.modal.hidden = true;
      if (animRaf) {
        cancelAnimationFrame(animRaf);
        animRaf = null;
      }
    }

    buildControls();
    setColor('#1b1a1d');
    setFrame('oak');
    bindEvents();
    renderActiveWorkspace();

    return {
      open,
      close,
      isOpen: () => !el.modal.hidden,
      setMedium,
      setPaintingDisplay: (d) => {
        paintingDisplay = d === 'easel' ? 'easel' : 'wall';
        el.paintingDisplaySeg.querySelectorAll('.seg-opt').forEach((x) => x.classList.toggle('active', x.dataset.display === paintingDisplay));
        syncPreviewMount();
      },
      paintPixels: (pts, hex) => {
        for (const [x, y] of pts) setPx(x, y, Codec.normHex(hex || color));
        renderActiveWorkspace();
      },
      loadStarterSculpture,
      addExpressiveOp: (op) => {
        exprOps.push(op);
        renderActiveWorkspace();
      },
      setInterpMode: (m) => {
        interpMode = m === 'kinetic' ? 'kinetic' : 'expressive';
        el.interpExprPane.hidden = interpMode !== 'expressive';
        el.interpKineticPane.hidden = interpMode !== 'kinetic';
        syncPreviewMount();
        renderActiveWorkspace();
      },
    };
  }

  return { createStudio };
})();
