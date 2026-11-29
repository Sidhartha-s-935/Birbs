(function () {
  var C = window.CONFIG, API = 'https://www.googleapis.com/drive/v3/files';
  var $ = function (id) { return document.getElementById(id); };
  var byName = {}, birds = [], seen = {}, cur = null, shown = null, i = 0, token = 0, touchX = null;
  var remote = {}, coversFileId = null, sortMode = 'az', pushed = false;
  var SORTS = [['az', 'SORT: A–Z'], ['most', 'SORT: MOST'], ['new', 'SORT: NEW']];
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var local = store.get('birbs_covers');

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
        '&fields=' + encodeURIComponent('nextPageToken,files(id,name,mimeType,thumbnailLink,createdTime)') +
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
      var ph = byName[n].sort(nat);
      return { name: n, no: k + 1, photos: ph, latest: ph.reduce(function (m, f) { return (f.createdTime || '') > m ? f.createdTime : m; }, '') };
    });
    draw();
    if (location.hash.length > 1 && !isOpen()) openFromHash();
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

  // Google sign-in (only used when OAUTH_CLIENT_ID is set) so SET COVER can save for everyone.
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
  function flash(btn, msg, back) { btn.textContent = msg; setTimeout(function () { btn.textContent = back; }, 1800); }
  function setCover() {
    var f = cur.photos[i], name = cur.name, btn = $('cover');
    function localSave(msg) { local[name] = f.name; store.set('birbs_covers', local); flash(btn, msg, 'SET COVER'); draw(); }
    if (!C.OAUTH_CLIENT_ID) return localSave('SAVED ON THIS DEVICE');
    auth().then(function (tok) {
      remote[name] = f.name;
      return saveRemote(tok).then(function () { delete local[name]; store.set('birbs_covers', local); flash(btn, 'COVER SET', 'SET COVER'); draw(); });
    }).catch(function (e) { console.error(e); localSave('SAVED LOCALLY'); });
  }

  // ---------- grid ----------
  function draw() {
    var q = $('q').value.trim().toLowerCase(), g = $('grid'), n = 0, fresh = 0;
    birds.forEach(function (b) { n += b.photos.length; });
    $('count').textContent = THEME.t('count')(birds.length, n);
    g.innerHTML = '';
    var list = birds.filter(function (b) { return b.name.toLowerCase().indexOf(q) > -1; });
    if (sortMode === 'most') list.sort(function (a, b) { return b.photos.length - a.photos.length || a.no - b.no; });
    if (sortMode === 'new') list.sort(function (a, b) { return a.latest < b.latest ? 1 : a.latest > b.latest ? -1 : 0; });
    if (!list.length) { g.innerHTML = '<div class="msg">' + THEME.t('none') + '</div>'; return; }
    list.forEach(function (b) {
      var cover = coverOf(b), c = document.createElement('button');
      c.className = 'card';
      if (!seen[b.name]) { seen[b.name] = 1; c.classList.add('rise'); c.style.setProperty('--i', Math.min(fresh++, 14)); }
      c.innerHTML = '<div class="ph"><img loading="lazy" decoding="async" alt="" referrerpolicy="no-referrer"></div>' +
        '<div class="cap"><span class="no"></span><span class="t"></span><span class="n"></span></div>';
      var im = c.querySelector('img'); im.src = thumb(cover, 500); im.alt = b.name;
      c.querySelector('.no').textContent = THEME.t('no')(b.no);
      c.querySelector('.t').textContent = b.name;
      c.querySelector('.n').textContent = '×' + b.photos.length;
      c.onclick = function () { openViewer(b, b.photos.indexOf(cover)); };
      g.appendChild(c);
    });
  }

  // ---------- zoom (double-tap / wheel, drag to pan) ----------
  var z = 1, px = 0, py = 0, drag = null, lastTap = 0, im = $('im');
  function applyZoom() { im.style.transform = z === 1 ? '' : 'translate(' + px + 'px,' + py + 'px) scale(' + z + ')'; im.style.cursor = z > 1 ? 'grab' : ''; }
  function resetZoom() { z = 1; px = py = 0; applyZoom(); }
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
  im.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, px: px, py: py, moved: false }; try { im.setPointerCapture(e.pointerId); } catch (x) {} });
  im.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
    if (z > 1) { px = drag.px + dx; py = drag.py + dy; clampPan(); applyZoom(); }
  });
  im.addEventListener('pointerup', function (e) {
    if (!drag) return; var d = drag; drag = null;
    if (d.moved) return;
    var now = Date.now();
    if (now - lastTap < 320) { zoomAt(e.clientX, e.clientY, z > 1 ? 1 : 2.6); lastTap = 0; } else lastTap = now;
  });
  im.addEventListener('pointercancel', function () { drag = null; });
  im.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(e.clientX, e.clientY, z * (e.deltaY < 0 ? 1.2 : 1 / 1.2)); }, { passive: false });

  // ---------- viewer ----------
  var isOpen = function () { return $('lb').classList.contains('on'); };
  function openViewer(b, start, fromHash) {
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
    if (!fromHash) { pushed = true; location.hash = encodeURIComponent(b.name); }
  }
  function show() {
    var f = cur.photos[i], t = ++token, n = cur.photos.length;
    resetZoom();
    if (shown !== cur) {                                    // new bird
      shown = cur;
      FX.type($('nm'), cur.name, 32);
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
    $('orig').href = full(f);
    $('dots').textContent = (i + 1) + ' / ' + n;
    $('p').style.display = $('nx').style.display = n > 1 ? '' : 'none';
    Array.prototype.forEach.call($('strip').children, function (el, k) {
      el.classList.toggle('cur', k === i);
      if (k === i && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
  }
  function go(d) { i = (i + d + cur.photos.length) % cur.photos.length; show(); }
  function closeViewer(fromBack) {
    token++; shown = null; resetZoom();
    $('lb').classList.remove('on'); document.body.style.overflow = '';
    if (fromBack) { pushed = false; return; }
    if (pushed) { pushed = false; history.back(); }
    else if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }
  function openFromHash() {
    var h; try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; }
    if (!h) { if (isOpen()) closeViewer(true); return; }
    var b = birds.filter(function (x) { return x.name === h; })[0];
    if (b && (!isOpen() || cur !== b)) openViewer(b, b.photos.indexOf(coverOf(b)), true);
  }

  // ---------- wiring ----------
  $('cover').onclick = setCover;
  $('link').onclick = function () {
    var url = location.origin + location.pathname + '#' + encodeURIComponent(cur.name), b = this;
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { flash(b, 'COPIED', 'LINK'); }, function () { prompt('Copy this link:', url); });
    else prompt('Copy this link:', url);
  };
  $('q').oninput = draw;
  $('sortBtn').onclick = function () {
    var k = SORTS.findIndex(function (s) { return s[0] === sortMode; });
    sortMode = SORTS[(k + 1) % SORTS.length][0];
    $('sortBtn').textContent = SORTS[(k + 1) % SORTS.length][1]; draw();
  };
  $('themeBtn').onclick = THEME.toggle;
  THEME.onChange = function () { draw(); if (isOpen()) { shown = null; show(); } };
  $('x').onclick = function () { closeViewer(); };
  $('p').onclick = function () { go(-1); };
  $('nx').onclick = function () { go(1); };
  $('stage').addEventListener('click', function (e) { if (e.target === this) closeViewer(); });
  window.addEventListener('hashchange', openFromHash);
  document.addEventListener('keydown', function (e) {
    if (isOpen()) {
      if (e.key === 'Escape') closeViewer();
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    } else if (e.key === '/' && document.activeElement !== $('q')) { e.preventDefault(); $('q').focus(); }
  });
  $('lb').addEventListener('touchstart', function (e) { touchX = e.touches[0].clientX; }, { passive: true });
  $('lb').addEventListener('touchend', function (e) {
    if (touchX === null || !cur || z > 1) { touchX = null; return; }
    var dx = e.changedTouches[0].clientX - touchX; touchX = null;
    if (Math.abs(dx) > 50 && cur.photos.length > 1) go(dx < 0 ? 1 : -1);
  });

  // ---------- start ----------
  THEME.apply();
  $('sortBtn').textContent = SORTS[0][1];
  preloadGIS();
  var g = $('grid');
  if (!C.API_KEY || !C.FOLDER_ID) {
    g.innerHTML = '<div class="msg">ADD YOUR API KEY IN JS/CONFIG.JS</div>';
  } else {
    g.innerHTML = '<div class="msg blink">' + THEME.t('loading') + '</div>';
    walk(C.FOLDER_ID, null).then(function () {
      if (!birds.length) g.innerHTML = '<div class="msg">NO PHOTOS FOUND</div>';
    }).catch(function (e) {
      g.innerHTML = '<div class="msg">COULDN’T LOAD FROM DRIVE (' + e.message + ')</div>';
    });
  }
})();
