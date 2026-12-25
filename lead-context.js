/* При явном переходе из услуги подставляем только её известное название.
   Расчёт, произвольные параметры и уже введённый текст не изменяются. */
(function () {
  'use strict';
  if (location.pathname !== '/' || location.hash !== '#lead' ||
      typeof window.medLocalLeadSource !== 'function') return;
  var topics = {
    '/localization/': 'Локализация медицинского изделия',
    '/development/': 'Разработка медицинского изделия',
    '/reverse/': 'Реверс-инжиниринг медицинского изделия',
    '/production/': 'Подготовка производства медицинского изделия',
    '/podtverzhdenie-proizvodstva/': 'Подтверждение производства по ПП № 719',
    '/analytics/': 'Аналитика рынка медицинских изделий'
  };
  var source = window.medLocalLeadSource();
  if (!Object.prototype.hasOwnProperty.call(topics, source)) return;
  var field = document.querySelector('#lead textarea[name="device"]');
  if (!field || field.value.trim()) return;
  field.value = 'Направление: ' + topics[source];
  var hint = document.createElement('p');
  hint.id = 'lead-context-hint';
  hint.style.cssText = 'font-size:13px;line-height:1.5;color:var(--muted);margin:6px 0 0';
  hint.textContent = 'Направление подставлено из выбранной услуги. Уточните изделие и задачу или замените текст.';
  field.insertAdjacentElement('afterend', hint);
  field.setAttribute('aria-describedby', [field.getAttribute('aria-describedby'), hint.id].filter(Boolean).join(' '));
}());
