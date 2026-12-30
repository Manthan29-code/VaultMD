/* ============================================================
   main.js — page glue: typeset static math, copy buttons, year
   ============================================================ */
(function () {
  var VMD = (window.VMD = window.VMD || {});

  if (VMD.typeset) VMD.typeset(document);

  document.addEventListener('click', function (event) {
    var apkLink = event.target.closest ? event.target.closest('[data-latest-apk-download]') : null;
    if (apkLink) {
      event.preventDefault();

      fetch('https://api.github.com/repos/Manthan29-code/VaultMD/releases/latest', {
        headers: { Accept: 'application/vnd.github+json' }
      })
        .then(function (response) {
          if (!response.ok) throw new Error('GitHub API returned ' + response.status);
          return response.json();
        })
        .then(function (release) {
          var apk = release.assets.find(function (asset) {
            return /\.apk$/i.test(asset.name);
          });
          if (!apk) throw new Error('The latest GitHub release has no APK asset');
          window.location.assign(apk.browser_download_url);
        })
        .catch(function (error) {
          console.error('Could not find the latest VaultMD APK:', error);
          window.location.assign(apkLink.href);
        });
      return;
    }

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
