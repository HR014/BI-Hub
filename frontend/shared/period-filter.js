/*
 * Period filter: the ERP-style "This Month / Last Month / This FY / All Time / Custom Range"
 * dropdown, added in front of every page's existing From/To date inputs.
 *
 * The page's own From/To inputs stay the source of truth: picking a preset fills them and
 * fires their normal `change` event, so each page's existing filter code keeps working.
 * When page code sets the dates itself (FY buttons, reset, URL params), the dropdown
 * re-reads them and shows the matching preset, or "Custom Range" with the dates visible.
 */
(function () {
  'use strict';

  var PAIRS = [
    { from: 'fFrom', to: 'fTo', mirror: ['tblFromDate', 'tblToDate'] },
    // Sales sets its dates only after its data loads, so wait for that first assignment
    // even if the user clicks while the page is still loading.
    { from: 'filter-from', to: 'filter-to', pageSetsDatesLater: true }
  ];

  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function monthRange(y, m) { return { from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)) }; }
  function fyStartYear(now) { return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1; }

  function ranges() {
    var now = new Date();
    var fy = fyStartYear(now);
    return {
      THIS_MONTH: monthRange(now.getFullYear(), now.getMonth()),
      LAST_MONTH: monthRange(now.getFullYear(), now.getMonth() - 1),
      THIS_FY: { from: fy + '-04-01', to: (fy + 1) + '-03-31' },
      ALL: { from: '', to: '' }
    };
  }

  function fyLabel() {
    var fy = fyStartYear(new Date());
    return 'This FY (' + fy + '\u2013' + String(fy + 1).slice(-2) + ')';
  }

  function infer(from, to) {
    var r = ranges();
    var keys = ['ALL', 'THIS_MONTH', 'LAST_MONTH', 'THIS_FY'];
    for (var i = 0; i < keys.length; i++) {
      if (r[keys[i]].from === from && r[keys[i]].to === to) return keys[i];
    }
    return 'CUSTOM';
  }

  /*
   * Default period: every page opens on This Month, like the ERP. Pages set their own
   * default dates while loading (often FY, sometimes after an async data load), so until
   * the user first clicks or types, any date the page code assigns is replaced with
   * This Month. A link that carries dates (?fFrom=&fTo=) keeps them.
   */
  var DEFAULT_PERIOD = 'THIS_MONTH';
  var DEFAULT_WINDOW_MS = 15000;
  var params = new URLSearchParams(location.search);
  var defaulting = !(params.has('fFrom') || params.has('fTo'));
  function endDefaulting() { defaulting = false; }
  if (defaulting) {
    document.addEventListener('pointerdown', endDefaulting, true);
    document.addEventListener('keydown', endDefaulting, true);
    setTimeout(endDefaulting, DEFAULT_WINDOW_MS);
  }

  /*
   * Reset buttons: each page's reset code puts its own dates back (FY or blank) and
   * refilters straight away. While that click is handled, those dates are swapped for
   * This Month, so Reset lands on the default period. A control whose text or tooltip
   * says "show all" (Sales' empty-table button, Lead Register's Total card) gets All Time.
   */
  var RESET_BUTTONS = '.btn-rst, #serviceReset, [onclick^="resetFilters("], [onclick^="resetAccFilters("]';
  var resetPeriod = null;
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest(RESET_BUTTONS) : null;
    if (!btn) return;
    var says = (btn.getAttribute('title') || '') + ' ' + (btn.textContent || '');
    resetPeriod = /show all/i.test(says) ? 'ALL' : DEFAULT_PERIOD;
    setTimeout(function () { resetPeriod = null; }, 0);
  }, true);

  function forcedPeriod(waitingForPage) {
    return (defaulting || waitingForPage) ? DEFAULT_PERIOD : resetPeriod;
  }

  var valueDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

  // Calls `cb` whenever page code assigns el.value (typing by the user is not affected).
  // While the page is loading, or a Reset click is being handled, the assigned date is
  // swapped for that of the period in force.
  function watchValue(el, end, cb, waiting) {
    if (!valueDesc || !valueDesc.set) return;
    Object.defineProperty(el, 'value', {
      configurable: true,
      enumerable: true,
      get: function () { return valueDesc.get.call(this); },
      set: function (v) {
        var p = forcedPeriod(waiting && waiting());
        if (p) v = ranges()[p][end];
        valueDesc.set.call(this, v);
        if (cb) cb(end);
      }
    });
  }

  function attach(pair) {
    var fromEl = document.getElementById(pair.from);
    var toEl = document.getElementById(pair.to);
    if (!fromEl || !toEl || fromEl.dataset.periodFilter) return;
    fromEl.dataset.periodFilter = '1';

    // Inputs wrapped in a .fg block hide with their label; bare inputs hide on their own.
    var fromBox = fromEl.closest('.fg') || fromEl;
    var toBox = toEl.closest('.fg') || toEl;
    var wrapped = fromBox !== fromEl;

    var sel = document.createElement('select');
    sel.className = 'period-filter-select' + (fromEl.className ? ' ' + fromEl.className : '');
    sel.title = 'Filter by period';
    sel.setAttribute('aria-label', 'Filter by period');
    [
      ['THIS_MONTH', '\uD83D\uDCC5 This Month'],
      ['LAST_MONTH', 'Last Month'],
      ['THIS_FY', fyLabel()],
      ['ALL', 'All Time'],
      ['CUSTOM', 'Custom Range']
    ].forEach(function (o) {
      var opt = document.createElement('option');
      opt.value = o[0];
      opt.textContent = o[1];
      sel.appendChild(opt);
    });

    if (wrapped) {
      var box = document.createElement('div');
      box.className = 'fg period-filter';
      var label = document.createElement('label');
      label.textContent = '\uD83D\uDCC5 Period';
      box.appendChild(label);
      box.appendChild(sel);
      fromBox.parentNode.insertBefore(box, fromBox);
    } else {
      fromEl.parentNode.insertBefore(sel, fromEl);
    }

    function showDates(show) {
      fromBox.style.display = show ? '' : 'none';
      toBox.style.display = show ? '' : 'none';
    }

    function sync() {
      var p = infer(fromEl.value, toEl.value);
      sel.value = p;
      showDates(p === 'CUSTOM');
    }

    var waitingForPage = !!pair.pageSetsDatesLater && defaulting;
    if (waitingForPage) setTimeout(function () { waitingForPage = false; }, DEFAULT_WINDOW_MS);
    function isWaiting() { return waitingForPage; }

    var pending = false;
    function queueSync(end) {
      // The page's own first "to" date is its startup default: stop waiting after it.
      if (waitingForPage && end === 'to') setTimeout(function () { waitingForPage = false; }, 0);
      if (pending) return;
      pending = true;
      setTimeout(function () { pending = false; sync(); }, 0);
    }

    sel.addEventListener('change', function () {
      if (sel.value === 'CUSTOM') {
        showDates(true);
        fromEl.focus();
        return;
      }
      var r = ranges()[sel.value];
      fromEl.value = r.from;
      toEl.value = r.to;
      (pair.mirror || []).forEach(function (id, i) {
        var m = document.getElementById(id);
        if (m) m.value = i === 0 ? r.from : r.to;
      });
      showDates(false);
      // One change event is enough: every page re-reads both dates when either changes.
      toEl.dispatchEvent(new Event('change', { bubbles: true }));
    });

    var mirrors = (pair.mirror || []).map(function (id) { return document.getElementById(id); });
    watchValue(fromEl, 'from', queueSync, isWaiting);
    watchValue(toEl, 'to', queueSync, isWaiting);
    if (mirrors[0]) watchValue(mirrors[0], 'from');
    if (mirrors[1]) watchValue(mirrors[1], 'to');

    if (defaulting) {
      // Dates the page set before this script ran: switch them now, then refilter once
      // the page has finished loading so its first render uses This Month.
      // Written straight to the inputs so this does not count as the page's own first date.
      var start = ranges()[DEFAULT_PERIOD];
      [fromEl, mirrors[0]].forEach(function (el) { if (el) valueDesc.set.call(el, start.from); });
      [toEl, mirrors[1]].forEach(function (el) { if (el) valueDesc.set.call(el, start.to); });
      var refilter = function () {
        toEl.dispatchEvent(new Event('change', { bubbles: true }));
      };
      if (document.readyState === 'complete') setTimeout(refilter, 0);
      else window.addEventListener('load', function () { setTimeout(refilter, 0); });
    }
    sync();
  }

  function init() { PAIRS.forEach(attach); }

  window.MalgudiPeriodFilter = { init: init, ranges: ranges };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
