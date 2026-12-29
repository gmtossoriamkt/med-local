// English calculator: the selected choices and the displayed estimate travel
// only after the visitor explicitly follows the quote link. Never copy URL
// text into a form; calculate from the fixed, existing pricing enum instead.
(function () {
  'use strict';
  var services = {
    loc: ['Production Localization', 800, '4–12'],
    rev: ['Reverse Engineering', 500, '2–4'],
    dev: ['Device Development', 1500, '6–18'],
    prod: ['Production / Assembly', 600, '2–6'],
    reg: ['Registration', 700, '3–18'],
    full: ['Full Cycle', 4000, '12–24']
  };
  var devices = {
    simple: ['Consumables / Simple Devices', .6],
    medium: ['Diagnostics / IVD', 1],
    complex: ['Electronic Device', 1.4],
    implant: ['Implant / Surgery', 1.8]
  };
  var risks = {
    '1': ['Class 1', .7], '2a': ['Class 2a', 1],
    '2b': ['Class 2b', 1.3], '3': ['Class 3', 1.8]
  };
  var stages = {
    idea: ['Idea / No Design Docs', 1.3],
    proto: ['Prototype / Partial Design Docs', 1],
    ready: ['Finished Device', .7]
  };
  var groups = [services, devices, risks, stages];
  var baseUrl = '/en/?from=/en/pricing/#contact';

  function estimate(values) {
    if (values.length !== groups.length || !values.every(function (value, i) {
      return Object.prototype.hasOwnProperty.call(groups[i], value);
    })) return null;
    var choices = values.map(function (value, i) { return groups[i][value]; });
    var base = choices[0][1] * choices[1][1] * choices[2][1] * choices[3][1];
    var low = Math.round(base * .8).toLocaleString('en-US');
    var high = Math.round(base * 1.3).toLocaleString('en-US');
    return { choices: choices, range: 'RUB ' + low + 'K – ' + high + 'K', timeline: choices[0][2] + ' months' };
  }

  if (location.pathname === '/en/pricing/') {
    var calculate = document.getElementById('pr-calc');
    if (!calculate) return;
    var controls = ['p-s', 'p-t', 'p-r', 'p-st'].map(function (id) { return document.getElementById(id); });
    var result = document.getElementById('pr-res');
    var link = document.getElementById('pr-lead');
    if (!result || !link || controls.some(function (control) { return !control; })) return;
    function render() {
      var values = controls.map(function (control) { return control.value; });
      var quote = estimate(values);
      if (!quote) {
        result.style.display = 'none';
        link.href = baseUrl;
        return;
      }
      document.getElementById('pr-h').textContent = 'Estimated budget: ' + quote.range;
      document.getElementById('pr-p').textContent = 'Estimated timeline: ' + quote.timeline;
      document.getElementById('pr-n').textContent = 'This is an approximate estimate. The exact figure is determined after a briefing.';
      link.href = '/en/?' + new URLSearchParams({ from: '/en/pricing/', estimate: values.join('.') }).toString() + '#contact';
      result.style.display = 'block';
      document.getElementById('pr-status').textContent = document.getElementById('pr-h').textContent + '. ' + document.getElementById('pr-p').textContent + '.';
    }
    calculate.addEventListener('click', render);
    controls.forEach(function (control) {
      control.addEventListener('change', function () {
        if (result.style.display === 'block') render();
      });
    });
    return;
  }

  if (location.pathname !== '/en/' || location.hash !== '#contact' ||
      typeof window.medLocalLeadSource !== 'function' ||
      window.medLocalLeadSource() !== '/en/pricing/') return;
  var field = document.querySelector('#contact textarea[name="device"]');
  if (!field || field.value) return;
  var query = new URLSearchParams(location.search);
  if (query.getAll('from').length !== 1 || query.get('from') !== '/en/pricing/' ||
      query.getAll('estimate').length !== 1) return;
  // Same-origin calculator navigation; a copied or arbitrary URL does not
  // automatically insert even the allowed selection into a request.
  try {
    var previous = new URL(document.referrer);
    if (previous.origin !== location.origin || previous.pathname !== '/en/pricing/') return;
  } catch (e) { return; }
  var quote = estimate(query.get('estimate').split('.'));
  if (!quote) return;
  var labels = ['Service', 'Product type', 'Risk class', 'Project stage'];
  field.value = quote.choices.map(function (choice, i) {
    return labels[i] + ': ' + choice[0];
  }).join('\n') + '\nCalculator estimate (not a quote): ' + quote.range + '\nIndicative timeline: ' + quote.timeline;
  field.rows = 6;
  var hint = document.createElement('p');
  hint.id = 'en-pricing-context-hint';
  hint.style.cssText = 'font-size:13px;line-height:1.5;color:var(--muted);margin:6px 0 0';
  hint.textContent = 'Your calculator selection and approximate estimate are included. Please edit or add project details before sending.';
  field.insertAdjacentElement('afterend', hint);
  field.setAttribute('aria-describedby', [field.getAttribute('aria-describedby'), hint.id].filter(Boolean).join(' '));
}());
