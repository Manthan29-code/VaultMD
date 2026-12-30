/* ============================================================
   theme.js — Light / Dark / OLED switcher.
   The chosen theme re-themes the page and the app mock inside
   the phone, mirroring VaultMD's three built-in themes.
   ============================================================ */
(function () {
  var VMD = (window.VMD = window.VMD || {});
  var root = document.documentElement;
  var THEMES = ['light', 'dark', 'oled'];
  var STORE = 'vaultmd-theme';
  var CHROME = { light: '#edf0ea', dark: '#0d1211', oled: '#000000' };

  function read() {
    try {
      return localStorage.getItem(STORE);
    } catch (err) {
      return null;
    }
  }

  function write(value) {
    try {
      localStorage.setItem(STORE, value);
    } catch (err) {
      /* storage can be unavailable in sandboxed frames */
    }
  }

  function apply(theme, persist) {
    if (THEMES.indexOf(theme) === -1) theme = 'light';
    root.setAttribute('data-theme', theme);

    var buttons = document.querySelectorAll('[data-theme-btn]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', buttons[i].getAttribute('data-theme-btn') === theme ? 'true' : 'false');
    }

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', CHROME[theme]);

    if (persist) write(theme);
    document.dispatchEvent(new CustomEvent('vmd:theme', { detail: theme }));
  }

  var initial = read();
  if (THEMES.indexOf(initial) === -1) initial = 'light';
  apply(initial, false);

  document.addEventListener('click', function (event) {
    var btn = event.target.closest ? event.target.closest('[data-theme-btn]') : null;
    if (!btn) return;
    apply(btn.getAttribute('data-theme-btn'), true);
  });

  VMD.theme = { apply: apply };
})();
