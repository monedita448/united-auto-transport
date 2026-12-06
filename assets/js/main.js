/* =========================================================
   UNITED AUTO TRANSPORT — SHARED SITE JS
   Vanilla JS, no dependencies, to keep the page light.
   Sections:
   1. Phone number injection (from config.js, single source of truth)
   2. Timezone-aware hours: real logic stays anchored to the office's
      actual timezone; only the DISPLAY converts to the visitor's clock
   3. Mobile nav + sticky CTA bar
   4. FAQ accordion
   5. Callback micro-form + multi-step quote calculator
   6. UTM capture + analytics/tracking event stubs
   ========================================================= */

(function () {
  var CFG = window.UAT_CONFIG || {};
  var PAGE_LOAD_TIME = Date.now();

  /* ---------- Cookie notice + tracking (Google Analytics, PostHog, Meta Pixel) ----------
     Nothing from Google Analytics, PostHog or the Meta Pixel loads, and no event is sent
     to them, until the visitor presses Accept. Reject (or a browser Global
     Privacy Control signal) keeps them off. The choice is remembered in
     localStorage and can be changed any time with the "Cookie choices" link in
     the footer. */
  var CHOICE_KEY = 'uat_cookie_choice';
  var trackingStarted = false;

  function getChoice() {
    if (navigator.globalPrivacyControl === true) return 'rejected';
    try {
      var v = window.localStorage.getItem(CHOICE_KEY);
      return v === 'accepted' || v === 'rejected' ? v : null;
    } catch (e) { return null; }
  }

  function setChoice(value) {
    try { window.localStorage.setItem(CHOICE_KEY, value); } catch (e) {}
  }

  function clearTrackingCookies() {
    /* Stop PostHog from writing its state back as the page unloads. */
    if (window.posthog && typeof window.posthog.set_config === 'function') {
      try { window.posthog.set_config({ disable_persistence: true }); } catch (e) {}
    }
    var host = window.location.hostname;
    var domains = ['', host, '.' + host.replace(/^www\./, '')];
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      var ours = name === '_fbp' || name === '_fbc' || name === '_gid' || name === '_gat' || name.indexOf('_ga') === 0 || name.indexOf('ph_') === 0;
      if (!ours) return;
      domains.forEach(function (d) {
        document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + (d ? '; domain=' + d : '');
      });
    });
    /* PostHog also keeps its state in localStorage under ph_* keys. */
    try {
      Object.keys(window.localStorage).forEach(function (k) {
        if (k.indexOf('ph_') === 0) window.localStorage.removeItem(k);
      });
    } catch (e) {}
  }

  function postHogReady(key) {
    return key && key.indexOf('PLACEHOLDER') === -1;
  }

  /* PostHog's standard loader: a stub that queues calls, then array.js from
     PostHog's asset host replaces it. Only called once the visitor accepts. */
  function loadPostHog(key, host) {
    !function (t, e) { var o, n, p, r; e.__SV || (window.posthog && window.posthog.__loaded) || (window.posthog = e, e._i = [], e.init = function (i, s, a) { function g(t, e) { var o = e.split('.'); 2 == o.length && (t = t[o[0]], e = o[1]), t[e] = function () { t.push([e].concat(Array.prototype.slice.call(arguments, 0))) } } (p = t.createElement('script')).type = 'text/javascript', p.crossOrigin = 'anonymous', p.async = !0, p.src = s.api_host.replace('.i.posthog.com', '-assets.i.posthog.com') + '/static/array.js', (r = t.getElementsByTagName('script')[0]).parentNode.insertBefore(p, r); var u = e; for (void 0 !== a ? u = e[a] = [] : a = 'posthog', u.people = u.people || [], u.toString = function (t) { var e = 'posthog'; return 'posthog' !== a && (e += '.' + a), t || (e += ' (stub)'), e }, u.people.toString = function () { return u.toString(1) + '.people (stub)' }, o = 'init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagPayload isFeatureEnabled reloadFeatureFlags onFeatureFlags onSessionId identify setPersonProperties group resetGroups reset get_distinct_id get_session_id alias set_config startSessionRecording stopSessionRecording captureException get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing debug'.split(' '), n = 0; n < o.length; n++) g(u, o[n]); e._i.push([i, s, a]) }, e.__SV = 1) }(document, window.posthog || []);
    window.posthog.init(key, {
      api_host: host || 'https://us.i.posthog.com',
      defaults: '2025-05-24',
      person_profiles: 'identified_only'
    });
  }

  function startTracking(immediate) {
    if (trackingStarted) return;
    trackingStarted = true;
    var ga4Id = CFG.ga4MeasurementId;
    var metaId = CFG.metaPixelId;

    /* --- Set up stubs so pushEvent() can queue events --- */
    if (ga4Id && ga4Id.indexOf('PLACEHOLDER') === -1) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
    }

    if (metaId && metaId.indexOf('PLACEHOLDER') === -1) {
      (function (f, b, e, v, n) {
        if (f.fbq) return;
        n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
        if (!f._fbq) f._fbq = n;
        n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
      })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    }

    function loadScripts() {
      if (ga4Id && ga4Id.indexOf('PLACEHOLDER') === -1) {
        var s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ga4Id;
        document.head.appendChild(s);
        window.gtag('js', new Date());
        window.gtag('config', ga4Id);
      }
      if (metaId && metaId.indexOf('PLACEHOLDER') === -1) {
        var t = document.createElement('script');
        t.async = true;
        t.src = 'https://connect.facebook.net/en_US/fbevents.js';
        var ref = document.getElementsByTagName('script')[0];
        if (ref) ref.parentNode.insertBefore(t, ref);
        window.fbq('init', metaId);
        window.fbq('track', 'PageView');
      }
      if (postHogReady(CFG.posthogKey)) {
        loadPostHog(CFG.posthogKey, CFG.posthogHost);
      }
    }

    if (immediate) { loadScripts(); return; }

    /* Returning visitor who already accepted: wait until after first paint. */
    function scheduleLoad() {
      if (window.requestIdleCallback) {
        window.requestIdleCallback(loadScripts, { timeout: 3000 });
      } else {
        setTimeout(loadScripts, 1500);
      }
    }
    if (document.readyState === 'complete') {
      scheduleLoad();
    } else {
      window.addEventListener('load', function () { setTimeout(scheduleLoad, 0); });
    }
  }

  if (getChoice() === 'accepted') startTracking(false);

  document.addEventListener('DOMContentLoaded', function () {

    /* ---------- 1. Phone number injection ---------- */
    document.querySelectorAll('[data-phone-display]').forEach(function (el) {
      el.textContent = CFG.phoneDisplay;
    });
    document.querySelectorAll('[data-phone-tel]').forEach(function (el) {
      el.setAttribute('href', 'tel:' + CFG.phoneTel);
    });

    /* ---------- 2. Timezone-aware hours ---------- */
    function getPartsInTZ(date, timeZone) {
      var fmt = new Intl.DateTimeFormat('en-US', {
        timeZone: timeZone, hour12: false, year: 'numeric', month: '2-digit',
        day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short'
      });
      return fmt.formatToParts(date).reduce(function (acc, p) {
        acc[p.type] = p.value; return acc;
      }, {});
    }

    /* Find the UTC instant corresponding to a given wall-clock hour in a
       specific timezone (e.g. "7am today in America/Chicago"), without
       needing a timezone library. Standard offset-comparison trick. */
    function zonedHourToUtc(year, month, day, hour, minute, timeZone) {
      var guess = new Date(Date.UTC(year, month - 1, day, hour, minute));
      var parts = getPartsInTZ(guess, timeZone);
      var asIfUTC = Date.UTC(
        parseInt(parts.year, 10), parseInt(parts.month, 10) - 1, parseInt(parts.day, 10),
        parseInt(parts.hour, 10), parseInt(parts.minute, 10)
      );
      var diff = asIfUTC - guess.getTime();
      return new Date(guess.getTime() - diff);
    }

    function weekdayIndex(shortName) {
      return { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[shortName];
    }

    function computeHoursState() {
      var now = new Date();
      var officeParts = getPartsInTZ(now, CFG.officeTimeZone);
      var hour = parseInt(officeParts.hour, 10);
      var day = weekdayIndex(officeParts.weekday);
      var daysOpen = CFG.daysOpen || [1, 2, 3, 4, 5, 6];
      var isOpen = daysOpen.indexOf(day) !== -1 && hour >= CFG.hoursStart && hour < CFG.hoursEnd;

      var y = parseInt(officeParts.year, 10), m = parseInt(officeParts.month, 10), d = parseInt(officeParts.day, 10);
      var openUtc = zonedHourToUtc(y, m, d, CFG.hoursStart, 0, CFG.officeTimeZone);
      var closeUtc = zonedHourToUtc(y, m, d, CFG.hoursEnd, 0, CFG.officeTimeZone);

      var localTimeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
      return {
        isOpen: isOpen,
        openLocal: localTimeFmt.format(openUtc),
        closeLocal: localTimeFmt.format(closeUtc)
      };
    }

    function applyHoursUI() {
      var state;
      try {
        state = computeHoursState();
      } catch (e) {
        /* If Intl/timezone data isn't available, fail safe to "open" copy
           rather than showing broken text. */
        state = { isOpen: true, openLocal: '', closeLocal: '' };
      }

      document.querySelectorAll('[data-hours-status]').forEach(function (el) {
        el.textContent = state.isOpen
          ? 'Open now · closes ' + state.closeLocal + ' your time'
          : 'Closed · opens ' + state.openLocal + ' your time';
      });
      document.querySelectorAll('[data-cta-call-copy]').forEach(function (el) {
        /* the header button is small, so it gets the short wording */
        el.textContent = state.isOpen ? 'Call now' : (el.closest('.nav-cta') ? 'Call us' : 'Call — leave a message');
      });
      document.querySelectorAll('[data-cta-callback-copy]').forEach(function (el) {
        el.textContent = state.isOpen
          ? 'Request a callback — we call shortly'
          : 'Request a callback — first call at ' + state.openLocal;
      });
    }

    applyHoursUI();

    /* ---------- 3. Mobile nav + sticky CTA bar ---------- */
    var navToggle = document.querySelector('.nav-toggle');
    var navLinks = document.querySelector('.nav-links');
    if (navToggle && navLinks && !navToggle.closest('.hdr2')) {
      navToggle.addEventListener('click', function () {
        navLinks.classList.toggle('nav-open');
        navLinks.style.display = navLinks.classList.contains('nav-open') ? 'flex' : '';
      });
    }
    if (document.querySelector('.sticky-cta-bar')) {
      document.body.classList.add('has-sticky-cta');
    }

    /* Blog pictures, safety net: a blog card or post page that was added without a picture (for example by the daily
       publishing routine) borrows a generic photo here, using the same keyword rules as the builder scripts. Pages that
       already have their pictures are left alone. */
    (function () {
      var path = window.location.pathname;
      var isPost = /\/blog\/[^/]+\.html$/.test(path) && !/\/blog\/index\.html$/.test(path);
      var cards = document.querySelectorAll('.blog-card:not(.has-img)');
      var cover = document.querySelector('.blog-prose');
      if (!cards.length && !(isPost && cover && !cover.querySelector('.post-cover'))) return;
      var RULES = [
        ['generic-military', ['military', 'pcs', 'veteran']],
        ['generic-luxury', ['enclosed', 'luxury', 'exotic', 'classic']],
        ['generic-winter', ['winter', 'snow', 'christmas', 'holiday', 'thanksgiving']],
        ['generic-dealer', ['dealer', 'auction', 'inventory', 'wholesale', 'fleet']],
        ['generic-florida', ['florida', 'snowbird', 'miami', 'orlando', 'tampa']],
        ['generic-desert', ['arizona', 'texas', 'california', 'nevada', 'mexico', 'utah', 'desert']],
        ['generic-home', ['door', 'college', 'student', 'relocation', 'gift', 'online', 'bought', 'home', 'move']]
      ];
      function pickPic(slug) {
        for (var i = 0; i < RULES.length; i++) {
          for (var j = 0; j < RULES[i][1].length; j++) if (slug.indexOf(RULES[i][1][j]) !== -1) return RULES[i][0];
        }
        return 'generic-highway';
      }
      function slugOf(url) {
        return (url || '').split('?')[0].split('#')[0].replace(/\.html$/, '').split('/').pop();
      }
      cards.forEach(function (card) {
        var img = document.createElement('img');
        img.className = 'blog-card-img';
        img.src = '/assets/images/blog/' + pickPic(slugOf(card.getAttribute('href'))) + '-sm.webp';
        img.alt = '';
        img.width = 600;
        img.height = 400;
        img.loading = 'lazy';
        img.decoding = 'async';
        var body = document.createElement('div');
        body.className = 'blog-card-body';
        while (card.firstChild) body.appendChild(card.firstChild);
        card.appendChild(img);
        card.appendChild(body);
        card.classList.add('has-img');
      });
      if (isPost && cover && !cover.querySelector('.post-cover')) {
        var pic = pickPic(slugOf(path));
        var h1 = document.querySelector('h1');
        var big = document.createElement('img');
        big.className = 'post-cover';
        big.src = '/assets/images/blog/' + pic + '.webp';
        big.srcset = '/assets/images/blog/' + pic + '-sm.webp 600w, /assets/images/blog/' + pic + '.webp 1024w';
        big.sizes = '(max-width: 780px) 100vw, 780px';
        big.alt = h1 ? h1.textContent.trim() : '';
        big.width = 1024;
        big.height = 683;
        big.decoding = 'async';
        cover.insertBefore(big, cover.firstChild);
      }
    })();

    /* Header v2: hover menus open from CSS; this adds the mobile menu, tap-to-open for touch screens, and Escape / outside-click to close. */
    var hdr2 = document.querySelector('.site-header.hdr2');
    if (hdr2) {
      var h2Toggle = hdr2.querySelector('.nav-toggle');
      var h2Nav = hdr2.querySelector('.nav-links');
      var h2Mobile = window.matchMedia('(max-width: 1059px)');
      var h2Hover = window.matchMedia('(hover: hover)');
      var closeDrops = function (except) {
        hdr2.querySelectorAll('.dropdown.open').forEach(function (d) {
          if (d !== except) { d.classList.remove('open'); d.querySelector('.nav-drop-btn').setAttribute('aria-expanded', 'false'); }
        });
      };
      var setMenu = function (open) {
        h2Nav.classList.toggle('nav-open', open);
        h2Nav.style.display = open ? 'flex' : '';
        h2Toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (!open) closeDrops(null);
      };
      h2Toggle.addEventListener('click', function () { setMenu(!h2Nav.classList.contains('nav-open')); });
      hdr2.querySelectorAll('.nav-drop-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (!h2Mobile.matches && h2Hover.matches) return;   // mouse on a computer: the menu opens on hover
          var d = btn.parentNode, willOpen = !d.classList.contains('open');
          closeDrops(d);
          d.classList.toggle('open', willOpen);
          btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        });
      });
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        closeDrops(null);
        if (h2Nav.classList.contains('nav-open')) { setMenu(false); h2Toggle.focus(); }
      });
      document.addEventListener('click', function (e) {
        if (!hdr2.contains(e.target)) { closeDrops(null); if (h2Mobile.matches) setMenu(false); }
      });
      var h2Resize = function () { if (!h2Mobile.matches) setMenu(false); };
      if (h2Mobile.addEventListener) h2Mobile.addEventListener('change', h2Resize); else if (h2Mobile.addListener) h2Mobile.addListener(h2Resize);
    }

    /* ---------- 4. FAQ accordion ---------- */
    document.querySelectorAll('.faq-item').forEach(function (item) {
      var q = item.querySelector('.faq-q');
      if (!q) return;
      q.addEventListener('click', function () {
        var wasOpen = item.classList.contains('open');
        item.parentElement.querySelectorAll('.faq-item').forEach(function (i) { i.classList.remove('open'); });
        if (!wasOpen) item.classList.add('open');
      });
    });

    /* ---------- 5a. Callback micro-form (primary conversion action) ---------- */

    /* ---------- Bot protection (honeypot + time-trap) ----------
       Two lightweight, zero-dependency, zero-friction checks that catch
       the overwhelming majority of generic form-spam bots without adding
       any UX cost for real visitors:
       1. Honeypot: a field named "zz_trap_field" (a name browsers do not autofill) hidden off-screen via CSS
          (.hp-field). Real visitors never see or fill it; most bots that
          auto-fill every field in the DOM do.
       2. Time-trap: rejects submissions that arrive faster than a human
          could plausibly read the form and type into it.
       Flagged submissions are silently dropped — no lead notification
       fires — but the UI still shows the normal success state, so a bot
       gets no signal that it was caught and can't adapt around it.
       IMPORTANT: this is a client-side deterrent only. It stops generic
       bots, not a targeted attacker hitting the eventual submission
       endpoint directly. Once CallRail/a real backend is wired in
       (see placeholder below), pair this with server-side validation —
       Cloudflare Turnstile is the recommended next layer, since it can
       verify a token server-side and is lower-friction than reCAPTCHA. */
    function isLikelyBot(root, minMs) {
      var honeypot = root.querySelector('input[name="zz_trap_field"]');
      if (honeypot && honeypot.value.trim() !== '') return true;
      if (Date.now() - PAGE_LOAD_TIME < minMs) return true;
      return false;
    }

    /* Free lead delivery: POSTs to the Google Apps Script Web App set in
       config.js (see LEAD_NOTIFIER_SETUP.md). Uses mode:'no-cors' and a
       text/plain content-type on purpose — Apps Script Web Apps don't
       handle the CORS preflight a normal JSON fetch triggers, so this is
       the standard working pattern: the browser can't read the response,
       but the request still reaches the script and runs (appends the
       row, sends the email). If the URL is still the placeholder, this
       just logs instead of making a doomed network call. */
    function sendLeadWebhook(payload) {
      var url = CFG.leadWebhookUrl;
      if (!url || url.indexOf('PLACEHOLDER') !== -1) {
        console.log('[lead webhook] not configured yet, skipping send:', payload);
        return;
      }
      fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      }).catch(function (err) {
        console.log('[lead webhook] send failed:', err);
      });
    }

    /* Consent record for the callback form: the exact notice text shown on the page,
       the policy versions, and where it was shown. Sent with the lead only (not to analytics). */
    function withConsent(payload, form) {
      var notice = form.querySelector('[data-consent-notice]');
      return Object.assign({}, payload, {
        consent_notice: notice ? notice.textContent.replace(/\s+/g, ' ').trim() : '',
        terms_version: '1.1',
        privacy_version: '1.3',
        marketing_opt_in: false,
        consent_page: window.location.href.split('#')[0]
      });
    }

    document.querySelectorAll('[data-callback-form]').forEach(function (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var phoneInput = form.querySelector('input[name="callback_phone"]');
        if (!phoneInput || phoneInput.value.replace(/\D/g, '').length < 10) {
          if (phoneInput) phoneInput.closest('.field, .callback-form').classList.add('has-error');
          return;
        }
        var payload = {
          form_type: 'callback_requested',
          phone: phoneInput.value,
          name: (form.querySelector('input[name="callback_name"]') || {}).value || '',
          source: getStoredUtm(),
          timestamp: new Date().toISOString()
        };
        if (!isLikelyBot(form, 1500)) {
          console.log('[callback lead] notifying closer instantly:', payload);
          sendLeadWebhook(withConsent(payload, form));
          pushEvent('callback_requested', payload);
        } else {
          console.log('[callback lead] blocked as likely bot, no closer notified:', payload);
        }
        form.innerHTML = '<div class="quote-success"><div class="check-circle">✓</div><h3>Got it — hang tight</h3><p>We’re calling ' + payload.phone + ' shortly.</p></div>';
      });
    });

    /* ---------- 5b. Multi-step quote calculator (tertiary/self-service path) ---------- */
    document.querySelectorAll('[data-quote-form]').forEach(initQuoteForm);

    function initQuoteForm(root) {
      var steps = Array.prototype.slice.call(root.querySelectorAll('.quote-step'));
      var bars = Array.prototype.slice.call(root.querySelectorAll('.qs-bar'));
      var current = 0;

      function render() {
        steps.forEach(function (s, i) { s.classList.toggle('active', i === current); });
        bars.forEach(function (b, i) {
          b.classList.toggle('done', i < current);
          b.classList.toggle('active', i === current);
        });
        var label = root.querySelector('.quote-progress-label');
        if (label && steps[current]) {
          var total = steps.length - (root.querySelector('.quote-success') ? 1 : 0);
          label.textContent = 'Step ' + Math.min(current + 1, total) + ' of ' + total;
        }
      }

      function validateStep(stepEl) {
        var valid = true;
        stepEl.querySelectorAll('input[required], select[required]').forEach(function (input) {
          var fieldWrap = input.closest('.field, .consent-field');
          var isValid = input.value.trim().length > 0;
          if (input.dataset.pattern === 'zip') isValid = /^\d{5}(-\d{4})?$/.test(input.value.trim());
          if (input.type === 'email') isValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim());
          if (input.type === 'tel') isValid = input.value.replace(/\D/g, '').length >= 10;
          if (input.dataset.pattern === 'year') { var yr = input.value.trim(); isValid = /^\d{4}$/.test(yr) && +yr >= 1900 && +yr <= new Date().getFullYear() + 1; }
          if (input.type === 'checkbox') isValid = input.checked;
          if (fieldWrap) fieldWrap.classList.toggle('has-error', !isValid);
          if (!isValid) valid = false;
        });
        stepEl.querySelectorAll('[data-choice-group]').forEach(function (group) {
          var chosen = !!group.querySelector('.choice-card.selected');
          group.classList.toggle('has-error', !chosen);
          if (!chosen) valid = false;
        });
        return valid;
      }

      root.addEventListener('click', function (e) {
        var nextBtn = e.target.closest('[data-quote-next]');
        var backBtn = e.target.closest('[data-quote-back]');
        var choiceCard = e.target.closest('.choice-card');

        if (e.target.matches && e.target.matches('input[type="checkbox"]')) {
          var consentWrap = e.target.closest('.consent-field');
          if (consentWrap) consentWrap.classList.remove('has-error');
        }

        if (choiceCard) {
          var group = choiceCard.closest('[data-choice-group]');
          group.querySelectorAll('.choice-card').forEach(function (c) {
            c.classList.remove('selected');
            c.setAttribute('aria-pressed', 'false');
          });
          choiceCard.classList.add('selected');
          choiceCard.setAttribute('aria-pressed', 'true');
          group.classList.remove('has-error');
          var hiddenInput = group.querySelector('input[type="hidden"]');
          if (hiddenInput) hiddenInput.value = choiceCard.dataset.value || '';
        }

        var sizeToggle = e.target.closest('[data-size-toggle]');
        if (sizeToggle) setSizeOpen(sizeToggle.closest('[data-size-picker]'), sizeToggle.getAttribute('aria-expanded') !== 'true');
        if (choiceCard && choiceCard.closest('[data-size-picker]')) {
          var picker = choiceCard.closest('[data-size-picker]');
          var shownUse = picker.querySelector('.size-current use');
          var tileUse = choiceCard.querySelector('use');
          if (shownUse && tileUse) shownUse.setAttribute('href', tileUse.getAttribute('href'));
          var shownLabel = picker.querySelector('[data-size-label]');
          var tileName = choiceCard.querySelector('.size-name');
          if (shownLabel && tileName) shownLabel.textContent = tileName.textContent;
          picker.querySelector('[data-size-toggle]').classList.add('has-value');
          setSizeOpen(picker, false);
          picker.querySelector('[data-size-toggle]').focus();
        }

        if (nextBtn) {
          if (!validateStep(steps[current])) return;
          var eventName = current < steps.length - 1 ? 'quote_step_' + (current + 1) + '_complete' : 'quote_form_submitted';
          pushEvent(eventName, {});

          if (current === steps.length - 2) submitFullLead(root);
          current = Math.min(current + 1, steps.length - 1);
          render();
        }
        if (backBtn) { current = Math.max(current - 1, 0); render(); }
      });

      /* Vehicle-size drop-down: opens/closes the panel; Escape closes it and returns focus to the button. */
      function setSizeOpen(picker, open) {
        if (!picker) return;
        var btn = picker.querySelector('[data-size-toggle]');
        var panel = picker.querySelector('.size-panel');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        panel.hidden = !open;
      }
      root.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        var picker = e.target.closest && e.target.closest('[data-size-picker]');
        if (picker && !picker.querySelector('.size-panel').hidden) {
          setSizeOpen(picker, false);
          picker.querySelector('[data-size-toggle]').focus();
        }
      });

      /* ---------- Vehicle fields: Year / Make / Model suggestion lists + "Add another vehicle" ----------
         The make/model database (assets/data/vehicles.json, from the public NHTSA vehicle registry) is only
         downloaded when a visitor first opens one of these fields. Anything not in the list can still be typed. */
      var vehiclePromise = null, vehicleData = { makes: [], models: {} };
      function loadVehicles() {
        if (!vehiclePromise) {
          vehiclePromise = fetch('/assets/data/vehicles.json')
            .then(function (r) { if (!r.ok) throw new Error('vehicles'); return r.json(); })
            .then(function (d) { vehicleData = d; return d; })
            .catch(function () { return vehicleData; });
        }
        return vehiclePromise;
      }
      var YEARS = (function () { var y = new Date().getFullYear() + 1, a = []; for (; y >= 1900; y--) a.push(String(y)); return a; })();
      var MAKE_ALIASES = { chevy: 'Chevrolet', vw: 'Volkswagen', mercedes: 'Mercedes-Benz', benz: 'Mercedes-Benz', harley: 'Harley-Davidson', 'harley davidson': 'Harley-Davidson', 'land-rover': 'Land Rover', rolls: 'Rolls-Royce', dodge: 'Dodge', 'ram trucks': 'RAM' };
      function findMake(v) {
        v = (v || '').trim().toLowerCase();
        if (!v) return null;
        if (MAKE_ALIASES[v] && vehicleData.models[MAKE_ALIASES[v]]) return MAKE_ALIASES[v];
        for (var i = 0; i < vehicleData.makes.length; i++) if (vehicleData.makes[i].toLowerCase() === v) return vehicleData.makes[i];
        return null;
      }
      function esc(t) { return t.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
      function mark(text, q) {
        var i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
        return i < 0 ? esc(text) : esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
      }
      function rank(list, q, limit) {
        var lq = q.toLowerCase(), starts = [], inside = [];
        list.forEach(function (name) {
          var i = name.toLowerCase().indexOf(lq);
          if (i === 0) starts.push(name); else if (i > 0) inside.push(name);
        });
        return starts.concat(inside).slice(0, limit);
      }

      /* A text box with a pick-list under it (keyboard: arrows, Enter, Escape). getItems(query, typed) returns
         { items: [{ label, value, hint, make }], note }. "typed" is false when the list was opened by a click. */
      function makeCombo(input, getItems, onPick) {
        var wrap = document.createElement('div');
        wrap.className = 'combo';
        input.parentNode.insertBefore(wrap, input);
        wrap.appendChild(input);
        var list = document.createElement('ul');
        list.className = 'combo-list';
        list.setAttribute('role', 'listbox');
        list.id = input.id + '-list';
        list.hidden = true;
        wrap.appendChild(list);
        input.setAttribute('role', 'combobox');
        input.setAttribute('aria-autocomplete', 'list');
        input.setAttribute('aria-expanded', 'false');
        input.setAttribute('aria-controls', list.id);
        var items = [], active = -1, typed = false;

        function close() {
          list.hidden = true;
          active = -1;
          input.setAttribute('aria-expanded', 'false');
          input.removeAttribute('aria-activedescendant');
        }
        function setActive(i) {
          active = i;
          Array.prototype.forEach.call(list.querySelectorAll('[role="option"]'), function (li, n) { li.setAttribute('aria-selected', n === i ? 'true' : 'false'); });
          var li = list.querySelector('[role="option"][data-i="' + i + '"]');
          if (li) { input.setAttribute('aria-activedescendant', li.id); li.scrollIntoView({ block: 'nearest' }); }
        }
        function open() {
          var q = input.value.trim();
          var res = getItems(q, typed);
          items = res.items;
          list.innerHTML = '';
          items.forEach(function (it, i) {
            var li = document.createElement('li');
            li.setAttribute('role', 'option');
            li.setAttribute('aria-selected', 'false');
            li.className = 'combo-opt';
            li.dataset.i = i;
            li.id = list.id + '-' + i;
            li.innerHTML = '<span>' + mark(it.label, typed ? q : '') + '</span>' + (it.hint ? '<small>' + esc(it.hint) + '</small>' : '');
            list.appendChild(li);
          });
          var note = res.note || (typed && q && !items.length ? 'No match. Keep typing and we will use what you enter.' : '');
          if (note) {
            var n = document.createElement('li');
            n.className = 'combo-note';
            n.setAttribute('role', 'presentation');
            n.textContent = note;
            list.appendChild(n);
          }
          if (!items.length && !note) { close(); return; }
          list.hidden = false;
          input.setAttribute('aria-expanded', 'true');
          active = -1;
          if (!typed) {
            var cur = items.map(function (it) { return it.value.toLowerCase(); }).indexOf(q.toLowerCase());
            if (q && cur >= 0) setActive(cur);
          }
        }
        function pick(i) {
          var it = items[i];
          if (!it) return;
          input.value = it.value;
          var fld = input.closest('.field');
          if (fld) fld.classList.remove('has-error');
          close();
          if (onPick) onPick(it);
        }

        input.addEventListener('focus', function () { typed = false; loadVehicles().then(function () { if (document.activeElement === input) open(); }); });
        input.addEventListener('click', function () { if (list.hidden) { typed = false; open(); } });
        input.addEventListener('input', function () { typed = true; loadVehicles().then(open); });
        input.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowDown') { e.preventDefault(); if (list.hidden) { typed = false; open(); } else setActive(Math.min(active + 1, items.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); if (!list.hidden) setActive(Math.max(active - 1, 0)); }
          else if (e.key === 'Enter') { if (!list.hidden && active >= 0) { e.preventDefault(); pick(active); } }
          else if (e.key === 'Escape') { if (!list.hidden) { e.preventDefault(); e.stopPropagation(); close(); } }
          else if (e.key === 'Tab') close();
        });
        input.addEventListener('blur', function () { setTimeout(close, 120); });
        list.addEventListener('mousedown', function (e) {
          e.preventDefault();
          var li = e.target.closest('[role="option"]');
          if (li) pick(Number(li.dataset.i));
        });
      }

      function initVehicleBlock(block) {
        var yearIn = block.querySelector('[data-combo="year"]');
        var makeIn = block.querySelector('[data-combo="make"]');
        var modelIn = block.querySelector('[data-combo="model"]');
        makeCombo(yearIn, function (q, typed) {
          var list = typed && q ? YEARS.filter(function (y) { return y.indexOf(q) === 0; }) : YEARS;
          return { items: list.map(function (y) { return { label: y, value: y }; }) };
        });
        makeCombo(makeIn, function (q, typed) {
          var list = typed && q ? rank(vehicleData.makes, q, 80) : vehicleData.makes;
          return { items: list.map(function (m) { return { label: m, value: m }; }) };
        }, function () {
          var mk = findMake(makeIn.value);
          if (mk && modelIn.value && vehicleData.models[mk].indexOf(modelIn.value) < 0) modelIn.value = '';
        });
        makeCombo(modelIn, function (q, typed) {
          var mk = findMake(makeIn.value);
          if (mk) {
            var all = vehicleData.models[mk] || [];
            var list = typed && q ? rank(all, q, 120) : all;
            return { items: list.map(function (m) { return { label: m, value: m }; }), note: all.length ? '' : 'Type your model, we will use what you enter.' };
          }
          if (!q || q.length < 2) return { items: [], note: 'Pick a make first, or start typing a model.' };
          var found = [];
          Object.keys(vehicleData.models).forEach(function (make) {
            rank(vehicleData.models[make], q, 6).forEach(function (m) { found.push({ label: m, value: m, hint: make, make: make }); });
          });
          var lq = q.toLowerCase();
          found.sort(function (a, b) { return (a.label.toLowerCase().indexOf(lq) === 0 ? 0 : 1) - (b.label.toLowerCase().indexOf(lq) === 0 ? 0 : 1) || a.label.length - b.label.length; });
          return { items: found.slice(0, 40) };
        }, function (it) { if (it.make) makeIn.value = it.make; });
      }

      var MAX_VEHICLES = 5;
      var firstVehicle = root.querySelector('[data-vehicle]');
      var vehicleTemplate = firstVehicle ? firstVehicle.cloneNode(true) : null;   // untouched copy, taken before anything is typed
      var extraWrap = root.querySelector('[data-extra-vehicles]');
      var addVehicleBtn = root.querySelector('[data-add-vehicle]');
      var vehicleSeq = 1;
      function renumberVehicles() {
        var blocks = root.querySelectorAll('[data-vehicle]');
        Array.prototype.forEach.call(blocks, function (b, i) {
          b.querySelector('[data-vehicle-head]').hidden = blocks.length < 2;
          b.querySelector('[data-vehicle-num]').textContent = 'Vehicle ' + (i + 1);
          b.querySelector('[data-remove-vehicle]').hidden = i === 0;
        });
        if (addVehicleBtn) addVehicleBtn.hidden = blocks.length >= MAX_VEHICLES;
      }
      if (firstVehicle && addVehicleBtn && extraWrap && vehicleTemplate) {
        initVehicleBlock(firstVehicle);
        addVehicleBtn.addEventListener('click', function () {
          if (root.querySelectorAll('[data-vehicle]').length >= MAX_VEHICLES) return;
          vehicleSeq++;
          var n = vehicleSeq, node = vehicleTemplate.cloneNode(true);
          node.classList.add('extra');
          Array.prototype.forEach.call(node.querySelectorAll('[id]'), function (el) { el.id = el.id + '-' + n; });
          Array.prototype.forEach.call(node.querySelectorAll('label[for]'), function (el) { el.setAttribute('for', el.getAttribute('for') + '-' + n); });
          Array.prototype.forEach.call(node.querySelectorAll('[aria-labelledby]'), function (el) { el.setAttribute('aria-labelledby', el.getAttribute('aria-labelledby') + '-' + n); });
          Array.prototype.forEach.call(node.querySelectorAll('[aria-controls]'), function (el) { el.setAttribute('aria-controls', el.getAttribute('aria-controls') + '-' + n); });
          Array.prototype.forEach.call(node.querySelectorAll('input[name]'), function (el) { el.name = el.name + '_' + n; });
          extraWrap.appendChild(node);
          initVehicleBlock(node);
          renumberVehicles();
          var trigger = node.querySelector('.size-trigger');
          if (trigger) { trigger.focus(); node.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        });
        root.addEventListener('click', function (e) {
          var rm = e.target.closest('[data-remove-vehicle]');
          if (!rm) return;
          var blk = rm.closest('[data-vehicle]');
          if (blk && blk !== firstVehicle) { blk.parentNode.removeChild(blk); renumberVehicles(); addVehicleBtn.focus(); }
        });
      }

      initZipLookup(root);
      render();
    }

    /* ---------- 5b-i. Live ZIP -> city/state suggestion (Zippopotam.us, free, no key).
       Purely informational — never blocks or alters submission, just shows the
       customer what city/state their ZIP resolves to so typos get caught early. */
    function initZipLookup(root) {
      root.querySelectorAll('input[data-pattern="zip"]').forEach(function (input) {
        var hint = document.createElement('div');
        hint.className = 'hint zip-hint';
        hint.setAttribute('aria-live', 'polite');
        input.insertAdjacentElement('afterend', hint);

        var debounceTimer, lastZip = '';

        input.addEventListener('input', function () {
          var zip = input.value.trim().slice(0, 5);
          hint.textContent = '';
          hint.classList.remove('hint-warn');
          clearTimeout(debounceTimer);
          if (!/^\d{5}$/.test(zip)) return;

          debounceTimer = setTimeout(function () {
            if (zip === lastZip) return;
            lastZip = zip;
            fetch('https://api.zippopotam.us/us/' + zip)
              .then(function (res) { if (!res.ok) throw new Error('not found'); return res.json(); })
              .then(function (data) {
                if (zip !== input.value.trim().slice(0, 5)) return; // user kept typing, stale result
                var place = data.places && data.places[0];
                if (place) hint.textContent = place['place name'] + ', ' + place['state abbreviation'];
              })
              .catch(function () {
                if (zip === input.value.trim().slice(0, 5)) {
                  hint.textContent = 'ZIP not recognized — double check it';
                  hint.classList.add('hint-warn');
                }
              });
          }, 350);
        });
      });
    }

    function submitFullLead(root) {
      var data = { form_type: 'lead_captured', source: getStoredUtm(), timestamp: new Date().toISOString() };
      root.querySelectorAll('input, select').forEach(function (input) {
        if (input.name && input.name !== 'zz_trap_field' && input.type !== 'checkbox') data[input.name] = input.value;
      });
      /* More than one vehicle: list the extra ones in plain words so they reach the lead email even if a column is missing. */
      var extras = [];
      root.querySelectorAll('[data-vehicle].extra').forEach(function (b) {
        function val(p) { var i = b.querySelector('input[name^="' + p + '_"]'); return i ? i.value.trim() : ''; }
        var extra = [val('vehicle_year'), val('vehicle_make'), val('vehicle_model')].join(' ').replace(/\s+/g, ' ').trim();
        var tile = b.querySelector('.size-card.selected .size-name');
        var cond = val('vehicle_condition');
        var bits = [tile ? tile.textContent : '', cond ? cond.charAt(0).toUpperCase() + cond.slice(1) : ''].filter(Boolean).join(', ');
        extras.push(extra + (bits ? ' (' + bits + ')' : ''));
      });
      if (extras.length) { data.vehicle_count = String(extras.length + 1); data.additional_vehicles = extras.join('; '); }
      /* Consent record: sent with the lead only (not to analytics). It stores the exact words shown. */
      var termsBox = root.querySelector('input[name="consent_terms"]');
      var marketingBox = root.querySelector('input[name="marketing_opt_in"]');
      var consentTexts = [];
      root.querySelectorAll('[data-consent-text]').forEach(function (el) {
        consentTexts.push(el.textContent.replace(/\s+/g, ' ').trim());
      });
      var leadWithConsent = Object.assign({}, data, {
        consent_terms: termsBox && termsBox.checked ? 'yes' : 'no',
        marketing_opt_in: marketingBox && marketingBox.checked ? 'yes' : 'no',
        consent_notice: consentTexts.join(' | '),
        terms_version: '1.1',
        privacy_version: '1.3',
        consent_page: window.location.href.split('#')[0]
      });
      if (extras.length) leadWithConsent.vehicle_model = (data.vehicle_model || '') + ' | ADDITIONAL VEHICLES: ' + extras.join('; ');
      /* 4s minimum: a 4-step form can't be honestly filled faster than that. */
      if (!isLikelyBot(root, 4000) && termsBox && termsBox.checked) {
        console.log('[full quote lead] notifying closer:', data);
        sendLeadWebhook(leadWithConsent);
        pushEvent('lead_captured', data);
      } else {
        console.log('[full quote lead] blocked as likely bot, no closer notified:', data);
      }
    }

    /* ---------- 5c. Custom date picker ----------
       Replaces the native <input type="date">, whose calendar popup is
       drawn entirely by the browser/OS — there's no CSS hook to resize
       or restyle it, which is exactly the "too squeezed, not smooth"
       complaint this replaces. Hand-built, no dependency, matches the
       rest of the site's dropdown pattern (see .dropdown-menu). */
    document.querySelectorAll('[data-datepicker]').forEach(initDatePicker);

    function initDatePicker(root) {
      var input = root.querySelector('input');
      var panel = root.querySelector('[data-datepicker-panel]');
      var label = root.querySelector('[data-dp-label]');
      var grid = root.querySelector('[data-dp-grid]');
      var prevBtn = root.querySelector('[data-dp-prev]');
      var nextBtn = root.querySelector('[data-dp-next]');
      if (!input || !panel || !grid) return;

      var monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      var today = new Date();
      today.setHours(0, 0, 0, 0);
      var viewYear = today.getFullYear();
      var viewMonth = today.getMonth();
      var selected = null;

      function fmt(date) {
        return monthNames[date.getMonth()].slice(0, 3) + ' ' + date.getDate() + ', ' + date.getFullYear();
      }

      function render() {
        label.textContent = monthNames[viewMonth] + ' ' + viewYear;
        grid.innerHTML = '';
        var firstDay = new Date(viewYear, viewMonth, 1);
        var daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

        for (var i = 0; i < firstDay.getDay(); i++) {
          var blank = document.createElement('span');
          blank.className = 'dp-day dp-outside';
          grid.appendChild(blank);
        }
        var _loop = function (d) {
          var dayDate = new Date(viewYear, viewMonth, d);
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'dp-day';
          btn.textContent = String(d);
          btn.setAttribute('aria-label', fmt(dayDate));
          if (dayDate.getTime() < today.getTime()) { btn.classList.add('dp-disabled'); btn.disabled = true; }
          if (dayDate.getTime() === today.getTime()) btn.classList.add('dp-today');
          if (selected && dayDate.getTime() === selected.getTime()) btn.classList.add('dp-selected');
          btn.addEventListener('click', function () {
            selected = dayDate;
            input.value = fmt(dayDate);
            var fieldWrap = input.closest('.field');
            if (fieldWrap) fieldWrap.classList.remove('has-error');
            closePanel();
          });
          grid.appendChild(btn);
        };
        for (var d = 1; d <= daysInMonth; d++) _loop(d);
      }

      function openPanel() { render(); panel.classList.add('dp-open'); input.setAttribute('aria-expanded', 'true'); }
      function closePanel() { panel.classList.remove('dp-open'); input.setAttribute('aria-expanded', 'false'); }

      input.addEventListener('click', function () {
        panel.classList.contains('dp-open') ? closePanel() : openPanel();
      });
      prevBtn.addEventListener('click', function () {
        viewMonth--; if (viewMonth < 0) { viewMonth = 11; viewYear--; }
        render();
      });
      nextBtn.addEventListener('click', function () {
        viewMonth++; if (viewMonth > 11) { viewMonth = 0; viewYear++; }
        render();
      });
      document.addEventListener('click', function (e) {
        if (!root.contains(e.target)) closePanel();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && panel.classList.contains('dp-open')) { closePanel(); input.focus(); }
      });
      input.setAttribute('aria-haspopup', 'dialog');
      input.setAttribute('aria-expanded', 'false');
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
          e.preventDefault();
          openPanel();
          var firstDay = panel.querySelector('button.dp-day:not([disabled])');
          /* the panel fades in, so give it a moment before moving focus into it */
          if (firstDay) setTimeout(function () { firstDay.focus(); }, 80);
        }
      });
    }

    /* ---------- 6. UTM capture + tracking stubs ---------- */
    function getStoredUtm() {
      try { return JSON.parse(sessionStorage.getItem('uat_utm') || '{}'); }
      catch (e) { return {}; }
    }

    (function captureUtm() {
      var params = new URLSearchParams(window.location.search);
      var keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
      var existing = getStoredUtm();
      var hasNew = keys.some(function (k) { return params.get(k); });
      var data = hasNew ? {} : existing;
      if (hasNew) {
        keys.forEach(function (k) { if (params.get(k)) data[k] = params.get(k); });
        data.referrer = document.referrer || 'direct';
        data.landing_page = window.location.pathname;
        try { sessionStorage.setItem('uat_utm', JSON.stringify(data)); } catch (e) {}
      }
      document.querySelectorAll('[data-capture-utm] input[type="hidden"][data-utm-field]').forEach(function (el) {
        el.value = data[el.dataset.utmField] || '';
      });
    })();

    /* Event name mapping: internal → platform standard names */
    var GA4_EVENT_MAP = {
      call_click: 'generate_lead',
      callback_requested: 'generate_lead',
      lead_captured: 'generate_lead'
    };
    var META_EVENT_MAP = {
      call_click: 'Contact',
      callback_requested: 'Lead',
      lead_captured: 'Lead'
    };

    /* Personal details never go to analytics tools. */
    var PII_KEYS = ['phone', 'name', 'email', 'full_name', 'callback_name', 'callback_phone'];
    function scrubPii(detail) {
      var out = {};
      Object.keys(detail || {}).forEach(function (k) {
        if (PII_KEYS.indexOf(k) === -1) out[k] = detail[k];
      });
      return out;
    }

    function pushEvent(name, rawDetail) {
      var detail = scrubPii(rawDetail);
      console.log('[analytics]', name, detail);
      /* No Accept yet (or Reject): nothing is sent to Google or Meta. */
      if (!trackingStarted) return;
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(Object.assign({ event: name }, detail));

      /* GA4: fire generic event, plus mapped conversion event */
      if (window.gtag) {
        window.gtag('event', name, detail);
        if (GA4_EVENT_MAP[name]) {
          window.gtag('event', GA4_EVENT_MAP[name], detail);
        }
      }

      /* Meta Pixel: fire mapped standard event */
      if (window.fbq && META_EVENT_MAP[name]) {
        window.fbq('track', META_EVENT_MAP[name]);
      }

      /* PostHog: same event name and scrubbed detail */
      if (window.posthog && typeof window.posthog.capture === 'function') {
        window.posthog.capture(name, detail);
      }
    }

    /* Click-to-call tracking — fires before the tel: link navigates away */
    document.querySelectorAll('[data-track-call]').forEach(function (el) {
      el.addEventListener('click', function () {
        pushEvent('call_click', { source: getStoredUtm() });
        /* Production: also fire Google Ads / Meta conversion events here. */
      });
    });

    /* ---------- 7. Cookie notice + footer "Cookie choices" link ---------- */
    (function cookieNotice() {
      var banner = null;

      function closeBanner() {
        if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
        banner = null;
      }

      function choose(value) {
        var wasOn = trackingStarted;
        setChoice(value);
        closeBanner();
        if (value === 'accepted') {
          startTracking(true);
        } else if (wasOn) {
          clearTrackingCookies();
          window.location.reload();
        }
      }

      function openBanner() {
        if (banner) return;
        banner = document.createElement('div');
        banner.className = 'cookie-banner';
        banner.setAttribute('role', 'dialog');
        banner.setAttribute('aria-label', 'Cookie notice');
        banner.innerHTML =
          '<p>We use Google Analytics, PostHog and the Meta Pixel to measure site visits and our ads. They only run if you accept. <a href="/legal/privacy.html">Privacy Policy</a></p>' +
          '<div class="cookie-actions">' +
          '<button type="button" class="btn btn-outline" data-cookie-choice="rejected">Reject</button>' +
          '<button type="button" class="btn btn-outline" data-cookie-choice="accepted">Accept</button>' +
          '</div>';
        banner.addEventListener('click', function (e) {
          var btn = e.target.closest('[data-cookie-choice]');
          if (btn) choose(btn.getAttribute('data-cookie-choice'));
        });
        document.body.appendChild(banner);
      }

      var footerBar = document.querySelector('.footer-bottom');
      if (footerBar && navigator.globalPrivacyControl !== true) {
        var link = document.createElement('button');
        link.type = 'button';
        link.className = 'footer-link-btn';
        link.textContent = 'Cookie choices';
        link.addEventListener('click', openBanner);
        footerBar.appendChild(link);
      }

      if (getChoice() === null) openBanner();
    })();

    /* ---------- 8. Website chat assistant ----------
       Only a small button is added to the page. The chat window (its CSS and JS) is fetched the
       first time a visitor asks for it, so it costs nothing on first load. The assistant itself
       runs in a separate Google Apps Script (UAT_CONFIG.chatUrl); leave chatUrl empty to hide it. */
    window.UAT_track = pushEvent;   /* lets chat.js report a chat lead through the same consent-gated path */
    (function chatLauncher() {
      var url = CFG.chatUrl;
      var okUrl = url && (url.indexOf('https://') === 0 || url.indexOf('http://localhost') === 0 || url.indexOf('http://127.0.0.1') === 0);
      if (!okUrl || url.indexOf('PLACEHOLDER') !== -1) return;

      var loading = null;
      function loadChat() {
        if (window.UATChat) return Promise.resolve();
        if (loading) return loading;
        loading = new Promise(function (resolve, reject) {
          var css = document.createElement('link');
          css.rel = 'stylesheet';
          css.href = '/assets/css/chat.min.css';
          var script = document.createElement('script');
          script.src = '/assets/js/chat.min.js';
          script.async = true;
          script.onload = resolve;
          script.onerror = function () { loading = null; reject(new Error('chat failed to load')); };
          document.head.appendChild(css);
          document.head.appendChild(script);
        });
        return loading;
      }

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'uat-chat-launcher';
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.setAttribute('aria-label', 'Chat with our AI assistant');
      btn.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.5-4.6A8 8 0 1 1 21 12z"/></svg><span>Chat</span>';
      document.body.appendChild(btn);

      var nudge = null;
      function hideNudge() {
        if (nudge && nudge.parentNode) nudge.parentNode.removeChild(nudge);
        nudge = null;
      }
      function openChat() {
        hideNudge();
        loadChat().then(
          function () { window.UATChat.open(btn); },
          function () { window.location.href = 'tel:' + (CFG.phoneTel || ''); }
        );
      }
      btn.addEventListener('click', openChat);
      /* warm the files up as soon as the visitor shows interest, so the window opens instantly */
      ['pointerenter', 'focus', 'touchstart'].forEach(function (ev) {
        btn.addEventListener(ev, function () { loadChat(); }, { once: true, passive: true });
      });

      /* a gentle, dismissible offer once per visit: the visitor decides whether to chat */
      var seen = false;
      try { seen = window.sessionStorage.getItem('uat_chat_nudge') === '1'; } catch (e) {}
      if (!seen) {
        setTimeout(function () {
          if (document.documentElement.classList.contains('uat-chat-open')) return;
          try { window.sessionStorage.setItem('uat_chat_nudge', '1'); } catch (e) {}
          nudge = document.createElement('div');
          nudge.className = 'uat-chat-nudge';
          var open = document.createElement('button');
          open.type = 'button';
          open.className = 'uat-nudge-open';
          open.textContent = 'Questions? Chat with our AI assistant';
          open.addEventListener('click', openChat);
          var x = document.createElement('button');
          x.type = 'button';
          x.className = 'uat-nudge-x';
          x.setAttribute('aria-label', 'Dismiss');
          x.textContent = '\u00d7';
          x.addEventListener('click', hideNudge);
          nudge.appendChild(open);
          nudge.appendChild(x);
          document.body.appendChild(nudge);
          setTimeout(hideNudge, 14000);
        }, 9000);
      }
    })();

  });
})();

/* =========================================================
   THIRD-PARTY SNIPPET PLACEHOLDERS
   Left commented so the sample doesn't ping real accounts with
   placeholder IDs. Uncomment and fill in before launch.

   CallRail (Dynamic Number Insertion + lead alerts):
   <script id="cr-swap" src="//cdn.callrail.com/companies/PLACEHOLDER/COMPANY_SCRIPT_ID/12/swap.js"></script>

   GA4:
   (function(){ var s=document.createElement('script'); s.async=true;
     s.src='https://www.googletagmanager.com/gtag/js?id=G-XXXXXXX';
     document.head.appendChild(s); window.dataLayer=window.dataLayer||[];
     function gtag(){dataLayer.push(arguments);} gtag('js', new Date());
     gtag('config','G-XXXXXXX'); })();

   Meta Pixel: standard base pixel code, then fbq('track','Lead') on
   callback_requested / lead_captured / call_click events above.

   Cloudflare Turnstile (stronger bot protection, optional next layer):
   the honeypot + time-trap checks above (see isLikelyBot) stop generic
   spam bots with zero user friction and no account needed. Turnstile
   adds a much harder-to-fake invisible challenge, but only provides
   real protection once there's a backend to verify its token
   server-side — add it once CallRail/a real submission endpoint is
   wired in, not before:
   <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
   <div class="cf-turnstile" data-sitekey="PLACEHOLDER_SITE_KEY"></div>
   ========================================================= */
