// Theme text + switching (Snake Eater <-> Witcher). Colours/fonts live in the CSS.
(function () {
  var pad = function (n) { return String(n).padStart(3, '0'); };
  var T = {
    mgs: {
      name: 'SNAKE EATER', color: '#090c06',
      sub: 'TACTICAL BIRD OBSERVATION', sub2: ' // OPERATION BIRB EATER',
      search: 'SEARCH FREQUENCY_', loading: 'CONNECTING…', none: 'NO SIGNAL',
      acquire: 'ACQUIRING IMAGE…', lost: 'FULL RES UNAVAILABLE',
      idLabel: 'FREQ', gauge: 'CAMO', mem: 'MEMORY',
      no: function (n) { return 'NO.' + pad(n); },
      count: function (b, p) { return 'SPECIMENS ' + b + ' / PHOTOS ' + p; },
      id: function (b) { return FX.freq(b.name); },
      gv: function (p) { return p + '%'; }
    },
    witcher: {
      name: 'WITCHER', color: '#100c08',
      sub: 'A WITCHER’S BESTIARY', sub2: ' // OF THE BIRBS',
      search: 'Search the bestiary…', loading: 'Consulting the bestiary…', none: 'No such beast.',
      acquire: 'Unfurling the plate…', lost: 'The plate is lost',
      idLabel: 'ENTRY', gauge: 'THREAT', mem: 'PLATE',
      no: function (n) { return 'No. ' + pad(n); },
      count: function (b, p) { return 'ENTRIES ' + b + ' · PLATES ' + p; },
      id: function (b) { return 'No. ' + pad(b.no); },
      gv: function (p) { return 'LVL ' + Math.ceil(p / 10); }
    }
  };
  var root = document.documentElement, TH = window.THEME = { cur: root.dataset.theme in T ? root.dataset.theme : 'mgs', onChange: null };

  TH.t = function (k) { return T[TH.cur][k]; };
  TH.apply = function () {
    root.dataset.theme = TH.cur;
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = TH.t('color');
    Array.prototype.forEach.call(document.querySelectorAll('[data-t]'), function (el) { el.textContent = TH.t(el.getAttribute('data-t')); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-tp]'), function (el) { el.placeholder = TH.t(el.getAttribute('data-tp')); });
    var other = TH.cur === 'mgs' ? 'witcher' : 'mgs';
    document.getElementById('themeBtn').textContent = 'THEME: ' + T[other].name;
  };
  TH.toggle = function () {
    TH.cur = TH.cur === 'mgs' ? 'witcher' : 'mgs';
    try { localStorage.setItem('birbs_theme', TH.cur); } catch (e) {}
    TH.apply();
    if (TH.onChange) TH.onChange();
  };
})();
