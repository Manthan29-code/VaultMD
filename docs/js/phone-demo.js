/* ============================================================
   phone-demo.js — the interactive app mock in the hero.
   Preview <-> Editor tabs, typed source lines, and checklist
   taps that rewrite the matching source line (like the app).
   ============================================================ */
(function () {
  var VMD = (window.VMD = window.VMD || {});
  var phone = document.querySelector('[data-phone]');
  if (!phone || !VMD.md) return;

  var tabs = Array.prototype.slice.call(phone.querySelectorAll('[data-phone-tab]'));
  var panes = {
    preview: phone.querySelector('[data-phone-pane="preview"]'),
    editor: phone.querySelector('[data-phone-pane="editor"]')
  };
  var codeEl = phone.querySelector('[data-phone-code]');
  var saveEl = phone.querySelector('[data-save]');
  var saveLabel = phone.querySelector('[data-save-label]');

  if (!panes.preview || !panes.editor || !codeEl) return;

  var SOURCE = [
    '# Reading notes',
    '',
    '> [!TIP] Tap a checkbox in Preview —',
    '> VaultMD rewrites the source line.',
    '',
    '- [x] Rebuild the FTS5 index',
    '- [ ] Export a weekly ZIP backup',
    '- [ ] Test Mermaid offline',
    '',
    'Area of a disc: $A = \\pi r^2$',
    'Next: [[CodeMirror 6]]'
  ].join('\n');

  var source = SOURCE;
  var view = 'preview';
  var autoTimer = null;
  var userLocked = false;
  var saveTimer = null;

  codeEl.innerHTML = VMD.md.renderLines(source);

  function setView(next, focusTab) {
    view = next;
    tabs.forEach(function (tab) {
      var on = tab.getAttribute('data-phone-tab') === next;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
      if (on && focusTab) tab.focus();
    });
    panes.preview.hidden = next !== 'preview';
    panes.editor.hidden = next !== 'editor';

    if (next === 'editor') {
      void panes.editor.offsetWidth;
      panes.editor.classList.add('is-revealed');
    }
  }

  function stopAuto() {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
  }

  function startAuto() {
    if (autoTimer || userLocked) return;
    autoTimer = setInterval(function () {
      setView(view === 'preview' ? 'editor' : 'preview');
    }, 6800);
  }

  function takeOver() {
    userLocked = true;
    stopAuto();
  }

  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () {
      takeOver();
      setView(tab.getAttribute('data-phone-tab'));
    });

    tab.addEventListener('keydown', function (event) {
      var keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
      if (keys.indexOf(event.key) === -1) return;
      event.preventDefault();
      var target = index;
      if (event.key === 'ArrowRight') target = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft') target = (index - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') target = 0;
      if (event.key === 'End') target = tabs.length - 1;
      takeOver();
      setView(tabs[target].getAttribute('data-phone-tab'), true);
    });
  });

  function markSaving() {
    if (!saveEl) return;
    saveEl.classList.add('is-saving');
    if (saveLabel) saveLabel.textContent = 'Saving…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveEl.classList.remove('is-saving');
      if (saveLabel) saveLabel.textContent = 'Saved';
    }, 500);
  }

  Array.prototype.forEach.call(phone.querySelectorAll('.task'), function (btn) {
    btn.addEventListener('click', function () {
      var done = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', done ? 'true' : 'false');
      btn.classList.toggle('is-done', done);

      var label = btn.getAttribute('data-task');
      source = VMD.md.setTask(source, label, done);
      VMD.md.syncTask(codeEl, source, label);
      markSaving();
    });
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      function (entries) {
        if (entries[0].isIntersecting) startAuto();
        else stopAuto();
      },
      { threshold: 0.35 }
    ).observe(phone);
  }
})();
