const API = /(^|\.)workers\.dev$|^localhost$|^127\./.test(location.hostname) ? '/api' : 'https://tourdegravois.stocktitans-beta.workers.dev/api';
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
const uuid = () => crypto.randomUUID ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
// Private browsing can refuse storage; the page should still work.
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

let device = store.get('device');
if (!device) { device = uuid(); store.set('device', device); }
const mine = new Set(JSON.parse(store.get('mine') || '[]'));
if (location.hash.startsWith('#admin=')) {
  store.set('admin', decodeURIComponent(location.hash.slice(7)));
  history.replaceState(null, '', location.pathname);
}
const admin = store.get('admin') || '';

let picked = [];        // { id, blob, w, h, url, sent }
let pendingId = null;   // reused when a failed check-in is retried
let posts = [], version = -1, barTouched = false, busy = false;
$('name').value = store.get('name') || '';

async function call(path, opts = {}, tries = 1) {
  const headers = { 'X-Device': device, ...(admin && { 'X-Admin': admin }), ...opts.headers };
  for (let i = 1; ; i++) {
    let res;
    try {
      res = await fetch(API + path, { ...opts, headers });
    } catch {
      if (i >= tries) throw new Error("Couldn't connect.");
    }
    if (res?.ok) return res.json();
    if (res && (res.status < 500 || res.status === 507 || i >= tries)) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Something broke.');
    }
    await new Promise((r) => setTimeout(r, 1200 * i));
  }
}

/* ---------- photos ---------- */
// Shrinking on the phone keeps uploads quick on bar wifi, and redrawing
// the image drops hidden metadata such as GPS location.
async function shrink(file) {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    for (const [max, q] of [[1800, .82], [1500, .72], [1100, .65]]) {
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = el('canvas', { width: Math.round(img.naturalWidth * s), height: Math.round(img.naturalHeight * s) });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', q));
      if (blob && blob.size < 1_200_000) return { id: uuid(), blob, w: c.width, h: c.height, url: URL.createObjectURL(blob) };
    }
    throw new Error('too big');
  } finally { URL.revokeObjectURL(src); }
}

function say(text, bad = false) { $('status').textContent = text; $('status').classList.toggle('bad', bad); }
function lock(on) { busy = on; $('send').disabled = on; $('files').disabled = on; }

function drawPreviews() {
  $('previews').replaceChildren(...picked.map((p) => {
    const b = el('button', { type: 'button', ariaLabel: 'Remove this photo' },
      el('img', { src: p.url, alt: '' }), el('span', { textContent: 'Remove' }));
    b.onclick = () => {
      if (busy) return;
      picked = picked.filter((x) => x !== p);
      URL.revokeObjectURL(p.url);
      drawPreviews();
    };
    return b;
  }));
  $('pickText').textContent = picked.length ? 'Add more photos' : 'Add photos';
}

$('files').onchange = async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  if (!files.length) return;
  lock(true);
  say('Getting photos ready…');
  let bad = 0;
  for (const f of files) {
    try { picked.push(await shrink(f)); drawPreviews(); } catch { bad++; }
  }
  lock(false);
  say(bad ? `${bad === 1 ? "One photo wouldn't" : `${bad} photos wouldn't`} open. Try a screenshot of it instead.` : '', bad > 0);
};

/* ---------- check in ---------- */
$('checkin').onsubmit = async (e) => {
  e.preventDefault();
  if (busy) return;
  const bar = $('bar').value.trim(), name = $('name').value.trim(), note = $('note').value.trim();
  if (!bar) { say('Which bar are you at?', true); return $('bar').focus(); }
  if (!name) { say("Add your name so we know who it is.", true); return $('name').focus(); }
  store.set('name', name);
  lock(true);
  pendingId ||= uuid();
  try {
    say('Checking in…');
    await call('/posts', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: pendingId, bar, name, note }) }, 3);
    mine.add(pendingId);
    store.set('mine', JSON.stringify([...mine]));
    const count = picked.length;
    for (const [i, p] of picked.entries()) {
      if (p.sent) continue;
      say(`Sending photo ${i + 1} of ${count}…`);
      await call(`/posts/${pendingId}/${p.id}?w=${p.w}&h=${p.h}`,
        { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: p.blob }, 3);
      p.sent = true;
    }
    picked.forEach((p) => URL.revokeObjectURL(p.url));
    picked = [];
    pendingId = null;
    barTouched = false;
    $('note').value = '';
    drawPreviews();
    say(`You're checked in at ${bar}. So, where'd you go to high school?`);
    celebrate();
  } catch (err) {
    say(`${err.message} Nothing's lost. Tap Check in to try again.`, true);
  }
  lock(false);
  refresh();
};

/* ---------- route ---------- */
const time = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// "Syberg's", "sybergs" and "Syberg’s " are all the same bar.
const key = (bar) => bar.toLowerCase().replace(/^the\s+/, '').replace(/[^\p{L}\p{N}]/gu, '');

function stops() {
  const map = new Map();
  for (const p of posts) {
    const k = key(p.bar) || p.bar;
    if (!map.has(k)) map.set(k, { bar: p.bar, posts: [] });
    map.get(k).posts.push(p);
  }
  return [...map.values()];
}

const same = (a, b) => {
  const [x, y] = [key(a), key(b)].sort((m, n) => m.length - n.length);
  return x === y || (x.length > 4 && y.startsWith(x));
};
const been = (name) => posts.some((p) => same(p.bar, name));

function drawBars() {
  $('barlist').replaceChildren(...BARS.map((b) => {
    const visited = been(b.name), dist = Math.abs(b.mi);
    const here = el('button', { type: 'button', className: 'here', textContent: "We're here" });
    here.onclick = () => {
      $('bar').value = b.name; barTouched = true; drawChips();
      $('checkin').scrollIntoView();
    };
    const map = el('a', { textContent: 'Map', target: '_blank', rel: 'noopener',
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.name}, ${b.at}, St. Louis, MO`)}` });
    const acts = el('div', { className: 'acts' }, here, map);
    if (b.tel) acts.append(el('a', { textContent: 'Call', href: `tel:+1${b.tel.replace(/-/g, '')}` }));
    const row = el('details', { className: `barrow${visited ? ' been' : ''}${b.mi ? '' : ' start'}` },
      el('summary', {}, el('b', { textContent: b.name }),
        el('i', { textContent: visited ? 'Been there' : b.mi ? `${dist} mi` : 'Start' }),
        el('span', { textContent: b.hours })),
      el('div', { className: 'more' }, el('p', { textContent: b.about }),
        el('p', { className: 'fine', textContent: b.at }), acts));
    row.open = openBars.has(b.name);
    row.ontoggle = () => openBars[row.open ? 'add' : 'delete'](b.name);
    return row;
  }));
}
const openBars = new Set();

function drawChips() {
  const names = stops().map((s) => s.bar).reverse().slice(0, 3);
  if (!names.length) names.push("Syberg's");
  // Fill the rest with the closest listed bars nobody has visited yet.
  const here = BARS.find((b) => same(b.name, names[0])) || BARS.find((b) => b.mi === 0);
  names.push(...BARS.filter((b) => !been(b.name) && !names.some((n) => same(n, b.name)))
    .sort((a, b) => Math.abs(a.mi - here.mi) - Math.abs(b.mi - here.mi)).slice(0, 3).map((b) => b.name));
  if (!barTouched && !busy) $('bar').value = posts.length ? posts.at(-1).bar : names[0];
  $('chips').replaceChildren(...names.map((n) => {
    const b = el('button', { type: 'button', textContent: n });
    b.setAttribute('aria-pressed', key(n) === key($('bar').value));
    b.onclick = () => { $('bar').value = n; barTouched = true; drawChips(); };
    return b;
  }));
}
$('bar').oninput = () => { barTouched = true; drawChips(); };
$('bar').onfocus = () => $('bar').select();

function drawPost(p) {
  const by = el('p', { className: 'by' }, el('span', {}, el('b', { textContent: p.name }), ` at ${time(p.t)}`));
  if (mine.has(p.id) || admin) {
    const del = el('button', { type: 'button', textContent: 'Delete' });
    del.onclick = async () => {
      if (!confirm('Delete this check-in and its photos?')) return;
      try { await call(`/posts/${p.id}`, { method: 'DELETE' }); refresh(); } catch (e) { alert(e.message); }
    };
    by.append(del);
  }
  const post = el('article', { className: 'post' }, by);
  if (p.note) post.append(el('p', { textContent: p.note }));
  if (p.photos.length) {
    post.append(el('div', { className: 'shots' }, ...p.photos.map((ph) => {
      const src = `${API}/photo/${ph.id}`, alt = `Photo by ${p.name} at ${p.bar}`;
      const b = el('button', { type: 'button' }, el('img', { loading: 'lazy', src, alt }));
      b.style.setProperty('--r', `${ph.w}/${ph.h}`);
      b.onclick = () => {
        $('big').src = src; $('big').alt = alt;
        $('cap').textContent = `${p.name} at ${p.bar}, ${time(p.t)}`;
        $('viewer').showModal();
      };
      return b;
    })));
  }
  return post;
}

function drawRoute() {
  const all = stops(), shots = posts.reduce((n, p) => n + p.photos.length, 0);
  $('tally').textContent = posts.length
    ? [plural(all.length, 'bar'), plural(posts.length, 'check-in'), plural(shots, 'photo')].join(', ') + ' so far' : '';
  if (!all.length) {
    $('route').replaceChildren(el('div', { className: 'stop' }, el('span', { className: 'num', textContent: 1 }), el('h3', { textContent: "Syberg's" }),
      el('p', { className: 'when', textContent: 'The starting line. Be the first to check in.' })));
  } else {
    $('route').replaceChildren(...all.map((s, i) => el('div', { className: 'stop' },
      el('span', { className: 'num', textContent: i + 1 }), el('h3', { textContent: s.bar }),
      el('p', { className: 'when', textContent: `Rolled in at ${time(s.posts[0].t)}` }),
      ...[...s.posts].reverse().map(drawPost))).reverse());
  }
  drawBars();
  drawChips();
}

async function refresh() {
  try {
    const d = await call(`/feed?v=${version}`);
    if (d.same) return;
    version = d.v; posts = d.posts;
    drawRoute();
  } catch {
    if (version < 0) $('tally').textContent = "Can't load the route right now. Still trying.";
  }
}

$('close').onclick = () => $('viewer').close();
$('viewer').onclick = (e) => { if (e.target === $('viewer')) $('viewer').close(); };
new IntersectionObserver(([x]) => { $('jump').hidden = x.isIntersecting || x.boundingClientRect.top > 0; }).observe($('checkin'));
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
setInterval(() => { if (!document.hidden) refresh(); }, 20000);
drawBars();
drawChips();
refresh();
