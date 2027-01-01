/* Отправка форм заявок на сервер в Российской Федерации (Yandex Cloud Functions).
   Заявка уходит письмом на info@med-local.ru. Форма отправляется как обычная urlencoded-форма,
   поэтому браузер не делает предварительный CORS-запрос. Исходный код функции: deploy/form-handler-yc/index.js */
(function () {
  'use strict';

  var ENDPOINT = 'https://functions.yandexcloud.net/d4eb8i488l7s13qf16jd';
  var REQUEST_TIMEOUT_MS = 30000;
  // Публичный ключ клиента. Выкладку согласовать с готовностью сервера по инструкции deploy/form-handler-yc/README.md.
  var SMARTCAPTCHA_SITE_KEY = 'ysc1_rAzqR4cTnaGJ8DQRrbMtXnDZbRwWkQJbGZAVrBh0ba59ad9b';
  var CAPTCHA_TIMEOUT_MS = 120000;
  var EN = String(document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
  var T = EN ? {
    sending: 'Sending...',
    verifying: 'Verifying...',
    captchaNotice: 'Yandex SmartCaptcha processes device data to prevent spam. A verification task may appear when you submit. ',
    captchaLink: 'Data processing notice',
    errCaptcha: 'Verification was not completed. Your entries are still here. Try again, reload the page if needed, or write to info@med-local.ru.',
    okTitle: 'Request received!',
    okText: 'We will contact you within one business day.',
    nextTitle: 'What happens next',
    next: ['A specialist will review your request and check the applicable requirements.', 'We will contact you by the phone number you left and clarify the details.'],
    prepTitle: 'To speed up the review, prepare:',
    prep: ['OKPD2 and device-type (NKMI) codes, if known', 'a component list or a description of the device', 'where and how the device is produced'],
    readTitle: 'While you wait',
    links: [['/en/assessment/', 'Localization quick assessment'], ['/en/localization/', 'Localization of medical devices'], ['/en/pricing/', 'Pricing']],
    urgent: 'Urgent question? Call',
    errGeneric: 'Could not send the request. Please try again or write to info@med-local.ru.',
    errTimeout: 'The server did not confirm your request. Your entries are still here. If you do not hear back, please try again or contact info@med-local.ru.',
    errMany: 'Too many requests. Please try again in a few minutes or write to info@med-local.ru.',
    errInvalid: 'Please check your name and phone number.',
    errConsent: 'Please confirm your consent to personal data processing.'
  } : {
    sending: 'Отправляем...',
    verifying: 'Проверяем...',
    captchaNotice: 'Сервис Yandex SmartCaptcha обрабатывает технические данные устройства для защиты от спама. При отправке может появиться проверочное задание. ',
    captchaLink: 'Уведомление об обработке данных',
    errCaptcha: 'Не удалось пройти проверку. Введённые данные остались в форме. Попробуйте ещё раз, при необходимости обновите страницу, или напишите на info@med-local.ru.',
    okTitle: 'Заявка принята!',
    okText: 'Мы свяжемся с вами в течение одного рабочего дня.',
    nextTitle: 'Что будет дальше',
    next: ['Специалист изучит ваш запрос и проверит применимые требования.', 'Мы свяжемся с вами по указанному телефону и уточним детали.'],
    prepTitle: 'Чтобы ускорить проверку, подготовьте:',
    prep: ['коды ОКПД2 и вида МИ по НКМИ, если известны', 'спецификацию компонентов или описание изделия', 'сведения о том, где и как изделие производится'],
    readTitle: 'Пока ждёте',
    links: [['/ocenka-lokalizacii/', 'Экспресс-оценка локализации'], ['/blog/advalornaya-dolya/', 'Адвалорная доля по ПП 719'], ['/blog/pp719-checklist/', 'Чек-лист экспертизы ТПП по ПП 719'], ['/blog/pp1875-vtoroy-lishniy/', '«Второй лишний» по ПП 1875']],
    urgent: 'Срочный вопрос? Позвоните',
    errGeneric: 'Не удалось отправить заявку. Попробуйте ещё раз или напишите на info@med-local.ru.',
    errTimeout: 'Сервер не подтвердил получение заявки. Введённые данные остались в форме. Если не получите ответа, попробуйте ещё раз или напишите на info@med-local.ru.',
    errMany: 'Слишком много запросов. Попробуйте через несколько минут или напишите на info@med-local.ru.',
    errInvalid: 'Проверьте имя и номер телефона.',
    errConsent: 'Подтвердите согласие на обработку персональных данных.'
  };

  function field(f, name) {
    var el = f.elements[name];
    return el && typeof el.value === 'string' ? el.value : '';
  }

  function showError(f, btn, label, text) {
    btn.textContent = label;
    btn.disabled = false;
    f.removeAttribute('data-sending');
    var old = f.querySelector('[data-lead-error]');
    if (old) old.parentNode.removeChild(old);
    var p = document.createElement('p');
    p.setAttribute('data-lead-error', '');
    p.setAttribute('role', 'alert');
    p.style.cssText = 'color:#b42318;font-size:13px;margin:10px 0 0';
    p.textContent = text;
    btn.parentNode.insertBefore(p, btn.nextSibling);
  }

  function li(t) { return '<li>' + t + '</li>'; }
  function thanksHtml() {
    var here = location.pathname;
    var links = T.links.filter(function (l) { return here.indexOf(l[0]) !== 0; }).slice(0, 3).map(function (l) {
      return '<a href="' + l[0] + '" style="color:var(--cyan);font-weight:600">' + l[1] + ' →</a>';
    }).join('<br>');
    var ul = 'margin:6px 0 0;padding-left:20px;font-size:14px;line-height:1.7;color:var(--ink)';
    return '<div data-lead-thanks style="padding:26px 6px;text-align:left">' +
      '<div style="text-align:center"><div style="font-size:36px;margin-bottom:12px">✅</div>' +
      '<h3 style="font-size:20px;font-weight:800;margin:0 0 8px">' + T.okTitle + '</h3>' +
      '<p style="color:var(--muted);margin:0 0 20px">' + T.okText + '</p></div>' +
      '<div style="font-size:14px;font-weight:700">' + T.nextTitle + '</div><ol style="' + ul + '">' + T.next.map(li).join('') + '</ol>' +
      '<div style="font-size:14px;font-weight:700;margin-top:16px">' + T.prepTitle + '</div><ul style="' + ul + '">' + T.prep.map(li).join('') + '</ul>' +
      (links ? '<div style="font-size:14px;font-weight:700;margin-top:16px">' + T.readTitle + '</div><p style="font-size:14px;line-height:1.9;margin:6px 0 0">' + links + '</p>' : '') +
      '<p style="font-size:14px;margin:18px 0 0;color:var(--muted)">' + T.urgent + ' <a href="tel:+79853169104" style="color:var(--cyan);font-weight:700;white-space:nowrap">+7 985 316-91-04</a></p></div>';
  }

  // В письме сохраняем адрес формы и только допустимый внутренний источник из штатных ссылок.
  // Не передаём произвольную строку запроса (в ней могут быть посторонние данные).
  function leadSource() {
    try {
      var raw = new URLSearchParams(location.search).getAll('from');
      if (raw.length !== 1 || !raw[0] || raw[0].length > 100) return '';
      var source = raw[0];
      if (!/^\/?[a-z0-9_/-]*$/.test(source) || source.indexOf('//') !== -1) return '';
      source = '/' + source.replace(/^\//, '').replace(/\/$/, '') + '/';
      if (source === '//') source = '/';
      var ordinary = ['/', '/analytics/', '/blog-archive/', '/development/', '/en/localization/',
        '/en/pricing/', '/localization/', '/podtverzhdenie-proizvodstva/', '/pricing/',
        '/production/', '/reverse/', '/cases/iha-test-rnimu/', '/cases/inspektirovanie-baihe-medical/',
        '/cases/registraciya-lidkor/', '/cases/registraciya-master/'];
      if (ordinary.indexOf(source) !== -1) return source;
      // Для статей проверяем существующий вход из этой статьи, не добавляя referrer в письмо.
      if (/^\/blog\/[a-z0-9_-]+\/$/.test(source) && document.referrer) {
        var previous = new URL(document.referrer);
        if (previous.origin === location.origin && previous.pathname === source) return source;
      }
    } catch (e) { /* при неизвестном источнике указываем только страницу формы */ }
    return '';
  }

  function leadPage() {
    var source = leadSource();
    return location.pathname + (source ? '?from=' + source : '');
  }

  var captchaLoading = null;
  function loadCaptcha() {
    if (window.smartCaptcha) return Promise.resolve(window.smartCaptcha);
    if (captchaLoading) return captchaLoading;
    captchaLoading = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      var settled = false;
      var timer = setTimeout(function () { finish(false); }, 15000);
      function finish(ok) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ok && window.smartCaptcha) {
          resolve(window.smartCaptcha);
        } else {
          if (script.parentNode) script.parentNode.removeChild(script);
          reject(new Error('captcha_load_failed'));
        }
      }
      window.medLocalSmartCaptchaLoaded = function () { finish(true); };
      script.src = 'https://smartcaptcha.cloud.yandex.ru/captcha.js?render=onload&onload=medLocalSmartCaptchaLoaded';
      script.async = true;
      script.referrerPolicy = 'origin';
      script.onerror = function () { finish(false); };
      document.head.appendChild(script);
    }).catch(function (err) {
      captchaLoading = null;
      throw err;
    });
    return captchaLoading;
  }

  // Отдельный экземпляр виджета и одноразовый токен на попытку. Поздний
  // callback уже завершившейся попытки игнорируется, токен не хранится.
  function captchaToken(f) {
    return loadCaptcha().then(function (api) {
      return new Promise(function (resolve, reject) {
        var done = false, widget, executing = false;
        var container = document.createElement('div');
        var notice = f.querySelector('[data-lead-captcha-notice]');
        if (notice && notice.parentNode) notice.parentNode.insertBefore(container, notice.nextSibling);
        else f.appendChild(container);
        var timer = setTimeout(function () { finish(''); }, CAPTCHA_TIMEOUT_MS);
        function finish(token) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (widget !== undefined) {
            try { api.destroy(widget); } catch (_) { /* скрываем контейнер ниже */ }
          }
          if (container.parentNode) container.parentNode.removeChild(container);
          if (typeof token === 'string' && token) resolve(token);
          else reject(new Error('captcha_incomplete'));
        }
        function callback(token) {
          if (executing) finish(token);
        }
        try {
          widget = api.render(container, {
            sitekey: SMARTCAPTCHA_SITE_KEY,
            invisible: true,
            hl: EN ? 'en' : 'ru',
            callback: callback
          });
          if (widget === undefined || widget === null) throw new Error('captcha_render_failed');
          api.subscribe(widget, 'network-error', function () { finish(''); });
          api.subscribe(widget, 'javascript-error', function () { finish(''); });
          api.subscribe(widget, 'token-expired', function () { finish(''); });
          executing = true;
          api.execute(widget);
        } catch (_) { finish(''); }
      });
    });
  }

  function captchaNotice(f) {
    if (!SMARTCAPTCHA_SITE_KEY || f.querySelector('[data-lead-captcha-notice]')) return;
    var p = document.createElement('p');
    p.setAttribute('data-lead-captcha-notice', '');
    p.style.cssText = 'font-size:12px;line-height:1.5;margin:8px 0';
    p.appendChild(document.createTextNode(T.captchaNotice));
    var a = document.createElement('a');
    a.textContent = T.captchaLink;
    a.href = 'https://yandex.ru/legal/smartcaptcha_notice/';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    p.appendChild(a);
    var btn = f.querySelector('button[type=submit]');
    if (btn && btn.parentNode) btn.parentNode.insertBefore(p, btn);
    else f.appendChild(p);
  }

  function submitLead(f) {
    if (f.getAttribute('data-sending')) return false;
    var btn = f.querySelector('button[type=submit]');
    var label = btn.textContent;
    var cb = f.querySelector('input[type=checkbox]');

    var old = f.querySelector('[data-lead-error]');
    if (old) old.parentNode.removeChild(old);
    f.setAttribute('data-sending', '1');
    btn.disabled = true;

    if (!SMARTCAPTCHA_SITE_KEY) {
      sendRequest(f, btn, label, '');
      return false;
    }
    // Не загружаем сторонний виджет без отмеченного согласия формы.
    if (!cb || !cb.checked) {
      showError(f, btn, label, T.errConsent);
      return false;
    }
    captchaNotice(f);
    btn.textContent = T.verifying;
    captchaToken(f).then(function (token) {
      // Клиент мог изменить поля или отозвать согласие во время проверки.
      var currentConsent = f.querySelector('input[type=checkbox]');
      if (!currentConsent || !currentConsent.checked) {
        showError(f, btn, label, T.errConsent);
        return;
      }
      if (typeof f.checkValidity === 'function' && !f.checkValidity()) {
        showError(f, btn, label, T.errInvalid);
        if (typeof f.reportValidity === 'function') f.reportValidity();
        return;
      }
      sendRequest(f, btn, label, token);
    }).catch(function () { showError(f, btn, label, T.errCaptcha); });
    return false;
  }

  function sendRequest(f, btn, label, token) {
    var cb = f.querySelector('input[type=checkbox]');
    var body = new URLSearchParams();
    ['name', 'phone', 'device', 'email', 'website'].forEach(function (k) { body.set(k, field(f, k)); });
    body.set('consent', cb && cb.checked ? 'on' : '');
    body.set('page', leadPage());
    body.set('lang', EN ? 'en' : 'ru');
    if (token) body.set('smart-token', token);
    btn.textContent = T.sending;

    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var options = {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: body.toString()
    };
    if (controller) options.signal = controller.signal;
    var waitTimer;
    var timeoutError = new Error('lead_request_timeout');
    var timeout = new Promise(function (_, reject) {
      waitTimer = setTimeout(function () {
        reject(timeoutError);
        if (controller) controller.abort();
      }, REQUEST_TIMEOUT_MS);
    });
    var request = fetch(ENDPOINT, options).then(function (r) {
      return r.json().then(function (d) { return { status: r.status, data: d }; }, function () { return { status: r.status, data: {} }; });
    });

    Promise.race([request, timeout]).then(function (res) {
      clearTimeout(waitTimer);
      if (res.status === 200 && res.data && res.data.ok === true) {
        try { if (typeof window.medLocalReachGoal === 'function') window.medLocalReachGoal('lead_submit'); } catch (e) { /* цель не критична */ }
        f.innerHTML = thanksHtml();
        try { f.setAttribute('data-lead-done', '1'); f.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { /* не критично */ }
      } else if (res.status === 429) {
        showError(f, btn, label, T.errMany);
      } else if (res.data && ['captcha_required', 'captcha_failed', 'captcha_unavailable'].indexOf(res.data.error) !== -1) {
        showError(f, btn, label, T.errCaptcha);
      } else if (res.status === 422) {
        showError(f, btn, label, res.data && res.data.error === 'no_consent' ? T.errConsent : T.errInvalid);
      } else {
        showError(f, btn, label, T.errGeneric);
      }
    }).catch(function (err) {
      clearTimeout(waitTimer);
      showError(f, btn, label, err === timeoutError ? T.errTimeout : T.errGeneric);
    });
    return false;
  }

  // Скрытое поле-ловушка для ботов: человек его не видит и не заполняет.
  Array.prototype.forEach.call(document.querySelectorAll('form.frm'), function (f) {
    captchaNotice(f);
    if (f.elements.website) return;
    var h = document.createElement('input');
    h.type = 'text';
    h.name = 'website';
    h.tabIndex = -1;
    h.autocomplete = 'off';
    h.setAttribute('aria-hidden', 'true');
    h.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0';
    f.appendChild(h);
  });

  window.medLocalLeadSource = leadSource;
  window.submitLead = submitLead;
  window.sendLead = submitLead;
})();
