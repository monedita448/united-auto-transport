/* Homepage video: stays still if the visitor asked for less motion, and can be paused. */
(function () {
  var v = document.querySelector('.h2-video');
  var b = document.querySelector('.h2-pause');
  if (!v || !b) return;
  function label() { b.textContent = v.paused ? 'Play video' : 'Pause video'; b.setAttribute('aria-pressed', String(v.paused)); }
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);
  function start() { if (!still) v.play().catch(function () {}); }
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
  v.addEventListener('play', label);
  v.addEventListener('pause', label);
  b.addEventListener('click', function () { if (v.paused) v.play(); else v.pause(); });
  label();
})();

/* Welcome message: plays only when the visitor taps it. */
(function () {
  var a = document.querySelector('.h2-voice');
  var b = document.querySelector('.h2-listen');
  if (!a || !b) return;
  var ico = b.querySelector('.h2-listen-ico');
  var txt = b.querySelector('.h2-listen-txt');
  var idle = txt.textContent;
  function label() {
    var on = !a.paused && !a.ended;
    ico.textContent = on ? '\u275a\u275a' : '\u25b6';
    txt.textContent = on ? 'Pause message' : idle;
    b.setAttribute('aria-pressed', String(on));
  }
  a.addEventListener('play', label);
  a.addEventListener('pause', label);
  a.addEventListener('ended', label);
  b.addEventListener('click', function () { if (a.paused) a.play(); else a.pause(); });
})();
