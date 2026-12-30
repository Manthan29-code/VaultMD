/* ============================================================
   nav.js — sticky header state + accessible mobile menu
   ============================================================ */
(function () {
  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('[data-nav-toggle]');
  var panel = document.getElementById('nav-panel');

  if (header) {
    var onScroll = function () {
      header.classList.toggle('is-stuck', (window.pageYOffset || document.documentElement.scrollTop || 0) > 12);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  if (!header || !toggle || !panel) return;

  function setOpen(open) {
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    panel.hidden = !open;
  }

  toggle.addEventListener('click', function () {
    setOpen(panel.hidden);
  });

  panel.addEventListener('click', function (event) {
    var link = event.target.closest ? event.target.closest('a') : null;
    if (link) setOpen(false);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !panel.hidden) {
      setOpen(false);
      toggle.focus();
    }
  });

  document.addEventListener('click', function (event) {
    if (panel.hidden) return;
    if (header.contains(event.target)) return;
    setOpen(false);
  });

  window.addEventListener('resize', function () {
    if (window.innerWidth > 900) setOpen(false);
  });
})();
