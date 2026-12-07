/* =========================================================
   UNITED AUTO TRANSPORT — HERO ROUTE MAP
   Vanilla JS, no dependencies. Draws the animated overlay on top of the real
   US map (assets/images/us-map.svg, set as the background of .hero-map-wrap in
   style.css), in the map's own coordinate system (viewBox 0 0 975 610):
     - the pickup and delivery STATE of each popular route, filled in (outlines below),
     - a dashed route line with the dashes flowing from pickup to delivery,
     - map pins at both cities and a little car-hauler truck driving pickup -> delivery,
     - a small card (outside the SVG, so the text stays sharp) naming the route and its approximate road miles.
   One route at a time is "in the spotlight" (brighter states, brighter line, its two city names and the card);
   it changes every few seconds. The other routes keep their quieter look and their own truck.
   Kept as its own small file so it can be reviewed, disabled, or removed without touching anything that
   captures a lead. The trucks and the flowing dashes are pure CSS animation (offset-path / dashoffset); the only
   JavaScript timer just switches which route is in the spotlight, and it stops while the map is scrolled out
   of view or the tab is hidden. With "reduce motion" on, nothing moves: the trucks sit still on their routes and the spotlight only fades.
   ========================================================= */
(function () {
  var svg = document.getElementById('heroMap');
  if (!svg) return;
  var wrap = svg.parentNode;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var phone = window.matchMedia('(max-width: 720px)');
  var NS = 'http://www.w3.org/2000/svg';
  var lastWidth = 0;
  var cur = 0;
  function el(tag) { return document.createElementNS(NS, tag); }
  function put(node, attrs) { for (var k in attrs) node.setAttribute(k, attrs[k]); return node; }

  // City positions are projected from real latitude/longitude into the map's 975 x 610 box.
  var CITIES = {
    'SEATTLE': [98, 46], 'PORTLAND': [79, 90], 'SAN FRANCISCO': [35, 262], 'LOS ANGELES': [87, 363], 'SAN DIEGO': [100, 397],
    'PHOENIX': [197, 400], 'SALT LAKE CITY': [229, 235], 'DENVER': [343, 274], 'MINNEAPOLIS': [542, 161], 'KANSAS CITY': [523, 296],
    'DALLAS': [483, 440], 'HOUSTON': [510, 509], 'CHICAGO': [638, 226], 'DETROIT': [713, 207], 'NASHVILLE': [665, 355],
    'ATLANTA': [715, 405], 'WASHINGTON DC': [827, 267], 'NEW YORK': [870, 216], 'BOSTON': [909, 167], 'MIAMI': [823, 573]
  };

  // Outlines of the states that appear in a route (same map projection and simplification as us-map.svg).
  var STATES = {"CA":"M77,374L77,374L77,374ZM75,384L75,384L75,384ZM65,358L65,358L65,358ZM58,374L58,374L58,374ZM57,355L57,355L57,355ZM50,355L50,355L50,355ZM47,353L47,353L47,353ZM33,160L84,175L100,179L83,246L157,356L160,370L163,374L154,380L152,389L148,392L147,400L150,401L149,407L145,407L99,402L98,398L99,388L97,382L86,370L82,369L82,362L76,362L70,357L65,349L49,344L46,340L50,328L46,325L47,321L42,313L35,296L36,289L40,286L31,274L33,261L38,270L36,257L33,260L29,255L27,243L20,229L24,209L18,197L19,193L27,184L31,173Z","NY":"M899,196L899,196L899,196ZM897,198L897,198L897,198ZM869,217L867,221L869,217ZM816,154L816,154L816,154ZM814,154L814,154L814,154ZM768,200L776,192L780,186L775,176L784,172L796,170L800,172L809,169L819,161L815,150L815,146L820,141L829,128L832,124L858,118L862,134L861,140L864,149L867,150L871,168L871,184L874,201L874,208L891,204L895,200L900,202L886,213L872,219L869,216L870,209L855,204L850,202L847,197L841,192L800,201L769,206Z","WA":"M93,51L93,51L93,51ZM99,25L99,25L99,25ZM99,20L99,20L99,20ZM98,23L98,23L98,23ZM95,31L95,31L95,31ZM96,18L96,18L96,18ZM94,20L94,20L94,20ZM95,13L95,13L95,13ZM91,21L98,22L96,27ZM91,19L91,19L91,19ZM184,36L171,92L171,102L139,95L112,94L103,95L98,91L86,91L79,87L80,80L77,74L71,70L66,69L64,65L66,57L71,54L67,51L68,34L66,23L70,20L77,27L90,33L95,33L97,39L92,52L96,52L98,42L102,38L101,27L102,21L100,14L140,25Z","FL":"M815,594L815,594L815,594ZM813,596L813,596L813,596ZM807,599L807,599L807,599ZM794,604L800,598L805,600ZM790,605L790,605L790,605ZM786,605L786,605L786,605ZM777,558L777,558L777,558ZM770,606L770,606L770,606ZM720,495L720,495L720,495ZM711,469L714,475L766,471L770,476L769,466L780,466L787,486L795,500L806,514L807,522L820,544L823,554L824,575L820,586L807,590L801,578L792,575L785,563L778,557L766,543L771,533L765,530L767,534L765,537L762,533L764,517L759,505L755,505L746,498L740,491L732,487L727,487L714,501L707,500L706,494L696,488L681,486L664,490L666,486L661,474Z","IL":"M576,265L577,259L581,258L584,248L582,241L593,236L596,224L587,215L634,212L634,217L640,230L645,284L643,288L647,298L638,317L639,320L639,327L632,330L632,337L624,334L621,340L614,333L614,326L598,313L601,298L591,297L590,290L578,280L576,273Z","TX":"M372,351L426,354L424,398L429,403L438,404L452,411L454,409L462,413L467,413L476,419L481,414L492,420L499,415L512,413L520,418L526,421L535,423L535,435L535,458L540,463L540,467L545,476L546,484L542,490L543,502L539,507L541,510L535,511L522,517L524,509L518,511L520,519L523,519L510,530L492,539L480,548L480,546L489,541L484,542L477,547L469,564L468,576L471,592L474,595L467,597L464,593L452,592L440,585L434,584L431,574L428,570L428,559L420,552L419,548L412,541L405,522L390,506L378,505L366,505L361,517L357,522L337,511L330,504L328,492L323,480L316,475L306,463L302,460L296,452L295,447L339,451L363,453L367,408L371,351Z","CO":"M277,237L333,244L361,247L395,249L394,272L390,341L372,339L349,338L315,334L265,328L268,299Z","GA":"M689,380L713,377L735,374L732,382L741,385L748,396L762,406L766,412L771,414L774,423L786,435L783,442L781,454L778,460L780,466L769,466L770,476L766,471L714,475L711,469L708,465L709,457L706,450L710,440L702,427Z"};

  // The routes that rotate through the spotlight. "mi" is the approximate driving distance, rounded to 10.
  var ROUTES = [
    { a: 'LOS ANGELES', b: 'NEW YORK', sa: 'CA', sb: 'NY', from: 'Los Angeles, CA', to: 'New York, NY', mi: '2,790', bow: 0.2 },
    { a: 'SEATTLE', b: 'MIAMI', sa: 'WA', sb: 'FL', from: 'Seattle, WA', to: 'Miami, FL', mi: '3,310', bow: 0.17 },
    { a: 'CHICAGO', b: 'HOUSTON', sa: 'IL', sb: 'TX', from: 'Chicago, IL', to: 'Houston, TX', mi: '1,090', bow: 0.16 },
    { a: 'DENVER', b: 'ATLANTA', sa: 'CO', sb: 'GA', from: 'Denver, CO', to: 'Atlanta, GA', mi: '1,400', bow: 0.2 }
  ];

  // A gentle arc from A to B that bows toward the north, like a flight path.
  function curve(A, B, bow) {
    var dx = B[0] - A[0], dy = B[1] - A[1], len = Math.sqrt(dx * dx + dy * dy);
    var px = -dy / len, py = dx / len;
    if (py > 0) { px = -px; py = -py; }
    var cx = (A[0] + B[0]) / 2 + px * len * bow, cy = (A[1] + B[1]) / 2 + py * len * bow;
    return 'M' + A[0] + ',' + A[1] + ' Q' + cx.toFixed(0) + ',' + cy.toFixed(0) + ' ' + B[0] + ',' + B[1];
  }

  // A map pin whose tip sits on the city, h map units tall.
  function pin(x, y, h, cls) {
    var g = el('g');
    g.setAttribute('class', 'hero-pin ' + cls);
    g.setAttribute('transform', 'translate(' + x + ',' + y + ') scale(' + h.toFixed(2) + ')');
    var body = el('path');
    body.setAttribute('d', 'M0,0 C-0.18,-0.34 -0.5,-0.64 -0.5,-0.98 A0.5,0.5 0 1 1 0.5,-0.98 C0.5,-0.64 0.18,-0.34 0,0Z');
    var hole = el('circle');
    put(hole, { cx: 0, cy: -0.98, r: 0.2, 'class': 'hero-pin-hole' });
    g.appendChild(body); g.appendChild(hole);
    return g;
  }

  // A little car-hauler seen from above, nose pointing along +x so CSS motion-path steers it:
  // a cab in front and a trailer carrying three cars.
  function hauler(L) {
    var H = L * 0.36;
    var g = el('g');
    g.setAttribute('class', 'hero-hauler');
    g.appendChild(put(el('circle'), { cx: 0, cy: 0, r: (L * 0.62).toFixed(1), 'class': 'hero-hauler-halo' }));
    function box(x, y, w, h, rx, cls) { return put(el('rect'), { x: x.toFixed(1), y: y.toFixed(1), width: w.toFixed(1), height: h.toFixed(1), rx: rx.toFixed(1), 'class': cls }); }
    g.appendChild(box(-L / 2, -H / 2, L * 0.76, H, H * 0.16, 'hh-bed'));
    g.appendChild(box(L * 0.29, -H * 0.43, L * 0.21, H * 0.86, H * 0.22, 'hh-cab'));
    for (var i = 0; i < 3; i++) g.appendChild(box(-L / 2 + L * 0.035 + i * L * 0.245, -H * 0.34, L * 0.205, H * 0.68, H * 0.14, 'hh-car'));
    return g;
  }

  function card() {
    var c = wrap.querySelector('.hero-route-card');
    if (c) return c;
    c = document.createElement('div');
    c.className = 'hero-route-card';
    c.setAttribute('aria-hidden', 'true');
    c.innerHTML = '<span class="hrc-pill hrc-a"><b class="hrc-full"></b><b class="hrc-short"></b></span>' +
      '<span class="hrc-link"><i></i><em></em><i></i></span>' +
      '<span class="hrc-pill hrc-b"><b class="hrc-full"></b><b class="hrc-short"></b></span>';
    wrap.appendChild(c);
    return c;
  }
  function fill(c, r) {
    var p = c.querySelectorAll('.hrc-pill');
    p[0].querySelector('.hrc-full').textContent = r.from; p[0].querySelector('.hrc-short').textContent = r.sa;
    p[1].querySelector('.hrc-full').textContent = r.to; p[1].querySelector('.hrc-short').textContent = r.sb;
    c.querySelector('em').textContent = '≈ ' + r.mi + ' mi';
  }

  // Put route i in the spotlight.
  function spot(i, animate) {
    cur = i;
    var r = ROUTES[i];
    Array.prototype.forEach.call(svg.querySelectorAll('.hero-state'), function (p) {
      var s = p.getAttribute('data-s');
      p.classList.toggle('on', s === r.sa || s === r.sb);
      p.classList.toggle('to', s === r.sb);
    });
    Array.prototype.forEach.call(svg.querySelectorAll('.hero-route'), function (g) { g.classList.toggle('on', +g.getAttribute('data-i') === i); });
    Array.prototype.forEach.call(svg.querySelectorAll('.hero-city-label'), function (t) {
      var n = t.getAttribute('data-c');
      t.classList.toggle('on', n === r.a || n === r.b);
    });
    var c = card();
    if (!animate) { fill(c, r); return; }
    c.classList.add('swap');
    setTimeout(function () { fill(c, r); c.classList.remove('swap'); }, 260);
  }

  function build() {
    var box = svg.getBoundingClientRect();
    var scale = Math.min(box.width / 975, box.height / 610) || 0.85;   // screen pixels per map unit
    var k = Math.min(Math.max(0.85 / scale, 1), 3);                      // grows dots as the map shrinks
    var truckPx = phone.matches ? 30 : 38;
    lastWidth = box.width;
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    var active = {};
    ROUTES.forEach(function (r) { active[r.a] = true; active[r.b] = true; });

    // 1. highlighted states, under everything else
    ROUTES.forEach(function (r) {
      [r.sa, r.sb].forEach(function (s) {
        if (svg.querySelector('[data-s="' + s + '"]')) return;
        svg.appendChild(put(el('path'), { d: STATES[s], 'class': 'hero-state', 'data-s': s }));
      });
    });

    // 2. quiet dots for the other cities
    Object.keys(CITIES).forEach(function (n) {
      if (active[n]) return;
      svg.appendChild(put(el('circle'), { 'class': 'hero-map-city', cx: CITIES[n][0], cy: CITIES[n][1], r: (2.6 * k).toFixed(1) }));
    });

    // 3. the routes: dashed line (flows pickup -> delivery), pins, rings, and the truck
    ROUTES.forEach(function (r, idx) {
      var A = CITIES[r.a], B = CITIES[r.b];
      var d = curve(A, B, r.bow);
      var g = put(el('g'), { 'class': 'hero-route', 'data-i': idx });
      g.appendChild(put(el('path'), { 'class': 'hero-route-glow', d: d }));
      g.appendChild(put(el('path'), { 'class': 'hero-route-line', d: d }));
      var ringA = put(el('circle'), { 'class': 'hero-ping', cx: A[0], cy: A[1], r: (4.5 * k).toFixed(1) });
      var ringB = put(el('circle'), { 'class': 'hero-ping b', cx: B[0], cy: B[1], r: (5.5 * k).toFixed(1) });
      g.appendChild(ringA); g.appendChild(ringB);
      var h = (phone.matches ? 15 : 19) / scale;
      g.appendChild(pin(A[0], A[1], h * 0.9, 'a'));
      g.appendChild(pin(B[0], B[1], h, 'b'));
      svg.appendChild(g);
      var tr = hauler(truckPx / scale);
      tr.style.offsetPath = "path('" + d + "')";
      if (reduced) {
        // Motion reduced: the truck just sits on its route (no driving), at a different spot on each route.
        tr.style.offsetDistance = (38 + idx * 9) + '%';
        tr.style.opacity = '1';
      } else {
        var len = 0;
        var probe = g.querySelector('.hero-route-line');
        if (probe && probe.getTotalLength) len = probe.getTotalLength();
        var dur = (6 + (len || 700) / 190) * 1.35;                        // longer routes take longer
        tr.style.setProperty('--dur', dur.toFixed(1) + 's');
        tr.style.setProperty('--delay', (-idx * 3.1).toFixed(1) + 's');
      }
      g.appendChild(tr);
    });

    // 4. city names for the route in the spotlight (hidden until selected), on top of everything
    Object.keys(active).forEach(function (n) {
      var c = CITIES[n];
      var t = el('text');
      t.setAttribute('class', 'hero-city-label');
      t.setAttribute('data-c', n);
      t.setAttribute('x', c[0] + 12 * k);
      t.setAttribute('y', c[1] + 4 / scale);
      t.style.fontSize = (11 / scale).toFixed(1) + 'px';
      t.textContent = n;
      svg.appendChild(t);
    });

    spot(cur, false);
  }

  build();
  if (phone.addEventListener) phone.addEventListener('change', build);
  else if (phone.addListener) phone.addListener(build);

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
  var visible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      svg.classList.toggle('hero-map-paused', !visible);
    }).observe(svg);
  }

  // Move the spotlight to the next route every few seconds. With motion reduced this is only a soft fade
  // (highlighted states and the card fade between routes); nothing slides or drives.
  setInterval(function () {
    if (!visible || document.hidden) return;
    spot((cur + 1) % ROUTES.length, true);
  }, reduced ? 8000 : 7000);
})();
