// The pricing result and lead prefill use the same inputs and estimate.
(function () {
  'use strict';

  var services = {
    loc: ['Локализация производства', 800, '4–12'],
    rev: ['Реверс-инжиниринг', 500, '2–4'],
    dev: ['Разработка прибора', 1500, '6–18'],
    prod: ['Производство / сборка', 600, '2–6'],
    reg: ['Регистрация', 700, '3–18'],
    full: ['Полный цикл', 4000, '12–24']
  };
  var devices = {
    simple: ['Расходники / простые изделия', .6],
    medium: ['Диагностика / ИВД', 1],
    complex: ['Электронный прибор', 1.4],
    implant: ['Имплантат / хирургия', 1.8]
  };
  var risks = {
    '1': ['1', .7], '2a': ['2а', 1], '2b': ['2б', 1.3], '3': ['3', 1.8]
  };
  var stages = {
    idea: ['Идея / нет КД', 1.3],
    proto: ['Прототип / частичная КД', 1],
    ready: ['Готовое изделие', .7]
  };
  var groups = [services, devices, risks, stages];

  function estimate(values) {
    if (values.length !== groups.length || !values.every(function (value, i) {
      return Object.prototype.hasOwnProperty.call(groups[i], value);
    })) return null;

    var choices = values.map(function (value, i) { return groups[i][value]; });
    var base = choices[0][1] * choices[1][1] * choices[2][1] * choices[3][1];
    var low = Math.round(base * .8).toLocaleString('ru');
    var high = Math.round(base * 1.3).toLocaleString('ru');
    return { choices: choices, range: low + ' – ' + high + ' тыс. руб.' };
  }

  var calculate = document.getElementById('pr-calc');
  if (calculate) {
    var controls = ['p-s', 'p-t', 'p-r', 'p-st'].map(function (id) { return document.getElementById(id); });
    var result = document.getElementById('pr-res');
    var link = document.getElementById('pr-lead');
    function render() {
      var values = controls.map(function (control) { return control.value; });
      var quote = estimate(values);
      if (!quote) return;
      document.getElementById('pr-h').textContent = 'Ориентировочный бюджет: ' + quote.range;
      document.getElementById('pr-p').textContent = 'Ориентировочный срок: ' + quote.choices[0][2] + ' месяцев';
      document.getElementById('pr-n').textContent = 'Расчёт ориентировочный. Точная цифра определяется после брифинга.';
      link.href = '/?' + new URLSearchParams({ from: '/pricing/', estimate: values.join('.') }).toString() + '#lead';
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

  var field = document.querySelector('#lead [name="device"]');
  if (!field || field.value) return;
  var query = new URLSearchParams(location.search);
  var selection = query.get('estimate');
  if (query.get('from') !== '/pricing/' || !selection) return;
  var quote = estimate(selection.split('.'));
  if (!quote) return;

  var labels = ['Услуга', 'Тип изделия', 'Класс риска', 'Стадия'];
  field.value = quote.choices.map(function (choice, i) {
    return labels[i] + ': ' + choice[0];
  }).join('\n') + '\nОриентир калькулятора: ' + quote.range;
  field.rows = 5;
})();
