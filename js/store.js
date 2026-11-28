/* ==========================================================================
   js/store.js — Shared Community Pixel Art Storage (textdb.dev + localStorage)
   Follows the exact Sea of Thought merge-on-write + read-back-verify pattern:
   everyone sees everyone's signed paintings, with automatic offline fallback
   and a separate review-flag bucket.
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
  const MAX_WORKS = 350;

  function cleanStr(v, maxLen, allowNewlines = false) {
    if (typeof v !== 'string') return '';
    let s = v
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '');
    if (!allowNewlines) {
      s = s.replace(/\n+/g, ' ');
    } else {
      s = s.replace(/\n{3,}/g, '\n\n');
    }
    return s.trim().slice(0, maxLen);
  }

  function cleanWorks(arr) {
    if (!Array.isArray(arr)) return [];
    const seen = Object.create(null);
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const w = arr[i];
      if (!w || typeof w !== 'object') continue;
      const id = cleanStr(w.id, 44);
      const n = Number(w.n);
      const ts = Number(w.ts);
      const sz = Codec.validSize(w.sz);
      const px = typeof w.px === 'string' ? w.px.replace(/[^0-9A-Za-j]/g, '').slice(0, 4200) : '';
      const pal = Array.isArray(w.pal) ? w.pal.slice(0, 36).map(Codec.normHex) : [];
      if (!id || seen[id] || !Number.isFinite(ts) || !Number.isFinite(n) || !px || !pal.length) continue;
      seen[id] = 1;
      out.push({
        id,
        n: Math.max(1, Math.round(n)),
        ts: Math.round(ts),
        title: cleanStr(w.title, 36) || 'Untitled',
        artist: cleanStr(w.artist, 24) || 'Anonymous',
        note: cleanStr(w.note, 160, true),
        frame: Codec.validFrame(w.frame),
        sz,
        pal,
        px,
      });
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
      const payload = JSON.stringify({ v: 1, works: list.slice(-MAX_WORKS) });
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
        const mine = {
          id: uid(),
          n: 0,
          ts: Date.now(),
          title: cleanStr(rec.title, 36) || 'Untitled',
          artist: cleanStr(rec.artist, 24) || 'Anonymous',
          note: cleanStr(rec.note, 160, true),
          frame: Codec.validFrame(rec.frame),
          sz: Codec.validSize(rec.sz),
          pal: Array.isArray(rec.pal) ? rec.pal.slice(0, 36).map(Codec.normHex) : [],
          px: typeof rec.px === 'string' ? rec.px.replace(/[^0-9A-Za-j]/g, '').slice(0, 4200) : '',
        };
        if (!mine.px || !mine.pal.length) throw new Error('empty artwork');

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
          ts: Date.now(),
          title: work.title,
          artist: work.artist,
          reason: cleanReason,
          status: 'pending',
        };
        try {
          const seen = JSON.parse(localStorage.getItem(REPORT_SEEN_KEY) || '{}');
          if (seen[work.id] && Date.now() - seen[work.id] < 3600000) {
            return { duplicate: true };
          }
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
