/* Pályázati Értesítő — shared pieces of a grant card (browser + Node).
   Issuer tag, status badges, and the two bars: free budget and time left.
   Returns HTML strings; every value from the feed is escaped here. */
(function (root) {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function isDate(d) { return /^\d{4}-\d{2}-\d{2}$/.test(d || ''); }
  function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }
  function huDate(d) { return isDate(d) ? d.slice(0, 4) + '. ' + d.slice(5, 7) + '. ' + d.slice(8, 10) + '.' : ''; }
  function ft(n) {
    if (!(n > 0)) return '0 Ft';
    if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e11 ? 0 : 1).replace('.', ',') + ' Mrd Ft';
    if (n >= 1e6) return Math.round(n / 1e6) + ' M Ft';
    return Math.round(n / 1e3) + ' E Ft';
  }

  // Short issuer tag shown in the coloured square.
  var TAGS = [
    [/palyazat\.gov\.hu/, 'SZT'], [/kap\.gov\.hu/, 'KAP'], [/mfb\.hu/, 'MFB'], [/kavosz/, 'KAV'], [/kth\.hu/, 'KTH'],
    [/nkfih/, 'NKFI'], [/nfsz|munka\.hu/, 'NFSZ'], [/bkik|mkik/, 'KIK'], [/exim/, 'EXIM'], [/hepa/, 'HEPA'], [/hiventures/, 'HIV'],
    [/garantiqa/, 'GAR'], [/avhga/, 'AVHGA'], [/eurekanetwork/, 'EUR'], [/eurohpc/, 'HPC'], [/\beit|eit[a-z-]*\.eu/, 'EIT'],
    [/esa\.int|esa-bic/, 'ESA'], [/raiffeisen/, 'RAI'], [/unicredit/, 'UNI'], [/euipo/, 'IP'], [/ec\.europa\.eu|europa\.eu/, 'EU'], [/nlnet|ngi\./, 'NGI'], [/visegrad/, 'V4']
  ];
  function srcTag(g) {
    var s = String(g.source || g.issuer || '').toLowerCase(), t = '';
    for (var i = 0; i < TAGS.length; i++) if (TAGS[i][0].test(s)) { t = TAGS[i][1]; break; }
    if (!t) t = (s.replace(/^www\./, '').replace(/[^a-z]/g, '').slice(0, 3) || 'P').toUpperCase();
    var kind = g.scope === 'eu' ? 'eu' : /loan|guarantee|equity/.test(g.type || '') ? 'fin' : 'hu';
    return '<span class="src-tag ' + kind + '" aria-hidden="true">' + esc(t) + '</span>';
  }

  var TYPE_HU = { grant: 'Vissza nem térítendő', loan: 'Hitel', 'loan+grant': 'Hitel + támogatás', equity: 'Tőkebefektetés', guarantee: 'Garancia', 'wage-subsidy': 'Bértámogatás', 'in-kind': 'Szolgáltatás', 'grant+equity': 'Támogatás + tőke' };

  // bar widths as classes in 5% steps (no inline styles: keeps a strict CSP possible)
  function w(pct) { return 'p' + Math.max(0, Math.min(100, Math.round(pct / 5) * 5)); }
  function budget(g) {
    var total = typeof g.keret === 'number' && g.keret > 0 ? g.keret : null;
    var left = typeof g.remaining === 'number' ? Math.max(0, g.remaining) : null;
    if (!total || left === null) return null;
    return { total: total, left: Math.min(left, total), pct: Math.round(Math.min(left, total) / total * 100) };
  }

  // the submission window opens later than today
  function notOpen(g, opts) { return isDate(g.windowOpen) && isDate(opts.today) && g.windowOpen > opts.today; }
  var SCALE = 90; // deadline bar without a known window: fixed 90-day scale (full bar = 90+ days left)

  // opts: { today: 'YYYY-MM-DD', isNew: bool, consortium: bool }
  // Repayable / non-grant money is shown differently from grants, so a loan never
  // reads as free money: own colour, card accent, badge text and amount label.
  function finKind(g) {
    var t = g && g.type || '';
    if (t === 'loan') return 'loan';
    if (t === 'guarantee') return 'guarantee';
    if (/equity/.test(t) && !/grant/.test(t)) return 'equity';
    if (t === 'loan+grant') return 'mixed';
    return '';
  }
  function cardClass(g) { var k = finKind(g); return k ? ' k-' + k : ''; }
  var AMT_LABEL = { loan: 'Hitelösszeg', guarantee: 'Kezesség', equity: 'Befektetés', mixed: 'Hitel + támogatás' };
  function amountLabel(g) { return AMT_LABEL[finKind(g)] || 'Támogatás'; }
  // Loans: the interest rate decides, so it sits under the amount on the card.
  function rateText(g) {
    var k = finKind(g), r = typeof (g && g.rate) === 'string' ? g.rate : '';
    if (!r || !(k === 'loan' || k === 'guarantee' || (k === 'mixed' && /kamat/i.test(r)))) return '';
    r = r.replace(/\s*\([^)]*\)/g, '').replace(/\s+([,;.])/g, '$1').replace(/\s+/g, ' ').trim();
    return r.length > 44 ? r.slice(0, 43).replace(/[\s,;]+\S*$/, '') + '…' : r;
  }
  function rateLine(g) { var t = rateText(g); return t ? '<div class="gc-rate">' + esc(t) + '</div>' : ''; }
  var FIN_BADGE = { loan: 'Hitel · vissza kell fizetni', guarantee: 'Garancia · nem pénzbeli támogatás', equity: 'Tőkebefektetés · tulajdonrészért', mixed: 'Hitel + vissza nem térítendő rész' };

  function badges(g, opts) {
    opts = opts || {};
    var out = [], d = isDate(g.deadline) ? daysBetween(opts.today, g.deadline) : null, b = budget(g);
    if (opts.isNew) out.push('<span class="badge new">Új</span>');
    // not open yet: show the opening date instead of any "expires soon" warning
    if (notOpen(g, opts)) out.push('<span class="badge blue">Nyílik: ' + esc(huDate(g.windowOpen)) + '</span>');
    // data-dl: site.js recomputes the day count in the browser, so a static
    // page built days ago never shows a stale "N nap" (audit C3).
    else if (d !== null && d <= 14) out.push('<span class="badge red" data-dl="' + esc(g.deadline) + '" data-dlf="badge">' + (d <= 0 ? 'Ma jár le' : d === 1 ? 'Holnap jár le' : 'Sürgős · ' + d + ' nap') + '</span>');
    else if (d !== null && d <= 30) out.push('<span class="badge amber" data-dl="' + esc(g.deadline) + '" data-dlf="badge">Hamarosan lejár · ' + d + ' nap</span>');
    if ((b && b.left === 0) || (!b && g.budgetExhausted)) out.push('<span class="badge red">Keret lekötve</span>');
    else if (b && b.pct <= 25) out.push('<span class="badge amber">Keret fogyóban</span>');
    if (FIN_BADGE[finKind(g)]) out.push('<span class="badge fin">' + esc(FIN_BADGE[finKind(g)]) + '</span>');
    else if (TYPE_HU[g.type]) out.push('<span class="badge ' + (/grant|wage/.test(g.type) && !/equity/.test(g.type) ? 'green' : 'gray') + '">' + esc(TYPE_HU[g.type]) + '</span>');
    if (g.cat) out.push('<span class="badge gray">' + esc(g.cat) + '</span>');
    if (opts.consortium) out.push('<span class="badge blue">EU · konzorcium</span>');
    else if (g.scope === 'eu') out.push('<span class="badge blue">EU</span>');
    return out.join('');
  }

  function bars(g, opts) {
    opts = opts || {};
    var h = '', b = budget(g);
    if (b) {
      var cls = b.left === 0 ? 'red' : b.pct <= 25 ? 'amber' : 'green';
      h += '<div class="gbar"><div class="gbar-top"><span>Szabad keret</span><b class="' + cls + '">' + esc(ft(b.left)) + (b.left === 0 ? '<span class="of"> · keret lekötve</span>' : '<span class="of"> / ' + esc(ft(b.total)) + '</span>') + '</b></div>' +
        '<div class="track" role="img" aria-label="Szabad keret: ' + b.pct + '%"><i class="' + cls + ' ' + w(b.left > 0 ? Math.max(b.pct, 5) : 100) + '"></i></div></div>';
    }
    else if (g.budgetExhausted) {
      // the source says the budget is used up but gives no figures: full red bar, no numbers
      h += '<div class="gbar"><div class="gbar-top"><span>Szabad keret</span><b class="red">Kimerült<span class="of"> · a kiíró szerint a keret lekötve</span></b></div>' +
        '<div class="track" role="img" aria-label="Szabad keret: kimerült"><i class="red p100"></i></div></div>';
    }
    if (notOpen(g, opts)) {
      var o = daysBetween(opts.today, g.windowOpen);
      h += '<div class="gbar"><div class="gbar-top"><span>Beadás kezdete</span><b>' + esc(huDate(g.windowOpen)) + '<span class="of"> · még nem nyílt meg' + (isDate(g.deadline) ? ', határidő ' + esc(huDate(g.deadline)) : '') + '</span></b></div>' +
        '<div class="track" role="img" aria-label="Még nem nyílt meg, ' + o + ' nap múlva nyílik"><i class="soft p0"></i></div></div>';
    } else if (isDate(g.deadline)) {
      var d = daysBetween(opts.today, g.deadline), win = isDate(g.windowOpen);
      // with a known window: share of the window still left; otherwise a fixed, labelled 90-day scale
      var span = win ? Math.max(1, daysBetween(g.windowOpen, g.deadline)) : SCALE;
      var pct = Math.max(0, Math.min(100, Math.round(d / span * 100)));
      var c2 = d <= 14 ? 'red' : d <= 30 ? 'amber' : 'green';
      var scaleNote = win ? 'a beadási időszakból' : '90 napos skálán';
      h += '<div class="gbar"><div class="gbar-top"><span>Határidő</span><b class="' + c2 + ' nw">' + esc(huDate(g.deadline)) + '<span class="of" data-dl="' + esc(g.deadline) + '" data-dlf="bar"> · ' + (d <= 0 ? 'ma' : d === 1 ? 'holnap' : 'még ' + d + ' nap') + '</span></b></div>' +
        '<div class="track" role="img" aria-label="Hátralévő idő: ' + d + ' nap (' + scaleNote + ')"><i class="' + c2 + ' ' + w(Math.max(pct, 5)) + '"></i></div></div>';
    } else {
      h += '<div class="gbar"><div class="gbar-top"><span>Határidő</span><b class="green">Nincs fix határidő<span class="of"> · folyamatos, a keret kimerüléséig</span></b></div><div class="track"><i class="soft p100"></i></div></div>';
    }
    return '<div class="gbars' + (b || g.budgetExhausted ? '' : ' one') + '">' + h + '</div>';
  }

  // One-sentence plain summary of WHAT the call is (kind, purpose, amount, deadline),
  // built from the feed; eligibility details live elsewhere on the page.
  var KIND = { grant: 'Vissza nem térítendő támogatás', loan: 'Kedvezményes hitel', 'loan+grant': 'Hitel és vissza nem térítendő támogatás együtt', equity: 'Tőkebefektetés', guarantee: 'Hitelgarancia (kezesség)', 'wage-subsidy': 'Bértámogatás', 'in-kind': 'Díjmentes szolgáltatás, szakmai támogatás', 'grant+equity': 'Támogatás és tőkebefektetés' };
  var PURPOSE = { 'Digitális átalakulás': 'digitális fejlesztésre', 'Kutatás-fejlesztés': 'kutatás-fejlesztésre és innovációra', 'Mezőgazdaság': 'mezőgazdasági és élelmiszer-ipari fejlesztésre', 'Energiahatékonyság': 'energiahatékonysági és megújulóenergia-beruházásra', 'KKV fejlesztés': 'vállalkozásfejlesztésre és beruházásra', 'Környezetvédelem': 'környezetvédelmi és zöld fejlesztésre', 'Turizmus': 'turisztikai fejlesztésre', 'Munkahelyteremtés': 'foglalkoztatásra és munkahelyteremtésre', 'Export': 'exportra és külpiacra lépésre', 'Oktatás': 'képzésre', 'Beruházás': 'beruházásra' };
  var MONTHS = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
  function brief(g) {
    var kind = KIND[g.type] || 'Támogatás';
    if (g.type === 'loan' && !/kamat/i.test(g.rate || '') ) kind = 'Hitel';
    var s = kind + (PURPOSE[g.cat] ? ' ' + PURPOSE[g.cat] : '');
    if (g.scope === 'eu' && g.singleApplicant === false) s += ', nemzetközi együttműködésben';
    var money = [g.amount, g.rate && !/^\s*$/.test(g.rate) ? g.rate : ''].filter(Boolean).join(', ');
    if (money.length > 110) money = g.amount && g.amount.length <= 110 ? g.amount : '';
    if (/^[A-ZÁÉÍÓÖŐÚÜŰ][a-záéíóöőúüű]/.test(money)) money = money.charAt(0).toLowerCase() + money.slice(1);
    if (money) s += ': ' + money.replace(/\.$/, '');
    s += '.';
    if (isDate(g.deadline)) s += ' Határidő: ' + g.deadline.slice(0, 4) + '. ' + MONTHS[+g.deadline.slice(5, 7) - 1] + ' ' + (+g.deadline.slice(8, 10)) + '.';
    else if (g.rolling || !g.deadline) s += ' Folyamatosan igényelhető, amíg van keret.';
    return s;
  }

  // Card amount: short and scannable. Long source text is cut at the first bracket or
  // clause; if what is left has no figure, the card shows no amount (the detail page has it).
  function shortAmount(g) {
    var a = String((g && g.amount) || '').replace(/\s+/g, ' ').trim();
    if (!a) return '';
    if (a.length <= 34) return a;
    var cut = a.split(/\s\(|;|, (?=[a-zA-ZáéíóöőúüűÁÉÍÓÖŐÚÜŰ])/)[0].trim();
    if (cut.length <= 34 && /\d/.test(cut)) return cut;
    var m = a.match(/^(?:max\.?\s*|legfeljebb\s*|akár\s*)?€?\d[\d\s.,]*(?:\s*[–-]\s*€?\d[\d\s.,]*)?\s*(?:M|Mrd|millió|milliárd|ezer)?\s*(?:Ft|EUR|euró)?/i);
    return m && /(Ft|EUR|euró|€)/i.test(m[0]) && m[0].trim().length <= 34 ? m[0].trim() : '';
  }
  function amountBlock(g, label) {
    var t = shortAmount(g);
    if (!t) return '';
    var full = String(g.amount || '').trim();
    return '<div class="gc-amt-label">' + esc(label || amountLabel(g)) + '</div><div class="gc-amt"' + (full !== t ? ' title="' + esc(full) + '"' : '') + '>' + esc(t) + '</div>';
  }
  var api = { shortAmount: shortAmount, amountBlock: amountBlock, finKind: finKind, rateText: rateText, rateLine: rateLine, FIN_BADGE: FIN_BADGE, cardClass: cardClass, amountLabel: amountLabel, brief: brief, esc: esc, srcTag: srcTag, badges: badges, bars: bars, budget: budget, ft: ft, TYPE_HU: TYPE_HU };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AIPCards = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
