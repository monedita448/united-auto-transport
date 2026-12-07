/* =========================================================
   UNITED AUTO TRANSPORT — WEBSITE CHAT ASSISTANT (front end)
   Loaded only when a visitor clicks the "Chat" button (see main.js), so it adds
   nothing to the page's first load. Talks to the chat Apps Script web app
   (UAT_CONFIG.chatUrl); the AI key never touches the website.
   Vanilla JS, no dependencies. Everything the assistant writes is inserted as
   text (never as HTML).
   ========================================================= */
(function () {
  'use strict';
  if (window.UATChat) return;

  var CFG = window.UAT_CONFIG || {};
  var STORE_KEY = 'uat_chat_v1';
  var MAX_LEN = 600;
  var MAX_HISTORY = 24;
  var REQUEST_TIMEOUT_MS = 45000;
  var ALLOWED_HOSTS = { 'www.united-autotransport.com': 1, 'united-autotransport.com': 1 };

  var PHONE_DISPLAY = CFG.phoneDisplay || '(972) 833-2614';
  var PHONE_TEL = CFG.phoneTel || '+19728332614';

  var GREETING = "Hi! I'm United Auto Transport's AI assistant. I can answer questions about shipping your vehicle and take your details so a specialist can reach you. What can I help with?";
  var CHIPS = ['Get a quote', 'How does shipping work?', 'Open vs. enclosed', "Ship a car that doesn't run"];

  var state = { sid: '', messages: [], busy: false, leadTracked: false, returnFocus: null };
  var el = {};
  var built = false;

  /* ---------- tiny helpers ---------- */
  function track(name, detail) {
    try { if (window.UAT_track) window.UAT_track(name, detail || {}); } catch (e) {}
  }

  function newSid() {
    var chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    var out = '';
    try {
      var buf = new Uint8Array(20);
      window.crypto.getRandomValues(buf);
      for (var i = 0; i < buf.length; i++) out += chars.charAt(buf[i] % chars.length);
    } catch (e) {
      for (var j = 0; j < 20; j++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  }

  function loadStore() {
    try {
      var raw = window.sessionStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (data && typeof data.sid === 'string' && Array.isArray(data.messages)) return data;
    } catch (e) {}
    return null;
  }

  function saveStore() {
    try {
      var keep = state.messages.filter(function (m) { return !m.err; }).slice(-MAX_HISTORY);
      window.sessionStorage.setItem(STORE_KEY, JSON.stringify({ sid: state.sid, messages: keep, lead: state.leadTracked }));
    } catch (e) {}
  }

  function clearStore() {
    try { window.sessionStorage.removeItem(STORE_KEY); } catch (e) {}
  }

  function officeIsOpen() {
    try {
      var tz = CFG.officeTimeZone || 'America/Chicago';
      var parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', hour12: false }).formatToParts(new Date());
      var wd = '', hr = 0;
      parts.forEach(function (p) { if (p.type === 'weekday') wd = p.value; if (p.type === 'hour') hr = parseInt(p.value, 10) % 24; });
      var map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      var days = CFG.daysOpen || [1, 2, 3, 4, 5, 6];
      var start = typeof CFG.hoursStart === 'number' ? CFG.hoursStart : 7;
      var end = typeof CFG.hoursEnd === 'number' ? CFG.hoursEnd : 20;
      return days.indexOf(map[wd]) !== -1 && hr >= start && hr < end;
    } catch (e) { return true; }
  }

  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  /* ---------- message text -> safe DOM (links for phone, email and our own pages only) ---------- */
  var TOKEN = /(https?:\/\/[^\s<>"')]+|\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;

  function linkify(parent, text) {
    var last = 0, m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(text)) !== null) {
      var tok = m[0], trail = '';
      if (/^https?:/.test(tok)) {
        var cut = tok.match(/[.,;:!?]+$/);
        if (cut) { trail = cut[0]; tok = tok.slice(0, tok.length - trail.length); }
      }
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      var a = null;
      if (/^https?:/.test(tok)) {
        try {
          var u = new URL(tok);
          if (ALLOWED_HOSTS[u.hostname]) { a = h('a', '', tok.replace(/^https?:\/\/(www\.)?/, '')); a.href = u.href; }
        } catch (e) {}
      } else if (tok.indexOf('@') !== -1) {
        a = h('a', '', tok); a.href = 'mailto:' + tok;
      } else {
        a = h('a', '', tok); a.href = 'tel:+1' + tok.replace(/\D/g, '').slice(-10);
      }
      if (a) parent.appendChild(a); else parent.appendChild(document.createTextNode(m[0].slice(0, m[0].length - trail.length)));
      if (trail) parent.appendChild(document.createTextNode(trail));
      last = m.index + m[0].length;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  function renderInto(bubble, text) {
    var lines = String(text).replace(/\r/g, '').split('\n');
    var list = null;
    lines.forEach(function (line) {
      var t = line.trim();
      if (!t) { list = null; return; }
      var bullet = t.match(/^[-*•]\s+(.*)$/);
      if (bullet) {
        if (!list) { list = h('ul', 'uat-list'); bubble.appendChild(list); }
        var li = h('li'); linkify(li, bullet[1]); list.appendChild(li);
      } else {
        list = null;
        var p = h('p'); linkify(p, t.replace(/\*\*(.+?)\*\*/g, '$1')); bubble.appendChild(p);
      }
    });
  }

  /* ---------- building the window ---------- */
  function build() {
    if (built) return;
    built = true;

    var root = h('section', 'uat-chat');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'false');
    root.setAttribute('aria-label', 'Chat with the United Auto Transport AI assistant');
    root.hidden = true;

    var head = h('header', 'uat-chat-head');
    var title = h('div', 'uat-chat-title');
    title.appendChild(h('strong', '', 'United Auto Transport'));
    title.appendChild(h('span', 'uat-chat-badge', 'AI assistant'));
    var tools = h('div', 'uat-chat-tools');
    var fresh = h('button', 'uat-chat-link', 'New chat');
    fresh.type = 'button';
    var close = h('button', 'uat-chat-close');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close chat');
    close.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';
    tools.appendChild(fresh); tools.appendChild(close);
    head.appendChild(title); head.appendChild(tools);

    var status = h('p', 'uat-chat-status');
    var log = h('div', 'uat-chat-log');
    log.setAttribute('role', 'log');
    log.setAttribute('aria-live', 'polite');
    log.setAttribute('aria-relevant', 'additions');
    var chips = h('div', 'uat-chat-chips');

    var form = h('form', 'uat-chat-form');
    form.setAttribute('autocomplete', 'off');
    var label = h('label', 'sr-only', 'Your message');
    label.setAttribute('for', 'uat-chat-input');
    var input = h('textarea', 'uat-chat-input');
    input.id = 'uat-chat-input';
    input.rows = 1;
    input.maxLength = MAX_LEN;
    input.placeholder = 'Type your question…';
    var send = h('button', 'uat-chat-send');
    send.type = 'submit';
    send.setAttribute('aria-label', 'Send message');
    send.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>';
    form.appendChild(label); form.appendChild(input); form.appendChild(send);

    var foot = h('p', 'uat-chat-foot');
    foot.appendChild(document.createTextNode('AI assistant — it can make mistakes. Please don’t share card or bank details. By chatting you agree to our '));
    var t1 = h('a', '', 'Terms'); t1.href = '/legal/terms.html'; t1.target = '_blank'; t1.rel = 'noopener';
    var p1 = h('a', '', 'Privacy Policy'); p1.href = '/legal/privacy.html'; p1.target = '_blank'; p1.rel = 'noopener';
    foot.appendChild(t1); foot.appendChild(document.createTextNode(' and '));
    foot.appendChild(p1);
    foot.appendChild(document.createTextNode('. Messages are processed by Anthropic, our AI provider.'));

    root.appendChild(head); root.appendChild(status); root.appendChild(log); root.appendChild(chips);
    root.appendChild(form); root.appendChild(foot);
    document.body.appendChild(root);

    el = { root: root, log: log, chips: chips, input: input, send: send, status: status, close: close, fresh: fresh, form: form };

    close.addEventListener('click', closeChat);
    fresh.addEventListener('click', startOver);
    form.addEventListener('submit', function (e) { e.preventDefault(); submit(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(input.value); }
    });
    input.addEventListener('input', autoGrow);
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeChat(); });

    // restore this tab's conversation
    var saved = loadStore();
    if (saved) { state.sid = saved.sid; state.messages = saved.messages; state.leadTracked = !!saved.lead; }
    else { state.sid = newSid(); state.messages = []; }
    renderAll();
  }

  function autoGrow() {
    el.input.style.height = 'auto';
    el.input.style.height = Math.min(el.input.scrollHeight, 110) + 'px';
  }

  function renderStatus() {
    el.status.textContent = officeIsOpen()
      ? 'This chat is open 24/7. Specialists are available now (Mon–Sat, 7 AM–8 PM Central).'
      : 'Our team is offline right now. I can take your details, and a specialist will get back to you as soon as possible — within our next business hours.';
  }

  function addBubble(role, text, extraClass) {
    var wrap = h('div', 'uat-msg ' + role + (extraClass ? ' ' + extraClass : ''));
    renderInto(wrap, text);
    el.log.appendChild(wrap);
    scrollDown();
    return wrap;
  }

  function scrollDown() { el.log.scrollTop = el.log.scrollHeight; }

  function renderChips() {
    el.chips.textContent = '';
    var anyUser = state.messages.length > 0;
    el.chips.hidden = anyUser;
    if (anyUser) return;
    CHIPS.forEach(function (c) {
      var b = h('button', 'uat-chip', c);
      b.type = 'button';
      b.addEventListener('click', function () { if (c === 'Get a quote') showFormNow('quote'); else submit(c); });
      el.chips.appendChild(b);
    });
  }

  function renderAll() {
    el.log.textContent = '';
    renderStatus();
    addBubble('assistant', GREETING);
    state.messages.forEach(function (m) {
      if (m.kind === 'form') { if (m.done) addBubble('assistant', m.summary || 'Form sent.', 'uat-sent'); else addFormCard(m); }
      else addBubble(m.role, m.content);
    });
    renderChips();
  }


  /* ---------- the quote / callback form inside a chat message ---------- */
  var VEHICLES = null, vehiclesPromise = null, formSeq = 0;

  function loadVehicles() {
    if (!vehiclesPromise) {
      vehiclesPromise = fetch('/assets/data/vehicles.json')
        .then(function (r) { if (!r.ok) throw new Error('vehicles'); return r.json(); })
        .then(function (d) { VEHICLES = d; return d; })
        .catch(function () { VEHICLES = { makes: [], models: {} }; return VEHICLES; });
    }
    return vehiclesPromise;
  }

  function hasOpenForm() {
    return state.messages.some(function (m) { return m.kind === 'form' && !m.done; });
  }

  function showFormNow(variant) {
    if (state.busy || hasOpenForm()) return;
    var intro = variant === 'callback'
      ? 'Happy to help. Fill in this short form and a specialist will call you back.'
      : 'Happy to help! Fill in this short form and a specialist will get back to you with your real price.';
    state.messages.push({ role: 'assistant', content: intro });
    addBubble('assistant', intro);
    var fm = { role: 'assistant', kind: 'form', variant: variant, content: '', done: false };
    state.messages.push(fm);
    renderChips();
    addFormCard(fm);
    saveStore();
    track('chat_form_shown', { variant: variant });
  }

  function fld(id, label, attrs, extraCls) {
    var wrap = h('div', 'uat-qf-field' + (extraCls ? ' ' + extraCls : ''));
    var lab = h('label', '', label);
    lab.setAttribute('for', id);
    var inp = h('input');
    inp.id = id;
    Object.keys(attrs || {}).forEach(function (k) { inp.setAttribute(k, attrs[k]); });
    wrap.appendChild(lab); wrap.appendChild(inp);
    return { wrap: wrap, input: inp };
  }

  function seg(name, legend, options, def) {
    var box = h('fieldset', 'uat-qf-seg');
    box.appendChild(h('legend', '', legend));
    var row = h('div', 'uat-seg');
    options.forEach(function (o, i) {
      var id = name + '-' + o[0];
      var r = h('input'); r.type = 'radio'; r.name = name; r.id = id; r.value = o[0];
      if (o[0] === def) r.checked = true;
      var l = h('label', '', o[1]); l.setAttribute('for', id);
      row.appendChild(r); row.appendChild(l);
    });
    box.appendChild(row);
    return box;
  }

  function radioVal(form, name) {
    var c = form.querySelector('input[name="' + name + '"]:checked');
    return c ? c.value : '';
  }

  function findMake(v) {
    v = String(v || '').trim().toLowerCase();
    if (!v || !VEHICLES) return null;
    for (var i = 0; i < VEHICLES.makes.length; i++) if (VEHICLES.makes[i].toLowerCase() === v) return VEHICLES.makes[i];
    return null;
  }

  function addFormCard(fm) {
    var n = ++formSeq;
    var quote = fm.variant !== 'callback';
    var wrap = h('div', 'uat-msg assistant uat-card');
    var f = h('form', 'uat-qf');
    f.noValidate = true;
    f.setAttribute('autocomplete', 'off');
    f.setAttribute('aria-label', quote ? 'Quote request form' : 'Callback request form');
    f.appendChild(h('p', 'uat-qf-title', quote ? 'Get your quote' : 'Request a callback'));

    var refs = {};
    if (quote) {
      var rowZip = h('div', 'uat-qf-row');
      refs.o = fld('uqf-o-' + n, 'Pickup ZIP', { type: 'text', inputmode: 'numeric', maxlength: '5', placeholder: '07621', autocomplete: 'off' });
      refs.d = fld('uqf-d-' + n, 'Delivery ZIP', { type: 'text', inputmode: 'numeric', maxlength: '5', placeholder: '33416', autocomplete: 'off' });
      rowZip.appendChild(refs.o.wrap); rowZip.appendChild(refs.d.wrap);
      f.appendChild(rowZip);

      var rowVeh = h('div', 'uat-qf-row');
      refs.y = fld('uqf-y-' + n, 'Year', { type: 'text', inputmode: 'numeric', maxlength: '4', placeholder: '2021', autocomplete: 'off' });
      refs.m = fld('uqf-m-' + n, 'Make', { type: 'text', placeholder: 'Toyota', autocomplete: 'off', list: 'uqf-dlm-' + n });
      rowVeh.appendChild(refs.y.wrap); rowVeh.appendChild(refs.m.wrap);
      f.appendChild(rowVeh);
      refs.mo = fld('uqf-mo-' + n, 'Model', { type: 'text', placeholder: 'Tundra', autocomplete: 'off', list: 'uqf-dlo-' + n });
      f.appendChild(refs.mo.wrap);
      var dlm = h('datalist'); dlm.id = 'uqf-dlm-' + n;
      var dlo = h('datalist'); dlo.id = 'uqf-dlo-' + n;
      f.appendChild(dlm); f.appendChild(dlo);
      loadVehicles().then(function (d) {
        d.makes.forEach(function (mk) { var o = h('option'); o.value = mk; dlm.appendChild(o); });
      });
      var fillModels = function () {
        dlo.textContent = '';
        var mk = findMake(refs.m.input.value);
        if (mk && VEHICLES.models[mk]) VEHICLES.models[mk].forEach(function (md) { var o = h('option'); o.value = md; dlo.appendChild(o); });
      };
      refs.m.input.addEventListener('input', fillModels);
      refs.m.input.addEventListener('change', fillModels);
      refs.m.input.addEventListener('focus', function () { loadVehicles().then(fillModels); });
      refs.mo.input.addEventListener('focus', function () { loadVehicles().then(fillModels); });

      f.appendChild(seg('run' + n, 'Does it run?', [['yes', 'Yes, it runs'], ['no', 'No, it does not run']], 'yes'));
      f.appendChild(seg('tr' + n, 'Transport', [['open', 'Open'], ['enclosed', 'Enclosed'], ['not_sure', 'Not sure']], 'not_sure'));
      refs.dt = fld('uqf-dt-' + n, 'Preferred pickup date (optional)', { type: 'date' });
      f.appendChild(refs.dt.wrap);
    }

    var rowC = h('div', 'uat-qf-row');
    refs.n = fld('uqf-n-' + n, 'Your name', { type: 'text', placeholder: 'Jane Doe', autocomplete: 'name' });
    refs.p = fld('uqf-p-' + n, 'Phone', { type: 'tel', inputmode: 'tel', placeholder: '(972) 555-0100', autocomplete: 'tel' });
    rowC.appendChild(refs.n.wrap); rowC.appendChild(refs.p.wrap);
    f.appendChild(rowC);
    refs.e = fld('uqf-e-' + n, 'Email (optional)', { type: 'email', placeholder: 'jane@email.com', autocomplete: 'email' });
    f.appendChild(refs.e.wrap);

    var trap = fld('uqf-t-' + n, 'Leave this field empty', { type: 'text', tabindex: '-1', autocomplete: 'off', name: 'uat_trap_field' }, 'uat-qf-trap');
    trap.wrap.setAttribute('aria-hidden', 'true');
    f.appendChild(trap.wrap);

    var consent = h('label', 'uat-qf-consent');
    var cb = h('input'); cb.type = 'checkbox'; cb.id = 'uqf-c-' + n;
    var ct = h('span');
    ct.appendChild(document.createTextNode('I agree that United Auto Transport may call or text me at this number about my shipping request. Message and data rates may apply. Reply STOP to opt out. See our '));
    var t1 = h('a', '', 'Terms'); t1.href = '/legal/terms.html'; t1.target = '_blank'; t1.rel = 'noopener';
    var p1 = h('a', '', 'Privacy Policy'); p1.href = '/legal/privacy.html'; p1.target = '_blank'; p1.rel = 'noopener';
    ct.appendChild(t1); ct.appendChild(document.createTextNode(' and ')); ct.appendChild(p1); ct.appendChild(document.createTextNode('.'));
    consent.appendChild(cb); consent.appendChild(ct);
    f.appendChild(consent);

    var err = h('p', 'uat-qf-err');
    err.setAttribute('aria-live', 'polite');
    f.appendChild(err);
    var btn = h('button', 'uat-qf-submit', quote ? 'Send to a specialist' : 'Request my callback');
    btn.type = 'submit';
    f.appendChild(btn);
    wrap.appendChild(f);
    el.log.appendChild(wrap);
    el.log.scrollTop = Math.max(0, wrap.offsetTop - 10);

    function mark(ref, on) { var w = ref && ref.wrap; if (w) w.classList.toggle('has-error', !!on); }
    function fail(ref, msg) {
      Object.keys(refs).forEach(function (k) { mark(refs[k], false); });
      if (ref) { mark(ref, true); ref.input.focus(); }
      err.textContent = msg;
    }

    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (state.busy || btn.disabled) return;
      err.textContent = '';
      var year = quote ? refs.y.input.value.trim() : '';
      var phoneDigits = refs.p.input.value.replace(/\D/g, '');
      if (phoneDigits.length === 11 && phoneDigits.charAt(0) === '1') phoneDigits = phoneDigits.slice(1);
      if (quote) {
        if (!/^\d{5}$/.test(refs.o.input.value.trim())) return fail(refs.o, 'Please enter the 5-digit pickup ZIP code.');
        if (!/^\d{5}$/.test(refs.d.input.value.trim())) return fail(refs.d, 'Please enter the 5-digit delivery ZIP code.');
        var yn = parseInt(year, 10);
        if (!/^\d{4}$/.test(year) || yn < 1900 || yn > new Date().getFullYear() + 1) return fail(refs.y, 'Please enter the vehicle year, like 2021.');
        if (!refs.m.input.value.trim()) return fail(refs.m, 'Please enter the vehicle make.');
        if (!refs.mo.input.value.trim()) return fail(refs.mo, 'Please enter the vehicle model.');
      }
      if (!refs.n.input.value.trim()) return fail(refs.n, 'Please enter your name.');
      if (phoneDigits.length !== 10) return fail(refs.p, 'Please enter a 10-digit US phone number.');
      if (!cb.checked) { fail(null, 'Please tick the box so we may contact you.'); cb.focus(); return; }

      var lead = {
        variant: fm.variant, name: refs.n.input.value.trim(), phone: phoneDigits, email: refs.e.input.value.trim(), consent: true,
        trap: trap.input.value
      };
      var summary = 'Sent: ';
      var forAI = 'I just sent the ' + (quote ? 'quote' : 'callback') + ' form. ';
      if (quote) {
        lead.origin_zip = refs.o.input.value.trim(); lead.destination_zip = refs.d.input.value.trim();
        lead.vehicle_year = year; lead.vehicle_make = refs.m.input.value.trim(); lead.vehicle_model = refs.mo.input.value.trim();
        lead.running = radioVal(f, 'run' + n); lead.transport = radioVal(f, 'tr' + n); lead.ship_date = refs.dt.input.value;
        var runTxt = lead.running === 'no' ? 'does not run' : 'runs';
        var trTxt = lead.transport === 'open' ? 'open transport' : (lead.transport === 'enclosed' ? 'enclosed transport' : 'transport type not decided');
        var veh = (year + ' ' + lead.vehicle_make + ' ' + lead.vehicle_model).replace(/\s+/g, ' ').trim();
        summary += lead.origin_zip + ' to ' + lead.destination_zip + ', ' + veh + ', ' + runTxt + ', ' + trTxt + '.';
        forAI += 'Pickup ZIP ' + lead.origin_zip + ', delivery ZIP ' + lead.destination_zip + ', ' + veh + ', ' + runTxt + ', ' + trTxt + '. My contact details went to the team.';
      } else {
        summary += 'callback request.';
        forAI += 'My contact details went to the team.';
      }

      btn.disabled = true;
      btn.textContent = 'Sending…';
      var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, REQUEST_TIMEOUT_MS) : null;
      var payload = { action: 'lead', sid: state.sid, page: window.location.href.split('#')[0].slice(0, 280), lead: lead };
      fetch(CFG.chatUrl, { method: 'POST', body: JSON.stringify(payload), signal: ctrl ? ctrl.signal : undefined })
        .then(function (r) { return r.text(); })
        .then(function (body) {
          if (timer) clearTimeout(timer);
          var data; try { data = JSON.parse(body); } catch (x) { data = null; }
          if (data && data.ok && data.reply) {
            fm.done = true; fm.summary = summary;
            wrap.parentNode.replaceChild(h('div', 'uat-msg assistant uat-sent', summary), wrap);
            state.messages.push({ role: 'user', content: forAI });
            state.messages.push({ role: 'assistant', content: data.reply });
            addBubble('assistant', data.reply);
            if (data.leadSubmitted && !state.leadTracked) { state.leadTracked = true; track('lead_captured', { form_type: 'chat_form' }); }
            saveStore();
            focusInput();
          } else {
            btn.disabled = false; btn.textContent = quote ? 'Send to a specialist' : 'Request my callback';
            var map = { name: refs.n, phone: refs.p, origin_zip: refs.o, destination_zip: refs.d, vehicle_year: refs.y, vehicle_make: refs.m, vehicle_model: refs.mo };
            fail(data && data.field ? map[data.field] : null, (data && data.reply) || ('Sorry, that did not go through. Please call ' + PHONE_DISPLAY + '.'));
          }
        })
        .catch(function () {
          if (timer) clearTimeout(timer);
          btn.disabled = false; btn.textContent = quote ? 'Send to a specialist' : 'Request my callback';
          fail(null, 'Sorry, that did not go through. Please check your connection or call ' + PHONE_DISPLAY + '.');
        });
    });

    if (!window.matchMedia || !window.matchMedia('(pointer: coarse)').matches) { var first = quote ? refs.o.input : refs.n.input; setTimeout(function () { first.focus(); }, 60); }
    return wrap;
  }

  /* ---------- talking to the assistant ---------- */
  function setBusy(on) {
    state.busy = on;
    el.send.disabled = on;
    el.root.setAttribute('aria-busy', on ? 'true' : 'false');
    var old = el.log.querySelector('.uat-typing');
    if (on && !old) {
      var t = h('div', 'uat-msg assistant uat-typing');
      t.setAttribute('aria-label', 'The assistant is typing');
      t.appendChild(h('i')); t.appendChild(h('i')); t.appendChild(h('i'));
      el.log.appendChild(t);
      scrollDown();
    } else if (!on && old) {
      old.parentNode.removeChild(old);
    }
  }

  function errorBubble(text) {
    var wrap = addBubble('assistant', text, 'uat-err');
    return wrap;
  }

  function submit(raw) {
    var text = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!text || state.busy) return;
    if (text.length > MAX_LEN) text = text.slice(0, MAX_LEN);

    state.messages.push({ role: 'user', content: text });
    addBubble('user', text);
    el.input.value = '';
    autoGrow();
    renderChips();
    saveStore();
    setBusy(true);

    var payload = {
      sid: state.sid,
      page: window.location.href.split('#')[0].slice(0, 280),
      messages: state.messages.filter(function (m) { return !m.err && m.kind !== 'form'; }).slice(-MAX_HISTORY).map(function (m) { return { role: m.role, content: m.content }; })
    };

    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, REQUEST_TIMEOUT_MS) : null;

    fetch(CFG.chatUrl, { method: 'POST', body: JSON.stringify(payload), signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.text(); })
      .then(function (body) {
        if (timer) clearTimeout(timer);
        var data;
        try { data = JSON.parse(body); } catch (e) { data = null; }
        setBusy(false);
        if (data && typeof data.reply === 'string' && data.reply) {
          if (data.ok) {
            state.messages.push({ role: 'assistant', content: data.reply });
            addBubble('assistant', data.reply);
            if ((data.form === 'quote' || data.form === 'callback') && !state.leadTracked && !hasOpenForm()) {
              var fm = { role: 'assistant', kind: 'form', variant: data.form, content: '', done: false };
              state.messages.push(fm);
              addFormCard(fm);
            }
            saveStore();
            if (data.leadSubmitted && !state.leadTracked) {
              state.leadTracked = true;
              saveStore();
              track('lead_captured', { form_type: 'chat_lead' });
            }
          } else {
            errorBubble(data.reply);
          }
        } else {
          errorBubble('Sorry, I couldn’t reach the assistant. Please call ' + PHONE_DISPLAY + ' or leave your number with our callback form and a specialist will get back to you.');
        }
        focusInput();
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        setBusy(false);
        errorBubble('Sorry, I couldn’t reach the assistant. Please call ' + PHONE_DISPLAY + ' or leave your number with our callback form and a specialist will get back to you.');
        focusInput();
      });
  }

  function focusInput() {
    var coarse = false;
    try { coarse = window.matchMedia('(pointer: coarse)').matches; } catch (e) {}
    if (!coarse && el.root && !el.root.hidden) el.input.focus();
  }

  function startOver() {
    if (state.busy) return;
    clearStore();
    state.sid = newSid();
    state.messages = [];
    state.leadTracked = false;
    renderAll();
    focusInput();
  }

  /* ---------- open / close ---------- */
  function openChat(returnFocusEl) {
    build();
    state.returnFocus = returnFocusEl || state.returnFocus;
    el.root.hidden = false;
    document.documentElement.classList.add('uat-chat-open');
    renderStatus();
    scrollDown();
    focusInput();
    track('chat_opened', {});
  }

  function closeChat() {
    if (!el.root) return;
    el.root.hidden = true;
    document.documentElement.classList.remove('uat-chat-open');
    if (state.returnFocus && state.returnFocus.focus) state.returnFocus.focus();
  }

  window.UATChat = { open: openChat, close: closeChat };
})();
