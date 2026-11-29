// Small helpers: stable per-bird numbers and a typewriter.
(function () {
  var FX = window.FX = {};
  FX.hash = function (s) {
    var h = 2166136261;
    for (var k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  FX.freq = function (name) { return (140 + (FX.hash(name) % 400) / 100).toFixed(2); };   // 140.00 – 143.99
  FX.camo = function (name) { return 18 + (FX.hash(name + 'camo') % 78); };               // 18 – 95
  FX.type = function (el, text, speed) {
    clearInterval(el._t); el.textContent = '';
    var k = 0;
    el._t = setInterval(function () {
      el.textContent = text.slice(0, ++k);
      if (k >= text.length) clearInterval(el._t);
    }, speed || 30);
  };
})();
