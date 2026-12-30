/* ============================================================
   md-highlight.js — a tiny Markdown source highlighter and the
   task-line helpers shared by the phone mock and the editor demo
   ============================================================ */
(function () {
  var VMD = (window.VMD = window.VMD || {});

  function esc(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function tag(kind, raw) {
    return '<span class="t t--' + kind + '">' + esc(raw) + '</span>';
  }

  function inline(raw) {
    return esc(raw)
      .replace(/`([^`<>]+)`/g, function (m, a) {
        return '<span class="t t--code">`' + a + '`</span>';
      })
      .replace(/\[\[([^\]|<>]+)\|([^\]]+)\]\]/g, function (m, a, b) {
        return '<span class="t t--link">[[' + a + '|' + b + ']]</span>';
      })
      .replace(/\[\[([^\]|<>]+)\]\]/g, function (m, a) {
        return '<span class="t t--link">[[' + a + ']]</span>';
      })
      .replace(/\*\*([^*<>]+)\*\*/g, function (m, a) {
        return '<span class="t t--strong">**' + a + '**</span>';
      })
      .replace(/\$([^$<>]+)\$/g, function (m, a) {
        return '<span class="t t--math">$' + a + '$</span>';
      });
  }

  function lineHtml(line, ctx) {
    if (ctx.fence) {
      if (/^\s*```/.test(line)) {
        ctx.fence = false;
      }
      return tag('fence', line);
    }

    if (ctx.mathBlock) {
      if (/^\s*\$\$\s*$/.test(line)) {
        ctx.mathBlock = false;
      }
      return tag('math', line);
    }

    if (/^\s*```/.test(line)) {
      ctx.fence = true;
      return tag('fence', line);
    }

    if (/^\s*\$\$\s*$/.test(line)) {
      ctx.mathBlock = true;
      return tag('math', line);
    }

    if (ctx.front && ctx.i >= ctx.front[0] && ctx.i <= ctx.front[1]) {
      if (ctx.i === ctx.front[0] || ctx.i === ctx.front[1]) return tag('meta', line);
      var fm = line.match(/^([\w-]+)(:)(\s?)(.*)$/);
      if (fm) {
        return (
          '<span class="t t--key">' + esc(fm[1]) + '</span>' +
          '<span class="t t--punct">:</span>' + esc(fm[3]) +
          '<span class="t t--val">' + esc(fm[4]) + '</span>'
        );
      }
      return tag('meta', line);
    }

    var heading = line.match(/^(#{1,6})(\s.*)$/);
    if (heading) {
      return '<span class="t t--mark">' + heading[1] + '</span><span class="t t--head">' + inline(heading[2]) + '</span>';
    }

    var task = line.match(/^(\s*[-*]\s\[)([ xX])(\]\s?)(.*)$/);
    if (task) {
      return (
        '<span class="t t--punct">' + esc(task[1]) + '</span>' +
        '<span class="t t--box">' + task[2] + '</span>' +
        '<span class="t t--punct">' + esc(task[3]) + '</span>' +
        '<span class="t t--task">' + inline(task[4]) + '</span>'
      );
    }

    var callout = line.match(/^(\s*>\s?)(\[![A-Za-z]+\])(.*)$/);
    if (callout) {
      return (
        '<span class="t t--punct">' + esc(callout[1]) + '</span>' +
        '<span class="t t--callout">' + esc(callout[2]) + '</span>' +
        '<span class="t t--quote">' + inline(callout[3]) + '</span>'
      );
    }

    var quote = line.match(/^(\s*>\s?)(.*)$/);
    if (quote) {
      return '<span class="t t--punct">' + esc(quote[1]) + '</span><span class="t t--quote">' + inline(quote[2]) + '</span>';
    }

    if (/^\s*\|.*\|\s*$/.test(line)) {
      return '<span class="t t--table">' + inline(line) + '</span>';
    }

    var list = line.match(/^(\s*[-*+]\s)(.*)$/);
    if (list) {
      return '<span class="t t--punct">' + esc(list[1]) + '</span>' + inline(list[2]);
    }

    return inline(line);
  }

  function freshCtx() {
    return { fence: false, mathBlock: false, i: 0, front: null };
  }

  function renderLines(text) {
    var lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    var ctx = freshCtx();

    if (/^---\s*$/.test(lines[0] || '')) {
      for (var j = 1; j < Math.min(lines.length, 16); j++) {
        if (/^---\s*$/.test(lines[j])) {
          ctx.front = [0, j];
          break;
        }
      }
    }

    var html = '';
    var n = 0;
    for (ctx.i = 0; ctx.i < lines.length; ctx.i++) {
      var content = lineHtml(lines[ctx.i], ctx);
      html += '<span class="cl" style="--i:' + n++ + '">' + (content || '&nbsp;') + '</span>';
    }
    return html;
  }

  function renderLine(line) {
    return lineHtml(String(line), freshCtx()) || '&nbsp;';
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /* flip "- [ ] label" <-> "- [x] label" in a Markdown source string */
  function setTask(source, label, done) {
    var re = new RegExp('(^|\\n)(\\s*[-*] \\[)' + (done ? ' ' : 'x') + '(\\] ' + escapeRegExp(label) + ')');
    return source.replace(re, function (m, pre, mid, post) {
      return pre + mid + (done ? 'x' : ' ') + post;
    });
  }

  /* re-render the matching source line in a rendered source element */
  function syncTask(codeEl, source, label) {
    var lines = source.split('\n');
    var els = codeEl.querySelectorAll('.cl');
    for (var i = 0; i < lines.length && i < els.length; i++) {
      if (lines[i].indexOf(label) !== -1) {
        els[i].innerHTML = renderLine(lines[i]);
        els[i].classList.remove('is-flash');
        void els[i].offsetWidth;
        els[i].classList.add('is-flash');
        return;
      }
    }
  }

  VMD.md = {
    renderLines: renderLines,
    renderLine: renderLine,
    setTask: setTask,
    syncTask: syncTask,
    escapeHtml: esc
  };
})();
