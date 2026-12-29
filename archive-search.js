// Progressive local search: preserve every static archive link without JS,
// use textContent only, never submit the query or write it to storage/URL.
(function () {
  'use strict';
  var panel = document.getElementById('archive-search');
  var input = document.getElementById('archive-query');
  var clear = document.getElementById('archive-clear');
  var list = document.getElementById('archive-list');
  var status = document.getElementById('archive-status');
  var empty = document.getElementById('archive-empty');
  if (!panel || !input || !clear || !list || !status || !empty) return;

  function normalized(s) {
    return s.replace(/№/g, ' ').normalize('NFKC').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е')
      .replace(/([\p{L}])(\p{N})/gu, '$1 $2').replace(/(\p{N})([\p{L}])/gu, '$1 $2')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  var entries = Array.from(list.querySelectorAll('li')).map(function (li) {
    return { element: li, text: normalized(li.textContent) };
  });
  function update() {
    var query = normalized(input.value);
    var terms = query ? query.split(/\s+/) : [];
    var found = 0;
    entries.forEach(function (entry) {
      var match = terms.every(function (term) { return entry.text.includes(term); });
      entry.element.hidden = !match;
      if (match) found++;
    });
    list.hidden = found === 0;
    empty.hidden = found !== 0;
    status.textContent = 'Найдено: ' + found + ' из ' + entries.length;
  }
  input.addEventListener('input', update);
  clear.addEventListener('click', function () {
    input.value = '';
    update();
    input.focus();
  });
  update();
  panel.hidden = false;
}());
