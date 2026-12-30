/* ============================================================
   writing-demo.js — the "writing" workspace: Markdown source on
   the left, rendered preview on the right, three presets, and
   checkboxes that write back to the source line.
   ============================================================ */
(function () {
  var VMD = (window.VMD = window.VMD || {});
  var root = document.querySelector('[data-writing]');
  if (!root || !VMD.md) return;

  var tabs = Array.prototype.slice.call(root.querySelectorAll('[data-w-tab]'));
  var panel = root.querySelector('[data-w-panel]');
  var srcEl = root.querySelector('[data-w-source]');
  var prevEl = root.querySelector('[data-w-preview]');
  if (!panel || !srcEl || !prevEl) return;

  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var PRESETS = {
    links: {
      source: [
        '---',
        'title: Graph theory, lightly',
        'tags: [graphs, notes]',
        '---',
        '',
        '# Graph theory, lightly',
        '',
        "Notes link with [[Dijkstra's algorithm]] or an",
        'alias like [[BFS|breadth-first search]].',
        '',
        'Renaming [[BFS]] rewrites every link, and skips',
        '`code blocks` like `[[this one]]`.'
      ].join('\n'),
      preview: `<article class="md">
        <h1>Graph theory, lightly</h1>
        <div class="tags-row"><span class="tag">#graphs</span><span class="tag">#notes</span></div>
        <p>Notes link with <span class="wikilink">Dijkstra's algorithm</span> or an alias like <span class="wikilink">breadth-first search</span>.</p>
        <p>Renaming <span class="wikilink">BFS</span> rewrites every link, and skips <code>code blocks</code> like <code>[[this one]]</code>.</p>
        <aside class="backlinks">
          <h2 class="backlinks__title">Backlinks <span>2</span></h2>
          <ul>
            <li><strong>Shortest paths</strong><span>2 mentions · notes/Shortest paths.md</span></li>
            <li><strong>Search strategies</strong><span>1 mention · notes/Search strategies.md</span></li>
          </ul>
        </aside>
      </article>`
    },

    tex: {
      source: [
        '---',
        'tags: [math, diagrams]',
        '---',
        '',
        '# Offline, even for LaTeX',
        '',
        '$$',
        '\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}',
        '$$',
        '',
        '```mermaid',
        'flowchart LR',
        '  Editor --> Preview --> Export',
        '```',
        '',
        'Graphviz (WASM) and sanitized SVG blocks work too.'
      ].join('\n'),
      preview: String.raw`<article class="md">
        <h1>Offline, even for LaTeX</h1>
        <div class="tags-row"><span class="tag">#math</span><span class="tag">#diagrams</span></div>
        <p>A Gaussian integral, rendered with no network at all:</p>
        <div class="tex-block"><span class="tex tex--block" data-tex="\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}" data-display>∫ e^(−x²) dx = √π</span></div>
        <figure class="flow">
          <figcaption class="flow__lang"><span class="badge">mermaid</span> flowchart LR</figcaption>
          <div class="flow__row" role="img" aria-label="Flowchart: Editor to Preview to Export">
            <span class="flow__node">Editor</span>
            <i class="flow__arrow" aria-hidden="true"></i>
            <span class="flow__node">Preview</span>
            <i class="flow__arrow" aria-hidden="true"></i>
            <span class="flow__node">Export</span>
          </div>
        </figure>
        <p>Graphviz (WASM) and sanitized SVG blocks work too.</p>
      </article>`
    },

    checks: {
      source: [
        '---',
        'tags: [weekly]',
        '---',
        '',
        '# Weekly review',
        '',
        '> [!WARNING] Clean-up waits for Trash',
        '> Unused images are pruned only after the',
        '> note leaves Trash.',
        '',
        '- [x] Export a ZIP backup',
        '- [x] Empty the Trash',
        '- [ ] Clean unused images',
        '- [ ] Open a note from another app'
      ].join('\n'),
      preview: `<article class="md">
        <h1>Weekly review</h1>
        <div class="tags-row"><span class="tag">#weekly</span></div>
        <aside class="callout callout--warn">
          <span class="callout__tag">Warning</span>
          <p><strong>Clean-up waits for Trash.</strong> Unused images are pruned only after the note leaves Trash.</p>
        </aside>
        <ul class="tasks">
          <li><button class="task is-done" type="button" aria-pressed="true" data-task="Export a ZIP backup"><span class="task__box" aria-hidden="true"></span><span class="task__label">Export a ZIP backup</span></button></li>
          <li><button class="task is-done" type="button" aria-pressed="true" data-task="Empty the Trash"><span class="task__box" aria-hidden="true"></span><span class="task__label">Empty the Trash</span></button></li>
          <li><button class="task" type="button" aria-pressed="false" data-task="Clean unused images"><span class="task__box" aria-hidden="true"></span><span class="task__label">Clean unused images</span></button></li>
          <li><button class="task" type="button" aria-pressed="false" data-task="Open a note from another app"><span class="task__box" aria-hidden="true"></span><span class="task__label">Open a note from another app</span></button></li>
        </ul>
      </article>`
    }
  };

  var source = '';

  function bindTasks() {
    Array.prototype.forEach.call(prevEl.querySelectorAll('.task'), function (btn) {
      btn.addEventListener('click', function () {
        var done = btn.getAttribute('aria-pressed') !== 'true';
        btn.setAttribute('aria-pressed', done ? 'true' : 'false');
        btn.classList.toggle('is-done', done);

        var label = btn.getAttribute('data-task');
        source = VMD.md.setTask(source, label, done);
        VMD.md.syncTask(srcEl, source, label);
      });
    });
  }

  function render(id) {
    var preset = PRESETS[id];
    if (!preset) return;

    source = preset.source;

    tabs.forEach(function (tab) {
      var on = tab.getAttribute('data-w-tab') === id;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', 'w-tab-' + id);

    srcEl.innerHTML = VMD.md.renderLines(source);
    prevEl.innerHTML = preset.preview;
    VMD.typeset(prevEl);
    bindTasks();

    if (window.gsap && !reduce) {
      window.gsap.fromTo(prevEl, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out', clearProps: 'opacity,transform' });
      window.gsap.fromTo(srcEl, { opacity: 0.4 }, { opacity: 1, duration: 0.4, ease: 'power2.out', clearProps: 'opacity' });
    }
  }

  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () {
      render(tab.getAttribute('data-w-tab'));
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
      render(tabs[target].getAttribute('data-w-tab'));
      tabs[target].focus();
    });
  });

  document.addEventListener('vmd:theme', function () {
    VMD.typeset(prevEl);
  });

  render('links');
})();
