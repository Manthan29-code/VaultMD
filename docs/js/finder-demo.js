/* ============================================================
   finder-demo.js — the sample vault search box.
   Filters a small note list by text + tag, highlights matches
   and keeps trashed notes out of the results, like VaultMD.
   ============================================================ */
(function () {
  var VMD = (window.VMD = window.VMD || {});
  var root = document.querySelector('[data-finder]');
  if (!root) return;

  var input = root.querySelector('[data-finder-input]');
  var tagWrap = root.querySelector('[data-finder-tags]');
  var list = root.querySelector('[data-finder-list]');
  var count = root.querySelector('[data-finder-count]');
  if (!input || !tagWrap || !list || !count) return;

  var esc = VMD.md && VMD.md.escapeHtml
    ? VMD.md.escapeHtml
    : function (s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      };

  var NOTES = [
    {
      title: 'Reading notes',
      path: 'notes/Reading notes.md',
      tags: ['notes', 'mermaid'],
      body: 'Checklist, a KaTeX formula and a mermaid flowchart for the offline preview.'
    },
    {
      title: 'Graph theory, lightly',
      path: 'notes/Graph theory, lightly.md',
      tags: ['graphs', 'notes'],
      body: "Notes link with Dijkstra's algorithm and BFS through wikilinks and backlinks."
    },
    {
      title: 'Offline, even for LaTeX',
      path: 'notes/Offline, even for LaTeX.md',
      tags: ['math', 'mermaid'],
      body: 'KaTeX renders inline and block math with woff2 fonts bundled as data URIs.'
    },
    {
      title: 'Backup format',
      path: 'projects/Backup format.md',
      tags: ['backup', 'zip'],
      body: 'manifest.json, depth-accurate relative links and a 100 MB cap on restore.'
    },
    {
      title: 'Shortest paths',
      path: 'notes/Shortest paths.md',
      tags: ['graphs', 'editor'],
      body: 'Dijkstra with a binary heap. Renaming rewrites links in Graph theory, lightly.'
    },
    {
      title: 'Find & replace',
      path: 'notes/Find & replace.md',
      tags: ['editor'],
      body: 'CodeMirror search panel with match counter, Replace and Replace All.'
    },
    {
      title: 'Weekly review',
      path: 'notes/Weekly review.md',
      tags: ['weekly', 'backup'],
      body: 'Export a ZIP backup, empty the Trash, then clean unused images.'
    },
    {
      title: 'Old landing copy',
      path: 'trash/Old landing copy.md',
      tags: ['notes'],
      body: 'Hidden from search and backlinks until this note is restored.',
      trashed: true
    }
  ];

  var activeTag = 'all';
  var query = '';
  var trashedCount = 0;

  NOTES.forEach(function (note) {
    if (note.trashed) trashedCount++;
  });

  function mark(text, q) {
    var safe = esc(text);
    if (!q) return safe;
    var needle = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      return safe.replace(new RegExp(needle, 'ig'), function (m) {
        return '<mark>' + m + '</mark>';
      });
    } catch (err) {
      return safe;
    }
  }

  function haystack(note) {
    return (note.title + ' ' + note.path + ' ' + note.tags.join(' ') + ' ' + note.body).toLowerCase();
  }

  function render() {
    var q = query.trim();
    var needle = q.toLowerCase();
    var visible = [];

    NOTES.forEach(function (note) {
      if (note.trashed) return;
      if (activeTag !== 'all' && note.tags.indexOf(activeTag) === -1) return;
      if (needle && haystack(note).indexOf(needle) === -1) return;
      visible.push(note);
    });

    var label;
    if (q) {
      label = visible.length + (visible.length === 1 ? ' result' : ' results') + ' for \u201C' + q + '\u201D';
    } else if (activeTag !== 'all') {
      label = visible.length + (visible.length === 1 ? ' note' : ' notes') + ' tagged #' + activeTag;
    } else {
      label = visible.length + ' notes';
    }
    count.textContent = label + ' \u00B7 ' + trashedCount + ' in Trash hidden from search';

    if (!visible.length) {
      list.innerHTML = '<li class="empty">No notes match \u201C' + esc(q) + '\u201D. Trashed notes and deleted folders stay out of search.</li>';
      return;
    }

    var html = '';
    visible.forEach(function (note) {
      html +=
        '<li class="hit">' +
        '<div class="hit__head"><span class="hit__title">' + mark(note.title, q) + '</span><span class="hit__path">' + esc(note.path) + '</span></div>' +
        '<p class="hit__snippet">' + mark(note.body, q) + '</p>' +
        '<div class="hit__tags">' +
        note.tags
          .map(function (tag) {
            return '<span class="tag">#' + esc(tag) + '</span>';
          })
          .join('') +
        '</div></li>';
    });
    list.innerHTML = html;
  }

  input.addEventListener('input', function () {
    query = input.value || '';
    render();
  });

  tagWrap.addEventListener('click', function (event) {
    var btn = event.target.closest ? event.target.closest('[data-tag]') : null;
    if (!btn) return;
    activeTag = btn.getAttribute('data-tag') || 'all';

    Array.prototype.forEach.call(tagWrap.querySelectorAll('[data-tag]'), function (chip) {
      chip.setAttribute('aria-pressed', chip === btn ? 'true' : 'false');
    });

    render();
  });

  render();
})();
