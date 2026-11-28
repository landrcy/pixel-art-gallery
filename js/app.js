/* ==========================================================================
   js/app.js — Pixel Art Gallery Wall, Inspection Lightbox & Shared Sync
   ========================================================================== */

(() => {
  const Codec = window.PixelCodec;
  const Store = window.PixelStore;
  const api = Store.createGalleryApi();

  let works = [];
  let filteredWorks = [];
  let searchQuery = '';
  let sortMode = 'newest';
  let shuffleSeed = 0;
  let activeInspectId = null;
  let toastTimer = null;

  const el = {
    worksCount: document.getElementById('works-count'),
    storeStatus: document.getElementById('store-status'),
    searchInput: document.getElementById('gallery-search'),
    sortSelect: document.getElementById('gallery-sort'),
    refreshBtn: document.getElementById('refresh-btn'),
    openStudioBtn: document.getElementById('open-studio-btn'),
    emptyPaintBtn: document.getElementById('empty-paint-btn'),
    clearSearchBtn: document.getElementById('clear-search-btn'),

    loadingState: document.getElementById('gallery-loading'),
    emptyState: document.getElementById('gallery-empty'),
    noMatchState: document.getElementById('gallery-no-match'),
    wall: document.getElementById('gallery-wall'),

    inspectModal: document.getElementById('inspect-modal'),
    inspectCloseBtn: document.getElementById('inspect-close-btn'),
    inspectPrevBtn: document.getElementById('inspect-prev-btn'),
    inspectNextBtn: document.getElementById('inspect-next-btn'),
    inspectFrameShell: document.getElementById('inspect-frame-shell'),
    inspectCanvas: document.getElementById('inspect-canvas'),
    inspectNum: document.getElementById('inspect-num'),
    inspectSize: document.getElementById('inspect-size'),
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
    }, 3000);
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

  function hashStr(str, seed) {
    let h = (2166136261 ^ seed) >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h;
  }

  function updateHeaderStatus() {
    const cnt = works.length;
    el.worksCount.textContent =
      cnt === 0 ? 'No works yet' : cnt === 1 ? '1 work on display' : `${cnt} works on display`;
    const m = api.mode;
    el.storeStatus.textContent =
      m === 'demo' ? 'Preview wall' : m === 'local' ? 'Local fallback' : 'Shared community wall';
  }

  function computeFiltered() {
    const q = searchQuery.trim().toLowerCase();
    let list = works.slice();
    if (q) {
      list = list.filter((w) => {
        const hay = `${w.title} ${w.artist} ${w.note || ''} #${w.n}`.toLowerCase();
        return hay.includes(q);
      });
    }
    if (sortMode === 'newest') {
      list.sort((a, b) => b.n - a.n || b.ts - a.ts);
    } else if (sortMode === 'oldest') {
      list.sort((a, b) => a.n - b.n || a.ts - b.ts);
    } else if (sortMode === 'shuffle') {
      list.sort((a, b) => hashStr(a.id, shuffleSeed) - hashStr(b.id, shuffleSeed));
    }
    filteredWorks = list;
  }

  function renderWall() {
    el.loadingState.hidden = true;
    updateHeaderStatus();
    computeFiltered();

    if (works.length === 0) {
      el.emptyState.hidden = false;
      el.noMatchState.hidden = true;
      el.wall.hidden = true;
      return;
    }

    el.emptyState.hidden = true;
    if (filteredWorks.length === 0) {
      el.noMatchState.hidden = false;
      el.wall.hidden = true;
      return;
    }

    el.noMatchState.hidden = true;
    el.wall.hidden = false;
    el.wall.innerHTML = '';

    const frag = document.createDocumentFragment();
    for (const work of filteredWorks) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'art-card';
      card.dataset.workId = work.id;
      card.setAttribute('aria-label', `${work.title}, signed by ${work.artist}`);

      const frameShell = document.createElement('div');
      frameShell.className = `frame-shell frame-${Codec.validFrame(work.frame)}`;

      const mat = document.createElement('div');
      mat.className = 'frame-mat';

      const canvas = document.createElement('canvas');
      const scale = work.sz <= 16 ? 12 : work.sz <= 24 ? 10 : 8;
      Codec.renderToCanvas(canvas, work, scale);
      mat.appendChild(canvas);

      const badge = document.createElement('span');
      badge.className = 'art-card-badge';
      badge.textContent = `${work.sz}×${work.sz}`;
      mat.appendChild(badge);

      frameShell.appendChild(mat);
      card.appendChild(frameShell);

      const plaque = document.createElement('div');
      plaque.className = 'wall-plaque';

      const top = document.createElement('div');
      top.className = 'plaque-top';
      const title = document.createElement('h3');
      title.className = 'plaque-title';
      title.textContent = work.title;
      const num = document.createElement('span');
      num.className = 'plaque-num';
      num.textContent = `#${work.n}`;
      top.appendChild(title);
      top.appendChild(num);

      const meta = document.createElement('div');
      meta.className = 'plaque-meta';
      const artist = document.createElement('span');
      artist.className = 'plaque-artist';
      artist.textContent = `— ${work.artist}`;
      const dt = document.createElement('span');
      dt.className = 'plaque-date';
      dt.textContent = formatShortDate(work.ts);
      meta.appendChild(artist);
      meta.appendChild(dt);

      plaque.appendChild(top);
      plaque.appendChild(meta);
      card.appendChild(plaque);

      card.addEventListener('click', () => openInspect(work.id));
      frag.appendChild(card);
    }

    el.wall.appendChild(frag);
  }

  /* ========================================================================
     Artwork Inspection Lightbox ("Step Closer")
     ======================================================================== */

  function openInspect(workId, updateHash = true) {
    const idx = filteredWorks.findIndex((w) => w.id === workId);
    const work = idx >= 0 ? filteredWorks[idx] : works.find((w) => w.id === workId);
    if (!work) return;

    activeInspectId = work.id;
    el.inspectFrameShell.className = `frame-shell frame-${Codec.validFrame(work.frame)} inspect-frame`;
    const scale = Math.max(10, Math.floor(384 / work.sz));
    Codec.renderToCanvas(el.inspectCanvas, work, scale);

    el.inspectNum.textContent = `#${work.n}`;
    el.inspectSize.textContent = `${work.sz}×${work.sz} px`;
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

    const walkList = filteredWorks.length ? filteredWorks : works;
    const walkIdx = walkList.findIndex((w) => w.id === work.id);
    el.inspectPrevBtn.disabled = walkList.length < 2 || walkIdx < 0;
    el.inspectNextBtn.disabled = walkList.length < 2 || walkIdx < 0;

    el.inspectModal.hidden = false;
    if (updateHash) {
      history.replaceState(null, '', `#art-${work.n}`);
    }
  }

  function closeInspect() {
    el.inspectModal.hidden = true;
    activeInspectId = null;
    if (window.location.hash.startsWith('#art-')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  function stepInspect(delta) {
    const list = filteredWorks.length ? filteredWorks : works;
    if (list.length < 2) return;
    const curIdx = list.findIndex((w) => w.id === activeInspectId);
    const nextIdx = (curIdx + delta + list.length) % list.length;
    openInspect(list[nextIdx].id);
  }

  function getActiveWork() {
    return works.find((w) => w.id === activeInspectId) || null;
  }

  /* ========================================================================
     Studio Integration & Shared Gallery Sync
     ======================================================================== */

  const studio = window.PixelStudio.createStudio({
    onToast: showToast,
    async onPublish(payload) {
      const res = await api.add(payload);
      works = res.all;
      if (sortMode === 'shuffle') sortMode = 'newest';
      el.sortSelect.value = sortMode;
      searchQuery = '';
      el.searchInput.value = '';
      renderWall();
      openInspect(res.work.id);
      showToast(
        res.mode === 'local'
          ? `Hung #${res.work.n} locally (shared wall offline)`
          : `Hung #${res.work.n} “${res.work.title}” on the gallery wall!`
      );
    },
  });

  async function loadGallery(isRefresh = false) {
    if (isRefresh) el.refreshBtn.classList.add('spinning');
    try {
      works = await api.list();
      renderWall();
      if (isRefresh) showToast(`Gallery refreshed (${works.length} works)`);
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
    if (hit) openInspect(hit.id, false);
  }

  function bindEvents() {
    el.openStudioBtn.addEventListener('click', () => studio.open());
    el.emptyPaintBtn.addEventListener('click', () => studio.open());
    el.refreshBtn.addEventListener('click', () => loadGallery(true));

    el.searchInput.addEventListener('input', () => {
      searchQuery = el.searchInput.value;
      renderWall();
    });

    el.clearSearchBtn.addEventListener('click', () => {
      searchQuery = '';
      el.searchInput.value = '';
      renderWall();
    });

    el.sortSelect.addEventListener('change', () => {
      sortMode = el.sortSelect.value;
      if (sortMode === 'shuffle') shuffleSeed = (Math.random() * 1e9) | 0;
      renderWall();
    });

    // Inspection lightbox controls
    el.inspectCloseBtn.addEventListener('click', closeInspect);
    el.inspectModal.addEventListener('click', (e) => {
      if (e.target === el.inspectModal) closeInspect();
    });
    el.inspectPrevBtn.addEventListener('click', () => stepInspect(-1));
    el.inspectNextBtn.addEventListener('click', () => stepInspect(1));

    el.inspectDownloadBtn.addEventListener('click', () => {
      const work = getActiveWork();
      if (!work) return;
      const url = Codec.exportPngDataUrl(work, 512);
      const a = document.createElement('a');
      const slug = work.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `art-${work.n}`;
      a.href = url;
      a.download = `pixel-gallery-${work.n}-${slug}.png`;
      a.click();
      showToast('Saved crisp 512×512 PNG');
    });

    el.inspectShareBtn.addEventListener('click', async () => {
      const work = getActiveWork();
      if (!work) return;
      const link = `${window.location.origin}${window.location.pathname}#art-${work.n}`;
      try {
        await navigator.clipboard.writeText(link);
        showToast(`Copied link to #${work.n}`);
      } catch (_) {
        showToast(link);
      }
    });

    el.inspectRemoveBtn.addEventListener('click', async () => {
      const work = getActiveWork();
      if (!work || !api.isMine(work.id)) return;
      const title = work.title;
      try {
        works = await api.removeOwn(work.id);
        closeInspect();
        renderWall();
        showToast(`Took down “${title}” from the wall`);
      } catch (_) {
        showToast('Could not remove artwork right now');
      }
    });

    el.inspectFlagBtn.addEventListener('click', () => {
      el.flagForm.hidden = !el.flagForm.hidden;
      if (!el.flagForm.hidden) el.flagReasonInput.focus();
    });

    el.flagCancelBtn.addEventListener('click', () => {
      el.flagForm.hidden = true;
    });

    el.flagForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const work = getActiveWork();
      if (!work) return;
      const res = await api.sendReport(work, el.flagReasonInput.value);
      el.flagForm.hidden = true;
      el.flagReasonInput.value = '';
      showToast(res && res.duplicate ? 'Already sent for review' : 'Sent to review queue — thank you');
    });

    // Global keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!el.inspectModal.hidden) closeInspect();
        else if (studio.isOpen()) studio.close();
        return;
      }
      if (!el.inspectModal.hidden) {
        const inField = ['INPUT', 'TEXTAREA'].includes(document.activeElement && document.activeElement.tagName);
        if (!inField && e.key === 'ArrowLeft') stepInspect(-1);
        else if (!inField && e.key === 'ArrowRight') stepInspect(1);
      }
    });
  }

  // Debug & test bridge
  window.__gallery = {
    getWorks: () => works.slice(),
    getMode: () => api.mode,
    openStudio: () => studio.open(),
    getStudio: () => studio,
    openInspect: (id) => openInspect(id),
    reload: () => loadGallery(false),
  };

  bindEvents();
  loadGallery(false);
})();
