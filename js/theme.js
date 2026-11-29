// Theme text + switching (MGS3 night <-> Witcher day), with a short "meditation" transition.
(function () {
  var pad = function (n) { return String(n).padStart(3, '0'); };
  var $ = function (id) { return document.getElementById(id); };
  var T = {
    mgs: {
      color: '#0a0d07', sub: 'TACTICAL BIRD OBSERVATION',
      search: 'SEARCH FREQUENCY', loading: 'CONNECTING…', none: 'NO SIGNAL', clear: 'CLEAR SEARCH',
      acquire: 'ACQUIRING IMAGE…', lost: 'FULL RES UNAVAILABLE',
      idLabel: 'FREQ', gauge: 'CAMO',
      no: function (n) { return 'NO.' + pad(n); },
      count: function (b, p) { return b + ' SPECIMENS · ' + p + ' PHOTOS'; },
      id: function (b) { return FX.freq(b.name); },
      gv: function (p) { return p + '%'; },
      vtext: 'NIGHT OPS…'
    },
    witcher: {
      color: '#e9e3d3', sub: 'A WITCHER’S BESTIARY',
      search: 'Search the bestiary…', loading: 'Consulting the bestiary…', none: 'No such beast.', clear: 'Clear search',
      acquire: 'Unfurling the plate…', lost: 'The plate is lost',
      idLabel: 'ENTRY', gauge: 'THREAT',
      no: function (n) { return 'No. ' + pad(n); },
      count: function (b, p) { return b + ' ENTRIES · ' + p + ' PLATES'; },
      id: function (b) { return 'No. ' + pad(b.no); },
      gv: function (p) { return 'LVL ' + Math.ceil(p / 10); },
      vtext: 'Meditating…'
    }
  };
  var root = document.documentElement;
  var TH = window.THEME = { cur: root.dataset.theme in T ? root.dataset.theme : 'mgs', onChange: null, busy: false };

  TH.t = function (k) { return T[TH.cur][k]; };
  TH.apply = function () {
    root.dataset.theme = TH.cur;
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = TH.t('color');
    Array.prototype.forEach.call(document.querySelectorAll('[data-t]'), function (el) { el.textContent = TH.t(el.getAttribute('data-t')); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-tp]'), function (el) { el.placeholder = TH.t(el.getAttribute('data-tp')); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-set]'), function (b) {
      var on = b.getAttribute('data-set') === TH.cur; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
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
    var v = $('veil'), day = to === 'witcher';
    $('vtext').textContent = T[to].vtext;
    v.className = 'veil'; void v.offsetWidth;            // restart the animation
    v.className = 'veil ' + (day ? 'day' : 'night');
    setTimeout(swap, 880);                                // swap while the screen is covered
    setTimeout(function () { v.className = 'veil'; TH.busy = false; }, 1800);
  };
  TH.apply();
  setTimeout(function () { root.removeAttribute('data-enter'); }, 1300);   // entry screen is CSS-only
})();
