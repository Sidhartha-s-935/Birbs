// Codec effects: intro call, static, typewriter, and stable per-bird "numbers".
(function () {
  var FX = window.FX = {};

  FX.hash = function (s) {
    var h = 2166136261;
    for (var k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  FX.freq = function (name) { return (140 + (FX.hash(name) % 400) / 100).toFixed(2); };   // 140.00 – 143.99
  FX.camo = function (name) { return 18 + (FX.hash(name + 'camo') % 78); };               // 18 – 95 %

  FX.type = function (el, text, speed) {
    clearInterval(el._t); el.textContent = '';
    var k = 0;
    el._t = setInterval(function () {
      el.textContent = text.slice(0, ++k);
      if (k >= text.length) clearInterval(el._t);
    }, speed || 30);
  };

  function noise(c) {
    var x = c.getContext('2d'), d = x.createImageData(c.width, c.height), p, v;
    for (p = 0; p < d.data.length; p += 4) {
      v = Math.random() * 255 | 0;
      d.data[p] = v * 0.25; d.data[p + 1] = v; d.data[p + 2] = v * 0.3; d.data[p + 3] = 255;
    }
    x.putImageData(d, 0, 0);
  }

  FX.intro = function (force) {
    var root = document.documentElement, el = document.getElementById('intro');
    if (!el) return;
    if (!force && !root.classList.contains('intro-on')) return;
    try { sessionStorage.setItem('birbs_intro', '1'); } catch (e) {}
    root.classList.add('intro-on'); el.classList.remove('out');

    var freq = document.getElementById('cfreq'), text = document.getElementById('ctext'), timers = [], done = false;
    var canvases = el.querySelectorAll('canvas');
    var tv = setInterval(function () { Array.prototype.forEach.call(canvases, noise); }, 70);
    freq.textContent = 'CALLING'; freq.classList.add('calling'); text.textContent = '';

    function finish() {
      if (done) return; done = true;
      timers.forEach(clearTimeout); clearInterval(tv); clearInterval(text._t);
      el.removeEventListener('click', finish); document.removeEventListener('keydown', finish);
      el.classList.add('out');
      setTimeout(function () { root.classList.remove('intro-on'); }, 500);
    }
    el.addEventListener('click', finish); document.addEventListener('keydown', finish);

    var msg = 'BIRB CONTROL TO FIELD UNIT.\nSPECIMENS SPOTTED. SELECT A TARGET.';
    timers.push(setTimeout(function () {
      freq.classList.remove('calling'); freq.textContent = '140.85';
      FX.type(text, msg, 30);
    }, 1000));
    timers.push(setTimeout(finish, 1000 + msg.length * 30 + 1400));
  };
})();
