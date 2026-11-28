/* ==========================================================================
   js/store.js — Shared Community Museum Storage (textdb.dev + localStorage)
   Supports all art mediums (Wall/Easel Paintings, 3D Sculptures, Pixel Videos,
   Expressive & Kinetic Interpretive Art) with backwards compatibility.
   ========================================================================== */

window.PixelStore = (() => {
  const Codec = window.PixelCodec;

  const PROD_URL = 'https://textdb.dev/api/data/pixel-art-gallery-site-7f4e9b2c81a3';
  const TEST_URL = 'https://textdb.dev/api/data/pixel-art-gallery-test-3d8a1e6f4c92';
  const REPORT_URL = 'https://textdb.dev/api/data/pixel-art-gallery-reports-9c5b2a7e14f8';

  const LOCAL_KEY = 'pag:works:v1';
  const OWN_KEY = 'pag:ownIds:v1';
  const ARTIST_KEY = 'pag:artistName:v1';
  const REPORT_LOCAL_KEY = 'pag:reports:v1';
  const REPORT_SEEN_KEY = 'pag:reported:v1';
  const MAX_WORKS = 260;

  function cleanStr(v, maxLen, allowNewlines = false) {
    if (typeof v !== 'string') return '';
    let s = v
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '');
    s = allowNewlines ? s.replace(/\n{3,}/g, '\n\n') : s.replace(/\n+/g, ' ');
    return s.trim().slice(0, maxLen);
  }

  function cleanExpr(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const bg = Codec.normHex(raw.bg, '#faf7f0');
    const opsIn = Array.isArray(raw.ops) ? raw.ops.slice(0, 120) : [];
    const allowedT = new Set(['brush', 'wash', 'spray', 'circle', 'rect', 'tri', 'line']);
    const ops = [];
    for (const op of opsIn) {
      if (!op || !allowedT.has(op.t)) continue;
      const base = {
        t: op.t,
        c: Codec.normHex(op.c, '#1b1a1d'),
        a: Math.max(0.08, Math.min(1, Number(op.a) || 1)),
      };
      if (op.t === 'brush' || op.t === 'wash' || op.t === 'spray') {
        const ptsIn = Array.isArray(op.pts) ? op.pts.slice(0, 180) : [];
        const pts = [];
        for (let i = 0; i < ptsIn.length; i++) {
          const v = Number(ptsIn[i]);
          if (Number.isFinite(v)) pts.push(Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000);
        }
        if (pts.length < 2) continue;
        base.w = Math.max(0.006, Math.min(0.16, Number(op.w) || 0.03));
        base.pts = pts;
        if (op.t === 'spray') base.sd = (Number(op.sd) || 17) | 0;
        ops.push(base);
      } else {
        const x0 = Number(op.x0), y0 = Number(op.y0), x1 = Number(op.x1), y1 = Number(op.y1);
        if (![x0, y0, x1, y1].every(Number.isFinite)) continue;
        base.x0 = Math.round(Math.max(0, Math.min(1, x0)) * 1000) / 1000;
        base.y0 = Math.round(Math.max(0, Math.min(1, y0)) * 1000) / 1000;
        base.x1 = Math.round(Math.max(0, Math.min(1, x1)) * 1000) / 1000;
        base.y1 = Math.round(Math.max(0, Math.min(1, y1)) * 1000) / 1000;
        if (op.t === 'line') base.w = Math.max(0.006, Math.min(0.12, Number(op.w) || 0.025));
        ops.push(base);
      }
    }
    return { bg, ops };
  }

  function cleanKinetic(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const validModes = new Set(Codec.KINETIC_MODES.map((m) => m.id));
    const mode = validModes.has(raw.mode) ? raw.mode : 'waves';
    const pal = Array.isArray(raw.pal) && raw.pal.length >= 3
      ? raw.pal.slice(0, 6).map((c) => Codec.normHex(c))
      : ['#1b2f4d', '#c84b31', '#f6d55c', '#66c2b4'];
    return {
      mode,
      pal,
      speed: Math.max(0.2, Math.min(3, Math.round((Number(raw.speed) || 1) * 10) / 10)),
      density: Math.max(3, Math.min(18, Math.round(Number(raw.density) || 8))),
      seed: Math.max(1, Math.min(9999, Math.round(Number(raw.seed) || 17))),
    };
  }

  function cleanOne(w) {
    if (!w || typeof w !== 'object') return null;
    const id = cleanStr(w.id, 44);
    const n = Number(w.n);
    const ts = Number(w.ts);
    if (!id || !Number.isFinite(ts) || !Number.isFinite(n)) return null;

    const kind = Codec.validKind(w.kind || 'painting');
    const display = Codec.validDisplay(w.display, kind);
    const base = {
      id,
      n: Math.max(1, Math.round(n)),
      ts: Math.round(ts),
      kind,
      display,
      title: cleanStr(w.title, 36) || 'Untitled',
      artist: cleanStr(w.artist, 24) || 'Anonymous',
      note: cleanStr(w.note, 180, true),
      frame: Codec.validFrame(w.frame),
    };

    if (kind === 'sculpture') {
      const vx = typeof w.vx === 'string' ? w.vx.replace(/[^0-9A-Za-j]/g, '').slice(0, 2600) : '';
      const pal = Array.isArray(w.pal) ? w.pal.slice(0, 35).map((c) => Codec.normHex(c)) : [];
      if (!vx || !pal.length) return null;
      return { ...base, pal, vx };
    }

    if (kind === 'video') {
      const sz = Codec.validSize(w.sz || 16);
      const pal = Array.isArray(w.pal) ? w.pal.slice(0, 36).map((c) => Codec.normHex(c)) : [];
      const frames = Array.isArray(w.frames)
        ? w.frames
            .slice(0, 12)
            .map((f) => (typeof f === 'string' ? f.replace(/[^0-9A-Za-j]/g, '').slice(0, 2000) : ''))
            .filter(Boolean)
        : [];
      if (!pal.length || !frames.length) return null;
      const fps = Math.max(2, Math.min(12, Math.round(Number(w.fps) || 5)));
      return { ...base, sz, fps, pal, frames };
    }

    if (kind === 'interpretive') {
      const interpMode = w.interpMode === 'kinetic' ? 'kinetic' : 'expressive';
      if (interpMode === 'kinetic') {
        const kinetic = cleanKinetic(w.kinetic);
        if (!kinetic) return null;
        return { ...base, interpMode: 'kinetic', pal: kinetic.pal, kinetic };
      }
      const expr = cleanExpr(w.expr);
      if (!expr || !expr.ops.length) return null;
      const used = Array.from(new Set([expr.bg, ...expr.ops.map((o) => o.c)])).slice(0, 14);
      return { ...base, interpMode: 'expressive', pal: used, expr };
    }

    // Default: pixel painting (Wall or Easel) — 100% backwards-compatible with v1 records!
    const sz = Codec.validSize(w.sz);
    const px = typeof w.px === 'string' ? w.px.replace(/[^0-9A-Za-j]/g, '').slice(0, 4200) : '';
    const pal = Array.isArray(w.pal) ? w.pal.slice(0, 36).map((c) => Codec.normHex(c)) : [];
    if (!px || !pal.length) return null;
    return { ...base, sz, pal, px };
  }

  function cleanWorks(arr) {
    if (!Array.isArray(arr)) return [];
    const seen = Object.create(null);
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const item = cleanOne(arr[i]);
      if (!item || seen[item.id]) continue;
      seen[item.id] = 1;
      out.push(item);
    }
    return out.sort((a, b) => a.n - b.n || a.ts - b.ts);
  }

  function mergeWorks(a, b, deletedIds = null) {
    const map = Object.create(null);
    const out = [];
    const all = cleanWorks(a).concat(cleanWorks(b));
    for (const w of all) {
      if (deletedIds && deletedIds.has(w.id)) continue;
      if (!map[w.id]) {
        map[w.id] = 1;
        out.push(w);
      }
    }
    return out.sort((x, y) => x.n - y.n || x.ts - y.ts);
  }

  function maxN(list) {
    return list.reduce((m, x) => Math.max(m, x.n || 0), 0);
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function getOwnIds() {
    try {
      const arr = JSON.parse(localStorage.getItem(OWN_KEY) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_) {
      return new Set();
    }
  }

  function markOwnId(id) {
    try {
      const set = getOwnIds();
      set.add(id);
      localStorage.setItem(OWN_KEY, JSON.stringify([...set].slice(-200)));
    } catch (_) {}
  }

  function unmarkOwnId(id) {
    try {
      const set = getOwnIds();
      set.delete(id);
      localStorage.setItem(OWN_KEY, JSON.stringify([...set]));
    } catch (_) {}
  }

  function getSavedArtistName() {
    try {
      return cleanStr(localStorage.getItem(ARTIST_KEY) || '', 24);
    } catch (_) {
      return '';
    }
  }

  function saveArtistName(name) {
    try {
      const clean = cleanStr(name, 24);
      if (clean && clean.toLowerCase() !== 'anonymous') {
        localStorage.setItem(ARTIST_KEY, clean);
      }
    } catch (_) {}
  }

  function createGalleryApi(opts = {}) {
    const params = new URLSearchParams(window.location.search);
    const demoCount = Math.max(0, Math.min(24, parseInt(params.get('demo') || '0', 10) || 0));
    const forceLocal = Boolean(opts.forceLocal || params.get('local') === '1' || params.has('local'));
    const useTestBucket = Boolean(opts.useTestBucket || params.get('store') === 'test' || params.get('preview') === '1');

    const bucketUrl = opts.url || (useTestBucket ? TEST_URL : PROD_URL);
    const localKey = useTestBucket ? `${LOCAL_KEY}:test` : LOCAL_KEY;
    let mode = demoCount > 0 ? 'demo' : forceLocal ? 'local' : 'remote';
    let demoWorks = demoCount > 0 ? Codec.buildDemoWorks(demoCount) : [];

    async function rRead() {
      const resp = await fetch(bucketUrl, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`read ${resp.status}`);
      const txt = (await resp.text()).trim();
      if (!txt) return [];
      const parsed = JSON.parse(txt);
      return cleanWorks(parsed && parsed.works);
    }

    async function rWrite(list) {
      const payload = JSON.stringify({ v: 2, works: list.slice(-MAX_WORKS) });
      const resp = await fetch(bucketUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: payload,
      });
      if (!resp.ok) throw new Error(`write ${resp.status}`);
    }

    function lRead() {
      try {
        return cleanWorks(JSON.parse(localStorage.getItem(localKey) || '[]'));
      } catch (_) {
        return [];
      }
    }

    function lWrite(list) {
      try {
        localStorage.setItem(localKey, JSON.stringify(list.slice(-MAX_WORKS)));
      } catch (_) {}
    }

    return {
      get mode() {
        return mode;
      },
      get bucketUrl() {
        return bucketUrl;
      },
      isMine(id) {
        return getOwnIds().has(id);
      },

      async list() {
        if (mode === 'demo') return [...demoWorks];
        if (mode === 'remote') {
          try {
            const remote = await rRead();
            lWrite(remote);
            return remote;
          } catch (_) {
            mode = 'local';
          }
        }
        return lRead();
      },

      async add(rec) {
        const mine = cleanOne({ ...rec, id: uid(), n: 1, ts: Date.now() });
        if (!mine) throw new Error('invalid artwork');

        saveArtistName(mine.artist);

        if (mode === 'demo') {
          mine.n = maxN(demoWorks) + 1;
          demoWorks = [...demoWorks, mine];
          markOwnId(mine.id);
          return { work: mine, all: [...demoWorks], mode: 'demo' };
        }

        let fresh = [];
        let all = [];
        for (let attempt = 0; attempt < 3; attempt++) {
          if (mode === 'remote') {
            try {
              fresh = await rRead();
            } catch (_) {
              mode = 'local';
            }
          }
          if (mode === 'local') fresh = lRead();

          mine.n = maxN(fresh.filter((x) => x.id !== mine.id)) + 1;
          all = mergeWorks(fresh, [mine]);

          if (mode === 'remote') {
            try {
              await rWrite(all);
              const check = await rRead();
              const ok = check.some((x) => x.id === mine.id);
              const clash = check.some((x) => x.id !== mine.id && x.n === mine.n);
              if (ok && !clash) {
                markOwnId(mine.id);
                lWrite(check);
                return { work: mine, all: check, mode: 'remote' };
              }
              continue;
            } catch (_) {
              mode = 'local';
            }
          }

          if (mode === 'local') {
            const merged = mergeWorks(lRead(), all);
            lWrite(merged);
            markOwnId(mine.id);
            return { work: mine, all: merged.slice(-MAX_WORKS), mode: 'local' };
          }
        }

        const fallbackAll = mergeWorks(lRead(), all);
        lWrite(fallbackAll);
        markOwnId(mine.id);
        return { work: mine, all: fallbackAll.slice(-MAX_WORKS), mode: 'local' };
      },

      async removeOwn(id) {
        if (!getOwnIds().has(id)) throw new Error('not owner');
        if (mode === 'demo') {
          demoWorks = demoWorks.filter((w) => w.id !== id);
          unmarkOwnId(id);
          return [...demoWorks];
        }
        const delSet = new Set([id]);
        if (mode === 'remote') {
          try {
            const fresh = await rRead();
            const next = fresh.filter((w) => w.id !== id);
            await rWrite(next);
            lWrite(next);
            unmarkOwnId(id);
            return next;
          } catch (_) {
            mode = 'local';
          }
        }
        const nextLocal = mergeWorks(lRead(), [], delSet);
        lWrite(nextLocal);
        unmarkOwnId(id);
        return nextLocal;
      },

      async sendReport(work, reason) {
        const cleanReason = cleanStr(reason, 140);
        const rec = {
          id: uid(),
          workId: work.id,
          n: work.n,
          kind: work.kind,
          ts: Date.now(),
          title: work.title,
          artist: work.artist,
          reason: cleanReason,
          status: 'pending',
        };
        try {
          const seen = JSON.parse(localStorage.getItem(REPORT_SEEN_KEY) || '{}');
          if (seen[work.id] && Date.now() - seen[work.id] < 3600000) return { duplicate: true };
          seen[work.id] = Date.now();
          localStorage.setItem(REPORT_SEEN_KEY, JSON.stringify(seen));
        } catch (_) {}

        if (mode === 'demo' || mode === 'local') {
          try {
            const cur = JSON.parse(localStorage.getItem(REPORT_LOCAL_KEY) || '[]');
            cur.push(rec);
            localStorage.setItem(REPORT_LOCAL_KEY, JSON.stringify(cur.slice(-200)));
          } catch (_) {}
          return { ok: true, local: true };
        }

        try {
          const resp = await fetch(REPORT_URL, { cache: 'no-store' });
          let list = [];
          if (resp.ok) {
            const txt = (await resp.text()).trim();
            if (txt) {
              const parsed = JSON.parse(txt);
              if (Array.isArray(parsed && parsed.reports)) list = parsed.reports;
            }
          }
          list.push(rec);
          await fetch(REPORT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ v: 1, reports: list.slice(-500) }),
          });
          return { ok: true };
        } catch (_) {
          return { ok: true, local: true };
        }
      },
    };
  }

  return {
    createGalleryApi,
    getSavedArtistName,
    saveArtistName,
    cleanStr,
  };
})();
