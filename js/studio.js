/* ==========================================================================
   js/studio.js — Tactile Pixel Art Painter's Studio
   Supports Pencil (Bresenham interpolation), Eraser (+ right-click erase),
   Flood Fill Bucket, Straight Line with live preview, Eyedropper, Mirror X,
   Grid Overlay, Horizontal Flip, 60-step Undo/Redo, and Live Framed Preview.
   ========================================================================== */

window.PixelStudio = (() => {
  const Codec = window.PixelCodec;

  function createStudio(hooks = {}) {
    const el = {
      modal: document.getElementById('studio-modal'),
      closeBtn: document.getElementById('studio-close-btn'),
      cancelBtn: document.getElementById('studio-cancel-btn'),
      sizePills: document.getElementById('size-pills'),
      toolBar: document.querySelector('.tool-bar'),
      toggleMirrorBtn: document.getElementById('toggle-mirror-btn'),
      toggleGridBtn: document.getElementById('toggle-grid-btn'),
      undoBtn: document.getElementById('undo-btn'),
      redoBtn: document.getElementById('redo-btn'),
      flipBtn: document.getElementById('flip-btn'),
      clearBtn: document.getElementById('clear-canvas-btn'),
      canvasStage: document.getElementById('canvas-stage'),
      canvas: document.getElementById('studio-canvas'),
      mirrorAxis: document.getElementById('mirror-axis'),
      activeSwatch: document.getElementById('active-color-swatch'),
      activeHex: document.getElementById('active-color-hex'),
      customColorInput: document.getElementById('custom-color-input'),
      bgPicker: document.getElementById('bg-picker'),
      paletteGrid: document.getElementById('palette-grid'),
      previewFrameShell: document.getElementById('preview-frame-shell'),
      previewCanvas: document.getElementById('preview-canvas'),
      previewTitle: document.getElementById('preview-title'),
      previewSig: document.getElementById('preview-sig'),
      frameChoices: document.getElementById('frame-choices'),
      publishForm: document.getElementById('publish-form'),
      titleInput: document.getElementById('art-title-input'),
      artistInput: document.getElementById('art-artist-input'),
      noteInput: document.getElementById('art-note-input'),
      publishBtn: document.getElementById('publish-btn'),
    };

    const ctx = el.canvas.getContext('2d');

    let size = 16;
    let bgColor = Codec.CANVAS_BGS[0].hex; // #faf7f0 warm paper
    let color = '#1b1a1d';
    let tool = 'pencil';
    let mirrorX = false;
    let showGrid = true;
    let frame = 'oak';
    let grid = [];
    let undoStack = [];
    let redoStack = [];
    let isDrawing = false;
    let activeDrawTool = 'pencil';
    let lastCell = null;
    let lineStart = null;
    let lineHover = null;
    let hoverCell = null;
    let publishing = false;

    function initGrid(newSize, newBg) {
      size = Codec.validSize(newSize);
      bgColor = Codec.normHex(newBg || bgColor);
      grid = new Array(size * size).fill(bgColor);
      undoStack = [];
      redoStack = [];
      syncHistoryButtons();
      syncSizeButtons();
      renderAll();
    }

    function pushUndoSnapshot() {
      undoStack.push(grid.slice());
      if (undoStack.length > 60) undoStack.shift();
      redoStack = [];
      syncHistoryButtons();
    }

    function undo() {
      if (!undoStack.length) return;
      redoStack.push(grid.slice());
      grid = undoStack.pop();
      syncHistoryButtons();
      renderAll();
    }

    function redo() {
      if (!redoStack.length) return;
      undoStack.push(grid.slice());
      grid = redoStack.pop();
      syncHistoryButtons();
      renderAll();
    }

    function syncHistoryButtons() {
      el.undoBtn.disabled = undoStack.length === 0;
      el.redoBtn.disabled = redoStack.length === 0;
    }

    function syncSizeButtons() {
      el.sizePills.querySelectorAll('.size-pill').forEach((btn) => {
        const active = Number(btn.dataset.size) === size;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    }

    function setTool(next) {
      tool = next;
      el.toolBar.querySelectorAll('[data-tool]').forEach((btn) => {
        const active = btn.dataset.tool === tool;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      el.canvas.dataset.tool = tool;
    }

    function setColor(hex) {
      color = Codec.normHex(hex);
      el.activeSwatch.style.background = color;
      el.activeHex.textContent = color;
      el.customColorInput.value = color;
      el.paletteGrid.querySelectorAll('.pal-swatch').forEach((sw) => {
        const match = sw.dataset.hex === color;
        sw.classList.toggle('active', match);
        sw.setAttribute('aria-checked', String(match));
      });
    }

    function setFrame(nextFrame) {
      frame = Codec.validFrame(nextFrame);
      el.previewFrameShell.className = `frame-shell frame-${frame} preview-frame`;
      el.frameChoices.querySelectorAll('.frame-choice').forEach((btn) => {
        const match = btn.dataset.frame === frame;
        btn.classList.toggle('active', match);
        btn.setAttribute('aria-checked', String(match));
      });
    }

    function syncPreviewPlaque() {
      const t = el.titleInput.value.trim() || 'Untitled';
      const a = el.artistInput.value.trim() || 'Anonymous';
      el.previewTitle.textContent = t;
      el.previewSig.textContent = `Signed by ${a}`;
    }

    /* ----------------------------------------------------------------------
       Drawing Primitives (Bresenham Line, Mirror X, Flood Fill)
       ---------------------------------------------------------------------- */

    function setPixelRaw(x, y, hex) {
      if (x < 0 || y < 0 || x >= size || y >= size) return;
      grid[y * size + x] = hex;
      if (mirrorX) {
        const mx = size - 1 - x;
        grid[y * size + mx] = hex;
      }
    }

    function bresenhamPoints(x0, y0, x1, y1) {
      const pts = [];
      let dx = Math.abs(x1 - x0);
      let dy = Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1;
      const sy = y0 < y1 ? 1 : -1;
      let err = dx - dy;
      let x = x0;
      let y = y0;
      while (true) {
        pts.push([x, y]);
        if (x === x1 && y === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy) {
          err -= dy;
          x += sx;
        }
        if (e2 < dx) {
          err += dx;
          y += sy;
        }
      }
      return pts;
    }

    function drawStroke(x0, y0, x1, y1, hex) {
      for (const [x, y] of bresenhamPoints(x0, y0, x1, y1)) {
        setPixelRaw(x, y, hex);
      }
    }

    function floodFill(startX, startY, fillHex) {
      const target = grid[startY * size + startX];
      if (target === fillHex) return false;
      pushUndoSnapshot();
      const stack = [[startX, startY]];
      const visited = new Uint8Array(size * size);
      while (stack.length) {
        const [x, y] = stack.pop();
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const idx = y * size + x;
        if (visited[idx] || grid[idx] !== target) continue;
        visited[idx] = 1;
        grid[idx] = fillHex;
        stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
      }
      renderAll();
      return true;
    }

    function flipHorizontal() {
      pushUndoSnapshot();
      const next = new Array(size * size);
      for (let y = 0; y < size; y++) {
        const row = y * size;
        for (let x = 0; x < size; x++) {
          next[row + (size - 1 - x)] = grid[row + x];
        }
      }
      grid = next;
      renderAll();
    }

    function changePaperBg(newBg) {
      const prevBg = bgColor;
      const nextBg = Codec.normHex(newBg);
      if (prevBg === nextBg) return;
      pushUndoSnapshot();
      bgColor = nextBg;
      // Recolor untouched background pixels smoothly
      for (let i = 0; i < grid.length; i++) {
        if (grid[i] === prevBg) grid[i] = nextBg;
      }
      syncBgButtons();
      renderAll();
    }

    function syncBgButtons() {
      el.bgPicker.querySelectorAll('.bg-dot').forEach((b) => {
        b.classList.toggle('active', b.dataset.hex === bgColor);
      });
    }

    /* ----------------------------------------------------------------------
       Canvas Rendering (Editor Grid + Live Framed Preview)
       ---------------------------------------------------------------------- */

    function renderEditor() {
      const W = el.canvas.width;
      const cell = W / size;
      ctx.imageSmoothingEnabled = false;

      for (let y = 0; y < size; y++) {
        const row = y * size;
        for (let x = 0; x < size; x++) {
          ctx.fillStyle = grid[row + x];
          ctx.fillRect(Math.floor(x * cell), Math.floor(y * cell), Math.ceil(cell), Math.ceil(cell));
        }
      }

      // Live ghost preview for Straight Line tool
      if (isDrawing && activeDrawTool === 'line' && lineStart && lineHover) {
        ctx.fillStyle = color;
        for (const [x, y] of bresenhamPoints(lineStart.x, lineStart.y, lineHover.x, lineHover.y)) {
          ctx.fillRect(Math.floor(x * cell), Math.floor(y * cell), Math.ceil(cell), Math.ceil(cell));
          if (mirrorX) {
            const mx = size - 1 - x;
            ctx.fillRect(Math.floor(mx * cell), Math.floor(y * cell), Math.ceil(cell), Math.ceil(cell));
          }
        }
      }

      // Faint crisp pixel grid lines
      if (showGrid) {
        ctx.strokeStyle = 'rgba(27, 26, 29, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 1; i < size; i++) {
          const pos = Math.round(i * cell) + 0.5;
          ctx.moveTo(pos, 0);
          ctx.lineTo(pos, W);
          ctx.moveTo(0, pos);
          ctx.lineTo(W, pos);
        }
        ctx.stroke();
      }

      // Subtle hover pixel reticle
      if (hoverCell && !isDrawing) {
        ctx.strokeStyle = 'rgba(200, 75, 49, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(
          Math.floor(hoverCell.x * cell) + 0.75,
          Math.floor(hoverCell.y * cell) + 0.75,
          Math.ceil(cell) - 1.5,
          Math.ceil(cell) - 1.5
        );
      }
    }

    function renderAll() {
      renderEditor();
      const previewScale = Math.max(4, Math.floor(192 / size));
      Codec.renderToCanvas(el.previewCanvas, grid, previewScale);
    }

    function pointerToCell(e) {
      const rect = el.canvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const x = Math.max(0, Math.min(size - 1, Math.floor(nx * size)));
      const y = Math.max(0, Math.min(size - 1, Math.floor(ny * size)));
      return { x, y };
    }

    /* ----------------------------------------------------------------------
       Build Static Palette, Paper & Frame UI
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
        btn.setAttribute('aria-checked', String(hex === color));
        btn.addEventListener('click', () => {
          setColor(hex);
          if (tool === 'eraser' || tool === 'eyedropper') setTool('pencil');
        });
        el.paletteGrid.appendChild(btn);
      }

      // Paper bg dots
      for (const bg of Codec.CANVAS_BGS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bg-dot' + (bg.hex === bgColor ? ' active' : '');
        btn.dataset.hex = bg.hex;
        btn.style.background = bg.hex;
        btn.title = `${bg.label} background`;
        btn.setAttribute('aria-label', `${bg.label} background`);
        btn.addEventListener('click', () => changePaperBg(bg.hex));
        el.bgPicker.appendChild(btn);
      }

      // Frame selector pills
      el.frameChoices.innerHTML = '';
      for (const fr of Codec.FRAMES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'frame-choice' + (fr.id === frame ? ' active' : '');
        btn.dataset.frame = fr.id;
        btn.setAttribute('aria-checked', String(fr.id === frame));
        btn.innerHTML = `<span class="fc-chip fc-${fr.id}" aria-hidden="true"></span><span>${fr.label}</span>`;
        btn.addEventListener('click', () => setFrame(fr.id));
        el.frameChoices.appendChild(btn);
      }
    }

    /* ----------------------------------------------------------------------
       Event Wiring
       ---------------------------------------------------------------------- */

    function bindEvents() {
      el.closeBtn.addEventListener('click', close);
      el.cancelBtn.addEventListener('click', close);
      el.modal.addEventListener('click', (e) => {
        if (e.target === el.modal) close();
      });

      // Grid size selector
      el.sizePills.addEventListener('click', (e) => {
        const btn = e.target.closest('.size-pill');
        if (!btn) return;
        const nextSz = Number(btn.dataset.size);
        if (nextSz === size) return;
        if (!Codec.isBlankGrid(grid)) {
          if (!window.confirm(`Switch to ${nextSz}×${nextSz}? This clears your current sketch.`)) return;
        }
        initGrid(nextSz, bgColor);
      });

      // Tool buttons
      el.toolBar.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-tool]');
        if (!btn) return;
        setTool(btn.dataset.tool);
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
        el.toggleGridBtn.setAttribute('aria-pressed', String(showGrid));
        renderEditor();
      });

      el.undoBtn.addEventListener('click', undo);
      el.redoBtn.addEventListener('click', redo);
      el.flipBtn.addEventListener('click', flipHorizontal);
      el.clearBtn.addEventListener('click', () => {
        if (Codec.isBlankGrid(grid)) return;
        pushUndoSnapshot();
        grid.fill(bgColor);
        renderAll();
      });

      el.customColorInput.addEventListener('input', (e) => {
        setColor(e.target.value);
        if (tool === 'eraser' || tool === 'eyedropper') setTool('pencil');
      });

      el.titleInput.addEventListener('input', syncPreviewPlaque);
      el.artistInput.addEventListener('input', syncPreviewPlaque);

      // Canvas pointer drawing (mouse + touch + right-click quick erase)
      el.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      el.canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.canvas.setPointerCapture(e.pointerId);
        const cell = pointerToCell(e);
        const isRightClick = e.button === 2;
        activeDrawTool = isRightClick ? 'eraser' : tool;

        if (activeDrawTool === 'eyedropper') {
          setColor(grid[cell.y * size + cell.x]);
          setTool('pencil');
          return;
        }
        if (activeDrawTool === 'fill') {
          floodFill(cell.x, cell.y, color);
          return;
        }

        isDrawing = true;
        if (activeDrawTool === 'line') {
          lineStart = cell;
          lineHover = cell;
          renderEditor();
          return;
        }

        pushUndoSnapshot();
        const paintHex = activeDrawTool === 'eraser' ? bgColor : color;
        setPixelRaw(cell.x, cell.y, paintHex);
        lastCell = cell;
        renderAll();
      });

      el.canvas.addEventListener('pointermove', (e) => {
        const cell = pointerToCell(e);
        hoverCell = cell;
        if (!isDrawing) {
          renderEditor();
          return;
        }
        if (activeDrawTool === 'line') {
          if (!lineHover || lineHover.x !== cell.x || lineHover.y !== cell.y) {
            lineHover = cell;
            renderEditor();
          }
          return;
        }
        if (lastCell && lastCell.x === cell.x && lastCell.y === cell.y) return;
        const paintHex = activeDrawTool === 'eraser' ? bgColor : color;
        drawStroke(lastCell.x, lastCell.y, cell.x, cell.y, paintHex);
        lastCell = cell;
        renderAll();
      });

      const finishStroke = () => {
        if (!isDrawing) return;
        if (activeDrawTool === 'line' && lineStart && lineHover) {
          pushUndoSnapshot();
          drawStroke(lineStart.x, lineStart.y, lineHover.x, lineHover.y, color);
          renderAll();
        }
        isDrawing = false;
        lastCell = null;
        lineStart = null;
        lineHover = null;
      };

      el.canvas.addEventListener('pointerup', finishStroke);
      el.canvas.addEventListener('pointercancel', finishStroke);
      el.canvas.addEventListener('pointerleave', () => {
        hoverCell = null;
        if (!isDrawing) renderEditor();
      });

      // Studio keyboard shortcuts
      document.addEventListener('keydown', (e) => {
        if (el.modal.hidden) return;
        const inField = ['INPUT', 'TEXTAREA'].includes(document.activeElement && document.activeElement.tagName);
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
          if (inField) return;
          e.preventDefault();
          if (e.shiftKey) redo();
          else undo();
          return;
        }
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && !inField) {
          e.preventDefault();
          redo();
          return;
        }
        if (inField) return;
        const k = e.key.toLowerCase();
        if (k === 'b') setTool('pencil');
        else if (k === 'e') setTool('eraser');
        else if (k === 'g') setTool('fill');
        else if (k === 'l') setTool('line');
        else if (k === 'i') setTool('eyedropper');
        else if (k === 'm') el.toggleMirrorBtn.click();
        else if (k === '#') el.toggleGridBtn.click();
      });

      // Submit: Sign & Hang on Wall!
      el.publishForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (publishing) return;
        if (Codec.isBlankGrid(grid)) {
          if (hooks.onToast) hooks.onToast('Paint a few pixels first before hanging your piece!');
          return;
        }
        publishing = true;
        el.publishBtn.disabled = true;
        el.publishBtn.textContent = 'Hanging on wall…';

        try {
          const encoded = Codec.encodeGrid(grid, size);
          const payload = {
            title: el.titleInput.value.trim() || 'Untitled',
            artist: el.artistInput.value.trim() || 'Anonymous',
            note: el.noteInput.value.trim(),
            frame,
            sz: size,
            pal: encoded.pal,
            px: encoded.px,
          };
          if (hooks.onPublish) {
            await hooks.onPublish(payload);
          }
          // Reset canvas cleanly for next artwork
          el.titleInput.value = '';
          el.noteInput.value = '';
          initGrid(size, bgColor);
          syncPreviewPlaque();
          close();
        } catch (err) {
          if (hooks.onToast) hooks.onToast('Could not hang artwork right now — please try again.');
        } finally {
          publishing = false;
          el.publishBtn.disabled = false;
          el.publishBtn.textContent = 'Sign & Hang on Wall';
        }
      });
    }

    function open() {
      const savedName = window.PixelStore.getSavedArtistName();
      if (savedName && !el.artistInput.value.trim()) {
        el.artistInput.value = savedName;
      }
      syncPreviewPlaque();
      el.modal.hidden = false;
      renderAll();
    }

    function close() {
      el.modal.hidden = true;
    }

    function isOpen() {
      return !el.modal.hidden;
    }

    // Programmatic helper for tests
    function paintPixels(coordsList, hex) {
      pushUndoSnapshot();
      for (const [x, y] of coordsList) {
        setPixelRaw(x, y, Codec.normHex(hex || color));
      }
      renderAll();
    }

    buildControls();
    initGrid(16, bgColor);
    setColor('#1b1a1d');
    setFrame('oak');
    bindEvents();

    return {
      open,
      close,
      isOpen,
      paintPixels,
      setColor,
      setFrame,
      getGrid: () => grid.slice(),
      getSize: () => size,
    };
  }

  return { createStudio };
})();
