/* =========================================================
   UNITED AUTO TRANSPORT — HERO ROUTE MAP
   Vanilla JS, no dependencies. Builds the decorative pickup → delivery
   route map into the #heroMap <svg> declared in index.html, in the band
   above the headline (.hero-navy/.hero-map in style.css).
   Kept as its own small file rather than folded into main.min.js so it
   can be reviewed, disabled, or removed independently of the rest of
   the site's tracking/form/nav logic.
   Shipped separately from main.js on purpose — it's the one script on
   the page that's purely decorative, so it's the one safe to drop
   without touching anything that captures a lead.

   Two compositions: a wide band for tablets/desktops and a compact one for
   phones (<= 720px). Little cars shuttle back and forth along both routes —
   pure CSS animation (offset-path), nothing runs per frame in JavaScript, and
   the animation pauses while the band is scrolled out of view.
   ========================================================= */
(function () {
  var svg = document.getElementById('heroMap');
  if (!svg) return;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var phone = window.matchMedia('(max-width: 720px)');
  var NS = 'http://www.w3.org/2000/svg';
  function el(tag) { return document.createElementNS(NS, tag); }

  // Positions are illustrative (relative placement, not surveyed lat/long).
  var BAND = {
    viewBox: '0 0 1000 180', w: 1000, h: 180, dots: 90, carW: 18, carH: 9,
    cities: [
      { n: 'SEATTLE', x: 50, y: 26 }, { n: 'PORTLAND', x: 46, y: 48 }, { n: 'SAN FRANCISCO', x: 30, y: 88 },
      { n: 'LOS ANGELES', x: 86, y: 128 }, { n: 'SAN DIEGO', x: 110, y: 148 }, { n: 'PHOENIX', x: 190, y: 138 },
      { n: 'SALT LAKE CITY', x: 190, y: 76 }, { n: 'DENVER', x: 290, y: 98 }, { n: 'MINNEAPOLIS', x: 430, y: 38 },
      { n: 'KANSAS CITY', x: 430, y: 92 }, { n: 'DALLAS', x: 400, y: 136 }, { n: 'HOUSTON', x: 420, y: 162 },
      { n: 'CHICAGO', x: 520, y: 60 }, { n: 'DETROIT', x: 590, y: 52 }, { n: 'NASHVILLE', x: 540, y: 108 },
      { n: 'ATLANTA', x: 600, y: 132 }, { n: 'WASHINGTON DC', x: 800, y: 92 }, { n: 'NEW YORK', x: 880, y: 66 },
      { n: 'BOSTON', x: 940, y: 46 }, { n: 'MIAMI', x: 700, y: 166 }
    ],
    routes: [
      { a: { n: 'SEATTLE', x: 50, y: 26 }, b: { n: 'MIAMI', x: 700, y: 166, side: 'end' }, d: 'M50,26 Q480,40 700,166' },
      { a: { n: 'LOS ANGELES', x: 86, y: 128 }, b: { n: 'NEW YORK', x: 880, y: 66 }, d: 'M86,128 Q480,0 880,66' }
    ]
  };

  // Phone layout: a compact band so Seattle -> Miami and Los Angeles -> New York both fit a narrow
  // screen. Labels near the right edge flip to the left of their dot ('end').
  var PHONE = {
    viewBox: '0 0 375 150', w: 375, h: 150, dots: 46, carW: 14, carH: 7,
    cities: [
      { n: 'SEATTLE', x: 24, y: 24 }, { n: 'PORTLAND', x: 22, y: 44 }, { n: 'SAN FRANCISCO', x: 14, y: 80 },
      { n: 'LOS ANGELES', x: 36, y: 110 }, { n: 'SAN DIEGO', x: 48, y: 126 }, { n: 'PHOENIX', x: 90, y: 118 },
      { n: 'SALT LAKE CITY', x: 86, y: 66 }, { n: 'DENVER', x: 128, y: 84 }, { n: 'MINNEAPOLIS', x: 176, y: 34 },
      { n: 'KANSAS CITY', x: 172, y: 80 }, { n: 'DALLAS', x: 160, y: 116 }, { n: 'HOUSTON', x: 170, y: 138 },
      { n: 'CHICAGO', x: 212, y: 52 }, { n: 'DETROIT', x: 240, y: 46 }, { n: 'NASHVILLE', x: 214, y: 92 },
      { n: 'ATLANTA', x: 234, y: 112 }, { n: 'WASHINGTON DC', x: 306, y: 78 }, { n: 'NEW YORK', x: 340, y: 58 },
      { n: 'BOSTON', x: 360, y: 40 }, { n: 'MIAMI', x: 290, y: 138 }
    ],
    routes: [
      { a: { n: 'SEATTLE', x: 24, y: 24 }, b: { n: 'MIAMI', x: 290, y: 138, side: 'end' }, d: 'M24,24 Q230,40 290,138' },
      { a: { n: 'LOS ANGELES', x: 36, y: 110 }, b: { n: 'NEW YORK', x: 340, y: 58, side: 'end' }, d: 'M36,110 Q190,10 340,58' }
    ]
  };

  // A little top-down car, nose pointing along +x so CSS motion-path can steer it.
  function car(d, cls, delay, cw, ch) {
    var g = el('g');
    g.setAttribute('class', 'hero-car' + cls);
    var body = el('rect');
    body.setAttribute('x', -cw / 2); body.setAttribute('y', -ch / 2); body.setAttribute('width', cw); body.setAttribute('height', ch); body.setAttribute('rx', ch * 0.38);
    var glass = el('rect');
    glass.setAttribute('x', -cw * 0.11); glass.setAttribute('y', -ch * 0.36); glass.setAttribute('width', cw * 0.33); glass.setAttribute('height', ch * 0.72); glass.setAttribute('rx', ch * 0.18);
    glass.setAttribute('class', 'hero-car-glass');
    g.appendChild(body); g.appendChild(glass);
    g.style.offsetPath = "path('" + d + "')";
    g.style.animationDelay = delay + 's';
    return g;
  }

  function build() {
    var cfg = phone.matches ? PHONE : BAND;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.setAttribute('viewBox', cfg.viewBox);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

    // Deterministic ambient scatter so the map looks identical on every load/SSR.
    var seed = 42;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var i = 0; i < cfg.dots; i++) {
      var dot = el('circle');
      dot.setAttribute('class', 'hero-map-dot');
      dot.setAttribute('cx', (rnd() * cfg.w).toFixed(1));
      dot.setAttribute('cy', (rnd() * cfg.h).toFixed(1));
      dot.setAttribute('r', (0.8 + rnd() * 1.1).toFixed(2));
      svg.appendChild(dot);
    }

    var active = {};
    cfg.routes.forEach(function (r) { active[r.a.n] = true; active[r.b.n] = true; });
    cfg.cities.forEach(function (c) {
      var dot = el('circle');
      dot.setAttribute('class', 'hero-map-city');
      dot.setAttribute('cx', c.x);
      dot.setAttribute('cy', c.y);
      dot.setAttribute('r', active[c.n] ? 0 : 2.6);
      svg.appendChild(dot);
    });

    cfg.routes.forEach(function (r, idx) {
      var glow = el('path'); glow.setAttribute('class', 'hero-route-glow'); glow.setAttribute('d', r.d); svg.appendChild(glow);
      var line = el('path'); line.setAttribute('class', 'hero-route-line'); line.setAttribute('d', r.d); svg.appendChild(line);

      var pick = el('circle');
      pick.setAttribute('class', 'hero-node-pickup'); pick.setAttribute('cx', r.a.x); pick.setAttribute('cy', r.a.y); pick.setAttribute('r', 4.5);
      svg.appendChild(pick);
      var pickPing = el('circle');
      pickPing.setAttribute('class', 'hero-ping'); pickPing.setAttribute('cx', r.a.x); pickPing.setAttribute('cy', r.a.y); pickPing.setAttribute('r', 4.5);
      svg.appendChild(pickPing);

      var drop = el('circle');
      drop.setAttribute('class', 'hero-node-delivery'); drop.setAttribute('cx', r.b.x); drop.setAttribute('cy', r.b.y); drop.setAttribute('r', 5.5);
      svg.appendChild(drop);
      var dropPing = el('circle');
      dropPing.setAttribute('class', 'hero-ping b'); dropPing.setAttribute('cx', r.b.x); dropPing.setAttribute('cy', r.b.y); dropPing.setAttribute('r', 5.5);
      svg.appendChild(dropPing);

      [r.a, r.b].forEach(function (c) {
        var t = el('text');
        t.setAttribute('class', 'hero-city-label');
        var flip = c.side === 'end';
        t.setAttribute('x', flip ? c.x - 9 : c.x + 9);
        t.setAttribute('y', c.y + 3.5);
        if (flip) t.setAttribute('text-anchor', 'end');
        t.textContent = c.n;
        svg.appendChild(t);
      });

      if (!reduced) {
        // Two cars per route, half a trip apart, so one is always heading each way; the second
        // route is offset a little so the four cars never move in lockstep. Negative delays start
        // them mid-route right away.
        var shift = idx * 2.25;
        svg.appendChild(car(r.d, idx === 1 ? ' b' : '', -shift, cfg.carW, cfg.carH));
        svg.appendChild(car(r.d, idx === 1 ? ' b' : '', -shift - 4.5, cfg.carW, cfg.carH));
      }
    });
  }

  build();
  // Rebuild when the screen crosses the phone breakpoint (rotation, resizing a window).
  if (phone.addEventListener) phone.addEventListener('change', build);
  else if (phone.addListener) phone.addListener(build);

  // Don't animate what nobody can see (saves battery and CPU once the visitor scrolls down).
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      svg.classList.toggle('hero-map-paused', !entries[0].isIntersecting);
    }).observe(svg);
  }
})();
