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
    var anyUser = state.messages.some(function (m) { return m.role === 'user'; });
    el.chips.hidden = anyUser;
    if (anyUser) return;
    CHIPS.forEach(function (c) {
      var b = h('button', 'uat-chip', c);
      b.type = 'button';
      b.addEventListener('click', function () { submit(c); });
      el.chips.appendChild(b);
    });
  }

  function renderAll() {
    el.log.textContent = '';
    renderStatus();
    addBubble('assistant', GREETING);
    state.messages.forEach(function (m) { addBubble(m.role, m.content); });
    renderChips();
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
      messages: state.messages.filter(function (m) { return !m.err; }).slice(-MAX_HISTORY).map(function (m) { return { role: m.role, content: m.content }; })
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
