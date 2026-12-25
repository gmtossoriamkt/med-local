/* Accessible keyboard operation for the shared site menu. Keep the existing
   toggleMenu implementation (body scrolling, cookie notice, navigation). */
(function () {
  'use strict';
  var menu = document.getElementById('mob-menu');
  var burger = document.getElementById('burger');
  var toggle = window.toggleMenu;
  if (!menu || !burger || typeof toggle !== 'function' || burger.dataset.menuA11y) return;
  burger.dataset.menuA11y = 'true';
  var close = menu.querySelector('.mob-close');
  var isEnglish = document.documentElement.lang.toLowerCase().indexOf('en') === 0;

  burger.setAttribute('aria-controls', 'mob-menu');
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', isEnglish ? 'Site menu' : 'Меню сайта');

  function isOpen() { return menu.classList.contains('open'); }
  function focus(el) {
    if (el && typeof el.focus === 'function') el.focus({preventScroll:true});
  }
  function focusable() {
    return Array.prototype.filter.call(menu.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]'
    ), function (el) {
      return el.tabIndex >= 0 && el.getClientRects().length > 0 &&
        window.getComputedStyle(el).visibility !== 'hidden';
    });
  }
  function sync(wasOpen) {
    var open = isOpen();
    burger.setAttribute('aria-expanded', String(open));
    if (open) {
      menu.removeAttribute('aria-hidden');
      menu.setAttribute('aria-modal', 'true');
      if (!menu.contains(document.activeElement)) focus(close || focusable()[0]);
    } else {
      menu.removeAttribute('aria-modal');
      if (wasOpen) focus(burger);
      menu.setAttribute('aria-hidden', 'true');
    }
  }
  window.toggleMenu = function () {
    var wasOpen = isOpen();
    var result = toggle.apply(this, arguments);
    sync(wasOpen);
    return result;
  };
  sync(false);

  document.addEventListener('keydown', function (event) {
    if (!isOpen() || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      window.toggleMenu();
      return;
    }
    if (event.key !== 'Tab') return;
    var items = focusable();
    if (!items.length) { event.preventDefault(); return; }
    var first = items[0], last = items[items.length - 1];
    if (!menu.contains(document.activeElement) ||
        (event.shiftKey && document.activeElement === first) ||
        (!event.shiftKey && document.activeElement === last)) {
      event.preventDefault();
      focus(event.shiftKey ? last : first);
    }
  });
  document.addEventListener('focusin', function (event) {
    if (isOpen() && !menu.contains(event.target)) focus(close || focusable()[0]);
  });
}());
