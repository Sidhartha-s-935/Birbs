// Theme text + switching. Dark = Snake Eater, light = Witcher.
// The switch plays a Genshin-style "Time passes…" clock dial.
(function () {
  var pad = function (n) { return String(n).padStart(3, '0'); };
  var $ = function (id) { return document.getElementById(id); };
  var T = {
    mgs: {
      color: '#0a0d07', sub: 'TACTICAL BIRD OBSERVATION',
      search: 'SEARCH FREQUENCY', loading: 'CONNECTING…', none: 'NO SIGNAL', clear: 'CLEAR SEARCH',
      acquire: 'ACQUIRING IMAGE…', lost: 'FULL RES UNAVAILABLE',
      idLabel: 'FREQ', gauge: 'CAMO',
      kicker: 'FIELD GUIDE // CLASSIFIED', heroTitle: 'No bird left unspotted.',
      lede: 'Pick a specimen and go in close. Every photo opens at full resolution.',
      stBirdsL: 'SPECIMENS', stPhotosL: 'PHOTOS', featTag: 'TARGET OF THE DAY', listTitle: 'SPECIMEN INDEX',
      no: function (n) { return 'NO.' + pad(n); },
      id: function (b) { return FX.freq(b.name); },
      gv: function (p) { return p + '%'; }
    },
    witcher: {
      color: '#e9e3d3', sub: 'A WITCHER’S BESTIARY',
      search: 'Search the bestiary…', loading: 'Consulting the bestiary…', none: 'No such beast.', clear: 'Clear search',
      acquire: 'Unfurling the plate…', lost: 'The plate is lost',
      idLabel: 'ENTRY', gauge: 'THREAT',
      kicker: 'THE BESTIARY OF THE CONTINENT', heroTitle: 'Every feathered beast, catalogued.',
      lede: 'Choose an entry to unfurl its plate, each one in full and unblemished detail.',
      stBirdsL: 'Entries', stPhotosL: 'Plates', featTag: 'Beast of the day', listTitle: 'The Bestiary',
      no: function (n) { return 'No. ' + pad(n); },
      id: function (b) { return 'No. ' + pad(b.no); },
      gv: function (p) { return 'LVL ' + Math.ceil(p / 10); }
    }
  };
  var root = document.documentElement;
  var TH = window.THEME = { cur: root.dataset.theme in T ? root.dataset.theme : 'mgs', onChange: null, busy: false };

  // ----- the clock dial (built once) -----
  function buildDial() {
    var nums = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'], t = '', g = '', rays = '', k, a;
    for (k = 0; k < 12; k++) {
      a = k * 30;
      t += '<g transform="rotate(' + a + ')"><text y="-72" transform="rotate(' + (-a) + ' 0 -72)" text-anchor="middle" dominant-baseline="central">' + nums[k] + '</text></g>';
      g += '<g transform="rotate(' + (a + 15) + ')"><path d="M0 -51 L2.8 -47 L0 -43 L-2.8 -47Z"/></g>';
      rays += '<line y1="-12" y2="-17" transform="rotate(' + a + ')"/>';
    }
    var ring = '<svg viewBox="-100 -100 200 200" fill="none" stroke="currentColor">' +
      '<circle r="97" stroke-width="1.6"/><circle r="92" stroke-width=".5"/>' +
      '<circle r="87" stroke-width="6" stroke-dasharray="1 10.39" opacity=".9"/><circle r="81" stroke-width=".5"/>' +
      '<g fill="currentColor" stroke="none" font-family="Grenze Gotisch,EB Garamond,Georgia,serif" font-size="9.5" font-weight="600">' + t + '</g>' +
      '<circle r="62" stroke-width="1"/><circle r="57" stroke-width=".5" stroke-dasharray="2 3"/>' +
      '<g fill="currentColor" stroke="none">' + g + '</g></svg>';
    var hand = '<svg viewBox="-100 -100 200 200" fill="none" stroke="currentColor">' +
      '<line y1="-50" y2="50" stroke-width="1" stroke-dasharray="2 3" opacity=".7"/>' +
      '<g transform="translate(0 -60)" fill="currentColor"><circle r="8.5" stroke="none"/><g stroke-width="2" stroke-linecap="round">' + rays + '</g></g>' +
      '<g transform="translate(0 60)"><path d="M3 -10 A10.5 10.5 0 1 0 3 10 A8.4 8.4 0 1 1 3 -10Z" fill="currentColor" stroke="none"/></g>' +
      '<circle r="5" fill="currentColor" stroke="none"/><circle r="9" stroke-width=".8"/></svg>';
    $('dial').innerHTML = '<div class="ring">' + ring + '</div><div class="hand">' + hand + '</div>';
  }

  TH.t = function (k) { return T[TH.cur][k]; };
  TH.apply = function () {
    root.dataset.theme = TH.cur;
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = TH.t('color');
    Array.prototype.forEach.call(document.querySelectorAll('[data-t]'), function (el) { el.textContent = TH.t(el.getAttribute('data-t')); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-tp]'), function (el) { el.placeholder = TH.t(el.getAttribute('data-tp')); });
    var mb = $('modeBtn'); if (mb) mb.setAttribute('aria-checked', TH.cur === 'witcher');
  };
  TH.set = function (to) {
    if (to === TH.cur || TH.busy) return;
    function swap() {
      TH.cur = to;
      try { localStorage.setItem('birbs_theme', to); } catch (e) {}
      TH.apply(); if (TH.onChange) TH.onChange();
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return swap();
    TH.busy = true;
    var v = $('veil');
    $('vtext').textContent = 'Time passes…';
    v.className = 'veil'; void v.offsetWidth;                 // restart the animation
    v.className = 'veil ' + (to === 'witcher' ? 'day' : 'night');
    setTimeout(swap, 1150);                                   // swap while the screen is covered
    setTimeout(function () { v.className = 'veil'; TH.busy = false; }, 2450);
  };
  TH.toggle = function () { TH.set(TH.cur === 'mgs' ? 'witcher' : 'mgs'); };

  buildDial();
  TH.apply();
  setTimeout(function () { root.removeAttribute('data-enter'); }, 1400);   // first-load screen is CSS-only
})();
