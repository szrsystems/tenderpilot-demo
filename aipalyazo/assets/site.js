/* Pályázati Értesítő — tiny shared behaviour for the public pages (no dependencies). */
(function () {
  'use strict';
  var SELF = document.currentScript && document.currentScript.src;
  // Mobile menu
  var btn = document.querySelector('[data-menu-toggle]');
  var nav = document.getElementById('mobile-nav');
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    // Esc closes the open menu and returns focus to the toggle
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) { nav.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); btn.focus(); }
    });
  }
  // Signed-in users: header shows "Portál" instead of sign-up (session kept by supabase-js in localStorage)
  try {
    // lib/supabase.js stores the session under 'grantpilot-auth' (older builds: sb-…-auth-token)
    var signedIn = Object.keys(localStorage).some(function (k) { return k === 'grantpilot-auth' || /^sb-.*-auth-token$/.test(k); });
    if (signedIn) {
      document.querySelectorAll('[data-guest]').forEach(function (el) { el.hidden = true; });
      document.querySelectorAll('[data-member]').forEach(function (el) { el.hidden = false; });
    }
  } catch (e) { /* storage blocked: stay in guest mode */ }

  // Day counts ("még 5 nap", "Holnap jár le") are baked into static pages at
  // build time; recompute them from the deadline so they are right on the day
  // the page is read (audit C3). Budapest calendar day.
  var dl = document.querySelectorAll('[data-dl]');
  if (dl.length) {
    var today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Budapest' });
    var days = function (iso) { return Math.round((Date.parse(iso + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000); };
    dl.forEach(function (el) {
      var iso = el.getAttribute('data-dl');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
      var d = days(iso);
      if (el.getAttribute('data-dlf') === 'badge') {
        el.textContent = d < 0 ? 'Lejárt' : d === 0 ? 'Ma jár le' : d === 1 ? 'Holnap jár le' : d <= 14 ? 'Sürgős · ' + d + ' nap' : 'Hamarosan lejár · ' + d + ' nap';
        if (d < 0) el.className = 'badge';
      } else {
        el.textContent = d < 0 ? ' · lejárt' : d === 0 ? ' · ma' : d === 1 ? ' · holnap' : ' · még ' + d + ' nap';
      }
      if (d < 0) { var card = el.closest('.gcard'); if (card) card.classList.add('expired'); }
    });
    // Stale-data notice when the daily update has not run for 36+ hours.
    fetch(SELF ? new URL('../grants-meta.json', SELF).href : 'grants-meta.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (m) {
        if (!m || !m.updatedAt || Date.now() - Date.parse(m.updatedAt) < 36 * 3600 * 1000) return;
        var when = new Date(m.updatedAt).toLocaleDateString('hu-HU', { timeZone: 'Europe/Budapest', year: 'numeric', month: 'long', day: 'numeric' }).replace(/\.$/, '');
        var main = document.querySelector('main') || document.body;
        var note = document.createElement('p');
        note.className = 'stale-note';
        note.setAttribute('role', 'status');
        note.textContent = 'Az adatok a ' + when + '-i állapotot mutatják. A határidőket a hivatalos kiírásban ellenőrizze.';
        main.insertBefore(note, main.firstChild);
      }).catch(function () {});
  }
})();
