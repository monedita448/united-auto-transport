/* Interactive route map (homepage). No dependencies.
   Distances are approximate driving miles; transit days are the typical ranges published in
   blog/car-shipping-routes-transit-times.html (null = not published, shown as "Ask us").
   No prices are shown: the form asks for one and goes through the normal callback form in main.js. */
(function () {
  var root = document.getElementById('routeMap');
  if (!root) return;
  var svg = root.querySelector('.rm-lines');
  var stage = root.querySelector('.rm-stage');
  var chips = root.parentNode.querySelector('.rm-chips');
  var NS = 'http://www.w3.org/2000/svg';
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // x, y in the 975 x 610 box of assets/images/us-map.svg; last value = side the name sits on
  var HUBS = {
    SEA: ['Seattle', 'WA', 98, 46, 'top'], LAX: ['Los Angeles', 'CA', 87, 363, 'bottom'],
    PHX: ['Phoenix', 'AZ', 197, 400, 'bottom'], DEN: ['Denver', 'CO', 343, 274, 'top'],
    AUS: ['Austin', 'TX', 466, 493, 'bottom'], DAL: ['Dallas', 'TX', 483, 440, 'top'],
    CHI: ['Chicago', 'IL', 638, 226, 'top'], ATL: ['Atlanta', 'GA', 715, 405, 'right'],
    MIA: ['Miami', 'FL', 823, 573, 'left'], NYC: ['New York', 'NY', 870, 216, 'bottom'],
    BOS: ['Boston', 'MA', 909, 167, 'top']
  };
  var ROUTES = [
    ['DAL', 'MIA', '1,310', '3–6', 'texas'], ['LAX', 'NYC', '2,790', '7–10', 'coast'],
    ['NYC', 'MIA', '1,280', '3–5', 'snow'], ['CHI', 'PHX', '1,750', '4–7', 'snow'],
    ['DAL', 'LAX', '1,440', '4–7', 'texas'], ['SEA', 'DAL', '2,100', null, 'texas'],
    ['LAX', 'AUS', '1,380', '4–7', 'texas'], ['DEN', 'ATL', '1,400', null, 'cross'],
    ['LAX', 'MIA', '2,730', '7–10', 'coast'], ['CHI', 'MIA', '1,380', '3–5', 'snow'],
    ['BOS', 'MIA', '1,490', '4–6', 'snow']
  ];
  var COLORS = { texas: '#FBBF24', coast: '#38BDF8', snow: '#34D399', cross: '#C084FC' };

  var current = 0, filter = 'all', transport = 'Open', timer = null, touched = false;
  var lines = [], hubs = {};

  function el(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }
  function arc(a, b) {
    var A = HUBS[a], B = HUBS[b], x1 = A[2], y1 = A[3], x2 = B[2], y2 = B[3];
    var dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy);
    var px = -dy / len, py = dx / len;
    if (py > 0) { px = -px; py = -py; }
    var bow = len * 0.2;
    return 'M' + x1 + ',' + y1 + ' Q' + Math.round((x1 + x2) / 2 + px * bow) + ',' + Math.round((y1 + y2) / 2 + py * bow) + ' ' + x2 + ',' + y2;
  }
  function mover(node, path, seconds) {
    var m = el('animateMotion', { dur: seconds + 's', repeatCount: 'indefinite', path: path });
    node.appendChild(m);
    return node;
  }

  // lines and moving dots
  ROUTES.forEach(function (r, i) {
    var d = arc(r[0], r[1]), color = COLORS[r[4]];
    var g = el('g', { 'class': 'rm-route' });
    g.style.color = color;
    g.appendChild(el('path', { d: d, 'class': 'rm-glow' }));
    g.appendChild(el('path', { d: d, 'class': 'rm-line' }));
    g.appendChild(el('path', { d: d, 'class': 'rm-flow' }));
    if (!still) g.appendChild(mover(el('circle', { r: 4, 'class': 'rm-dot' }), d, 5 + (i % 4)));
    var hit = el('path', { d: d, 'class': 'rm-hit' });
    hit.addEventListener('click', function () { pick(i); });
    g.appendChild(hit);
    svg.appendChild(g);
    lines.push({ g: g, d: d });
  });

  // the truck that drives the selected route
  var truck = el('g', { 'class': 'rm-truck' });
  var body = el('g', { transform: 'translate(-22,-16)' });
  [[0, 4, 28, 3], [3, -3, 11, 6], [16, -3, 11, 6], [30, 0, 13, 12], [0, 11, 30, 3]].forEach(function (b) {
    body.appendChild(el('rect', { x: b[0], y: b[1], width: b[2], height: b[3], rx: 2 }));
  });
  [7, 14, 36].forEach(function (x) { body.appendChild(el('circle', { cx: x, cy: 15, r: 3.4 })); });
  truck.appendChild(body);
  svg.appendChild(truck);

  // city buttons
  Object.keys(HUBS).forEach(function (key) {
    var h = HUBS[key];
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'rm-hub rm-' + h[4];
    b.style.left = (h[2] / 975 * 100) + '%';
    b.style.top = (h[3] / 610 * 100) + '%';
    b.setAttribute('aria-label', 'Show routes for ' + h[0] + ', ' + h[1]);
    b.innerHTML = '<i></i><span>' + h[0] + ', ' + h[1] + '</span>';
    b.addEventListener('click', function () {
      // cycle through this city's routes
      var list = visible().filter(function (i) { return ROUTES[i][0] === key || ROUTES[i][1] === key; });
      if (!list.length) return;
      pick(list[(list.indexOf(current) + 1) % list.length]);
    });
    stage.appendChild(b);
    hubs[key] = b;
  });

  function visible() {
    return ROUTES.map(function (_, i) { return i; }).filter(function (i) { return filter === 'all' || ROUTES[i][4] === filter; });
  }
  function name(key) { return HUBS[key][0] + ', ' + HUBS[key][1]; }
  function set(sel, text) { var n = document.querySelector(sel); if (n) n.textContent = text; }

  function show(i) {
    current = i;
    var r = ROUTES[i], list = visible();
    lines.forEach(function (l, n) {
      l.g.classList.toggle('on', n === i);
      l.g.classList.toggle('off', list.indexOf(n) === -1);
    });
    svg.appendChild(lines[i].g);
    svg.appendChild(truck);
    while (truck.lastChild && truck.lastChild.tagName === 'animateMotion') truck.removeChild(truck.lastChild);
    if (!still) {
      var m = el('animateMotion', { dur: '6s', repeatCount: 'indefinite', path: lines[i].d, begin: 'indefinite' });
      truck.appendChild(m);
      if (m.beginElement) m.beginElement();
    } else {
      var p = lines[i].g.querySelector('.rm-line'), at = p.getPointAtLength(p.getTotalLength() / 2);
      truck.setAttribute('transform', 'translate(' + at.x + ',' + at.y + ')');
    }
    truck.style.color = COLORS[r[4]];
    Object.keys(hubs).forEach(function (k) { hubs[k].classList.toggle('on', k === r[0] || k === r[1]); });
    set('[data-rm-title]', name(r[0]) + ' → ' + name(r[1]));
    set('[data-rm-miles]', 'About ' + r[2] + ' miles');
    set('[data-rm-days]', r[3] ? r[3] + ' days' : 'Ask us');
    Array.prototype.forEach.call(chips.children, function (c) {
      c.setAttribute('aria-pressed', String(+c.dataset.i === i));
    });
  }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  function play() {
    if (still || touched || timer) return;
    timer = setInterval(function () {
      var list = visible();
      show(list[(list.indexOf(current) + 1) % list.length]);
    }, 4500);
  }
  function halt() { touched = true; stop(); }
  function pick(i) { halt(); show(i); }

  function drawChips() {
    chips.innerHTML = '';
    visible().forEach(function (i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.dataset.i = i;
      b.style.setProperty('--c', COLORS[ROUTES[i][4]]);
      b.textContent = HUBS[ROUTES[i][0]][0] + ' ⇄ ' + HUBS[ROUTES[i][1]][0];
      b.addEventListener('click', function () { pick(i); });
      chips.appendChild(b);
    });
  }

  var section = root.closest('section');
  section.querySelectorAll('[data-rm-filter]').forEach(function (b) {
    b.addEventListener('click', function () {
      filter = b.dataset.rmFilter;
      section.querySelectorAll('[data-rm-filter]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      drawChips();
      show(visible()[0]);
    });
  });
  section.querySelectorAll('[data-rm-transport]').forEach(function (b) {
    b.addEventListener('click', function () {
      halt();
      transport = b.dataset.rmTransport;
      section.querySelectorAll('[data-rm-transport]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
    });
  });
  var tilt = section.querySelector('[data-rm-tilt]');
  if (tilt) tilt.addEventListener('click', function () {
    var flat = root.classList.toggle('flat');
    tilt.setAttribute('aria-pressed', String(!flat));
  });

  // Put the chosen route in front of the name, so it reaches the team with the callback request.
  // Capture phase: runs before the form handler in main.js reads the fields.
  var panel = section.querySelector('.rm-panel');
  panel.addEventListener('focusin', halt);
  panel.addEventListener('submit', function (e) {
    var form = e.target, r = ROUTES[current];
    var hidden = form.querySelector('input[name="callback_name"]');
    var who = (form.querySelector('input[name="visitor_name"]') || {}).value || '';
    if (hidden) hidden.value = (who.trim() || 'No name') + ' | Route price request: ' + name(r[0]) + ' to ' + name(r[1]) + ', ' + transport + ' carrier';
  }, true);

  drawChips();
  show(0);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      var seen = entries[0].isIntersecting;
      if (seen) { play(); if (svg.unpauseAnimations) svg.unpauseAnimations(); }
      else { stop(); if (svg.pauseAnimations) svg.pauseAnimations(); }
    }).observe(root);
  } else play();
})();
