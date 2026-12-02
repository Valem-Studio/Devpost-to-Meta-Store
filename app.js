/* Devpost to Store Kit
   Paste a Devpost project page, get a Meta Horizon Store starter folder.
   Runs in the browser. Devpost images are loaded through wsrv.nl (or your own image proxy, see config.js). */
(function () {
  'use strict';

  const CFG = window.STORE_KIT_CONFIG || {};
  const $ = (s, r = document) => r.querySelector(s);

  function el(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids) if (k !== null && k !== undefined) e.append(k);
    return e;
  }

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };

  /* ---------- Meta Horizon Store specs (checked December 2026) ---------- */
  const LINKS = {
    assets: 'https://developers.meta.com/horizon/resources/asset-guidelines',
    trailer: 'https://developers.meta.com/horizon/resources/asset-guidelines#trailer',
    metadata: 'https://developers.meta.com/horizon/resources/publish-app-metadata',
    prelaunch: 'https://developers.meta.com/horizon/resources/pre-launch-listings',
    channels: 'https://developers.meta.com/horizon/resources/publish-release-channels-add-users',
    submit: 'https://developers.meta.com/horizon/resources/publish-submit',
    templates: 'https://ocul.us/storetemplates',
    rules: 'https://start-developer-competition-26.devpost.com/rules'
  };
  const LIMITS = { name: 40, short: 500, long: 1500 };
  const SHOT_W = 2560, SHOT_H = 1440, SHOTS_NEEDED = 5;
  // safe: [x, y, w, h] as fractions, where the title goes. Approximate, see Meta's bleed templates for exact areas.
  const COVERS = [
    { key: 'hero', label: 'Hero cover', w: 3000, h: 900, safe: [0.25, 0.12, 0.5, 0.76] },
    { key: 'landscape', label: 'Landscape', w: 2560, h: 1440, safe: [0.12, 0.15, 0.76, 0.7] },
    { key: 'square', label: 'Square', w: 1440, h: 1440, safe: [0.1, 0.2, 0.8, 0.6] },
    { key: 'portrait', label: 'Portrait', w: 1008, h: 1440, safe: [0.08, 0.25, 0.84, 0.5] },
    { key: 'mini', label: 'Mini landscape', w: 1080, h: 360, safe: [0.15, 0.12, 0.7, 0.76] },
    { key: 'icon', label: 'Icon', w: 512, h: 512, safe: [0.1, 0.1, 0.8, 0.8], noTitle: true },
    { key: 'trailer-cover', label: 'Trailer cover', w: 2560, h: 1440, safe: [0.12, 0.15, 0.76, 0.7] }
  ];
  const COVER_FONT = { weight: '800', family: 'Montserrat' };
  const COVER_DARKEN = 35;
  const JUDGE_RE = /\b(hackathons?|judges?|judging|devpost|competitions?|submissions?|submitted|deadlines?|prizes?|game jam|this weekend)\b/i;
  const KEYWORDS = ['hand tracking', 'mixed reality', 'passthrough', 'puzzle', 'crossword', 'word game', 'fitness', 'workout',
    'boxing', 'music', 'rhythm', 'piano', 'guitar', 'drums', 'dance', 'drawing', 'painting', 'art', 'sculpting', 'meditation',
    'relaxing', 'cozy', 'education', 'learning', 'language', 'science', 'history', 'multiplayer', 'co-op', 'social', 'casual',
    'strategy', 'simulation', 'sandbox', 'adventure', 'escape room', 'horror', 'sports', 'productivity', 'creative', 'kids',
    'family', 'racing', 'exploration', 'story', 'physics', 'building', 'cooking', 'pets', 'animals', 'nature', 'space',
    'sci-fi', 'fantasy', 'arcade', 'party', 'board game', 'card game', 'trivia', 'quiz', 'yoga', 'breathing', 'mindfulness',
    'training', 'sign language', 'magic', 'gardening', 'tabletop'];

  const state = {
    slug: '', project: null,
    text: { name: '', short: '', long: '', keywords: '' },
    images: [], selected: [], coverId: '', coverTitle: '', coverTitleEdited: false,
    nextId: 1, checklist: {}
  };

  function setStatus(id, msg, kind) {
    const s = $(id);
    s.textContent = msg || '';
    s.className = 'status' + (kind ? ' ' + kind : '');
  }

  /* ---------- Step 1: paste ---------- */
  function initSource() {
    const ta = $('#paste-source');
    let timer = 0;
    const tryLoad = (fromButton) => {
      const html = ta.value;
      if (!html.trim()) { setStatus('#source-status', fromButton ? 'Paste your Devpost page source first.' : '', fromButton ? 'bad' : ''); return; }
      loadFromHtml(html, fromButton);
    };
    ta.addEventListener('paste', () => setTimeout(tryLoad, 0));
    ta.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(tryLoad, 400); });
    $('#load-page').addEventListener('click', () => tryLoad(true));

    // A saved Devpost page (.html) dropped on step 1 also works.
    const card = $('#step-source');
    card.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
    card.addEventListener('drop', async (e) => {
      const f = [...(e.dataTransfer?.files || [])].find((x) => /\.html?$/i.test(x.name) || x.type === 'text/html');
      if (!f) return;
      e.preventDefault();
      loadFromHtml(await f.text());
    });
  }

  /* ---------- Parsing a Devpost page ---------- */
  const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();

  function normalizeVideo(src) {
    if (!src) return null;
    let m = src.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{6,})/) || src.match(/youtu\.be\/([\w-]{6,})/);
    if (m) return { kind: 'YouTube', url: 'https://www.youtube.com/watch?v=' + m[1], thumb: 'https://img.youtube.com/vi/' + m[1] + '/hqdefault.jpg' };
    m = src.match(/player\.vimeo\.com\/video\/(\d+)/);
    if (m) return { kind: 'Vimeo', url: 'https://vimeo.com/' + m[1], thumb: '' };
    return null;
  }

  function parseDevpost(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const meta = (p) => doc.querySelector('meta[property="' + p + '"]')?.getAttribute('content') || '';
    const titleEl = doc.querySelector('#app-title');
    const title = clean(titleEl?.textContent) || clean(meta('og:title')).replace(/\s*\|\s*Devpost$/i, '');
    const tagline = clean(titleEl?.parentElement?.querySelector('p.large')?.textContent) || clean(meta('og:description'));
    const pageUrl = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || meta('og:url') || '';

    const left = doc.querySelector('#app-details-left');
    const storyRoot = left ? [...left.children].find((c) => !c.id && !c.classList.contains('app-links') && c.querySelector('h1,h2,h3,h4,p')) : null;
    const sections = [];
    let cur = { heading: '', paras: [] };
    const push = () => { if (cur.heading || cur.paras.length) sections.push(cur); };
    if (storyRoot) {
      for (const node of storyRoot.children) {
        const tag = node.tagName;
        if (/^H[1-6]$/.test(tag)) { push(); cur = { heading: clean(node.textContent), paras: [] }; }
        else if (tag === 'UL' || tag === 'OL') {
          const items = [...node.querySelectorAll('li')].map((li) => clean(li.textContent)).filter(Boolean);
          if (items.length) cur.paras.push({ list: items });
        } else if (!/^(PRE|FIGURE|IFRAME|IMG|SCRIPT|STYLE)$/.test(tag)) {
          const t = clean(node.textContent);
          if (t) cur.paras.push(t);
        }
      }
      push();
    }

    const gallery = [];
    const gseen = new Set();
    doc.querySelectorAll('#gallery a[href]').forEach((a) => {
      const h = a.getAttribute('href');
      if (!/^https:\/\//i.test(h) || !/\.(png|jpe?g|gif|webp)(\?|$)/i.test(h) || gseen.has(h)) return;
      gseen.add(h);
      gallery.push({ url: h, alt: clean(a.querySelector('img')?.getAttribute('alt')) });
    });
    const videos = [];
    doc.querySelectorAll('#gallery iframe[src], iframe.video-embed[src]').forEach((f) => {
      const v = normalizeVideo(f.getAttribute('src'));
      if (v && !videos.some((x) => x.url === v.url)) videos.push(v);
    });
    const builtWith = [];
    doc.querySelectorAll('#built-with li').forEach((li) => {
      const t = clean(li.textContent).toLowerCase();
      if (t && !builtWith.includes(t)) builtWith.push(t);
    });

    return { title, tagline, sections, gallery, videos, builtWith, url: pageUrl };
  }

  function slugify(t) { return String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'my-app'; }

  function loadFromHtml(html, force) {
    let project = null;
    try { project = parseDevpost(html); } catch (e) { project = null; }
    if (!project || !project.title || (!project.sections.length && !project.tagline)) {
      setStatus('#source-status', "This doesn't look like a Devpost project page. Copy the whole page source (Ctrl+A, then Ctrl+C).", 'bad');
      return;
    }
    if (!force && state.project && state.project.url === project.url && state.project.title === project.title) return;
    const m = project.url.match(/devpost\.com\/software\/([a-z0-9_-]+)/i);
    state.slug = m ? m[1].toLowerCase() : slugify(project.title);
    startProject(project);
    setStatus('#source-status', 'Loaded "' + project.title + '". Scroll down.', 'ok');
    $('#step-text').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- Step 2: Store text ---------- */
  function splitSentences(t) {
    const m = String(t).replace(/\s+/g, ' ').trim().match(/[^.!?]+(?:[.!?]+["'”’)\]]*|$)/g);
    return (m || []).map((s) => s.trim()).filter(Boolean);
  }
  const ensurePeriod = (s) => { s = s.trim(); return /[.!?]$/.test(s) ? s : s + '.'; };
  const paraText = (x) => (typeof x === 'string' ? x : x.list.join('. '));
  const findSection = (p, re) => p.sections.find((s) => re.test(s.heading));

  // Two sentences that share most of their words (a tagline repeated in the story, for example).
  function similar(a, b) {
    const words = (t) => new Set(t.toLowerCase().match(/[a-zÀ-ɏ']{4,}/g) || []);
    const A = words(a), B = words(b);
    if (!A.size || !B.size) return a.toLowerCase() === b.toLowerCase();
    let common = 0;
    for (const w of A) if (B.has(w)) common++;
    return common / Math.min(A.size, B.size) >= 0.6;
  }

  function assemble(blocks, max) {
    let out = '';
    for (const b of blocks) {
      const sep = out ? '\n\n' : '';
      let chunk = '';
      const parts = b.list ? b.list.map((i) => '• ' + i) : b;
      const joiner = b.list ? '\n' : ' ';
      for (const s of parts) {
        const n = chunk ? chunk + joiner + s : s;
        if ((out + sep + n).length > max) break;
        chunk = n;
      }
      if (!chunk) break;
      out += sep + chunk;
    }
    return out;
  }

  function makeDrafts(p) {
    const ok = (s) => !JUDGE_RE.test(s);
    const what = findSection(p, /what it does|about|overview|description|the app/i) || p.sections[0] || { paras: [] };
    const insp = findSection(p, /inspiration|why/i);
    const next = findSection(p, /what'?s next|what is next|next for|future|roadmap/i);

    const shortList = [];
    const tag = p.tagline ? ensurePeriod(p.tagline) : '';
    for (const s of [tag, ...what.paras.filter((x) => typeof x === 'string').flatMap(splitSentences).filter(ok)]) {
      if (s && !shortList.some((x) => similar(x, s))) shortList.push(s);
    }
    let short = '';
    for (const s of shortList) { const n = short ? short + ' ' + s : s; if (n.length > LIMITS.short) break; short = n; }

    const blocks = [];
    for (const x of what.paras) {
      if (typeof x === 'string') { const s = splitSentences(x).filter(ok); if (s.length) blocks.push(s); }
      else blocks.push({ list: x.list.filter(ok) });
    }
    if (insp && insp !== what) {
      const s = insp.paras.map(paraText).flatMap(splitSentences).filter(ok).slice(0, 2);
      if (s.length) blocks.push(s);
    }
    if (next) {
      const s = next.paras.map(paraText).flatMap(splitSentences).filter(ok).slice(0, 2);
      if (s.length) blocks.push(["What's next: " + s[0], ...s.slice(1)]);
    }

    // Keywords come from what players see (title, tagline, "What it does"), not from the build story.
    const hay = [p.title, p.tagline, what.paras.map(paraText).join(' ')].join(' ').toLowerCase();
    const found = KEYWORDS.filter((k) => new RegExp('\\b' + k.replace(/[-\s]/g, '[- ]?') + '\\b').test(hay));
    if (/\bhands?\b/.test(hay) && !found.includes('hand tracking')) found.unshift('hand tracking');
    return { name: p.title, short, long: assemble(blocks, LIMITS.long), keywords: found.slice(0, 10).join(', ') };
  }

  const FIELDS = [
    { key: 'name', label: 'App name', max: LIMITS.name, rows: 1 },
    { key: 'short', label: 'Short description', max: LIMITS.short, rows: 5 },
    { key: 'long', label: 'Long description', max: LIMITS.long, rows: 12 },
    { key: 'keywords', label: 'Search keywords (optional)', max: 0, rows: 2 }
  ];

  function renderTextFields() {
    const box = $('#text-fields');
    box.textContent = '';
    for (const f of FIELDS) {
      const counter = el('span', { class: 'counter' });
      const ta = el('textarea', { rows: String(f.rows), spellcheck: 'true', 'aria-label': f.label });
      ta.value = state.text[f.key] || '';
      const update = () => {
        state.text[f.key] = ta.value;
        const n = ta.value.length;
        counter.textContent = f.max ? n + ' / ' + f.max : n + ' characters';
        counter.className = 'counter' + (f.max && n > f.max ? ' over' : f.max && n > 0 ? ' good' : '');
        if (f.key === 'name' && !state.coverTitleEdited) { state.coverTitle = ta.value; $('#cover-title').value = ta.value; scheduleCovers(); }
        if (state.slug) store.set('storekit:text:' + state.slug, state.text);
        renderTips();
        renderSummary();
      };
      ta.addEventListener('input', update);
      box.append(el('label', { class: 'field textfield' }, el('span', {}, f.label, counter), ta));
      update();
    }
  }

  function textTips() {
    const t = state.text, tips = [];
    if (t.name.length > LIMITS.name) tips.push(['bad', 'App name is ' + t.name.length + ' characters. The Store allows ' + LIMITS.name + '.']);
    if (/\bVR\b/.test(t.name)) tips.push(['warn', 'Meta recommends not putting "VR" in your title: on Meta Quest it is redundant.']);
    if (!t.short.trim()) tips.push(['bad', 'Short description is empty.']);
    if (t.short.length > LIMITS.short) tips.push(['bad', 'Short description is ' + t.short.length + ' characters. Max ' + LIMITS.short + '.']);
    if (!t.long.trim()) tips.push(['bad', 'Long description is empty.']);
    if (t.long.length > LIMITS.long) tips.push(['bad', 'Long description is ' + t.long.length + ' characters. Max ' + LIMITS.long + '.']);
    const all = t.name + ' ' + t.short + ' ' + t.long;
    const j = all.match(JUDGE_RE);
    if (j) tips.push(['warn', '"' + j[0] + '" is for judges, not players. Remove words about the competition.']);
    const we = (all.match(/\b(we|our|us)\b/gi) || []).length;
    const you = (all.match(/\b(you|your)\b/gi) || []).length;
    if (we > you) tips.push(['warn', 'You say "we/our" ' + we + ' times and "you/your" ' + you + ' times. Talk to the player: what will they do and feel?']);
    return tips;
  }

  function renderTips() {
    const box = $('#text-tips');
    box.textContent = '';
    for (const [kind, msg] of textTips()) box.append(el('div', { class: 'tip' + (kind === 'bad' ? ' bad' : ''), text: msg }));
  }

  /* ---------- Images ---------- */
  function proxied(url) {
    const custom = String(CFG.IMAGE_PROXY || '').replace(/\/+$/, '');
    if (custom) return custom + '/?url=' + encodeURIComponent(url);
    return 'https://wsrv.nl/?url=' + encodeURIComponent(url.replace(/^https?:\/\//i, ''));
  }

  function newImage(name, source) {
    const img = { id: 'i' + state.nextId++, name, source, status: 'loading', bitmap: null, w: 0, h: 0, hash: null, thumb: '' };
    state.images.push(img);
    return img;
  }

  function finishImage(img, bitmap) {
    img.bitmap = bitmap; img.w = bitmap.width; img.h = bitmap.height; img.status = 'ok';
    img.hash = imageHash(bitmap);
    const c = document.createElement('canvas');
    c.width = 320; c.height = 180;
    drawCoverFit(c.getContext('2d'), bitmap, 320, 180, 0.5, 0.5, true);
    img.thumb = c.toDataURL('image/jpeg', 0.82);
  }

  function dropImage(img) {
    img.status = 'error';
    state.selected = state.selected.filter((id) => id !== img.id);
    if (state.coverId === img.id) state.coverId = state.images.find((x) => x.status !== 'error')?.id || '';
  }

  async function loadRemote(img, url) {
    try {
      const r = await fetch(proxied(url));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      finishImage(img, await createImageBitmap(await r.blob()));
    } catch (e) {
      dropImage(img);
    }
    refreshImages();
  }

  async function addFiles(files) {
    for (const f of files) {
      if (!/^image\/(png|jpeg|webp)$/.test(f.type)) continue;
      const img = newImage(f.name, 'file');
      try {
        finishImage(img, await createImageBitmap(f));
        if (state.selected.length < SHOTS_NEEDED) state.selected.push(img.id);
        if (!state.coverId) state.coverId = img.id;
      } catch (e) { dropImage(img); }
      refreshImages();
    }
  }

  // Difference hash: compares neighbouring pixels, so it follows the picture's structure, not its colors.
  function imageHash(bitmap) {
    const c = document.createElement('canvas');
    c.width = 17; c.height = 9;
    const x = c.getContext('2d');
    drawCoverFit(x, bitmap, 17, 9, 0.5, 0.5, false);
    const d = x.getImageData(0, 0, 17, 9).data;
    const g = (px, py) => { const i = (py * 17 + px) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; };
    const bits = [];
    for (let py = 0; py < 9; py++) for (let px = 0; px < 16; px++) bits.push(g(px, py) > g(px + 1, py) ? 1 : 0);
    return bits;
  }
  const hamming = (a, b) => a.reduce((n, v, i) => n + (v !== b[i] ? 1 : 0), 0);

  function sizeNote(img) {
    if (img.w >= SHOT_W && img.h >= SHOT_H) return ['ok', img.w + 'x' + img.h];
    if (img.w >= 1280 && img.h >= 720) return ['warn', img.w + 'x' + img.h + ', will be upscaled'];
    return ['bad', img.w + 'x' + img.h + ', too small'];
  }

  function shotWarnings() {
    const sel = state.selected.map((id) => state.images.find((x) => x.id === id)).filter((x) => x && x.status === 'ok');
    const out = [];
    sel.forEach((img, i) => {
      for (let j = 0; j < i; j++) if (hamming(img.hash, sel[j].hash) <= 8) { out.push('#' + (i + 1) + ' looks almost the same as #' + (j + 1) + '. Meta asks for 5 different screenshots.'); break; }
      if (Math.abs(img.w / img.h - 16 / 9) > 0.03) out.push('#' + (i + 1) + ' is not 16:9, its edges will be cropped.');
    });
    if (sel.some((x) => x.w < SHOT_W)) out.push('Upscaled images pass the size check but are less sharp. Real captures at 2560x1440 are best.');
    out.push('Check by eye: real in-app views, no text, banners or logos on them.');
    return out;
  }

  function renderPicker() {
    const grid = $('#pick-grid');
    grid.textContent = '';
    for (const img of state.images) {
      const n = state.selected.indexOf(img.id);
      let inner;
      if (img.status === 'ok') {
        const [k, note] = sizeNote(img);
        inner = [el('img', { src: img.thumb, alt: img.name }), el('span', { class: 'size ' + k, text: note })];
      } else if (img.status === 'loading') {
        inner = [el('div', { class: 'ph', text: 'Loading...' })];
      } else {
        inner = [el('div', { class: 'ph bad', text: "Couldn't load this one. Save it and add it with the + tile." })];
      }
      const tile = el('button', {
        type: 'button', class: 'tile' + (n >= 0 ? ' on' : ''), 'aria-pressed': n >= 0 ? 'true' : 'false', disabled: img.status !== 'ok',
        onclick: () => toggleShot(img.id)
      }, ...inner, n >= 0 ? el('span', { class: 'badge', text: String(n + 1) }) : null);
      grid.append(tile);
    }
    const input = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', multiple: true, hidden: true });
    input.addEventListener('change', async () => { await addFiles([...input.files]); input.value = ''; });
    grid.append(el('label', { class: 'tile add' }, el('span', { text: '+' }), el('small', { text: 'Add your own image' }), input));

    const n = state.selected.length;
    const pill = $('#shot-count');
    pill.textContent = n + ' of ' + SHOTS_NEEDED;
    pill.className = 'pill' + (n === SHOTS_NEEDED ? ' ok' : '');
    $('#shot-warnings').textContent = state.selected.length ? shotWarnings().join(' ') : '';
  }

  function toggleShot(id) {
    const i = state.selected.indexOf(id);
    if (i >= 0) state.selected.splice(i, 1);
    else if (state.selected.length < SHOTS_NEEDED) state.selected.push(id);
    else { $('#shot-warnings').textContent = 'You already picked 5. Click one to remove it first.'; return; }
    renderPicker();
    renderSummary();
  }

  function renderCoverPicker() {
    const grid = $('#cover-pick');
    grid.textContent = '';
    for (const img of state.images) {
      if (img.status !== 'ok') continue;
      const on = img.id === state.coverId;
      grid.append(el('button', {
        type: 'button', class: 'tile' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false',
        onclick: () => { state.coverId = img.id; renderCoverPicker(); scheduleCovers(); }
      }, el('img', { src: img.thumb, alt: img.name })));
    }
    if (!grid.childElementCount) grid.append(el('p', { class: 'hint', text: 'Your images will appear here.' }));
  }

  function refreshImages() {
    renderPicker();
    renderCoverPicker();
    scheduleCovers();
    renderSummary();
  }

  /* ---------- Drawing ---------- */
  function drawCoverFit(ctx, src, W, H, fx, fy, hq) {
    const s = Math.max(W / src.width, H / src.height);
    let sw = W / s, sh = H / s;
    let sx = (src.width - sw) * fx, sy = (src.height - sh) * fy;
    let img = src;
    if (hq) {
      while (sw > W * 2 && sh > H * 2) {
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(sw / 2)); c.height = Math.max(1, Math.round(sh / 2));
        const x = c.getContext('2d');
        x.imageSmoothingQuality = 'high';
        x.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
        img = c; sx = 0; sy = 0; sw = c.width; sh = c.height;
      }
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  }

  const toPng = (c) => new Promise((res) => c.toBlob(res, 'image/png'));

  async function renderScreenshotPng(img) {
    const c = document.createElement('canvas');
    c.width = SHOT_W; c.height = SHOT_H;
    const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, SHOT_W, SHOT_H);
    drawCoverFit(x, img.bitmap, SHOT_W, SHOT_H, 0.5, 0.5, true);
    const blob = await toPng(c);
    c.width = 0; c.height = 0;
    return blob;
  }

  function fitTitle(ctx, text, maxW, maxH) {
    const font = (s) => COVER_FONT.weight + ' ' + s + 'px "' + COVER_FONT.family + '", Inter, sans-serif';
    let one = Math.floor(maxH * 0.62);
    ctx.font = font(one);
    const w1 = ctx.measureText(text).width;
    if (w1 > maxW) one = Math.floor(one * maxW / w1);
    const words = text.split(/\s+/).filter(Boolean);
    let best = { lines: [text], size: one };
    if (words.length >= 2 && one < maxH * 0.3) {
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
        let s = Math.floor(maxH / 2.2);
        ctx.font = font(s);
        const w = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
        if (w > maxW) s = Math.floor(s * maxW / w);
        if (s > best.size) best = { lines: [a, b], size: s };
      }
    }
    best.font = font(best.size);
    return best;
  }

  function drawCover(ctx, spec, W, H, bitmap, title) {
    ctx.save();
    ctx.fillStyle = '#10122a';
    ctx.fillRect(0, 0, W, H);
    if (bitmap) drawCoverFit(ctx, bitmap, W, H, 0.5, 0.5, W > 600);
    const [fx, fy, fw, fh] = spec.safe;
    const box = { x: fx * W, y: fy * H, w: fw * W, h: fh * H };
    const text = spec.noTitle ? '' : (title || '').trim();
    if (text) {
      const dark = COVER_DARKEN / 100;
      ctx.fillStyle = 'rgba(0,0,0,' + (dark * 0.45) + ')';
      ctx.fillRect(0, 0, W, H);
      const cy = box.y + box.h / 2;
      const g = ctx.createRadialGradient(W / 2, cy, 0, W / 2, cy, Math.max(W, H) * 0.6);
      g.addColorStop(0, 'rgba(0,0,0,' + (dark * 0.6) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const t = fitTitle(ctx, text, box.w, box.h);
      ctx.font = t.font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = t.size * 0.18;
      ctx.shadowOffsetY = t.size * 0.04;
      const lineH = t.size * 1.05;
      let y = cy - (lineH * t.lines.length) / 2 + lineH / 2;
      for (const line of t.lines) { ctx.fillText(line, W / 2, y); y += lineH; }
    }
    ctx.restore();
  }

  function coverBitmap() { return state.images.find((x) => x.id === state.coverId && x.status === 'ok')?.bitmap || null; }

  let coverRaf = 0;
  function scheduleCovers() {
    if (coverRaf || !state.project) return;
    coverRaf = requestAnimationFrame(() => { coverRaf = 0; renderCoverPreviews(); });
  }

  function renderCoverPreviews() {
    const box = $('#cover-previews');
    if (!box.childElementCount) {
      for (const spec of COVERS) {
        const scale = spec.w >= 2000 ? 0.25 : spec.w >= 1000 ? 0.3 : 0.5;
        box.append(el('figure', { class: 'cp-' + spec.key },
          el('canvas', { width: String(Math.round(spec.w * scale)), height: String(Math.round(spec.h * scale)), 'data-key': spec.key }),
          el('figcaption', { text: spec.label + ' ' + spec.w + 'x' + spec.h })));
      }
    }
    const bm = coverBitmap();
    for (const spec of COVERS) {
      const c = box.querySelector('canvas[data-key="' + spec.key + '"]');
      drawCover(c.getContext('2d'), spec, c.width, c.height, bm, state.coverTitle);
    }
  }

  async function renderCoverPng(spec) {
    const c = document.createElement('canvas');
    c.width = spec.w; c.height = spec.h;
    drawCover(c.getContext('2d'), spec, spec.w, spec.h, coverBitmap(), state.coverTitle);
    const blob = await toPng(c);
    c.width = 0; c.height = 0;
    return blob;
  }

  function initCovers() {
    $('#cover-title').addEventListener('input', (e) => { state.coverTitle = e.target.value; state.coverTitleEdited = true; scheduleCovers(); });
    if (document.fonts) {
      document.fonts.load(COVER_FONT.weight + ' 64px "' + COVER_FONT.family + '"').then(scheduleCovers, () => {});
      document.fonts.ready.then(scheduleCovers);
    }
  }

  /* ---------- Step 5: what Devpost doesn't have ---------- */
  const CHECKS = [
    { id: 'trailer', t: 'Trailer (MP4)', d: 'H.264/AAC, 1080p to 2K, 30 seconds to 2 minutes. Only Meta Quest hardware on screen. Your logo only at the start and the end.', link: LINKS.trailer },
    { id: 'category', t: 'Category and genres', d: 'App Metadata > Categorization in the Developer Dashboard.', link: LINKS.metadata },
    { id: 'specs', t: 'Specs', d: 'Game modes, supported controllers (say hand tracking!), play area, player modes, comfort level, internet connection, languages.', link: LINKS.metadata },
    { id: 'details', t: 'Publisher name, website, privacy policy link', d: 'The privacy policy link is required.', link: LINKS.metadata },
    { id: 'rating', t: 'Content rating (IARC)', d: 'A developer contact email and an IARC certificate, requested from the Dashboard.', link: LINKS.metadata },
    { id: 'comingsoon', t: 'Coming Soon page (recommended)', d: 'People can wishlist your app up to 360 days before launch. Only possible during your first app submission.', link: LINKS.prelaunch },
    { id: 'testers', t: 'A release channel for testers', d: 'Private channel, invite by email or link. Up to 2,500 testers, 18 or older.', link: LINKS.channels },
    { id: 'competition', t: 'Entered the Meta Start competition?', d: 'Keep your build in the "Competition" release channel until the winners are announced.', link: LINKS.rules }
  ];

  function renderChecklist() {
    const tb = $('#trailer-block');
    tb.textContent = '';
    const v = state.project.videos[0];
    if (v) {
      tb.append(el('div', { class: 'trailer' },
        v.thumb ? el('img', { src: v.thumb, alt: 'Your Devpost video', referrerpolicy: 'no-referrer' }) : el('div'),
        el('div', {},
          el('p', {}, el('b', { text: 'Your Devpost video: ' }), el('a', { href: v.url, target: '_blank', rel: 'noopener noreferrer', text: v.url })),
          el('p', { class: 'hint', text: 'It was made for judges. The Store trailer is a new cut for strangers: best moment first, 30 seconds to 2 minutes, uploaded as an MP4 file.' }))));
    }
    const ul = $('#checklist');
    ul.textContent = '';
    for (const c of CHECKS) {
      const box = el('input', { type: 'checkbox', 'aria-label': c.t });
      box.checked = !!state.checklist[c.id];
      const li = el('li', { class: box.checked ? 'done' : '' }, box,
        el('div', {}, el('b', { text: c.t }), el('span', { text: c.d + ' ' }), el('a', { href: c.link, target: '_blank', rel: 'noopener', text: 'Details' })));
      box.addEventListener('change', () => {
        state.checklist[c.id] = box.checked;
        li.className = box.checked ? 'done' : '';
        if (state.slug) store.set('storekit:check:' + state.slug, state.checklist);
        renderSummary();
      });
      ul.append(li);
    }
  }

  /* ---------- Step 6: summary and download ---------- */
  function renderSummary() {
    if (!state.project) return;
    const s = $('#summary');
    s.textContent = '';
    const textOk = !textTips().some(([k]) => k === 'bad');
    const items = [
      [textOk ? 'Ready' : 'Fix it', 'Store text'],
      [state.selected.length + ' / ' + SHOTS_NEEDED, 'Screenshots'],
      [String(COVERS.length), 'Covers'],
      [CHECKS.filter((c) => state.checklist[c.id]).length + ' / ' + CHECKS.length, 'Checklist']
    ];
    for (const [b, t] of items) s.append(el('div', {}, el('b', { text: b }), el('span', { text: t })));
  }

  function storyMarkdown() {
    const p = state.project;
    const lines = ['# ' + p.title, '', p.tagline, ''];
    for (const s of p.sections) {
      if (s.heading) lines.push('## ' + s.heading, '');
      for (const x of s.paras) lines.push(typeof x === 'string' ? x : x.list.map((i) => '- ' + i).join('\n'), '');
    }
    return lines.join('\n');
  }

  function reportMarkdown(shots) {
    const t = state.text, p = state.project;
    const mark = (ok) => (ok ? '[x]' : '[ ]');
    const lines = [
      '# Store Kit report: ' + (t.name || p.title), '',
      'Made with Devpost to Store Kit from ' + (p.url || 'a Devpost page') + ' on ' + new Date().toISOString().slice(0, 10) + '.',
      "This is a starting point, not a finished submission. Check everything against Meta's guidelines before you submit.", '',
      '## Store text', '',
      mark(t.name && t.name.length <= LIMITS.name) + ' App name: ' + t.name.length + ' / ' + LIMITS.name,
      mark(t.short && t.short.length <= LIMITS.short) + ' Short description: ' + t.short.length + ' / ' + LIMITS.short,
      mark(t.long && t.long.length <= LIMITS.long) + ' Long description: ' + t.long.length + ' / ' + LIMITS.long,
      mark(!!t.keywords.trim()) + ' Search keywords (optional)', ''
    ];
    const tips = textTips();
    if (tips.length) { lines.push('Notes:'); for (const [, m] of tips) lines.push('- ' + m); lines.push(''); }
    lines.push('## Screenshots (5 needed, 2560x1440)', '');
    shots.forEach((img, i) => { const [k, note] = sizeNote(img); lines.push(mark(k !== 'bad') + ' screenshot-' + (i + 1) + '.png (from ' + note + ')'); });
    if (shots.length < SHOTS_NEEDED) lines.push('[ ] Missing ' + (SHOTS_NEEDED - shots.length) + ' screenshot(s).');
    if (shots.length) for (const w of shotWarnings()) lines.push('- ' + w);
    lines.push('', '## Covers', '');
    for (const c of COVERS) lines.push('[ ] covers/' + c.key + '-' + c.w + 'x' + c.h + '.png: check the title is readable and away from the edges.');
    if (!state.coverTitle.trim()) lines.push('', 'No text on the covers yet: Meta asks for your exact app title on every cover except the icon.');
    lines.push('', 'Exact safe areas: Meta bleed templates, ' + LINKS.templates, '', '## Not on Devpost', '');
    for (const c of CHECKS) lines.push(mark(state.checklist[c.id]) + ' ' + c.t + ': ' + c.d + ' (' + c.link + ')');
    lines.push('', '## Sources', '', '- Asset guidelines: ' + LINKS.assets, '- App metadata: ' + LINKS.metadata, '- Pre-launch listings: ' + LINKS.prelaunch, '- Release channels: ' + LINKS.channels, '');
    return lines.join('\n');
  }

  function readme() {
    return [
      'DEVPOST TO STORE KIT', '',
      'What is inside:',
      '  text/         Name, short and long description, search keywords, and your original Devpost story.',
      '  screenshots/  Your 5 screenshots at 2560x1440 (PNG), in the order you picked them.',
      '  covers/       Hero, landscape, square, portrait, mini, icon and trailer cover.',
      '  trailer/      Notes for your Store trailer.',
      '  report.md     What passes, what to check by eye, and what is still missing.', '',
      'Next steps:',
      '  1. Open your app in the Meta Horizon Developer Dashboard and start your app submission.',
      '  2. Want a Coming Soon page? Choose it during your FIRST submission (up to 360 days before launch).',
      '  3. Paste your text, upload screenshots and covers, then fill in what report.md lists as missing.',
      '  4. Check every asset against ' + LINKS.assets, '',
      'Community tool, not an official Meta or Devpost product.'
    ].join('\n');
  }

  function trailerNotes() {
    const v = state.project.videos[0];
    return [
      'STORE TRAILER', '',
      'Your Devpost video: ' + (v ? v.url : 'none found'), '',
      'The Store trailer is a different cut:',
      '- MP4 (H.264 video, AAC audio), 1080p minimum, 2K maximum, 16:9.',
      '- 30 seconds to 2 minutes.',
      '- Only Meta Quest headsets, controllers and hardware on screen.',
      '- Your logo only at the start and the end.',
      '- Best moment first: it is made for strangers scrolling the Store, not for judges.',
      '- Cut it from your original footage, not from a YouTube download.', '',
      'Spec: ' + LINKS.trailer
    ].join('\n');
  }

  async function download() {
    const btn = $('#download');
    btn.disabled = true;
    const status = (m) => setStatus('#download-status', m, '');
    try {
      const root = (state.slug || slugify(state.text.name)) + '-store-kit/';
      const files = [
        { name: root + 'README.txt', data: readme() },
        { name: root + 'text/app-name.txt', data: state.text.name },
        { name: root + 'text/short-description.txt', data: state.text.short },
        { name: root + 'text/long-description.txt', data: state.text.long },
        { name: root + 'text/search-keywords.txt', data: state.text.keywords },
        { name: root + 'text/devpost-story.md', data: storyMarkdown() },
        { name: root + 'trailer/trailer-notes.txt', data: trailerNotes() }
      ];
      const shots = state.selected.map((id) => state.images.find((x) => x.id === id)).filter((x) => x && x.status === 'ok');
      for (let i = 0; i < shots.length; i++) {
        status('Making screenshot ' + (i + 1) + ' of ' + shots.length + '...');
        files.push({ name: root + 'screenshots/screenshot-' + (i + 1) + '.png', data: await renderScreenshotPng(shots[i]) });
      }
      for (const spec of COVERS) {
        status('Making the ' + spec.label.toLowerCase() + '...');
        files.push({ name: root + 'covers/' + spec.key + '-' + spec.w + 'x' + spec.h + '.png', data: await renderCoverPng(spec) });
      }
      files.push({ name: root + 'report.md', data: reportMarkdown(shots) });
      files.push({ name: root + 'source/devpost.json', data: JSON.stringify(state.project, null, 2) });
      status('Zipping...');
      const zip = await window.StoreKitZip.makeZip(files);
      const a = el('a', { href: URL.createObjectURL(zip), download: root.slice(0, -1) + '.zip' });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      setStatus('#download-status', 'Done: ' + root.slice(0, -1) + '.zip (' + (zip.size / 1048576).toFixed(1) + ' MB). Open report.md first.', 'ok');
    } catch (e) {
      setStatus('#download-status', 'Something went wrong: ' + (e && e.message ? e.message : e), 'bad');
    } finally {
      btn.disabled = false;
    }
  }

  /* ---------- Starting a project ---------- */
  function startProject(project, localImages) {
    state.project = project;
    const drafts = makeDrafts(project);
    const saved = store.get('storekit:text:' + state.slug);
    state.text = saved && typeof saved.name === 'string' ? Object.assign({ name: '', short: '', long: '', keywords: '' }, saved) : drafts;
    state.checklist = store.get('storekit:check:' + state.slug) || {};
    state.images = []; state.selected = []; state.coverId = '';
    state.coverTitle = state.text.name; state.coverTitleEdited = false;
    $('#cover-title').value = state.coverTitle;
    for (const id of ['#step-text', '#step-shots', '#step-covers', '#step-missing', '#step-download']) $(id).hidden = false;
    renderTextFields();
    renderChecklist();
    // Devpost gallery order: the first 5 are picked by default, the first one is the cover image.
    const pending = [];
    if (localImages) localImages.forEach((c, i) => finishImage(newImage('sample ' + (i + 1), 'demo'), c));
    else for (const g of project.gallery) pending.push([newImage(g.alt || 'Devpost image', 'devpost'), g.url]);
    state.selected = state.images.slice(0, SHOTS_NEEDED).map((x) => x.id);
    state.coverId = state.images[0]?.id || '';
    for (const [img, url] of pending) loadRemote(img, url);
    refreshImages();
  }

  /* ---------- Hidden sample project (open the page with #demo, used for slides and testing) ---------- */
  function demoImage(seed) {
    const W = 1920, H = 1080;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    let r = seed * 9301 + 49297;
    const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    const skies = [['#ffb37b', '#7a5cff'], ['#8fd3ff', '#3b6bd6'], ['#ffd6a5', '#ff7aa8'], ['#b9f3e4', '#3aa6a0'], ['#2b2f77', '#0b0f2e'], ['#c3b1ff', '#5a3fb8']];
    const sky = skies[seed % skies.length];
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(70,45,30,0.95)';
    x.beginPath(); x.ellipse(W * (0.3 + rnd() * 0.4), H * (0.85 + rnd() * 0.1), W * (0.4 + rnd() * 0.3), H * (0.25 + rnd() * 0.15), (rnd() - 0.5) * 0.3, 0, Math.PI * 2); x.fill();
    for (let i = 0; i < 9 + seed; i++) {
      const px = W * (0.15 + rnd() * 0.7), base = H * (0.68 + rnd() * 0.12), hgt = H * (0.12 + rnd() * 0.25);
      x.strokeStyle = '#2f8f4e'; x.lineWidth = 10 + rnd() * 8;
      x.beginPath(); x.moveTo(px, base); x.quadraticCurveTo(px + (rnd() - 0.5) * 80, base - hgt / 2, px, base - hgt); x.stroke();
      x.fillStyle = ['#ff5c7a', '#ffd23f', '#a06bff', '#4fd18b', '#ff9f43'][Math.floor(rnd() * 5)];
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; x.beginPath(); x.ellipse(px + Math.cos(a) * 26, base - hgt + Math.sin(a) * 26, 22, 22, 0, 0, Math.PI * 2); x.fill(); }
      x.fillStyle = '#fff3b0'; x.beginPath(); x.arc(px, base - hgt, 16, 0, Math.PI * 2); x.fill();
    }
    x.fillStyle = 'rgba(255,224,189,0.95)';
    x.beginPath(); x.ellipse(W * (0.2 + (seed % 3) * 0.3), H * 0.55, 90, 130, -0.4, 0, Math.PI * 2); x.fill();
    return c;
  }

  function loadDemo() {
    state.slug = 'hand-garden-sample';
    const project = {
      title: 'Hand Garden',
      tagline: 'Grow a tiny garden on your desk with your bare hands',
      sections: [
        { heading: 'Inspiration', paras: ['Our balcony garden died during exam week. We wanted a garden you can care for in two minutes, anywhere, with no dirt on the carpet.'] },
        { heading: 'What it does', paras: ['Hand Garden turns your desk into a tiny mixed reality garden. Pinch to plant seeds, cup your hands to water them, and snap your fingers to call the bees.', 'Every plant reacts to your hands. Come back every day to see what grew overnight.', { list: ['Plant, water and harvest with hand tracking', '12 plants to discover', 'Relaxing two-minute sessions'] }] },
        { heading: 'How we built it', paras: ['We built it in Unity with the Meta XR SDK for the competition.'] },
        { heading: "What's next for Hand Garden", paras: ['Seasons, rare seeds, and a shared garden you can visit with friends.'] }
      ],
      gallery: [], videos: [], builtWith: ['unity'], url: 'https://devpost.com/software/hand-garden-sample'
    };
    startProject(project, [0, 1, 2, 3, 4, 5].map(demoImage));
    setStatus('#source-status', 'Loaded the sample project.', 'ok');
    const jump = location.hash.split('=')[1];
    const t = jump && $('#step-' + jump);
    if (t) { document.body.setAttribute('data-only', jump); t.classList.add('only'); }
  }

  /* ---------- Boot ---------- */
  function init() {
    initSource();
    initCovers();
    $('#download').addEventListener('click', download);
    if (location.hash.startsWith('#demo')) loadDemo();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
