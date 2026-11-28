/* ==========================================================================
   js/app.js — Walkable Sunlit Art Museum Hall, Live Exhibits & Inspection
   Stroll past Wall Paintings, Wooden Easels, 3D Sculptures on Marble Plinths,
   Looping Cinema Screens, and Interpretive Art — all created by visitors.
   ========================================================================== */

(() => {
  const Codec = window.PixelCodec;
  const Store = window.PixelStore;
  const api = Store.createGalleryApi();

  let works = [];
  let visibleWorks = [];
  let activeWing = 'all';
  let activeInspectId = null;
  let inspectYaw = 0.65;
  let inspectPaused = false;
  let inspectDragging = false;
  let inspectDragX = 0;
  let toastTimer = null;

  // Live animated exhibit canvases currently mounted in the hall
  // [{ work, canvas, bayEl, phase }]
  let liveExhibits = [];

  // Smooth museum strolling state
  const keys = { left: false, right: false };
  let isHallDragging = false;
  let hallDragStartX = 0;
  let hallDragStartScroll = 0;
  let hallDraggedDist = 0;
  let lastScrollLeft = 0;
  let walkStopTimer = null;

  const el = {
    returnEntranceBtn: document.getElementById('return-entrance-btn'),
    worksCount: document.getElementById('works-count'),
    storeStatus: document.getElementById('store-status'),
    wingPills: document.getElementById('wing-pills'),
    directoryBtn: document.getElementById('directory-btn'),
    refreshBtn: document.getElementById('refresh-btn'),
    openStudioBtn: document.getElementById('open-studio-btn'),

    viewport: document.getElementById('museum-viewport'),
    corridor: document.getElementById('museum-corridor'),
    walkInBtn: document.getElementById('walk-in-btn'),
    atriumCreateBtn: document.getElementById('atrium-create-btn'),
    exhibitsTrack: document.getElementById('exhibits-track'),
    openWingCard: document.getElementById('open-wing-card'),
    nextExhibitNum: document.getElementById('next-exhibit-num'),
    visitorSprite: document.getElementById('visitor-sprite'),

    walkLeftBtn: document.getElementById('walk-left-btn'),
    walkRightBtn: document.getElementById('walk-right-btn'),
    hallPosLabel: document.getElementById('hall-position-label'),
    hallProgressFill: document.getElementById('hall-progress-fill'),

    dirModal: document.getElementById('directory-modal'),
    dirCloseBtn: document.getElementById('directory-close-btn'),
    dirSub: document.getElementById('directory-sub'),
    dirSearch: document.getElementById('directory-search'),
    dirSort: document.getElementById('directory-sort'),
    dirGrid: document.getElementById('directory-grid'),

    inspectModal: document.getElementById('inspect-modal'),
    inspectCloseBtn: document.getElementById('inspect-close-btn'),
    inspectPrevBtn: document.getElementById('inspect-prev-btn'),
    inspectNextBtn: document.getElementById('inspect-next-btn'),
    inspectMount: document.getElementById('inspect-mount'),
    inspectFrameShell: document.getElementById('inspect-frame-shell'),
    inspectMat: document.getElementById('inspect-mat'),
    inspectCanvas: document.getElementById('inspect-canvas'),
    inspectPedestalCap: document.getElementById('inspect-pedestal-cap'),
    inspectMediaControls: document.getElementById('inspect-media-controls'),
    inspectPlayBtn: document.getElementById('inspect-play-btn'),
    inspectMediaHint: document.getElementById('inspect-media-hint'),
    inspectNum: document.getElementById('inspect-num'),
    inspectMedium: document.getElementById('inspect-medium'),
    inspectTitle: document.getElementById('inspect-title'),
    inspectArtist: document.getElementById('inspect-artist'),
    inspectDate: document.getElementById('inspect-date'),
    inspectNote: document.getElementById('inspect-note'),
    inspectPalette: document.getElementById('inspect-palette'),
    inspectDownloadBtn: document.getElementById('inspect-download-btn'),
    inspectShareBtn: document.getElementById('inspect-share-btn'),
    inspectRemoveBtn: document.getElementById('inspect-remove-btn'),
    inspectFlagBtn: document.getElementById('inspect-flag-btn'),
    flagForm: document.getElementById('flag-form'),
    flagReasonInput: document.getElementById('flag-reason-input'),
    flagCancelBtn: document.getElementById('flag-cancel-btn'),
    toast: document.getElementById('toast'),
  };

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 3200);
  }

  function formatShortDate(ts) {
    if (!ts) return '';
    return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function formatFullDate(ts) {
    if (!ts) return '';
    return new Date(ts).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  function mediumDisplayLabel(work) {
    if (work.kind === 'sculpture') return '3D Sculpture · Marble Plinth';
    if (work.kind === 'video') return `Pixel Video · ${(work.frames || []).length} frames`;
    if (work.kind === 'interpretive') {
      const m = work.interpMode === 'kinetic' ? 'Kinetic Light' : 'Interpretive Art';
      return work.display === 'easel' ? `${m} · Easel` : `${m} · Wall`;
    }
    return work.display === 'easel'
      ? `Small Painting · Easel (${work.sz}×${work.sz})`
      : `Wall Painting (${work.sz}×${work.sz})`;
  }

  function shortMediumTag(work) {
    if (work.kind === 'sculpture') return 'Sculpture';
    if (work.kind === 'video') return 'Video';
    if (work.kind === 'interpretive') return work.interpMode === 'kinetic' ? 'Kinetic' : 'Interpretive';
    return work.display === 'easel' ? 'Easel' : 'Wall';
  }

  /* ========================================================================
     Build the Physical Museum Hall Corridor
     ======================================================================== */

  function updateHeaderMeta() {
    const n = works.length;
    el.worksCount.textContent =
      n === 0 ? 'Gallery open' : n === 1 ? '1 exhibit' : `${n} exhibits`;
    el.storeStatus.textContent =
      api.mode === 'demo' ? 'Preview hall' : api.mode === 'local' ? 'Local mode' : 'Shared museum';
    const nextNum = works.reduce((m, w) => Math.max(m, w.n || 0), 0) + 1;
    el.nextExhibitNum.textContent = `#${String(nextNum).padStart(2, '0')}`;
  }

  function createMuseumProp(type) {
    const prop = document.createElement('div');
    prop.className = `museum-prop prop-${type}`;
    prop.setAttribute('aria-hidden', 'true');
    if (type === 'bench') {
      prop.innerHTML = `
        <div class="bench-cushion"></div>
        <div class="bench-frame"></div>
        <div class="bench-legs"><span></span><span></span></div>
        <div class="prop-shadow"></div>
      `;
    } else {
      prop.innerHTML = `
        <div class="plant-canopy"><span></span><span></span><span></span></div>
        <div class="plant-stem"></div>
        <div class="plant-pot"></div>
        <div class="prop-shadow"></div>
      `;
    }
    return prop;
  }

  function createExhibitBay(work, idx) {
    const kind = Codec.validKind(work.kind);
    const disp = Codec.validDisplay(work.display, kind);

    const bay = document.createElement('article');
    bay.className = `exhibit-bay bay-${disp} kind-${kind}`;
    bay.dataset.workId = work.id;

    // Overhead museum brass track spotlight lamp + soft light cone
    const lamp = document.createElement('div');
    lamp.className = 'bay-spotlight';
    lamp.setAttribute('aria-hidden', 'true');
    lamp.innerHTML = '<div class="lamp-head"></div><div class="lamp-cone"></div>';
    bay.appendChild(lamp);

    // Clickable exhibit trigger
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'exhibit-trigger';
    trigger.setAttribute('aria-label', `Inspect #${work.n} ${work.title}, ${shortMediumTag(work)} signed by ${work.artist}`);

    const canvas = document.createElement('canvas');
    let isLive = false;

    if (disp === 'pedestal') {
      // 3D Voxel Sculpture resting on a fluted marble museum pedestal
      canvas.width = 210;
      canvas.height = 210;
      canvas.className = 'sculpture-canvas';
      Codec.renderSculptureToCanvas(canvas, work, 0.55 + idx * 0.6);
      isLive = true;

      const stage = document.createElement('div');
      stage.className = 'pedestal-assembly';
      stage.appendChild(canvas);

      const plinth = document.createElement('div');
      plinth.className = 'marble-pedestal';
      plinth.innerHTML = `
        <div class="pedestal-top"></div>
        <div class="pedestal-shaft">
          <div class="pedestal-plaque">
            <span class="pp-num">#${work.n}</span>
            <span class="pp-title"></span>
            <span class="pp-artist"></span>
          </div>
        </div>
        <div class="pedestal-base"></div>
        <div class="floor-shadow ped-shadow"></div>
      `;
      plinth.querySelector('.pp-title').textContent = work.title;
      plinth.querySelector('.pp-artist').textContent = `— ${work.artist}`;
      stage.appendChild(plinth);
      trigger.appendChild(stage);
    } else if (disp === 'easel') {
      // Small artwork resting physically on a wooden oak A-frame museum easel
      canvas.width = 160;
      canvas.height = 160;
      Codec.renderExhibitFrame(canvas, work, { timeSec: 0 });
      isLive = kind === 'interpretive' && work.interpMode === 'kinetic';

      const easelWrap = document.createElement('div');
      easelWrap.className = 'easel-assembly';

      const topPeg = document.createElement('div');
      topPeg.className = 'easel-mast-top';
      easelWrap.appendChild(topPeg);

      const frameShell = document.createElement('div');
      frameShell.className = `frame-shell frame-${Codec.validFrame(work.frame)} easel-frame`;
      const mat = document.createElement('div');
      mat.className = 'frame-mat';
      mat.appendChild(canvas);
      frameShell.appendChild(mat);
      easelWrap.appendChild(frameShell);

      const ledge = document.createElement('div');
      ledge.className = 'easel-ledge';
      easelWrap.appendChild(ledge);

      const legs = document.createElement('div');
      legs.className = 'easel-legs';
      legs.innerHTML = '<span class="el-back"></span><span class="el-left"></span><span class="el-right"></span><span class="el-bar"></span>';
      easelWrap.appendChild(legs);

      const shadow = document.createElement('div');
      shadow.className = 'floor-shadow easel-shadow';
      easelWrap.appendChild(shadow);

      trigger.appendChild(easelWrap);
    } else if (disp === 'screen') {
      // Pixel Video playing live on a framed museum cinema monitor
      canvas.width = 224;
      canvas.height = 224;
      Codec.renderExhibitFrame(canvas, work, { timeSec: 0 });
      isLive = true;

      const screenShell = document.createElement('div');
      screenShell.className = 'cinema-screen-shell wall-cinema';
      const inner = document.createElement('div');
      inner.className = 'cinema-bezel';
      inner.appendChild(canvas);
      const recBadge = document.createElement('span');
      recBadge.className = 'cinema-live-badge';
      recBadge.innerHTML = '<span class="live-dot"></span>LOOP';
      inner.appendChild(recBadge);
      screenShell.appendChild(inner);
      trigger.appendChild(screenShell);
    } else {
      // Big Framed Artwork hung eye-level on the sunlit plaster museum wall
      canvas.width = 240;
      canvas.height = 240;
      Codec.renderExhibitFrame(canvas, work, { timeSec: 0 });
      isLive = kind === 'interpretive' && work.interpMode === 'kinetic';

      const frameShell = document.createElement('div');
      frameShell.className = `frame-shell frame-${Codec.validFrame(work.frame)} wall-big-frame`;
      const mat = document.createElement('div');
      mat.className = 'frame-mat';
      mat.appendChild(canvas);
      frameShell.appendChild(mat);
      trigger.appendChild(frameShell);
    }

    // Wall/Easel Museum Plaque (pedestal has its own inlaid brass plaque on the shaft!)
    if (disp !== 'pedestal') {
      const plaque = document.createElement('div');
      plaque.className = 'bay-plaque';
      const row1 = document.createElement('div');
      row1.className = 'bay-plaque-row';
      const title = document.createElement('span');
      title.className = 'bay-plaque-title';
      title.textContent = work.title;
      const num = document.createElement('span');
      num.className = 'bay-plaque-num';
      num.textContent = `#${work.n}`;
      row1.appendChild(title);
      row1.appendChild(num);

      const row2 = document.createElement('div');
      row2.className = 'bay-plaque-meta';
      const sig = document.createElement('span');
      sig.className = 'bay-plaque-sig';
      sig.textContent = `— ${work.artist}`;
      const tag = document.createElement('span');
      tag.className = 'bay-plaque-tag';
      tag.textContent = shortMediumTag(work);
      row2.appendChild(sig);
      row2.appendChild(tag);

      plaque.appendChild(row1);
      plaque.appendChild(row2);
      trigger.appendChild(plaque);
    }

    trigger.addEventListener('click', () => {
      if (hallDraggedDist > 8) return;
      openInspect(work.id);
    });

    bay.appendChild(trigger);

    if (isLive) {
      liveExhibits.push({ work, canvas, bayEl: bay, phase: idx * 0.7 });
    }
    return bay;
  }

  function createOpenStationBay(cfg) {
    const bay = document.createElement('article');
    bay.className = `exhibit-bay bay-${cfg.display} open-station-bay`;
    bay.dataset.stationLabel = cfg.label;

    const lamp = document.createElement('div');
    lamp.className = 'bay-spotlight';
    lamp.setAttribute('aria-hidden', 'true');
    lamp.innerHTML = '<div class="lamp-head"></div><div class="lamp-cone"></div>';
    bay.appendChild(lamp);

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'exhibit-trigger';
    trigger.setAttribute('aria-label', `${cfg.title} — ${cfg.sub}`);

    if (cfg.display === 'pedestal') {
      const stage = document.createElement('div');
      stage.className = 'pedestal-assembly';
      stage.innerHTML = `
        <div class="open-pedestal-air">
          <div class="open-cube-hint" aria-hidden="true"><span>+</span></div>
        </div>
        <div class="marble-pedestal">
          <div class="pedestal-top"></div>
          <div class="pedestal-shaft">
            <div class="pedestal-plaque">
              <span class="pp-num">3D STUDIO</span>
              <span class="pp-title">${cfg.title}</span>
              <span class="pp-artist">${cfg.sub}</span>
            </div>
          </div>
          <div class="pedestal-base"></div>
          <div class="floor-shadow ped-shadow"></div>
        </div>
      `;
      trigger.appendChild(stage);
    } else if (cfg.display === 'easel') {
      const easel = document.createElement('div');
      easel.className = 'easel-assembly';
      easel.innerHTML = `
        <div class="easel-mast-top"></div>
        <div class="frame-shell frame-oak easel-frame">
          <div class="frame-mat empty-mat empty-mat-sm">
            <span class="empty-num">EASEL</span>
            <span class="empty-prompt">+ Paint</span>
          </div>
        </div>
        <div class="easel-ledge"></div>
        <div class="easel-legs"><span class="el-back"></span><span class="el-left"></span><span class="el-right"></span><span class="el-bar"></span></div>
        <div class="floor-shadow easel-shadow"></div>
      `;
      trigger.appendChild(easel);
    } else if (cfg.display === 'screen') {
      const scr = document.createElement('div');
      scr.className = 'cinema-screen-shell wall-cinema';
      scr.innerHTML = `
        <div class="cinema-bezel empty-screen-mat">
          <span class="cinema-live-badge"><span class="live-dot"></span>VIDEO</span>
          <span class="empty-screen-plus">+</span>
          <span class="empty-screen-lbl">Animate frames</span>
        </div>
      `;
      trigger.appendChild(scr);
    } else {
      const fr = document.createElement('div');
      fr.className = `frame-shell frame-${cfg.frame || 'gold'} wall-big-frame`;
      fr.innerHTML = `
        <div class="frame-mat empty-mat">
          <span class="empty-num">${cfg.eyebrow}</span>
          <span class="empty-prompt">${cfg.prompt}</span>
        </div>
      `;
      trigger.appendChild(fr);
    }

    if (cfg.display !== 'pedestal') {
      const plaque = document.createElement('div');
      plaque.className = 'bay-plaque open-plaque';
      plaque.innerHTML = `
        <div class="bay-plaque-row">
          <span class="bay-plaque-title">${cfg.title}</span>
          <span class="bay-plaque-tag">${cfg.tag}</span>
        </div>
        <div class="bay-plaque-meta">
          <span class="bay-plaque-sig">${cfg.sub}</span>
        </div>
      `;
      trigger.appendChild(plaque);
    }

    trigger.addEventListener('click', () => {
      if (hallDraggedDist > 8) return;
      studio.open(cfg.medium, cfg.initDisplay || null);
    });

    bay.appendChild(trigger);
    return bay;
  }

  function renderMuseumHall() {
    updateHeaderMeta();
    visibleWorks = activeWing === 'all'
      ? works.slice()
      : works.filter((w) => w.kind === activeWing);

    liveExhibits = [];
    el.exhibitsTrack.innerHTML = '';

    const openWingBay = document.getElementById('open-wing-bay');
    const frag = document.createDocumentFragment();

    if (works.length === 0 && activeWing === 'all') {
      // Fresh open museum: showcase all 5 interactive museum stations ready for visitors!
      const stations = [
        { display: 'wall', frame: 'gold', medium: 'painting', initDisplay: 'wall', eyebrow: '#01 · WALL', prompt: 'Hang a painting', title: 'Big Wall Painting', sub: '16×16 to 32×32 framed', tag: 'Wall', label: 'Open Wall Frame' },
        { display: 'easel', medium: 'painting', initDisplay: 'easel', title: 'Small Easel Study', sub: 'Rest on a wooden easel', tag: 'Easel', label: 'Open Wooden Easel' },
        { display: 'pedestal', medium: 'sculpture', title: 'Sculpt in 3D', sub: '8×8×8 marble plinth', label: 'Open Marble Pedestal' },
        { display: 'screen', medium: 'video', title: 'Looping Pixel Video', sub: 'Frame-by-frame cinema', tag: 'Video', label: 'Open Cinema Screen' },
        { display: 'wall', frame: 'ebony', medium: 'interpretive', initDisplay: 'wall', eyebrow: 'INTERPRETIVE', prompt: 'Paint or light', title: 'Interpretive Art', sub: 'Expressive or kinetic light', tag: 'Interpretive', label: 'Open Interpretive Wall' },
      ];
      stations.forEach((st, idx) => {
        if (idx === 2) frag.appendChild(createMuseumProp('bench'));
        if (idx === 4) frag.appendChild(createMuseumProp('plant'));
        frag.appendChild(createOpenStationBay(st));
      });
      if (openWingBay) openWingBay.hidden = true;
    } else if (visibleWorks.length === 0 && activeWing !== 'all') {
      const msg = document.createElement('div');
      msg.className = 'empty-wing-note';
      msg.innerHTML = `<p>No ${activeWing} works in this wing yet — be the first to create one!</p>`;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-create';
      b.textContent = `+ Create ${activeWing.charAt(0).toUpperCase() + activeWing.slice(1)}`;
      b.addEventListener('click', () => studio.open(activeWing));
      msg.appendChild(b);
      frag.appendChild(msg);
      if (openWingBay) openWingBay.hidden = false;
    } else {
      visibleWorks.forEach((work, idx) => {
        if (idx > 0 && idx % 3 === 0) {
          frag.appendChild(createMuseumProp(idx % 6 === 0 ? 'plant' : 'bench'));
        }
        frag.appendChild(createExhibitBay(work, idx));
      });
      if (openWingBay) openWingBay.hidden = false;
    }

    el.exhibitsTrack.appendChild(frag);
    updateHallProgress();
  }

  /* ========================================================================
     Walkable Strolling, Visitor Character & Live Exhibit Animation Loop
     ======================================================================== */

  function setVisitorWalking(walking, dir = 1) {
    el.visitorSprite.classList.toggle('walking', walking);
    if (dir < 0) el.visitorSprite.classList.add('facing-left');
    else if (dir > 0) el.visitorSprite.classList.remove('facing-left');
  }

  function updateHallProgress() {
    const vp = el.viewport;
    const maxScroll = Math.max(0, vp.scrollWidth - vp.clientWidth);
    const pct = maxScroll > 0 ? Math.max(0, Math.min(1, vp.scrollLeft / maxScroll)) : 0;
    el.hallProgressFill.style.width = `${Math.round(pct * 100)}%`;

    el.walkLeftBtn.disabled = vp.scrollLeft <= 4;
    el.walkRightBtn.disabled = maxScroll <= 4 || vp.scrollLeft >= maxScroll - 4;

    // Identify nearest exhibit or station to center of screen
    if (vp.scrollLeft < 180) {
      el.hallPosLabel.textContent = 'Entrance Atrium';
      return;
    }
    const centerX = vp.clientWidth * 0.5;
    let closestBay = null;
    let bestD = Infinity;
    el.exhibitsTrack.querySelectorAll('.exhibit-bay').forEach((bay) => {
      const r = bay.getBoundingClientRect();
      const d = Math.abs(r.left + r.width * 0.5 - centerX);
      if (d < bestD) {
        bestD = d;
        closestBay = bay;
      }
    });
    if (closestBay && bestD < 280) {
      if (closestBay.dataset.workId) {
        const w = works.find((x) => x.id === closestBay.dataset.workId);
        if (w) {
          el.hallPosLabel.textContent = `#${w.n} · ${w.title}`;
          return;
        }
      } else if (closestBay.dataset.stationLabel) {
        el.hallPosLabel.textContent = closestBay.dataset.stationLabel;
        return;
      }
    }
    if (pct > 0.92) {
      el.hallPosLabel.textContent = 'Open Exhibition Wall';
    } else {
      el.hallPosLabel.textContent = 'Main Gallery Hall';
    }
  }

  function scrollToExhibit(workId) {
    const bay = el.exhibitsTrack.querySelector(`.exhibit-bay[data-work-id="${workId}"]`);
    if (!bay) return;
    const vpRect = el.viewport.getBoundingClientRect();
    const bayRect = bay.getBoundingClientRect();
    const bayAbsLeft = bayRect.left - vpRect.left + el.viewport.scrollLeft;
    const targetLeft = bayAbsLeft - el.viewport.clientWidth * 0.5 + bayRect.width * 0.5;
    el.viewport.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }

  function startHallLoop() {
    let lastTs = performance.now();
    let lastVideoPaint = 0;

    function tick(now) {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      const tSec = now / 1000;

      // Keyboard walking when no modal is open
      const modalOpen = !el.inspectModal.hidden || !el.dirModal.hidden || studio.isOpen();
      if (!modalOpen && (keys.left || keys.right)) {
        const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        if (dir !== 0) {
          el.viewport.scrollLeft += dir * 480 * dt;
          setVisitorWalking(true, dir);
        }
      }

      // Render ONLY live exhibits currently visible in the viewport (~24fps smooth)
      if (!document.hidden && now - lastVideoPaint >= 42) {
        lastVideoPaint = now;
        const vw = window.innerWidth;
        for (const item of liveExhibits) {
          const r = item.bayEl.getBoundingClientRect();
          if (r.right < -60 || r.left > vw + 60) continue;
          if (item.work.kind === 'sculpture') {
            Codec.renderSculptureToCanvas(item.canvas, item.work, item.phase + tSec * 0.42);
          } else {
            Codec.renderExhibitFrame(item.canvas, item.work, { timeSec: tSec });
          }
        }

        // Also animate open Inspection Lightbox if viewing Sculpture / Video / Kinetic
        if (!el.inspectModal.hidden && activeInspectId) {
          const w = getActiveWork();
          if (w && (w.kind === 'sculpture' || w.kind === 'video' || (w.kind === 'interpretive' && w.interpMode === 'kinetic'))) {
            if (w.kind === 'sculpture') {
              if (!inspectPaused && !inspectDragging) inspectYaw += 0.022;
              Codec.renderSculptureToCanvas(el.inspectCanvas, w, inspectYaw, null);
            } else if (!inspectPaused) {
              Codec.renderExhibitFrame(el.inspectCanvas, w, { timeSec: tSec });
            }
          }
        }
      }

      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  /* ========================================================================
     Museum Directory Drawer (Quick Jump to Any Exhibit)
     ======================================================================== */

  function renderDirectory() {
    const q = el.dirSearch.value.trim().toLowerCase();
    let list = works.slice();
    if (q) {
      list = list.filter((w) =>
        `${w.title} ${w.artist} ${w.kind} ${w.display} ${w.note || ''} #${w.n}`.toLowerCase().includes(q)
      );
    }
    if (el.dirSort.value === 'newest') list.sort((a, b) => b.n - a.n || b.ts - a.ts);
    else list.sort((a, b) => a.n - b.n || a.ts - b.ts);

    el.dirSub.textContent = `${list.length} of ${works.length} exhibits in the collection`;
    el.dirGrid.innerHTML = '';

    if (!list.length) {
      el.dirGrid.innerHTML = '<p class="dir-empty">No matching exhibits in the museum yet.</p>';
      return;
    }

    const frag = document.createDocumentFragment();
    for (const w of list) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'dir-card';
      const thumb = document.createElement('canvas');
      thumb.width = 128;
      thumb.height = 128;
      Codec.renderExhibitFrame(thumb, w, {
        timeSec: 0,
        yawRad: 0.65,
        bgFill: w.kind === 'sculpture' ? '#f3efe7' : null,
      });
      card.appendChild(thumb);

      const meta = document.createElement('div');
      meta.className = 'dir-meta';
      const t = document.createElement('div');
      t.className = 'dir-title';
      t.textContent = `#${w.n} ${w.title}`;
      const sub = document.createElement('div');
      sub.className = 'dir-sub';
      sub.textContent = `${w.artist} · ${shortMediumTag(w)}`;
      meta.appendChild(t);
      meta.appendChild(sub);
      card.appendChild(meta);

      card.addEventListener('click', () => {
        el.dirModal.hidden = true;
        if (activeWing !== 'all' && activeWing !== w.kind) {
          setWing('all');
        }
        setTimeout(() => {
          scrollToExhibit(w.id);
          openInspect(w.id);
        }, 60);
      });
      frag.appendChild(card);
    }
    el.dirGrid.appendChild(frag);
  }

  /* ========================================================================
     Step-Closer Inspection Lightbox
     ======================================================================== */

  function getActiveWork() {
    return works.find((w) => w.id === activeInspectId) || null;
  }

  function openInspect(workId, updateHash = true) {
    const work = works.find((w) => w.id === workId);
    if (!work) return;
    activeInspectId = work.id;
    inspectYaw = 0.65;
    inspectPaused = false;

    const kind = Codec.validKind(work.kind);
    const disp = Codec.validDisplay(work.display, kind);

    el.inspectPedestalCap.hidden = disp !== 'pedestal';
    if (disp === 'pedestal') {
      el.inspectFrameShell.className = 'inspect-sculpture-wrap';
      el.inspectMat.className = 'inspect-sculpture-mat';
    } else if (disp === 'screen') {
      el.inspectFrameShell.className = 'cinema-screen-shell inspect-frame';
      el.inspectMat.className = 'cinema-bezel';
    } else {
      el.inspectFrameShell.className = `frame-shell frame-${Codec.validFrame(work.frame)} inspect-frame`;
      el.inspectMat.className = 'frame-mat';
    }

    el.inspectCanvas.width = 384;
    el.inspectCanvas.height = 384;
    Codec.renderExhibitFrame(el.inspectCanvas, work, { timeSec: 0, yawRad: inspectYaw });

    const isAnimated = kind === 'sculpture' || kind === 'video' || (kind === 'interpretive' && work.interpMode === 'kinetic');
    el.inspectMediaControls.hidden = !isAnimated;
    if (isAnimated) {
      el.inspectPlayBtn.textContent = 'Pause';
      el.inspectMediaHint.textContent =
        kind === 'sculpture'
          ? 'Drag artwork to rotate 360°'
          : kind === 'video'
          ? `${(work.frames || []).length} frames · ${work.fps || 5} fps`
          : 'Live kinetic light installation';
    }

    el.inspectNum.textContent = `#${work.n}`;
    el.inspectMedium.textContent = mediumDisplayLabel(work);
    el.inspectTitle.textContent = work.title;
    el.inspectArtist.textContent = work.artist;
    el.inspectDate.textContent = formatFullDate(work.ts);

    if (work.note) {
      el.inspectNote.textContent = work.note;
      el.inspectNote.hidden = false;
    } else {
      el.inspectNote.hidden = true;
    }

    el.inspectPalette.innerHTML = '';
    for (const hex of work.pal || []) {
      const dot = document.createElement('span');
      dot.className = 'inspect-dot';
      dot.style.background = hex;
      dot.title = hex;
      el.inspectPalette.appendChild(dot);
    }

    el.inspectRemoveBtn.hidden = !api.isMine(work.id);
    el.flagForm.hidden = true;
    el.flagReasonInput.value = '';

    const walkList = visibleWorks.length ? visibleWorks : works;
    el.inspectPrevBtn.disabled = walkList.length < 2;
    el.inspectNextBtn.disabled = walkList.length < 2;

    el.inspectModal.hidden = false;
    if (updateHash) history.replaceState(null, '', `#art-${work.n}`);
  }

  function closeInspect() {
    el.inspectModal.hidden = true;
    activeInspectId = null;
    if (window.location.hash.startsWith('#art-')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  function stepInspect(delta) {
    const list = visibleWorks.length ? visibleWorks : works;
    if (list.length < 2) return;
    const idx = list.findIndex((w) => w.id === activeInspectId);
    const next = list[(idx + delta + list.length) % list.length];
    scrollToExhibit(next.id);
    openInspect(next.id);
  }

  function setWing(wing) {
    activeWing = wing;
    el.wingPills.querySelectorAll('.wing-pill').forEach((b) => {
      const act = b.dataset.wing === wing;
      b.classList.toggle('active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    renderMuseumHall();
    if (wing !== 'all' && visibleWorks.length > 0) {
      setTimeout(() => scrollToExhibit(visibleWorks[0].id), 40);
    }
  }

  /* ========================================================================
     Studio Integration & Shared Sync
     ======================================================================== */

  const studio = window.PixelStudio.createStudio({
    onToast: showToast,
    async onPublish(payload) {
      const res = await api.add(payload);
      works = res.all;
      if (activeWing !== 'all' && activeWing !== res.work.kind) {
        setWing('all');
      } else {
        renderMuseumHall();
      }
      setTimeout(() => {
        scrollToExhibit(res.work.id);
        openInspect(res.work.id);
      }, 90);
      showToast(
        res.mode === 'local'
          ? `Installed #${res.work.n} locally (shared museum offline)`
          : `Installed #${res.work.n} “${res.work.title}” in the museum!`
      );
    },
  });

  async function loadMuseum(isRefresh = false) {
    if (isRefresh) el.refreshBtn.classList.add('spinning');
    try {
      works = await api.list();
      renderMuseumHall();
      if (isRefresh) showToast(`Museum refreshed (${works.length} exhibits)`);
      openDeepLinkIfPresent();
    } finally {
      el.refreshBtn.classList.remove('spinning');
    }
  }

  function openDeepLinkIfPresent() {
    const m = window.location.hash.match(/^#art-(\d+)$/);
    if (!m) return;
    const num = parseInt(m[1], 10);
    const hit = works.find((w) => w.n === num);
    if (hit) {
      setTimeout(() => {
        scrollToExhibit(hit.id);
        openInspect(hit.id, false);
      }, 120);
    }
  }

  /* ========================================================================
     Events & Museum Navigation
     ======================================================================== */

  function bindEvents() {
    el.returnEntranceBtn.addEventListener('click', () => {
      el.viewport.scrollTo({ left: 0, behavior: 'smooth' });
    });

    el.walkInBtn.addEventListener('click', () => {
      if (visibleWorks.length > 0) {
        scrollToExhibit(visibleWorks[0].id);
      } else {
        const firstBay = el.exhibitsTrack.querySelector('.exhibit-bay');
        if (firstBay) {
          const vpRect = el.viewport.getBoundingClientRect();
          const bayRect = firstBay.getBoundingClientRect();
          const absLeft = bayRect.left - vpRect.left + el.viewport.scrollLeft;
          const targetLeft = Math.max(240, absLeft - el.viewport.clientWidth * 0.42 + bayRect.width * 0.5);
          el.viewport.scrollTo({ left: targetLeft, behavior: 'smooth' });
        } else {
          el.viewport.scrollBy({ left: 460, behavior: 'smooth' });
        }
      }
    });

    window.addEventListener('resize', updateHallProgress);

    el.openStudioBtn.addEventListener('click', () => studio.open());
    el.atriumCreateBtn.addEventListener('click', () => studio.open());
    el.openWingCard.addEventListener('click', () => studio.open(activeWing !== 'all' ? activeWing : null));
    el.openWingCard.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        studio.open(activeWing !== 'all' ? activeWing : null);
      }
    });

    el.refreshBtn.addEventListener('click', () => loadMuseum(true));

    el.wingPills.addEventListener('click', (e) => {
      const b = e.target.closest('.wing-pill');
      if (b) setWing(b.dataset.wing);
    });

    // Stroll arrows
    el.walkLeftBtn.addEventListener('click', () => el.viewport.scrollBy({ left: -340, behavior: 'smooth' }));
    el.walkRightBtn.addEventListener('click', () => el.viewport.scrollBy({ left: 340, behavior: 'smooth' }));

    // Horizontal wheel scrolling (vertical scroll glides smoothly along the gallery hall!)
    el.viewport.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          el.viewport.scrollLeft += e.deltaY * 1.15;
        }
      },
      { passive: false }
    );

    // Click-and-drag strolling along the museum floor/wall
    el.viewport.addEventListener('mousedown', (e) => {
      if (e.target.closest('button, a, input, select')) return;
      isHallDragging = true;
      hallDraggedDist = 0;
      hallDragStartX = e.clientX;
      hallDragStartScroll = el.viewport.scrollLeft;
      el.viewport.classList.add('dragging');
    });
    window.addEventListener('mousemove', (e) => {
      if (!isHallDragging) return;
      const dx = e.clientX - hallDragStartX;
      hallDraggedDist = Math.abs(dx);
      el.viewport.scrollLeft = hallDragStartScroll - dx;
    });
    window.addEventListener('mouseup', () => {
      if (!isHallDragging) return;
      isHallDragging = false;
      el.viewport.classList.remove('dragging');
      setTimeout(() => { hallDraggedDist = 0; }, 50);
    });

    // Animate visitor stride on any scroll
    el.viewport.addEventListener('scroll', () => {
      const cur = el.viewport.scrollLeft;
      const diff = cur - lastScrollLeft;
      lastScrollLeft = cur;
      if (Math.abs(diff) > 0.5) {
        setVisitorWalking(true, diff > 0 ? 1 : -1);
        clearTimeout(walkStopTimer);
        walkStopTimer = setTimeout(() => {
          if (!keys.left && !keys.right) setVisitorWalking(false, 0);
        }, 160);
      }
      updateHallProgress();
    });

    // Directory Drawer
    el.directoryBtn.addEventListener('click', () => {
      renderDirectory();
      el.dirModal.hidden = false;
      setTimeout(() => el.dirSearch.focus(), 60);
    });
    el.dirCloseBtn.addEventListener('click', () => { el.dirModal.hidden = true; });
    el.dirModal.addEventListener('click', (e) => { if (e.target === el.dirModal) el.dirModal.hidden = true; });
    el.dirSearch.addEventListener('input', renderDirectory);
    el.dirSort.addEventListener('change', renderDirectory);

    // Inspection Lightbox events
    el.inspectCloseBtn.addEventListener('click', closeInspect);
    el.inspectModal.addEventListener('click', (e) => { if (e.target === el.inspectModal) closeInspect(); });
    el.inspectPrevBtn.addEventListener('click', () => stepInspect(-1));
    el.inspectNextBtn.addEventListener('click', () => stepInspect(1));

    el.inspectPlayBtn.addEventListener('click', () => {
      inspectPaused = !inspectPaused;
      el.inspectPlayBtn.textContent = inspectPaused ? 'Resume' : 'Pause';
    });

    // Drag to spin 3D sculpture inside Step-Closer Lightbox
    el.inspectCanvas.addEventListener('pointerdown', (e) => {
      const w = getActiveWork();
      if (!w || w.kind !== 'sculpture') return;
      inspectDragging = true;
      inspectDragX = e.clientX;
      el.inspectCanvas.setPointerCapture(e.pointerId);
    });
    el.inspectCanvas.addEventListener('pointermove', (e) => {
      if (!inspectDragging) return;
      inspectYaw += (e.clientX - inspectDragX) * 0.015;
      inspectDragX = e.clientX;
      const w = getActiveWork();
      if (w) Codec.renderSculptureToCanvas(el.inspectCanvas, w, inspectYaw, null);
    });
    el.inspectCanvas.addEventListener('pointerup', () => { inspectDragging = false; });
    el.inspectCanvas.addEventListener('pointercancel', () => { inspectDragging = false; });

    el.inspectDownloadBtn.addEventListener('click', () => {
      const w = getActiveWork();
      if (!w) return;
      const url = Codec.exportPngDataUrl(w, 512);
      const a = document.createElement('a');
      const slug = w.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `exhibit-${w.n}`;
      a.href = url;
      a.download = `museum-${w.n}-${slug}.png`;
      a.click();
      showToast('Saved crisp 512×512 PNG');
    });

    el.inspectShareBtn.addEventListener('click', async () => {
      const w = getActiveWork();
      if (!w) return;
      const link = `${window.location.origin}${window.location.pathname}#art-${w.n}`;
      try {
        await navigator.clipboard.writeText(link);
        showToast(`Copied link to #${w.n}`);
      } catch (_) {
        showToast(link);
      }
    });

    el.inspectRemoveBtn.addEventListener('click', async () => {
      const w = getActiveWork();
      if (!w || !api.isMine(w.id)) return;
      const title = w.title;
      try {
        works = await api.removeOwn(w.id);
        closeInspect();
        renderMuseumHall();
        showToast(`Removed “${title}” from the museum`);
      } catch (_) {
        showToast('Could not remove exhibit right now');
      }
    });

    el.inspectFlagBtn.addEventListener('click', () => {
      el.flagForm.hidden = !el.flagForm.hidden;
      if (!el.flagForm.hidden) el.flagReasonInput.focus();
    });
    el.flagCancelBtn.addEventListener('click', () => { el.flagForm.hidden = true; });
    el.flagForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const w = getActiveWork();
      if (!w) return;
      const res = await api.sendReport(w, el.flagReasonInput.value);
      el.flagForm.hidden = true;
      el.flagReasonInput.value = '';
      showToast(res && res.duplicate ? 'Already sent for review' : 'Sent to review queue — thank you');
    });

    // Global keyboard strolling & shortcuts
    document.addEventListener('keydown', (e) => {
      const inField = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement && document.activeElement.tagName);
      if (e.key === 'Escape') {
        if (!el.inspectModal.hidden) closeInspect();
        else if (!el.dirModal.hidden) el.dirModal.hidden = true;
        else if (studio.isOpen()) studio.close();
        return;
      }
      if (inField) return;
      if (!el.inspectModal.hidden) {
        if (e.key === 'ArrowLeft') stepInspect(-1);
        else if (e.key === 'ArrowRight') stepInspect(1);
        return;
      }
      if (!studio.isOpen() && el.dirModal.hidden) {
        if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') keys.right = true;
        else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') keys.left = true;
      }
    });

    document.addEventListener('keyup', (e) => {
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') keys.right = false;
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') keys.left = false;
      if (!keys.left && !keys.right) setVisitorWalking(false, 0);
    });
  }

  // Test & Debug Bridge
  window.__gallery = {
    getWorks: () => works.slice(),
    getVisibleWorks: () => visibleWorks.slice(),
    getMode: () => api.mode,
    openStudio: (m) => studio.open(m),
    getStudio: () => studio,
    openInspect: (id) => openInspect(id),
    scrollToExhibit,
    scrollTo: (x) => el.viewport.scrollTo({ left: x, behavior: 'instant' }),
    setWing,
    reload: () => loadMuseum(false),
  };

  bindEvents();
  loadMuseum(false);
  startHallLoop();
})();
