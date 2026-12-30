/* ============================================================
   tex.js — renders every [data-tex] element with KaTeX.
   If the CDN fails, the readable fallback text stays in place.
   ============================================================ */
(function () {
  var VMD = (window.VMD = window.VMD || {});

  VMD.typeset = function (root) {
    if (typeof window.katex === 'undefined' || !window.katex.render) return;
    var nodes = (root || document).querySelectorAll('[data-tex]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.getAttribute('data-tex-done') === '1') continue;
      var tex = el.getAttribute('data-tex');
      if (!tex) continue;
      try {
        window.katex.render(tex, el, {
          displayMode: el.hasAttribute('data-display'),
          throwOnError: false,
          output: 'html'
        });
        el.setAttribute('data-tex-done', '1');
      } catch (err) {
        /* keep the fallback text */
      }
    }
  };
})();
