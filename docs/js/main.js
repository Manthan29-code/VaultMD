/* ============================================================
   main.js — page glue: typeset static math, copy buttons, year
   ============================================================ */
(function () {
  var VMD = (window.VMD = window.VMD || {});

  if (VMD.typeset) VMD.typeset(document);

  document.addEventListener('click', function (event) {
    var btn = event.target.closest ? event.target.closest('[data-copy]') : null;
    if (!btn) return;

    var scope = btn.closest('.codeblock, .card, figure');
    var target = btn.getAttribute('data-copy');
    var el = target && target !== 'true' ? document.querySelector(target) : scope ? scope.querySelector('.src, pre') : null;
    if (!el) return;

    var text = el.textContent || '';
    var label = btn.querySelector('[data-copy-label]');
    var reset = null;

    function flash() {
      if (!label) return;
      var previous = label.textContent;
      label.textContent = 'Copied';
      clearTimeout(reset);
      reset = setTimeout(function () {
        label.textContent = previous;
      }, 1400);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(flash, function () {});
    }
  });

  var year = document.querySelector('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());
})();
