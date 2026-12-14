/* Cookie consent + Meta Pixel for nexivoai.cz (also loaded by the portal's /vyzkouset).
   The pixel loads only after "Přijmout vše"; events sent before consent are dropped, not queued.
   Until META_PIXEL_ID is filled in, nothing is shown or loaded. */
(function () {
  'use strict';

  var META_PIXEL_ID = '';
  var KEY = 'nexivo-consent';
  var VERSION = 1;
  var MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

  var path = location.pathname;
  // Inside the client portal (logged-in clients) there is no banner and no pixel; the trial signup is marketing.
  var inPortalApp = /^\/portal(\/|$)/.test(path) && !/vyzkouset/.test(path);

  function readConsent() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!c || c.v !== VERSION || Date.now() - c.t > MAX_AGE_MS) return null;
      return c;
    } catch (e) { return null; }
  }

  function saveConsent(marketing) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: VERSION, t: Date.now(), marketing: !!marketing })); } catch (e) {}
  }

  var pixelLoaded = false;
  function loadPixel() {
    if (pixelLoaded || !META_PIXEL_ID) return;
    pixelLoaded = true;
    /* Meta's standard base code */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', META_PIXEL_ID);
    window.fbq('track', 'PageView');
  }

  function hasMarketingConsent() {
    var c = readConsent();
    return !!(c && c.marketing);
  }

  /* window.nexivoTrack('Lead' | 'Schedule' | 'StartTrial' | ..., { value, currency }) */
  window.nexivoTrack = function (event, params) {
    if (!META_PIXEL_ID || inPortalApp || !hasMarketingConsent()) return;
    loadPixel();
    window.fbq('track', event, params || {});
  };

  // Calendly embeds post a message when a meeting is booked. schuzka.html (thank-you page) checks the same flag,
  // so one booking is counted once.
  window.addEventListener('message', function (e) {
    if (!/^https:\/\/([a-z0-9-]+\.)?calendly\.com$/.test(e.origin)) return;
    if (!e.data || e.data.event !== 'calendly.event_scheduled') return;
    try { sessionStorage.setItem('nexivo-scheduled', '1'); } catch (err) {}
    window.nexivoTrack('Schedule');
  });

  var STYLE =
    '.nxc{position:fixed;z-index:2147483000;left:16px;bottom:16px;max-width:420px;width:calc(100% - 32px);' +
    'background:#F7F5EF;color:#0A0A0A;border:1px solid rgba(10,10,10,.08);border-radius:24px;' +
    'box-shadow:0 20px 60px rgba(10,10,10,.18),0 2px 8px rgba(10,10,10,.06);padding:22px 22px 18px;' +
    'font:15px/1.5 -apple-system,BlinkMacSystemFont,"Inter","Segoe UI",sans-serif;' +
    'opacity:0;transform:translateY(12px);transition:opacity .35s ease,transform .35s ease}' +
    '.nxc.is-in{opacity:1;transform:none}' +
    '.nxc__title{font:600 19px/1.25 "Fraunces",Georgia,serif;margin:0 0 6px;letter-spacing:-.01em}' +
    '.nxc__text{margin:0 0 16px;color:#4A4A4A;font-size:14px}' +
    '.nxc__text a{color:inherit;text-decoration:underline;text-underline-offset:2px}' +
    '.nxc__row{display:flex;gap:8px;flex-wrap:wrap}' +
    '.nxc__btn{flex:1 1 140px;appearance:none;cursor:pointer;border-radius:999px;padding:11px 16px;' +
    'font:600 14px/1.2 inherit;font-family:inherit;border:1px solid #0A0A0A;transition:background .2s,color .2s}' +
    '.nxc__btn--yes{background:#0A0A0A;color:#F7F5EF}.nxc__btn--yes:hover{background:#2A2A2A}' +
    '.nxc__btn--no{background:transparent;color:#0A0A0A}.nxc__btn--no:hover{background:rgba(10,10,10,.06)}' +
    '.nxc__btn:focus-visible{outline:2px solid #C5E832;outline-offset:2px}' +
    '@media (max-width:520px){.nxc{left:8px;bottom:8px;width:calc(100% - 16px);padding:18px 18px 14px}}' +
    '@media (prefers-reduced-motion:reduce){.nxc{transition:none}}';

  var banner = null;
  function showBanner() {
    if (banner) return;
    if (!document.getElementById('nxc-style')) {
      var st = document.createElement('style');
      st.id = 'nxc-style';
      st.textContent = STYLE;
      document.head.appendChild(st);
    }
    banner = document.createElement('div');
    banner.className = 'nxc';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-live', 'polite');
    banner.setAttribute('aria-label', 'Nastavení cookies');
    banner.innerHTML =
      '<p class="nxc__title">Cookies</p>' +
      '<p class="nxc__text">Nezbytné cookies potřebujeme, aby web fungoval. S vaším souhlasem použijeme i marketingové ' +
      'cookies (Meta Pixel), abychom mohli měřit a zlepšovat reklamu na Facebooku a Instagramu. ' +
      '<a href="/gdpr#cookies">Více informací</a></p>' +
      '<div class="nxc__row">' +
      '<button type="button" class="nxc__btn nxc__btn--no" data-nxc="no">Jen nezbytné</button>' +
      '<button type="button" class="nxc__btn nxc__btn--yes" data-nxc="yes">Přijmout vše</button>' +
      '</div>';
    banner.addEventListener('click', function (e) {
      var b = e.target.closest('[data-nxc]');
      if (!b) return;
      var yes = b.getAttribute('data-nxc') === 'yes';
      saveConsent(yes);
      hideBanner();
      if (yes) loadPixel();
      else if (pixelLoaded) location.reload(); // withdrawn consent: drop the loaded pixel
    });
    document.body.appendChild(banner);
    requestAnimationFrame(function () { requestAnimationFrame(function () { banner && banner.classList.add('is-in'); }); });
  }

  function hideBanner() {
    if (!banner) return;
    var b = banner;
    banner = null;
    b.classList.remove('is-in');
    setTimeout(function () { b.remove(); }, 400);
  }

  // Any element with [data-cookie-settings] (footer link) reopens the banner.
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-cookie-settings]');
    if (!t || !META_PIXEL_ID) return;
    e.preventDefault();
    showBanner();
  });

  function init() {
    if (!META_PIXEL_ID || inPortalApp) return;
    var links = document.querySelectorAll('[data-cookie-settings][hidden]');
    for (var i = 0; i < links.length; i++) links[i].hidden = false;
    var c = readConsent();
    if (!c) showBanner();
    else if (c.marketing) loadPixel();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
