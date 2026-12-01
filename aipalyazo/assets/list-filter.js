/* Pályázati Értesítő — client-side filter for the generated grant list (palyazat/index.html).
   Kept as an external file so the generated pages can use a CSP without 'unsafe-inline' scripts.
   Each list shows 30 cards at a time with a "Továbbiak" button (audit M10); the full list stays
   in the HTML for search engines and for visitors without JavaScript. */
(function () {
  var q = document.getElementById('q'); if (!q) return;
  var PAGE = 30;
  var fm = document.querySelector('form[data-nosubmit]');
  if (fm) fm.addEventListener('submit', function (e) { e.preventDefault(); });
  var f = 'all', btns = document.querySelectorAll('.filters button');
  var lists = Array.prototype.slice.call(document.querySelectorAll('.gcards.list'));
  var shown = {};
  var more = {};
  lists.forEach(function (l) {
    var key = l.getAttribute('data-list') || 'all';
    shown[key] = PAGE;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn-ghost list-more'; b.hidden = true;
    b.addEventListener('click', function () { shown[key] += PAGE; run(true); });
    l.parentNode.insertBefore(b, l.nextSibling);
    more[key] = b;
  });
  function matches(r, v) {
    var okText = !v || (window.AIPSearch ? AIPSearch.matchText(v, r.getAttribute('data-s')) : r.getAttribute('data-s').indexOf(v) >= 0);
    var okType = f === 'all' || (f === 'hu' && r.dataset.scope === 'hu') || (f === 'eu' && r.dataset.scope === 'eu') ||
      (f === 'grant' && /grant/.test(r.dataset.type)) || (f === 'loan' && /loan/.test(r.dataset.type));
    return okText && okType;
  }
  function run(keepPage) {
    var v = q.value.trim().toLowerCase(), n = { hu: 0, eu: 0 };
    if (!keepPage) Object.keys(shown).forEach(function (k) { shown[k] = PAGE; });
    lists.forEach(function (l) {
      var key = l.getAttribute('data-list') || 'all', seen = 0;
      l.querySelectorAll('.gcard').forEach(function (r) {
        var ok = matches(r, v);
        if (ok) { n[r.dataset.scope]++; seen++; }
        r.hidden = !ok || seen > shown[key];
      });
      var rest = seen - shown[key];
      more[key].hidden = rest <= 0;
      if (rest > 0) more[key].textContent = 'Továbbiak (még ' + rest + ')';
    });
    document.querySelector('[data-count=hu]').textContent = n.hu;
    document.querySelector('[data-count=eu]').textContent = n.eu;
    document.getElementById('empty').hidden = (n.hu + n.eu) > 0;
  }
  q.addEventListener('input', function () { run(false); });
  btns.forEach(function (b) {
    b.addEventListener('click', function () {
      f = b.dataset.f;
      btns.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      run(false);
    });
  });
  run(false);
})();
