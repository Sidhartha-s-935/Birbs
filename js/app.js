(function () {
  var C = window.CONFIG, API = 'https://www.googleapis.com/drive/v3/files';
  var $ = function (id) { return document.getElementById(id); };
  var root = document.documentElement;
  var byName = {}, birds = [], seen = {}, cur = null, shown = null, i = 0, token = 0;
  var remote = {}, coversFileId = null, pushed = false;
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var local = store.get('birbs_covers', {}), sortMode = store.get('birbs_sort', 'az'), owner = store.get('birbs_owner', false);

  // ---------- naming ----------
  var title = function (s) { return s.toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); };
  var TAIL = /(\s+(x?\d+|img|photo|pic|copy|cover|thumb|thumbnail))+$/i;
  function fromFile(f) {   // "CommonMyna2.jpg" -> "Common Myna"
    var s = f.replace(/\.[^.]+$/, '').replace(/\(\s*\d+\s*\)/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/(?:\s+[xX]?|X)?\d+$/, '').trim().replace(TAIL, '').trim();
    return title(s) || 'Unknown';
  }
  function fromFolder(n) {
    var s = n.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    return s === s.toLowerCase() ? title(s) : s;
  }
  var nat = function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); };

  // ---------- Drive ----------
  var full = function (f) { return API + '/' + f.id + '?alt=media&key=' + C.API_KEY; };
  var thumb = function (f, s) { return f.thumbnailLink ? f.thumbnailLink.replace(/=s\d+$/, '=s' + s) : full(f); };

  function list(id) {
    var out = [];
    function page(t) {
      var u = API + '?q=' + encodeURIComponent("'" + id + "' in parents and trashed=false") +
        '&fields=' + encodeURIComponent('nextPageToken,files(id,name,mimeType,thumbnailLink)') +
        '&pageSize=1000&key=' + C.API_KEY + (t ? '&pageToken=' + t : '');
      return fetch(u).then(function (r) {
        if (!r.ok) throw new Error('error ' + r.status);
        return r.json();
      }).then(function (d) {
        out = out.concat(d.files || []);
        return d.nextPageToken ? page(d.nextPageToken) : out;
      });
    }
    return page();
  }
  function add(name, files) {
    if (!files.length) return;
    (byName[name] = byName[name] || []).push.apply(byName[name], files);
    birds = Object.keys(byName).sort(function (a, b) { return a.localeCompare(b); }).map(function (n, k) {
      return { name: n, no: k + 1, photos: byName[n].sort(nat) };
    });
    draw();
  }
  function walk(id, bird) {
    return list(id).then(function (items) {
      var pre = Promise.resolve();
      if (!bird) {                                           // top folder: pick up the shared covers.json
        var cf = items.filter(function (f) { return f.name === 'covers.json'; })[0];
        if (cf) {
          coversFileId = cf.id;
          pre = fetch(API + '/' + cf.id + '?alt=media&key=' + C.API_KEY + '&_=' + Date.now())
            .then(function (r) { return r.json(); }).then(function (d) { remote = d || {}; }).catch(function () {});
        }
      }
      return pre.then(function () {
        var imgs = items.filter(function (f) { return /^image\//.test(f.mimeType); });
        var dirs = items.filter(function (f) { return f.mimeType === 'application/vnd.google-apps.folder'; });
        if (bird) add(bird, imgs); else imgs.forEach(function (f) { add(fromFile(f.name), [f]); });
        return Promise.all(dirs.map(function (d) { return walk(d.id, fromFolder(d.name)); }));
      });
    });
  }

  // ---------- covers ----------
  function byFileName(b, n) { return b.photos.filter(function (f) { return f.name === n; })[0]; }
  function coverOf(b) {
    var m = local[b.name] && byFileName(b, local[b.name]);
    if (m) return m;
    m = remote[b.name] && byFileName(b, remote[b.name]);
    if (m) return m;
    var map = {};
    Object.keys(C.COVERS || {}).forEach(function (k) { map[k.toLowerCase()] = C.COVERS[k]; });
    var c = map[b.name.toLowerCase()];
    if (typeof c === 'number' && b.photos[c - 1]) return b.photos[c - 1];
    if (typeof c === 'string') {
      m = b.photos.filter(function (f) { return f.name.toLowerCase().indexOf(c.toLowerCase()) > -1; })[0];
      if (m) return m;
    }
    return b.photos.filter(function (f) { return /cover|thumb/i.test(f.name); })[0] || b.photos[0];
  }

  // ---------- toast ----------
  var toastT;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 2400);
  }

  // ---------- owner mode (Google sign-in) ----------
  var gisReady = false, pending = null, tokClient = null, accessToken = null, tokenExp = 0;
  function preloadGIS() {
    if (!C.OAUTH_CLIENT_ID) return;
    var s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = function () {
      tokClient = google.accounts.oauth2.initTokenClient({
        client_id: C.OAUTH_CLIENT_ID, scope: 'https://www.googleapis.com/auth/drive',
        callback: function (r) {
          if (!pending) return;
          if (r.error) return pending.rej(new Error(r.error));
          accessToken = r.access_token; tokenExp = Date.now() + (r.expires_in - 60) * 1000; pending.res(accessToken);
        }
      });
      gisReady = true;
    };
    document.head.appendChild(s);
  }
  function auth() {
    return new Promise(function (res, rej) {
      if (accessToken && Date.now() < tokenExp) return res(accessToken);
      if (!gisReady) return rej(new Error('Google sign-in not ready'));
      pending = { res: res, rej: rej };
      tokClient.requestAccessToken();
    });
  }
  function canEdit(tok) {   // only someone who can edit your folder counts as the owner
    return fetch(API + '/' + C.FOLDER_ID + '?fields=capabilities(canEdit)&supportsAllDrives=true', { headers: { Authorization: 'Bearer ' + tok } })
      .then(function (r) { return r.json(); }).then(function (d) { return !!(d.capabilities && d.capabilities.canEdit); });
  }
  function setOwner(on) {
    owner = on; store.set('birbs_owner', on);
    root.classList.toggle('owner', on);
    $('ownerBtn').textContent = on ? 'Owner mode · sign out' : 'Owner';
  }
  function ownerClick() {
    if (owner) { accessToken = null; setOwner(false); return toast('Signed out'); }
    if (!C.OAUTH_CLIENT_ID) { setOwner(true); return toast('Owner mode on (covers save on this device)'); }
    auth().then(canEdit).then(function (ok) {
      if (ok) { setOwner(true); toast('Owner mode on'); } else { accessToken = null; toast('That account can’t edit this folder'); }
    }).catch(function () { toast('Sign-in didn’t complete'); });
  }
  function saveRemote(tok) {
    var body = JSON.stringify(remote), h = { Authorization: 'Bearer ' + tok };
    if (coversFileId) {
      h['Content-Type'] = 'application/json';
      return fetch('https://www.googleapis.com/upload/drive/v3/files/' + coversFileId + '?uploadType=media', { method: 'PATCH', headers: h, body: body })
        .then(function (r) { if (!r.ok) throw new Error('save ' + r.status); });
    }
    var b = 'birbs' + Date.now();
    h['Content-Type'] = 'multipart/related; boundary=' + b;
    var meta = JSON.stringify({ name: 'covers.json', parents: [C.FOLDER_ID], mimeType: 'application/json' });
    var data = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta +
      '\r\n--' + b + '\r\nContent-Type: application/json\r\n\r\n' + body + '\r\n--' + b + '--';
    return fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: h, body: data })
      .then(function (r) { if (!r.ok) throw new Error('save ' + r.status); return r.json(); })
      .then(function (d) { coversFileId = d.id; });
  }
  function setCover() {
    var f = cur.photos[i], name = cur.name;
    function localSave(msg) { local[name] = f.name; store.set('birbs_covers', local); toast(msg); draw(); }
    if (!C.OAUTH_CLIENT_ID) return localSave('Cover saved on this device');
    auth().then(function (tok) {
      remote[name] = f.name;
      return saveRemote(tok).then(function () { delete local[name]; store.set('birbs_covers', local); toast('Cover saved for everyone'); draw(); });
    }).catch(function (e) { console.error(e); localSave('Couldn’t reach Drive. Saved on this device'); });
  }

  // ---------- hero: count-up numbers + bird of the day ----------
  function countTo(el, n) {
    var from = +el.textContent || 0; if (from === n) return;
    clearInterval(el._c); var t0 = Date.now();
    el._c = setInterval(function () {
      var p = Math.min(1, (Date.now() - t0) / 700);
      el.textContent = Math.round(from + (n - from) * (1 - Math.pow(1 - p, 3)));
      if (p >= 1) clearInterval(el._c);
    }, 30);
  }
  var featName = null;
  function pickFeature() {
    if (!birds.length) return;
    featName = birds[FX.hash(new Date().toDateString()) % birds.length].name;   // same bird all day
    renderFeature();
  }
  function renderFeature() {
    if (!featName) return;
    var b = birds.filter(function (x) { return x.name === featName; })[0]; if (!b) return;
    var f = $('feature'), fi = $('fimg'), src = thumb(coverOf(b), 900);
    f.classList.remove('sk');
    if (fi.getAttribute('data-s') !== src) { fi.setAttribute('data-s', src); fi.src = src; }
    fi.alt = b.name; $('fname').textContent = b.name;
    f.onclick = function () { openViewer(b, b.photos.indexOf(coverOf(b))); };
  }

  // ---------- grid ----------
  function skeletons() {
    var g = $('grid'), h = '';
    for (var k = 0; k < 12; k++) h += '<div class="card sk" aria-hidden="true"><div class="ph"></div><div class="cap"><span class="t"></span></div></div>';
    g.innerHTML = h;
  }
  function draw() {
    var q = $('q').value.trim().toLowerCase(), g = $('grid'), n = 0, fresh = 0;
    birds.forEach(function (b) { n += b.photos.length; });
    countTo($('stBirds'), birds.length); countTo($('stPhotos'), n);
    renderFeature();
    g.innerHTML = '';
    var list = birds.filter(function (b) { return b.name.toLowerCase().indexOf(q) > -1; });
    $('count').textContent = list.length;
    if (sortMode === 'most') list.sort(function (a, b) { return b.photos.length - a.photos.length || a.no - b.no; });
    if (!list.length) {
      g.innerHTML = '<div class="msg"><p>' + THEME.t('none') + '</p>' + (q ? '<button class="cb" id="clr">' + THEME.t('clear') + '</button>' : '') + '</div>';
      if (q) $('clr').onclick = function () { $('q').value = ''; draw(); $('q').focus(); };
      return;
    }
    list.forEach(function (b) {
      var cover = coverOf(b), c = document.createElement('button');
      c.className = 'card';
      if (!seen[b.name]) { seen[b.name] = 1; c.classList.add('rise'); c.style.setProperty('--i', Math.min(fresh++, 14)); }
      c.innerHTML = '<div class="ph"><img decoding="async" alt="" referrerpolicy="no-referrer"><span class="cnt"></span></div>' +
        '<div class="cap"><span class="t"></span><span class="no"></span></div>';
      var im = c.querySelector('img');
      im.onload = im.onerror = function () { im.classList.add('ld'); };
      im.src = thumb(cover, 500); im.alt = b.name;
      if (b.photos.length > 1) c.querySelector('.cnt').textContent = '×' + b.photos.length; else c.querySelector('.cnt').remove();
      c.querySelector('.t').textContent = b.name;
      c.querySelector('.no').textContent = THEME.t('no')(b.no);
      c.onclick = function () { openViewer(b, b.photos.indexOf(cover)); };
      c.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        var r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        c.style.setProperty('--rx', ((x / r.width - 0.5) * 7).toFixed(2) + 'deg');
        c.style.setProperty('--ry', (-(y / r.height - 0.5) * 7).toFixed(2) + 'deg');
        c.style.setProperty('--mx', x + 'px'); c.style.setProperty('--my', y + 'px');
      });
      c.addEventListener('pointerleave', function () { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); });
      g.appendChild(c);
    });
  }

  // ---------- zoom: double-tap / wheel / pinch, drag to pan ----------
  var z = 1, px = 0, py = 0, drag = null, pinch = null, lastTap = 0, ptrs = {}, im = $('im');
  function applyZoom() { im.style.transform = z === 1 ? '' : 'translate(' + px + 'px,' + py + 'px) scale(' + z + ')'; im.style.cursor = z > 1 ? 'grab' : ''; }
  function resetZoom() { z = 1; px = py = 0; drag = pinch = null; ptrs = {}; applyZoom(); }
  function clampPan() {
    var mx = (z - 1) * im.clientWidth / 2, my = (z - 1) * im.clientHeight / 2;
    px = Math.max(-mx, Math.min(mx, px)); py = Math.max(-my, Math.min(my, py));
  }
  function zoomAt(cx, cy, nz) {
    var r = im.getBoundingClientRect(), dx = cx - (r.left + r.width / 2 - px), dy = cy - (r.top + r.height / 2 - py);
    nz = Math.max(1, Math.min(6, nz));
    px = dx - (dx - px) * (nz / z); py = dy - (dy - py) * (nz / z); z = nz;
    if (z === 1) px = py = 0;
    clampPan(); applyZoom();
  }
  var dist = function (a, b) { return Math.hypot(a.x - b.x, a.y - b.y); };
  im.addEventListener('pointerdown', function (e) {
    ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    try { im.setPointerCapture(e.pointerId); } catch (x) {}
    var ids = Object.keys(ptrs);
    if (ids.length === 2) { pinch = { d: dist(ptrs[ids[0]], ptrs[ids[1]]), z: z }; drag = null; }
    else if (ids.length === 1) drag = { x: e.clientX, y: e.clientY, px: px, py: py, moved: false };
  });
  im.addEventListener('pointermove', function (e) {
    if (!ptrs[e.pointerId]) return;
    ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(ptrs);
    if (pinch && ids.length === 2) {
      var a = ptrs[ids[0]], b = ptrs[ids[1]];
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.z * dist(a, b) / pinch.d);
      return;
    }
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
    if (z > 1) { px = drag.px + dx; py = drag.py + dy; clampPan(); applyZoom(); }
  });
  function endPtr(e, tapOk) {
    var had = !!ptrs[e.pointerId]; delete ptrs[e.pointerId];
    if (pinch) { if (Object.keys(ptrs).length < 2) { pinch = null; drag = null; } lastTap = 0; return; }
    if (!drag) return;
    var d = drag; drag = null;
    if (!tapOk || d.moved || !had) return;
    var now = Date.now();
    if (now - lastTap < 320) { zoomAt(e.clientX, e.clientY, z > 1 ? 1 : 2.6); lastTap = 0; } else lastTap = now;
  }
  im.addEventListener('pointerup', function (e) { endPtr(e, true); });
  im.addEventListener('pointercancel', function (e) { endPtr(e, false); });
  im.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(e.clientX, e.clientY, z * (e.deltaY < 0 ? 1.2 : 1 / 1.2)); }, { passive: false });

  // ---------- viewer ----------
  var isOpen = function () { return $('lb').classList.contains('on'); };
  function openViewer(b, start) {
    cur = b; shown = null; i = Math.max(0, start);
    var strip = $('strip'); strip.innerHTML = '';
    b.photos.forEach(function (f, k) {
      var t = document.createElement('img');
      t.src = thumb(f, 160); t.alt = ''; t.referrerPolicy = 'no-referrer';
      t.onclick = function () { i = k; show(); };
      strip.appendChild(t);
    });
    strip.style.display = b.photos.length > 1 ? 'flex' : 'none';
    $('lb').classList.add('on');
    document.body.style.overflow = 'hidden';
    show();
    history.pushState({ birbs: 1 }, ''); pushed = true;     // phone back button closes the viewer
  }
  function show() {
    var f = cur.photos[i], t = ++token, n = cur.photos.length;
    resetZoom();
    if (shown !== cur) {                                    // new bird
      shown = cur;
      FX.type($('nm'), cur.name, 28);
      $('freq').textContent = THEME.t('id')(cur);
      var pct = FX.camo(cur.name), bars = '';
      for (var k = 0; k < 10; k++) bars += '<i' + (k < Math.round(pct / 10) ? ' class="on"' : '') + '></i>';
      $('camoBar').innerHTML = bars; $('camoPct').textContent = THEME.t('gv')(pct);
    }
    im.alt = cur.name;
    im.src = thumb(f, 1200);                                // instant preview
    var ld = $('load'); ld.textContent = THEME.t('acquire'); ld.hidden = false;
    var big = new Image(); big.referrerPolicy = 'no-referrer';
    big.onload = function () { if (t === token) { im.src = big.src; ld.hidden = true; } };
    big.onerror = function () { if (t === token) ld.textContent = THEME.t('lost'); };
    big.src = /heic|heif/.test(f.mimeType) ? thumb(f, 2400) : full(f);   // untouched original
    if (n > 1) new Image().src = thumb(cur.photos[(i + 1) % n], 1200);   // warm up the next one
    $('dots').textContent = (i + 1) + ' / ' + n;
    $('p').style.display = $('nx').style.display = n > 1 ? '' : 'none';
    Array.prototype.forEach.call($('strip').children, function (el, k) {
      el.classList.toggle('cur', k === i);
      if (k === i && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
  }
  function go(d) { i = (i + d + cur.photos.length) % cur.photos.length; show(); }
  function closeViewer(fromPop) {
    token++; shown = null; resetZoom();
    $('lb').classList.remove('on'); document.body.style.overflow = '';
    if (!fromPop && pushed) history.back();
    pushed = false;
  }
  window.addEventListener('popstate', function () { if (isOpen()) closeViewer(true); });

  // ---------- wiring ----------
  function syncSort() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-sort]'), function (b) {
      var on = b.getAttribute('data-sort') === sortMode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-sort]'), function (b) {
    b.onclick = function () { sortMode = b.getAttribute('data-sort'); store.set('birbs_sort', sortMode); syncSort(); draw(); };
  });
  $('modeBtn').onclick = THEME.toggle;
  THEME.onChange = function () { draw(); if (isOpen()) { shown = null; show(); } };
  $('q').oninput = draw;
  $('cover').onclick = setCover;
  $('ownerBtn').onclick = ownerClick;
  $('x').onclick = function () { closeViewer(); };
  $('p').onclick = function () { go(-1); };
  $('nx').onclick = function () { go(1); };
  $('stage').addEventListener('click', function (e) { if (e.target === this) closeViewer(); });
  $('totop').onclick = function () { window.scrollTo({ top: 0, behavior: 'smooth' }); };
  window.addEventListener('scroll', function () { $('totop').hidden = window.scrollY < 700; }, { passive: true });
  document.addEventListener('keydown', function (e) {
    if (isOpen()) {
      if (e.key === 'Escape') closeViewer();
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    } else if (e.key === '/' && document.activeElement !== $('q')) { e.preventDefault(); $('q').focus(); }
  });
  // swipe: left/right = next/prev, down = close (only when not zoomed)
  var tx = 0, ty = 0, multi = false;
  $('lb').addEventListener('touchstart', function (e) {
    if (e.touches.length > 1) multi = true;
    tx = e.touches[0].clientX; ty = e.touches[0].clientY;
  }, { passive: true });
  $('lb').addEventListener('touchend', function (e) {
    if (e.touches.length) return;
    var skip = multi || z > 1 || !cur || (e.target.closest && e.target.closest('.strip'));
    var dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    multi = false;
    if (skip) return;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) && cur.photos.length > 1) go(dx < 0 ? 1 : -1);
    else if (dy > 110 && Math.abs(dx) < 80) closeViewer();
  });

  // ---------- start ----------
  THEME.apply(); syncSort(); setOwner(owner); preloadGIS();
  var g = $('grid');
  if (!C.API_KEY || !C.FOLDER_ID) {
    g.innerHTML = '<div class="msg"><p>ADD YOUR API KEY IN JS/CONFIG.JS</p></div>';
  } else {
    skeletons();
    walk(C.FOLDER_ID, null).then(function () {
      if (!birds.length) g.innerHTML = '<div class="msg"><p>NO PHOTOS FOUND</p></div>'; else pickFeature();
    }).catch(function (e) {
      g.innerHTML = '<div class="msg"><p>COULDN’T LOAD FROM DRIVE (' + e.message + ')</p></div>';
    });
  }
})();
