(function () {
  var C = window.CONFIG, API = 'https://www.googleapis.com/drive/v3/files';
  var $ = function (id) { return document.getElementById(id); };
  var byName = {}, birds = [], seen = {}, cur = null, shown = null, i = 0, token = 0, touchX = null;

  // ---------- naming ----------
  var title = function (s) { return s.toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); };
  var TAIL = /(\s+(x?\d+|img|photo|pic|copy|cover|thumb|thumbnail))+$/i;
  // "CommonMyna2.jpg", "common_myna_2.jpg", "Common Myna (2).jpg", "CommonMynaX2.jpg" -> "Common Myna"
  function fromFile(f) {
    var s = f.replace(/\.[^.]+$/, '')
      .replace(/\(\s*\d+\s*\)/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/(?:\s+[xX]?|X)?\d+$/, '')
      .trim().replace(TAIL, '').trim();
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
      var imgs = items.filter(function (f) { return /^image\//.test(f.mimeType); });
      var dirs = items.filter(function (f) { return f.mimeType === 'application/vnd.google-apps.folder'; });
      if (bird) add(bird, imgs); else imgs.forEach(function (f) { add(fromFile(f.name), [f]); });
      return Promise.all(dirs.map(function (d) { return walk(d.id, fromFolder(d.name)); }));
    });
  }

  // ---------- covers ----------
  function coverOf(b) {
    var map = {};
    Object.keys(C.COVERS || {}).forEach(function (k) { map[k.toLowerCase()] = C.COVERS[k]; });
    var c = map[b.name.toLowerCase()];
    if (typeof c === 'number' && b.photos[c - 1]) return b.photos[c - 1];
    if (typeof c === 'string') {
      var m = b.photos.filter(function (f) { return f.name.toLowerCase().indexOf(c.toLowerCase()) > -1; })[0];
      if (m) return m;
    }
    var k = b.photos.filter(function (f) { return /cover|thumb/i.test(f.name); })[0];
    return k || b.photos[0];
  }

  // ---------- grid ----------
  function draw() {
    var q = $('q').value.trim().toLowerCase(), g = $('grid'), n = 0, fresh = 0;
    birds.forEach(function (b) { n += b.photos.length; });
    $('count').textContent = 'SPECIMENS ' + birds.length + ' / PHOTOS ' + n;
    g.innerHTML = '';
    var list = birds.filter(function (b) { return b.name.toLowerCase().indexOf(q) > -1; });
    if (!list.length) { g.innerHTML = '<div class="msg">NO SIGNAL</div>'; return; }
    list.forEach(function (b) {
      var cover = coverOf(b), c = document.createElement('button');
      c.className = 'card';
      if (!seen[b.name]) { seen[b.name] = 1; c.classList.add('rise'); c.style.setProperty('--i', Math.min(fresh++, 14)); }
      c.innerHTML = '<div class="ph"><img loading="lazy" decoding="async" alt="" referrerpolicy="no-referrer"></div>' +
        '<div class="cap"><span class="no"></span><span class="t"></span><span class="n"></span></div>';
      var im = c.querySelector('img'); im.src = thumb(cover, 500); im.alt = b.name;
      c.querySelector('.no').textContent = 'NO.' + String(b.no).padStart(3, '0');
      c.querySelector('.t').textContent = b.name;
      c.querySelector('.n').textContent = '×' + b.photos.length;
      c.onclick = function () { openViewer(b, b.photos.indexOf(cover)); };
      g.appendChild(c);
    });
  }

  // ---------- viewer ----------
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
  }
  function show() {
    var f = cur.photos[i], t = ++token, im = $('im');
    if (shown !== cur) {                                   // new bird: retune the codec
      shown = cur;
      FX.type($('nm'), cur.name, 32);
      $('freq').textContent = FX.freq(cur.name);
      var pct = FX.camo(cur.name), bars = '';
      for (var k = 0; k < 10; k++) bars += '<i' + (k < Math.round(pct / 10) ? ' class="on"' : '') + '></i>';
      $('camoBar').innerHTML = bars; $('camoPct').textContent = pct + '%';
    }
    im.alt = cur.name;
    im.src = thumb(f, 1200);                               // instant preview
    var ld = $('load'); ld.textContent = 'ACQUIRING IMAGE…'; ld.hidden = false;
    var big = new Image(); big.referrerPolicy = 'no-referrer';
    big.onload = function () { if (t === token) { im.src = big.src; ld.hidden = true; } };
    big.onerror = function () { if (t === token) ld.textContent = 'FULL RES UNAVAILABLE'; };
    big.src = /heic|heif/.test(f.mimeType) ? thumb(f, 2400) : full(f);   // untouched original
    $('dots').textContent = (i + 1) + ' / ' + cur.photos.length;
    $('p').style.display = $('nx').style.display = cur.photos.length > 1 ? '' : 'none';
    Array.prototype.forEach.call($('strip').children, function (el, k) {
      el.classList.toggle('cur', k === i);
      if (k === i && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
  }
  function go(d) { i = (i + d + cur.photos.length) % cur.photos.length; show(); }
  function closeViewer() { token++; shown = null; $('lb').classList.remove('on'); document.body.style.overflow = ''; }

  $('cover').onclick = function () {
    var line = "'" + cur.name.replace(/'/g, "\\'") + "': " + (i + 1) + ',', btn = this;
    function flash(t) { btn.textContent = t; setTimeout(function () { btn.textContent = 'SET COVER'; }, 1600); }
    if (navigator.clipboard) navigator.clipboard.writeText(line).then(function () { flash('COPIED'); }, function () { prompt('Copy this line:', line); });
    else prompt('Copy this line:', line);
  };
  $('brand').onclick = function () { FX.intro(true); };
  $('q').oninput = draw;
  $('x').onclick = closeViewer;
  $('p').onclick = function () { go(-1); };
  $('nx').onclick = function () { go(1); };
  $('stage').addEventListener('click', function (e) { if (e.target === this) closeViewer(); });
  document.addEventListener('keydown', function (e) {
    if (!$('lb').classList.contains('on')) return;
    if (e.key === 'Escape') closeViewer();
    if (e.key === 'ArrowLeft') go(-1);
    if (e.key === 'ArrowRight') go(1);
  });
  $('lb').addEventListener('touchstart', function (e) { touchX = e.touches[0].clientX; }, { passive: true });
  $('lb').addEventListener('touchend', function (e) {
    if (touchX === null || !cur) return;
    var dx = e.changedTouches[0].clientX - touchX; touchX = null;
    if (Math.abs(dx) > 50 && cur.photos.length > 1) go(dx < 0 ? 1 : -1);
  });

  // ---------- start ----------
  FX.intro();
  var g = $('grid');
  if (!C.API_KEY || !C.FOLDER_ID) {
    g.innerHTML = '<div class="msg">ADD YOUR API KEY IN JS/CONFIG.JS</div>';
  } else {
    g.innerHTML = '<div class="msg blink">CONNECTING…</div>';
    walk(C.FOLDER_ID, null).then(function () {
      if (!birds.length) g.innerHTML = '<div class="msg">NO PHOTOS FOUND</div>';
    }).catch(function (e) {
      g.innerHTML = '<div class="msg">COULDN’T LOAD FROM DRIVE (' + e.message + ')</div>';
    });
  }
})();
