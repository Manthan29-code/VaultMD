/* ============================================================
   motion.js — GSAP intro + ScrollTrigger reveals.
   Everything degrades to plain visible content when GSAP,
   ScrollTrigger or motion is unavailable.
   ============================================================ */
(function () {
  var root = document.documentElement;
  var gsap = window.gsap;
  var ScrollTrigger = window.ScrollTrigger;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  if (!gsap || reduce) {
    root.classList.remove('js');
    return;
  }

  if (ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

  /* hero entrance */
  var tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  tl.from('.site-header', { y: -18, opacity: 0, duration: 0.55 })
    .from('.hero__grid', { opacity: 0, duration: 1.1 }, 0)
    .from('.hero .eyebrow', { y: 12, opacity: 0, duration: 0.5 }, 0.15)
    .from('.hero__title .line__in', { yPercent: 112, duration: 0.95, stagger: 0.09 }, 0.2)
    .from('.hero__lede', { y: 16, opacity: 0, duration: 0.6 }, 0.55)
    .from('.hero__cta > *', { y: 16, opacity: 0, duration: 0.55, stagger: 0.08 }, 0.68)
    .from('.hero__notes li', { y: 10, opacity: 0, duration: 0.4, stagger: 0.06 }, 0.78)
    .from('.hero__device', { y: 44, opacity: 0, duration: 0.95, ease: 'power2.out' }, 0.35);

  if (!ScrollTrigger) {
    root.classList.remove('js');
    return;
  }

  /* section reveals */
  ScrollTrigger.batch('.reveal', {
    start: 'top 88%',
    once: true,
    onEnter: function (batch) {
      gsap.to(batch, {
        opacity: 1,
        y: 0,
        duration: 0.8,
        stagger: 0.09,
        ease: 'power3.out',
        overwrite: true
      });
    }
  });

  /* startup reconcile log: lines land one after another */
  var logLines = gsap.utils.toArray('.log__line');
  if (logLines.length) {
    gsap.set(logLines, { opacity: 0, x: -10 });
    gsap.to(logLines, {
      opacity: 1,
      x: 0,
      duration: 0.35,
      stagger: 0.22,
      ease: 'power2.out',
      scrollTrigger: { trigger: '.vault-panel', start: 'top 72%', once: true }
    });
  }

  /* mind map: draw the edges */
  var edges = gsap.utils.toArray('.diagram .edge');
  if (edges.length) {
    edges.forEach(function (path) {
      var len = path.getTotalLength();
      gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
    });
    gsap.to(edges, {
      strokeDashoffset: 0,
      duration: 0.9,
      stagger: 0.08,
      ease: 'power2.inOut',
      scrollTrigger: { trigger: '.diagram', start: 'top 78%', once: true }
    });
  }

  /* keep trigger positions correct once webfonts have settled */
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      ScrollTrigger.refresh();
    });
  }
})();
