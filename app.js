/* Devpost to Store Kit
   Turns a Devpost project page into a Meta Horizon Store starter folder.
   Everything runs in the browser. No server, no upload. */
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
  // safe: [x, y, w, h] as fractions. Approximate, see Meta's bleed templates for exact areas.
  const COVERS = [
    { key: 'hero', label: 'Hero cover', w: 3000, h: 900, safe: [0.25, 0.12, 0.5, 0.76] },
    { key: 'landscape', label: 'Cover landscape', w: 2560, h: 1440, safe: [0.12, 0.15, 0.76, 0.7] },
    { key: 'square', label: 'Cover square', w: 1440, h: 1440, safe: [0.1, 0.2, 0.8, 0.6] },
    { key: 'portrait', label: 'Cover portrait', w: 1008, h: 1440, safe: [0.08, 0.25, 0.84, 0.5] },
    { key: 'mini', label: 'Mini landscape', w: 1080, h: 360, safe: [0.15, 0.12, 0.7, 0.76] },
    { key: 'icon', label: 'Icon', w: 512, h: 512, safe: [0.1, 0.1, 0.8, 0.8], noTitle: true },
    { key: 'trailer-cover', label: 'Trailer cover image', w: 2560, h: 1440, safe: [0.12, 0.15, 0.76, 0.7] }
  ];
  const JUDGE_RE = /\b(hackathons?|judges?|judging|devpost|competitions?|submissions?|submitted|deadlines?|prizes?|game jam|this weekend)\b/i;
  const KEYWORDS = ['hand tracking', 'mixed reality', 'passthrough', 'puzzle', 'crossword', 'word game', 'fitness', 'workout',
    'boxing', 'music', 'rhythm', 'piano', 'guitar', 'drums', 'dance', 'drawing', 'painting', 'art', 'sculpting', 'meditation',
    'relaxing', 'cozy', 'education', 'learning', 'language', 'science', 'history', 'multiplayer', 'co-op', 'social', 'casual',
    'strategy', 'simulation', 'sandbox', 'adventure', 'escape room', 'horror', 'sports', 'productivity', 'creative', 'kids',
    'family', 'racing', 'exploration', 'story', 'physics', 'building', 'cooking', 'pets', 'animals', 'nature', 'space',
    'sci-fi', 'fantasy', 'arcade', 'party', 'board game', 'card game', 'trivia', 'quiz', 'yoga', 'breathing', 'mindfulness',
    'training', 'sign language', 'magic', 'gardening', 'tabletop'];

  const state = {
    url: '', slug: '', project: null, drafts: null,
    text: { name: '', short: '', long: '', keywords: '' },
    images: [], nextId: 1, keyArt: null, logo: null,
    cover: { imageId: '', font: '800 |Montserrat', color: '#ffffff', pos: 'center', darken: 35, fx: 50, fy: 50, safe: true, iconTitle: false, title: '' },
    checklist: {}, lastPayload: ''
  };

  /* ---------- Step 1: getting the page ---------- */
  function parseDevpostUrl(v) {
    try {
      const u = new URL(String(v).trim());
      if (!/(^|\.)devpost\.com$/i.test(u.hostname)) return null;
      const m = u.pathname.match(/^\/software\/([a-z0-9][a-z0-9_-]*)/i);
      return m ? { url: 'https://devpost.com/software/' + m[1], slug: m[1].toLowerCase() } : null;
    } catch (e) { return null; }
  }

  function toolUrl() {
    const u = new URL(location.href);
    u.hash = ''; u.search = '';
    return u.href.replace(/index\.html$/, '');
  }

  function bookmarkletCode(target) {
    const T = JSON.stringify(target);
    return '(function(){var T=' + T + ',o=new URL(T).origin;' +
      "if(!/(^|\\.)devpost\\.com$/.test(location.hostname)||location.pathname.indexOf('/software/')!==0){alert('Store Kit: open your Devpost project page first (devpost.com/software/...)');return;}" +
      "var d={type:'devpost-page',url:location.href,html:document.documentElement.outerHTML},done=false;" +
      "window.addEventListener('message',function(e){if(e.origin===o&&e.data==='store-kit-ack')done=true;});" +
      "var w=window.open(T+'#from-devpost','store-kit');" +
      "if(!w){alert('Store Kit: pop-up blocked. Allow pop-ups for devpost.com, or use the paste option.');return;}" +
      'var n=0;(function p(){if(done||n++>60)return;try{w.postMessage(d,o);}catch(x){}setTimeout(p,500);})();})();';
  }

  function setStatus(id, msg, kind) {
    const s = $(id);
    s.textContent = msg || '';
    s.className = 'status' + (kind ? ' ' + kind : '');
  }

  function initSource() {
    window.name = 'store-kit';
    const bm = $('#bookmarklet');
    bm.href = 'javascript:' + encodeURIComponent(bookmarkletCode(toolUrl()));
    bm.addEventListener('click', (e) => {
      e.preventDefault();
      setStatus('#source-status', 'Drag this button to your bookmarks bar, then click it on your Devpost page.', '');
    });

    const urlInput = $('#devpost-url');
    const openBtn = $('#open-devpost');
    urlInput.addEventListener('input', () => {
      const p = parseDevpostUrl(urlInput.value);
      openBtn.disabled = !p;
      $('#url-hint').textContent = urlInput.value && !p ? 'This should look like https://devpost.com/software/your-project' : '';
      if (p) { state.url = p.url; state.slug = p.slug; }
    });
    openBtn.addEventListener('click', () => { if (state.url) window.open(state.url, '_blank'); });

    $('#use-paste').addEventListener('click', () => {
      const html = $('#paste-source').value;
      if (!html.trim()) { setStatus('#source-status', 'Paste the page source first.', 'bad'); return; }
      loadFromHtml(html, state.url, 'paste');
    });

    const card = $('#step-source');
    card.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
    card.addEventListener('drop', async (e) => {
      const f = [...(e.dataTransfer?.files || [])].find((x) => /\.html?$/i.test(x.name) || x.type === 'text/html');
      if (!f) return;
      e.preventDefault();
      loadFromHtml(await f.text(), state.url, 'file');
    });

    $('#load-demo').addEventListener('click', loadDemo);

    window.addEventListener('message', (e) => {
      let host = '';
      try { host = new URL(e.origin).hostname; } catch (x) { return; }
      if (!/(^|\.)devpost\.com$/i.test(host)) return;
      const d = e.data;
      if (!d || d.type !== 'devpost-page' || typeof d.html !== 'string') return;
      try { if (e.source) e.source.postMessage('store-kit-ack', e.origin); } catch (x) { /* ignore */ }
      const key = d.url + ':' + d.html.length;
      if (key === state.lastPayload) return;
      state.lastPayload = key;
      const p = parseDevpostUrl(d.url);
      if (p) { state.url = p.url; state.slug = p.slug; urlInput.value = p.url; }
      loadFromHtml(d.html, d.url, 'bookmark');
      window.focus();
    });

    if (location.hash === '#from-devpost') setStatus('#source-status', 'Waiting for your Devpost page...', '');
  }

  function hasFiles(e) { return [...(e.dataTransfer?.types || [])].includes('Files'); }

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

  function parseDevpost(html, url) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const meta = (p) => doc.querySelector('meta[property="' + p + '"]')?.getAttribute('content') || '';
    const titleEl = doc.querySelector('#app-title');
    const title = clean(titleEl?.textContent) || clean(meta('og:title')).replace(/\s*\|\s*Devpost$/i, '');
    const tagline = clean(titleEl?.parentElement?.querySelector('p.large')?.textContent) || clean(meta('og:description'));
    const pageUrl = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || meta('og:url') || url || '';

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

    const builtWith = [];
    const seen = new Set();
    doc.querySelectorAll('#built-with li').forEach((li) => {
      const t = clean(li.textContent).toLowerCase();
      if (t && !seen.has(t)) { seen.add(t); builtWith.push(t); }
    });
    const links = [...doc.querySelectorAll('.app-links a[href]')].map((a) => a.getAttribute('href')).filter((h) => /^https?:\/\//i.test(h));

    const gallery = [];
    const gseen = new Set();
    doc.querySelectorAll('#gallery a[href]').forEach((a) => {
      const h = a.getAttribute('href');
      if (!/^https:\/\//i.test(h) || !/\.(png|jpe?g|gif|webp)(\?|$)/i.test(h) || gseen.has(h)) return;
      gseen.add(h);
      const img = a.querySelector('img');
      const thumb = img?.getAttribute('src');
      gallery.push({ url: h, thumb: thumb && /^https:\/\//i.test(thumb) ? thumb : h, alt: clean(img?.getAttribute('alt')) });
    });
    const videos = [];
    doc.querySelectorAll('#gallery iframe[src], iframe.video-embed[src]').forEach((f) => {
      const v = normalizeVideo(f.getAttribute('src'));
      if (v && !videos.some((x) => x.url === v.url)) videos.push(v);
    });

    return { title, tagline, sections, builtWith, links, gallery, videos, thumbnail: meta('og:image'), url: pageUrl };
  }

  function loadFromHtml(html, url, how) {
    let project;
    try { project = parseDevpost(html, url); } catch (e) { project = null; }
    if (!project || !project.title || (!project.sections.length && !project.tagline)) {
      setStatus('#source-status', "This doesn't look like a Devpost project page. Check that you copied the whole source of devpost.com/software/...", 'bad');
      return;
    }
    const p = parseDevpostUrl(project.url) || parseDevpostUrl(url);
    if (p) { state.url = p.url; state.slug = p.slug; $('#devpost-url').value = p.url; }
    if (!state.slug) state.slug = slugify(project.title);
    startProject(project);
    const via = how === 'bookmark' ? 'from the bookmark' : how === 'demo' ? '(sample project)' : 'from the page source';
    setStatus('#source-status', 'Loaded "' + project.title + '" ' + via + '. Scroll down.', 'ok');
  }

  function slugify(t) { return String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'my-app'; }

  /* ---------- Step 2: Store text ---------- */
  function splitSentences(t) {
    const m = String(t).replace(/\s+/g, ' ').trim().match(/[^.!?]+(?:[.!?]+["'”’)\]]*|$)/g);
    return (m || []).map((s) => s.trim()).filter(Boolean);
  }
  const ensurePeriod = (s) => { s = s.trim(); return /[.!?]$/.test(s) ? s : s + '.'; };
  const paraText = (x) => (typeof x === 'string' ? x : x.list.join('. '));

  function findSection(p, re) { return p.sections.find((s) => re.test(s.heading)); }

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
      if (b.list) {
        for (const it of b.list) {
          const n = chunk ? chunk + '\n' + '• ' + it : '• ' + it;
          if ((out + sep + n).length > max) break;
          chunk = n;
        }
      } else {
        for (const s of b) {
          const n = chunk ? chunk + ' ' + s : s;
          if ((out + sep + n).length > max) break;
          chunk = n;
        }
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

    const tag = p.tagline ? ensurePeriod(p.tagline) : '';
    const whatSentences = what.paras.filter((x) => typeof x === 'string').flatMap(splitSentences).filter(ok);
    const shortList = [];
    for (const s of [tag, ...whatSentences]) if (s && !shortList.some((x) => similar(x, s))) shortList.push(s);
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
    const long = assemble(blocks, LIMITS.long);

    // Keywords come from what players see (title, tagline, "What it does"), not from the build story.
    const hay = [p.title, p.tagline, what.paras.map(paraText).join(' ')].join(' ').toLowerCase();
    const found = KEYWORDS.filter((k) => new RegExp('\\b' + k.replace(/[-\s]/g, '[- ]?') + '\\b').test(hay));
    if (/\bhands?\b/.test(hay) && !found.includes('hand tracking')) found.unshift('hand tracking');
    return { name: p.title, short, long, keywords: found.slice(0, 10).join(', ') };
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
        if (f.key === 'name' && !state.cover.titleEdited) { state.cover.title = ta.value; $('#cover-title').value = ta.value; scheduleCovers(); }
        saveText();
        renderTips();
        renderSummary();
      };
      ta.addEventListener('input', update);
      const copy = el('button', { class: 'mini', type: 'button', text: 'Copy', onclick: () => copyText(ta.value, copy) });
      box.append(el('div', { class: 'textfield' },
        el('label', { class: 'field' }, el('span', {}, f.label, counter), ta),
        el('div', { class: 'field-actions' }, copy)));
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

  function renderStory() {
    const v = $('#story-view');
    v.textContent = '';
    for (const s of state.project.sections) {
      if (s.heading) v.append(el('h4', { text: s.heading }));
      for (const x of s.paras) v.append(el('p', { text: typeof x === 'string' ? x : x.list.map((i) => '• ' + i).join('\n') }));
    }
  }

  function saveText() { if (state.slug) store.set('storekit:text:' + state.slug, state.text); }

  function storyMarkdown() {
    const p = state.project;
    const lines = ['# ' + p.title, '', p.tagline, ''];
    for (const s of p.sections) {
      if (s.heading) lines.push('## ' + s.heading, '');
      for (const x of s.paras) lines.push(typeof x === 'string' ? x : x.list.map((i) => '- ' + i).join('\n'), '');
    }
    return lines.join('\n');
  }

  function aiPrompt() {
    const t = state.text;
    return [
      "I'm preparing my app's page for the Meta Horizon Store (Meta Quest). Please rewrite my Devpost story into Store text.",
      '',
      'Rules:',
      '- App name: max 40 characters. Avoid "VR" in the name.',
      '- Short description: max 500 characters. The first sentence is the hook: what the player does and why it is fun.',
      '- Long description: max 1,500 characters. Short paragraphs and a few bullet points for key features.',
      '- Write to players ("you"), not to judges. No hackathon or competition words. No claims you cannot back up.',
      '- Say that it uses hand tracking if it does.',
      '- Then give 5 to 10 search keywords, comma-separated.',
      '- Give me the character count of each part.',
      '',
      'My current drafts:',
      'Name: ' + t.name,
      'Short description: ' + t.short,
      'Long description: ' + t.long,
      '',
      'My Devpost story:',
      storyMarkdown()
    ].join('\n');
  }

  async function copyText(text, btn) {
    try { await navigator.clipboard.writeText(text); } catch (e) {
      const ta = el('textarea'); ta.value = text; document.body.append(ta); ta.select();
      try { document.execCommand('copy'); } catch (x) { /* ignore */ }
      ta.remove();
    }
    if (btn) { const o = btn.textContent; btn.textContent = 'Copied!'; setTimeout(() => { btn.textContent = o; }, 1400); }
  }

  /* ---------- Step 3: screenshots ---------- */
  function renderGallery() {
    const p = state.project;
    const block = $('#gallery-block');
    const g = $('#gallery');
    g.textContent = '';
    if (!p.gallery.length) { block.hidden = true; return; }
    block.hidden = false;
    for (const item of p.gallery) {
      const img = el('img', { src: item.thumb, alt: item.alt || 'Devpost gallery image', loading: 'lazy', referrerpolicy: 'no-referrer' });
      const size = el('span', { text: '' });
      img.addEventListener('load', () => {
        const probe = new Image();
        probe.referrerPolicy = 'no-referrer';
        probe.onload = () => { size.textContent = probe.naturalWidth + 'x' + probe.naturalHeight; };
        probe.src = item.url;
      });
      g.append(el('div', { class: 'thumb' },
        el('a', { href: item.url, target: '_blank', rel: 'noopener noreferrer', title: 'Open full size' }, img),
        el('div', {}, size, el('a', { href: item.url, target: '_blank', rel: 'noopener noreferrer', text: 'Full size' }))));
    }
    const proxy = String(CFG.IMAGE_PROXY || '').replace(/\/+$/, '');
    const btn = $('#fetch-gallery');
    if (proxy) {
      btn.hidden = false;
      $('#gallery-help').textContent = 'Load them into the kit in one click, then add better captures if you have them.';
    } else {
      btn.hidden = true;
      $('#gallery-help').textContent = "Devpost's image server doesn't let other websites edit its images. Open each one (Full size), save it (right-click > Save image as), and drop the files below.";
    }
  }

  async function fetchGallery() {
    const proxy = String(CFG.IMAGE_PROXY || '').replace(/\/+$/, '');
    const btn = $('#fetch-gallery');
    btn.disabled = true;
    let okCount = 0;
    for (const item of state.project.gallery) {
      try {
        const r = await fetch(proxy + '/?url=' + encodeURIComponent(item.url));
        if (!r.ok) throw new Error(r.status);
        const blob = await r.blob();
        await addImage(blob, (item.alt || 'devpost image').slice(0, 40), 'devpost');
        okCount++;
      } catch (e) { /* skip this one */ }
    }
    btn.disabled = false;
    if (!okCount) $('#gallery-help').textContent = "Couldn't load the images automatically. Save them and drop them below instead.";
  }

  async function addImage(blob, name, source) {
    let bitmap;
    try { bitmap = await createImageBitmap(blob); } catch (e) { return null; }
    return addBitmap(bitmap, name, source);
  }

  function addBitmap(bitmap, name, source) {
    const img = { id: 'i' + state.nextId++, name: name || 'image', source, bitmap, w: bitmap.width, h: bitmap.height, hash: imageHash(bitmap) };
    state.images.push(img);
    if (!state.cover.imageId) state.cover.imageId = img.id;
    renderShots();
    renderCoverSelect();
    scheduleCovers();
    renderSummary();
    return img;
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

  function shotFlags(img, index) {
    const flags = [];
    if (img.w >= SHOT_W && img.h >= SHOT_H) flags.push(['ok', 'Full resolution (' + img.w + 'x' + img.h + ')']);
    else if (img.w >= 1280 && img.h >= 720) flags.push(['warn', 'Upscaled from ' + img.w + 'x' + img.h + '. A native 2560x1440 capture is sharper.']);
    else flags.push(['bad', 'Too small (' + img.w + 'x' + img.h + '). Replace it.']);
    if (Math.abs(img.w / img.h - 16 / 9) > 0.03) flags.push(['warn', 'Not 16:9: it will be cropped.']);
    for (let j = 0; j < index; j++) {
      if (hamming(img.hash, state.images[j].hash) <= 8) { flags.push(['bad', 'Looks almost the same as #' + (j + 1) + '. Meta asks for 5 different screenshots.']); break; }
    }
    return flags;
  }

  function renderShots() {
    const box = $('#shots');
    box.textContent = '';
    state.images.forEach((img, i) => {
      const c = el('canvas', { width: '384', height: '216' });
      drawCoverFit(c.getContext('2d'), img.bitmap, 384, 216, 0.5, 0.5, false);
      const meta = el('div', { class: 'meta' }, el('b', { text: (i < SHOTS_NEEDED ? 'Screenshot ' + (i + 1) : 'Extra (not in the kit)') }));
      for (const [k, m] of shotFlags(img, i)) meta.append(el('span', { class: 'flag ' + k, text: m }));
      const actions = el('div', { class: 'actions' },
        i > 0 ? el('button', { class: 'mini', type: 'button', text: 'Move up', onclick: () => { state.images.splice(i - 1, 0, state.images.splice(i, 1)[0]); renderShots(); } }) : null,
        el('button', { class: 'mini', type: 'button', text: 'Use for covers', onclick: () => { state.cover.imageId = img.id; $('#cover-image').value = img.id; scheduleCovers(); } }),
        el('button', { class: 'mini', type: 'button', text: 'Remove', onclick: () => removeImage(img.id) }));
      box.append(el('div', { class: 'shot' + (i >= SHOTS_NEEDED ? ' extra' : '') }, c, meta, actions));
    });
    const n = Math.min(state.images.length, SHOTS_NEEDED);
    const pill = $('#shot-count');
    pill.textContent = n + ' of ' + SHOTS_NEEDED;
    pill.className = 'pill' + (n >= SHOTS_NEEDED ? ' ok' : '');
    renderSummary();
  }

  function removeImage(id) {
    const i = state.images.findIndex((x) => x.id === id);
    if (i < 0) return;
    state.images.splice(i, 1);
    if (state.cover.imageId === id) state.cover.imageId = state.images[0]?.id || '';
    renderShots(); renderCoverSelect(); scheduleCovers();
  }

  function initDrop() {
    const dz = $('#drop-zone');
    const take = async (files) => {
      for (const f of files) if (/^image\/(png|jpeg|webp)$/.test(f.type)) await addImage(f, f.name, 'file');
    };
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', async (e) => {
      e.preventDefault(); dz.classList.remove('over');
      const files = [...(e.dataTransfer?.files || [])];
      if (files.length) { await take(files); return; }
      const uri = e.dataTransfer?.getData('text/uri-list');
      if (uri) $('#gallery-help').textContent = 'That dropped a link, not a file. Save the image first, then drop the file.';
    });
    dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#file-input').click(); } });
    $('#file-input').addEventListener('change', async (e) => { await take([...e.target.files]); e.target.value = ''; });
    $('#fetch-gallery').addEventListener('click', fetchGallery);
  }

  /* ---------- Drawing helpers ---------- */
  function drawCoverFit(ctx, src, W, H, fx, fy, hq = true) {
    const sw0 = src.width, sh0 = src.height;
    const s = Math.max(W / sw0, H / sh0);
    let sw = W / s, sh = H / s;
    let sx = (sw0 - sw) * fx, sy = (sh0 - sh) * fy;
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

  async function renderScreenshotPng(img) {
    const c = document.createElement('canvas');
    c.width = SHOT_W; c.height = SHOT_H;
    const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, SHOT_W, SHOT_H);
    drawCoverFit(x, img.bitmap, SHOT_W, SHOT_H, 0.5, 0.5, true);
    const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
    c.width = 0; c.height = 0;
    return blob;
  }

  /* ---------- Step 4: covers ---------- */
  function coverBitmap() {
    if (state.cover.imageId === 'key' && state.keyArt) return state.keyArt;
    return state.images.find((x) => x.id === state.cover.imageId)?.bitmap || state.keyArt || state.images[0]?.bitmap || null;
  }

  function renderCoverSelect() {
    const sel = $('#cover-image');
    const cur = state.cover.imageId;
    sel.textContent = '';
    if (state.keyArt) sel.append(el('option', { value: 'key', text: 'Your key art' }));
    state.images.forEach((img, i) => sel.append(el('option', { value: img.id, text: 'Screenshot ' + (i + 1) + ' (' + img.w + 'x' + img.h + ')' })));
    if (!sel.options.length) sel.append(el('option', { value: '', text: 'Add images in step 3 first' }));
    sel.value = cur && [...sel.options].some((o) => o.value === cur) ? cur : sel.options[0].value;
    state.cover.imageId = sel.value;
  }

  function fontParts() {
    const [w, fam] = state.cover.font.split('|');
    return { weight: w.trim(), family: fam };
  }

  function wrapTitle(ctx, text, maxW, maxH, weight, family) {
    const font = (s) => weight + ' ' + s + 'px "' + family + '", Inter, sans-serif';
    const fitOne = () => {
      let s = Math.floor(maxH * 0.62);
      ctx.font = font(s);
      const w = ctx.measureText(text).width;
      if (w > maxW) s = Math.floor(s * maxW / w);
      return s;
    };
    const one = fitOne();
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length < 2 || one >= maxH * 0.3) return { lines: [text], size: one, font };
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
      let s = Math.floor(maxH / 2.2);
      ctx.font = font(s);
      const w = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
      if (w > maxW) s = Math.floor(s * maxW / w);
      if (!best || s > best.size) best = { lines: [a, b], size: s, font };
    }
    return best.size > one ? best : { lines: [text], size: one, font };
  }

  function drawCover(ctx, spec, W, H, opts) {
    ctx.save();
    ctx.fillStyle = '#10122a';
    ctx.fillRect(0, 0, W, H);
    if (opts.bitmap) drawCoverFit(ctx, opts.bitmap, W, H, opts.fx, opts.fy, opts.hq);
    else {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#5b3df5'); g.addColorStop(1, '#00a7c2');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    const [fx0, fy0, fw, fh] = spec.safe;
    const box = { x: fx0 * W, y: fy0 * H, w: fw * W, h: fh * H };
    const showTitle = !(spec.noTitle && !opts.iconTitle);
    const dark = opts.darken / 100;
    if (dark > 0) {
      ctx.fillStyle = 'rgba(0,0,0,' + (dark * 0.45) + ')';
      ctx.fillRect(0, 0, W, H);
      if (showTitle) {
        const cy = opts.pos === 'lower' ? box.y + box.h * 0.75 : box.y + box.h / 2;
        const r = Math.max(W, H) * 0.6;
        const g = ctx.createRadialGradient(W / 2, cy, 0, W / 2, cy, r);
        g.addColorStop(0, 'rgba(0,0,0,' + (dark * 0.6) + ')');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
    }
    if (showTitle) {
      if (opts.logo) {
        const s = Math.min(box.w / opts.logo.width, box.h / opts.logo.height);
        const w = opts.logo.width * s, h = opts.logo.height * s;
        const y = opts.pos === 'lower' ? box.y + box.h - h : box.y + (box.h - h) / 2;
        ctx.drawImage(opts.logo, box.x + (box.w - w) / 2, y, w, h);
      } else if (opts.title) {
        const { weight, family } = fontParts();
        const t = wrapTitle(ctx, opts.title, box.w, box.h, weight, family);
        ctx.font = t.font(t.size);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = opts.color;
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = t.size * 0.18;
        ctx.shadowOffsetY = t.size * 0.04;
        const lineH = t.size * 1.05;
        const blockH = lineH * t.lines.length;
        let y = opts.pos === 'lower' ? box.y + box.h - blockH + lineH / 2 : box.y + box.h / 2 - blockH / 2 + lineH / 2;
        for (const line of t.lines) { ctx.fillText(line, W / 2, y); y += lineH; }
        ctx.shadowColor = 'transparent';
      }
    }
    if (opts.showSafe) {
      ctx.setLineDash([Math.max(4, W / 120), Math.max(3, W / 200)]);
      ctx.lineWidth = Math.max(1, W / 500);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.strokeRect(box.x, box.y, box.w, box.h);
    }
    ctx.restore();
  }

  function coverOpts(hq, showSafe) {
    const c = state.cover;
    return {
      bitmap: coverBitmap(), fx: c.fx / 100, fy: c.fy / 100, darken: c.darken, pos: c.pos, color: c.color,
      title: (c.title || state.text.name || '').trim(), logo: state.logo, iconTitle: c.iconTitle, showSafe, hq
    };
  }

  let coverRaf = 0;
  function scheduleCovers() {
    if (coverRaf) return;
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
    const opts = coverOpts(false, state.cover.safe);
    for (const spec of COVERS) {
      const c = box.querySelector('canvas[data-key="' + spec.key + '"]');
      drawCover(c.getContext('2d'), spec, c.width, c.height, opts);
    }
  }

  async function renderCoverPng(spec) {
    const c = document.createElement('canvas');
    c.width = spec.w; c.height = spec.h;
    drawCover(c.getContext('2d'), spec, spec.w, spec.h, coverOpts(true, false));
    const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
    c.width = 0; c.height = 0;
    return blob;
  }

  async function ensureFont() {
    const { weight, family } = fontParts();
    try { await document.fonts.load(weight + ' 64px "' + family + '"'); } catch (e) { /* fallback font */ }
  }

  function initCovers() {
    const c = state.cover;
    const bind = (id, key, ev = 'input', conv = (v) => v) => {
      const n = $(id);
      n.addEventListener(ev, async () => {
        c[key] = n.type === 'checkbox' ? n.checked : conv(n.value);
        if (key === 'font') await ensureFont();
        if (key === 'darken') $('#darken-out').textContent = n.value + '%';
        scheduleCovers();
      });
    };
    bind('#cover-image', 'imageId', 'change');
    bind('#cover-font', 'font', 'change');
    bind('#cover-color', 'color');
    bind('#cover-pos', 'pos', 'change');
    bind('#cover-darken', 'darken', 'input', Number);
    bind('#cover-fx', 'fx', 'input', Number);
    bind('#cover-fy', 'fy', 'input', Number);
    bind('#cover-safe', 'safe', 'change');
    bind('#icon-title', 'iconTitle', 'change');
    $('#cover-title').addEventListener('input', (e) => { c.title = e.target.value; c.titleEdited = true; scheduleCovers(); });
    $('#key-art').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { state.keyArt = await createImageBitmap(f); c.imageId = 'key'; renderCoverSelect(); scheduleCovers(); } catch (x) { /* unsupported */ }
    });
    $('#logo-file').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      state.logo = null;
      if (f) { try { state.logo = await createImageBitmap(f); } catch (x) { /* unsupported */ } }
      scheduleCovers();
    });
    ensureFont().then(scheduleCovers);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleCovers);
  }

  /* ---------- Step 5: what Devpost doesn't have ---------- */
  const CHECKS = [
    { id: 'trailer', t: 'Trailer (MP4)', d: 'H.264/AAC, 1080p to 2K, 30 seconds to 2 minutes. Only Meta Quest hardware on screen. Your logo only at the start and the end. Cut it from your original footage.', link: LINKS.trailer },
    { id: 'category', t: 'Category and genres', d: 'App Metadata > Categorization in the Developer Dashboard.', link: LINKS.metadata },
    { id: 'specs', t: 'Specs', d: 'Game modes, supported controllers (say hand tracking!), play area, player modes, comfort level, internet connection, languages.', link: LINKS.metadata },
    { id: 'details', t: 'Publisher name, website, privacy policy link', d: 'The privacy policy link is required. Support and terms of service links are optional.', link: LINKS.metadata },
    { id: 'rating', t: 'Content rating (IARC)', d: 'A developer contact email and an IARC certificate, requested from the Dashboard.', link: LINKS.metadata },
    { id: 'logo', t: 'Logo (optional)', d: 'Transparent 32-bit PNG, up to 9000x1440.', link: LINKS.assets },
    { id: 'comingsoon', t: 'Coming Soon page (recommended)', d: 'People can wishlist your app up to 360 days before launch. Only possible during your first app submission, and Meta reviews it.', link: LINKS.prelaunch },
    { id: 'testers', t: 'A release channel for testers', d: 'Private channel, invite by email or link. 200 testers by default, up to 2,500. Testers must be 18 or older.', link: LINKS.channels },
    { id: 'competition', t: 'Entered the Meta Start competition?', d: 'Keep your build available in the "Competition" release channel until the winners are announced (rules, section 4).', link: LINKS.rules }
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
  function textOk() { return !textTips().some(([k]) => k === 'bad'); }

  function renderSummary() {
    if (!state.project) return;
    const s = $('#summary');
    s.textContent = '';
    const shots = Math.min(state.images.length, SHOTS_NEEDED);
    const done = CHECKS.filter((c) => state.checklist[c.id]).length;
    const items = [
      [textOk() ? 'Ready' : 'Fix it', 'Store text'],
      [shots + ' / ' + SHOTS_NEEDED, 'Screenshots'],
      [String(COVERS.length), 'Cover drafts'],
      [done + ' / ' + CHECKS.length, 'Checklist']
    ];
    for (const [b, t] of items) s.append(el('div', {}, el('b', { text: b }), el('span', { text: t })));
  }

  function reportMarkdown(shotInfo) {
    const t = state.text, p = state.project;
    const mark = (ok) => (ok ? '[x]' : '[ ]');
    const lines = [
      '# Store Kit report: ' + (t.name || p.title), '',
      'Made with Devpost to Store Kit from ' + (state.url || p.url || 'a Devpost page') + ' on ' + new Date().toISOString().slice(0, 10) + '.',
      'This is a starting point, not a finished submission. Check everything against Meta\'s guidelines before you submit.', '',
      '## Store text', '',
      mark(t.name && t.name.length <= LIMITS.name) + ' App name: ' + t.name.length + ' / ' + LIMITS.name,
      mark(t.short && t.short.length <= LIMITS.short) + ' Short description: ' + t.short.length + ' / ' + LIMITS.short,
      mark(t.long && t.long.length <= LIMITS.long) + ' Long description: ' + t.long.length + ' / ' + LIMITS.long,
      mark(!!t.keywords.trim()) + ' Search keywords (optional)', ''
    ];
    const tips = textTips();
    if (tips.length) { lines.push('Notes:'); for (const [, m] of tips) lines.push('- ' + m); lines.push(''); }
    lines.push('## Screenshots (5 needed, 2560x1440)', '');
    if (!shotInfo.length) lines.push('[ ] No screenshots yet.');
    shotInfo.forEach((si, i) => { lines.push(mark(!si.flags.some(([k]) => k === 'bad')) + ' screenshot-' + (i + 1) + '.png: ' + si.flags.map(([, m]) => m).join(' ')); });
    if (shotInfo.length < SHOTS_NEEDED) lines.push('[ ] Missing ' + (SHOTS_NEEDED - shotInfo.length) + ' screenshot(s).');
    lines.push('', 'Also check by eye: real in-app content, no text, banners, badges or logos, 1 or 2 mixed reality or third-person shots at most.', '');
    lines.push('## Cover drafts', '');
    for (const c of COVERS) lines.push('[ ] covers/' + c.key + '-' + c.w + 'x' + c.h + '.png: check the title is readable, inside the safe area, no text in corners.');
    lines.push('', 'Exact safe areas: Meta bleed templates, ' + LINKS.templates, '');
    lines.push('## Not on Devpost', '');
    for (const c of CHECKS) lines.push(mark(state.checklist[c.id]) + ' ' + c.t + ': ' + c.d + ' (' + c.link + ')');
    lines.push('', '## Sources', '', '- Asset guidelines: ' + LINKS.assets, '- App metadata: ' + LINKS.metadata, '- Pre-launch listings: ' + LINKS.prelaunch, '- Release channels: ' + LINKS.channels, '- Submitting your app: ' + LINKS.submit, '');
    return lines.join('\n');
  }

  function readme() {
    return [
      'DEVPOST TO STORE KIT', '',
      'What is inside:',
      '  text/         Name, short and long description, search keywords, and your original Devpost story.',
      '  screenshots/  Up to 5 screenshots at 2560x1440 (16:9, PNG).',
      '  covers/       Cover drafts: hero, landscape, square, portrait, mini, icon, trailer cover.',
      '  trailer/      Notes for your Store trailer.',
      '  report.md     What passes, what to check by eye, and what is still missing.', '',
      'Next steps:',
      '  1. Open your app in the Meta Horizon Developer Dashboard and start your app submission.',
      '  2. Want a Coming Soon page? Choose it during your FIRST submission (up to 360 days before launch).',
      '  3. Paste your text, upload screenshots and covers, then fill in what report.md lists as missing.',
      '  4. Check every asset against ' + LINKS.assets, '',
      'This tool is a community helper, not an official Meta or Devpost product.'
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
      '- Follow the hardware safety guidelines (play area, wrist straps).',
      '- Best moment first: it is made for strangers scrolling the Store, not for judges.',
      '- Cut it from your original footage, not from a YouTube download.',
      '- Also prepare a trailer cover image, 2560x1440 PNG (a draft is in covers/).', '',
      'Spec: ' + LINKS.trailer
    ].join('\n');
  }

  async function download() {
    const btn = $('#download');
    btn.disabled = true;
    try {
      const root = (state.slug || slugify(state.text.name)) + '-store-kit/';
      const files = [];
      const status = (m) => setStatus('#download-status', m, '');
      status('Writing text...');
      files.push({ name: root + 'README.txt', data: readme() });
      files.push({ name: root + 'text/app-name.txt', data: state.text.name });
      files.push({ name: root + 'text/short-description.txt', data: state.text.short });
      files.push({ name: root + 'text/long-description.txt', data: state.text.long });
      files.push({ name: root + 'text/search-keywords.txt', data: state.text.keywords });
      files.push({ name: root + 'text/devpost-story.md', data: storyMarkdown() });
      files.push({ name: root + 'trailer/trailer-notes.txt', data: trailerNotes() });
      const shots = state.images.slice(0, SHOTS_NEEDED);
      const shotInfo = [];
      for (let i = 0; i < shots.length; i++) {
        status('Making screenshot ' + (i + 1) + ' of ' + shots.length + '...');
        files.push({ name: root + 'screenshots/screenshot-' + (i + 1) + '.png', data: await renderScreenshotPng(shots[i]) });
        shotInfo.push({ flags: shotFlags(shots[i], i) });
      }
      await ensureFont();
      for (const spec of COVERS) {
        status('Drawing ' + spec.label.toLowerCase() + '...');
        files.push({ name: root + 'covers/' + spec.key + '-' + spec.w + 'x' + spec.h + '.png', data: await renderCoverPng(spec) });
      }
      files.push({ name: root + 'report.md', data: reportMarkdown(shotInfo) });
      const src = Object.assign({}, state.project, { exportedFrom: state.url || state.project.url });
      files.push({ name: root + 'source/devpost.json', data: JSON.stringify(src, null, 2) });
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
  function startProject(project) {
    state.project = project;
    state.drafts = makeDrafts(project);
    const saved = state.slug ? store.get('storekit:text:' + state.slug) : null;
    state.text = saved && typeof saved.name === 'string' ? Object.assign({ name: '', short: '', long: '', keywords: '' }, saved) : Object.assign({}, state.drafts);
    state.checklist = (state.slug && store.get('storekit:check:' + state.slug)) || {};
    state.cover.title = state.text.name;
    state.cover.titleEdited = false;
    $('#cover-title').value = state.text.name;
    for (const id of ['#step-text', '#step-shots', '#step-covers', '#step-missing', '#step-download']) $(id).hidden = false;
    renderTextFields();
    renderStory();
    renderGallery();
    renderShots();
    renderCoverSelect();
    renderChecklist();
    renderSummary();
    scheduleCovers();
    if (!location.hash.startsWith('#demo=')) $('#step-text').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- Sample project ---------- */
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

  async function loadDemo() {
    const project = {
      title: 'Hand Garden',
      tagline: 'Grow a tiny garden on your desk with your bare hands',
      sections: [
        { heading: 'Inspiration', paras: ['Our balcony garden died during exam week. We wanted a garden you can care for in two minutes, anywhere, with no dirt on the carpet.'] },
        { heading: 'What it does', paras: ['Hand Garden turns your desk into a tiny mixed reality garden. Pinch to plant seeds, cup your hands to water them, and snap your fingers to call the bees.', 'Every plant reacts to your hands. Come back every day to see what grew overnight.', { list: ['Plant, water and harvest with hand tracking', '12 plants to discover', 'Relaxing two-minute sessions'] }] },
        { heading: 'How we built it', paras: ['We built it in Unity with the Meta XR SDK for the competition. The judges asked for hand tracking, so every action uses your hands.'] },
        { heading: "What's next for Hand Garden", paras: ['Seasons, rare seeds, and a shared garden you can visit with friends.'] }
      ],
      builtWith: ['unity', 'c#', 'meta xr sdk'], links: [], gallery: [], videos: [], thumbnail: '', url: 'https://devpost.com/software/hand-garden-sample'
    };
    state.url = ''; state.slug = 'hand-garden-sample';
    state.images = []; state.cover.imageId = '';
    startProject(project);
    setStatus('#source-status', 'Loaded the sample project. Scroll down.', 'ok');
    for (let i = 0; i < 6; i++) addBitmap(demoImage(i), 'sample ' + (i + 1), 'demo');
  }

  /* ---------- Boot ---------- */
  function init() {
    initSource();
    initDrop();
    initCovers();
    $('#copy-ai-prompt').addEventListener('click', (e) => copyText(aiPrompt(), e.currentTarget));
    $('#reset-text').addEventListener('click', () => {
      if (!state.drafts) return;
      state.text = Object.assign({}, state.drafts);
      renderTextFields();
    });
    $('#download').addEventListener('click', download);
    // #demo loads the sample project. #demo=covers (or text, shots, missing, download) also jumps to that step.
    if (location.hash.startsWith('#demo')) {
      const jump = location.hash.split('=')[1];
      loadDemo().then(() => {
        const t = jump && $('#step-' + jump);
        if (!t) return;
        // Show only that step (handy for screenshots and slides).
        document.body.setAttribute('data-only', jump);
        t.classList.add('only');
        scheduleCovers();
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
