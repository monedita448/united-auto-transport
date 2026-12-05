/* =========================================================
   UNITED AUTO TRANSPORT — HERO ROUTE MAP
   Vanilla JS, no dependencies. Draws the animated overlay on top of the real
   US map (assets/images/us-map.svg, set as the background of .hero-map-wrap in
   style.css): city dots, two dotted pickup -> delivery routes, and little cars
   that shuttle back and forth along them.
   Everything lives in the map's own coordinate system (viewBox 0 0 975 610), so
   it lines up with the map picture at any size. Kept as its own small file so it
   can be reviewed, disabled, or removed without touching anything that captures
   a lead. The cars are pure CSS animation (offset-path); nothing runs per frame
   in JavaScript and the animation pauses while the map is scrolled out of view.
   ========================================================= */
(function () {
  var svg = document.getElementById('heroMap');
  if (!svg) return;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var wide = window.matchMedia('(min-width: 1060px)');
  var phone = window.matchMedia('(max-width: 720px)');
  var NS = 'http://www.w3.org/2000/svg';
  var lastWidth = 0;
  function el(tag) { return document.createElementNS(NS, tag); }

  // City positions are projected from real latitude/longitude into the map's 975 x 610 box.
  var CITIES = {
    'SEATTLE': [98, 46], 'PORTLAND': [79, 90], 'SAN FRANCISCO': [35, 262], 'LOS ANGELES': [87, 363], 'SAN DIEGO': [100, 397],
    'PHOENIX': [197, 400], 'SALT LAKE CITY': [229, 235], 'DENVER': [343, 274], 'MINNEAPOLIS': [542, 161], 'KANSAS CITY': [523, 296],
    'DALLAS': [483, 440], 'HOUSTON': [510, 509], 'CHICAGO': [638, 226], 'DETROIT': [713, 207], 'NASHVILLE': [665, 355],
    'ATLANTA': [715, 405], 'WASHINGTON DC': [827, 267], 'NEW YORK': [870, 216], 'BOSTON': [909, 167], 'MIAMI': [823, 573]
  };

  // Two routes, one car each way on each: Seattle <-> Miami and Los Angeles <-> New York.
  var ROUTES = [
    { a: 'SEATTLE', b: 'MIAMI', d: 'M98,46 Q700,70 823,573' },
    { a: 'LOS ANGELES', b: 'NEW YORK', d: 'M87,363 Q470,110 870,216' }
  ];

  // Which cities get a name tag depends on how big the map is on screen; sizes of dots, cars and
  // text are worked out from the map's real on-screen scale in build(), so they stay readable
  // when the whole map shrinks onto a phone.
  var MODES = {
    desktop: { labels: ['SEATTLE', 'LOS ANGELES', 'DENVER', 'DALLAS', 'HOUSTON', 'CHICAGO', 'ATLANTA', 'NEW YORK', 'MIAMI'] },
    band: { labels: ['SEATTLE', 'LOS ANGELES', 'DALLAS', 'CHICAGO', 'NEW YORK', 'MIAMI'] },
    phone: { labels: ['SEATTLE', 'LOS ANGELES', 'NEW YORK', 'MIAMI'] }
  };
  var FLIP = { 'NEW YORK': 1, 'BOSTON': 1, 'WASHINGTON DC': 1 };

  // A little top-down car, nose pointing along +x so CSS motion-path can steer it.
  function car(d, cls, delay, cw) {
    var ch = cw / 2;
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
    var m = phone.matches ? MODES.phone : (wide.matches ? MODES.desktop : MODES.band);
    var box = svg.getBoundingClientRect();
    var scale = Math.min(box.width / 975, box.height / 610) || 0.85;   // screen pixels per map unit
    var k = Math.min(Math.max(0.85 / scale, 1), 3);                      // grows dots as the map shrinks
    var carW = 19 / scale;                                               // cars are ~19px on screen
    lastWidth = box.width;
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    var active = {};
    ROUTES.forEach(function (r) { active[r.a] = true; active[r.b] = true; });
    var labelSet = {};
    m.labels.forEach(function (n) { labelSet[n] = true; });

    Object.keys(CITIES).forEach(function (n) {
      if (active[n]) return;
      var dot = el('circle');
      dot.setAttribute('class', 'hero-map-city');
      dot.setAttribute('cx', CITIES[n][0]);
      dot.setAttribute('cy', CITIES[n][1]);
      dot.setAttribute('r', (2.6 * k).toFixed(1));
      svg.appendChild(dot);
    });

    ROUTES.forEach(function (r, idx) {
      var A = CITIES[r.a], B = CITIES[r.b];
      var glow = el('path'); glow.setAttribute('class', 'hero-route-glow'); glow.setAttribute('d', r.d); svg.appendChild(glow);
      var line = el('path'); line.setAttribute('class', 'hero-route-line'); line.setAttribute('d', r.d); svg.appendChild(line);

      var pick = el('circle');
      pick.setAttribute('class', 'hero-node-pickup'); pick.setAttribute('cx', A[0]); pick.setAttribute('cy', A[1]); pick.setAttribute('r', (4.5 * k).toFixed(1));
      svg.appendChild(pick);
      var pickPing = el('circle');
      pickPing.setAttribute('class', 'hero-ping'); pickPing.setAttribute('cx', A[0]); pickPing.setAttribute('cy', A[1]); pickPing.setAttribute('r', (4.5 * k).toFixed(1));
      svg.appendChild(pickPing);

      var drop = el('circle');
      drop.setAttribute('class', 'hero-node-delivery'); drop.setAttribute('cx', B[0]); drop.setAttribute('cy', B[1]); drop.setAttribute('r', (5.5 * k).toFixed(1));
      svg.appendChild(drop);
      var dropPing = el('circle');
      dropPing.setAttribute('class', 'hero-ping b'); dropPing.setAttribute('cx', B[0]); dropPing.setAttribute('cy', B[1]); dropPing.setAttribute('r', (5.5 * k).toFixed(1));
      svg.appendChild(dropPing);

      if (!reduced) {
        // Two cars per route, half a trip apart, so one is always heading each way; the second
        // route is offset a little so the four cars never move in lockstep. Negative delays start
        // them mid-route right away.
        var shift = idx * 2.25;
        svg.appendChild(car(r.d, idx === 1 ? ' b' : '', -shift, carW));
        svg.appendChild(car(r.d, idx === 1 ? ' b' : '', -shift - 4.5, carW));
      }
    });

    // Name tags last so they sit on top of everything else.
    Object.keys(CITIES).forEach(function (n) {
      if (!labelSet[n]) return;
      var c = CITIES[n];
      var flip = !!FLIP[n];
      var gap = (active[n] ? 9 : 6) * k;
      var t = el('text');
      t.setAttribute('class', 'hero-city-label');
      t.setAttribute('x', flip ? c[0] - gap : c[0] + gap);
      t.setAttribute('y', c[1] + 4 / scale);
      t.style.fontSize = (11 / scale).toFixed(1) + 'px';
      if (flip) t.setAttribute('text-anchor', 'end');
      t.textContent = n;
      svg.appendChild(t);
    });
  }

  build();
  // Rebuild when the screen crosses a size breakpoint (rotation, resizing a window).
  [wide, phone].forEach(function (q) {
    if (q.addEventListener) q.addEventListener('change', build);
    else if (q.addListener) q.addListener(build);
  });

  // Redraw if the map's on-screen width changes a lot (window resize, rotation).
  if ('ResizeObserver' in window) {
    var timer;
    new ResizeObserver(function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var w = svg.getBoundingClientRect().width;
        if (w && lastWidth && Math.abs(w - lastWidth) / lastWidth > 0.08) build();
      }, 200);
    }).observe(svg);
  }

  // Don't animate what nobody can see (saves battery and CPU once the visitor scrolls down).
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      svg.classList.toggle('hero-map-paused', !entries[0].isIntersecting);
    }).observe(svg);
  }
})();
