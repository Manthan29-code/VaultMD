/* ============================================================
   hero-scene.js — three.js backdrop: a slowly turning cloud of
   note pages joined by wikilink edges. Follows the site theme,
   reacts to the pointer, and idles when the hero is off screen.
   ============================================================ */
(function () {
  var canvas = document.getElementById('hero-scene');
  if (!canvas) return;

  var THREE = window.THREE;
  if (!THREE) {
    canvas.parentNode.removeChild(canvas);
    return;
  }

  var hero = canvas.parentNode;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    canvas.parentNode.removeChild(canvas);
    return;
  }
  renderer.setClearColor(0x000000, 0);

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 0, 12.5);

  var group = new THREE.Group();
  scene.add(group);

  /* the page sprite: rounded sheet, title bar, ruled lines */
  function roundedRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function pageTexture() {
    var w = 128;
    var h = 160;
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var g = c.getContext('2d');

    g.fillStyle = 'rgba(255,255,255,0.97)';
    roundedRect(g, 7, 7, w - 14, h - 14, 16);
    g.fill();

    g.globalCompositeOperation = 'destination-out';
    roundedRect(g, 22, 26, 46, 10, 5);
    g.fill();
    roundedRect(g, 22, 52, 82, 7, 3.5);
    g.fill();
    roundedRect(g, 22, 68, 66, 7, 3.5);
    g.fill();
    roundedRect(g, 22, 84, 82, 7, 3.5);
    g.fill();
    roundedRect(g, 22, 100, 54, 7, 3.5);
    g.fill();
    roundedRect(g, 22, 122, 14, 14, 4);
    g.fill();
    roundedRect(g, 44, 126, 44, 6, 3);
    g.fill();
    g.globalCompositeOperation = 'source-over';

    var tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  /* fibonacci-ish cloud of pages */
  var COUNT = 36;
  var nodes = [];
  var golden = Math.PI * (3 - Math.sqrt(5));

  for (var i = 0; i < COUNT; i++) {
    var t = (i + 0.5) / COUNT;
    var y = 1 - 2 * t;
    var radius = Math.sqrt(Math.max(0, 1 - y * y));
    var angle = i * golden * 2.4;
    nodes.push({
      base: new THREE.Vector3(
        Math.cos(angle) * radius * 4.9 + (Math.random() - 0.5) * 0.6,
        y * 3.7 + (Math.random() - 0.5) * 0.5,
        Math.sin(angle) * radius * 3.0 + (Math.random() - 0.5) * 0.6
      ),
      pos: new THREE.Vector3(),
      phase: Math.random() * Math.PI * 2,
      speed: 0.22 + Math.random() * 0.35,
      amp: 0.1 + Math.random() * 0.2,
      scale: 0.62 + Math.random() * 0.34
    });
  }

  var cardMat = new THREE.MeshBasicMaterial({
    map: pageTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.86,
    side: THREE.DoubleSide
  });
  var mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.92, 1.15), cardMat, COUNT);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.renderOrder = 2;
  group.add(mesh);

  /* edges: two nearest neighbours per page */
  var pairs = [];
  var seen = {};
  for (var a = 0; a < COUNT; a++) {
    var nearest = [];
    for (var b = 0; b < COUNT; b++) {
      if (b === a) continue;
      nearest.push({ j: b, d: nodes[a].base.distanceToSquared(nodes[b].base) });
    }
    nearest.sort(function (p, q) {
      return p.d - q.d;
    });
    for (var k = 0; k < 2; k++) {
      var j = nearest[k].j;
      var key = a < j ? a + ':' + j : j + ':' + a;
      if (!seen[key]) {
        seen[key] = true;
        pairs.push([a, j]);
      }
    }
  }

  var edgePos = new Float32Array(pairs.length * 6);
  var edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgePos, 3));
  var edgeMat = new THREE.LineBasicMaterial({
    color: 0x1c47f5,
    transparent: true,
    opacity: 0.34,
    depthWrite: false
  });
  var edges = new THREE.LineSegments(edgeGeo, edgeMat);
  edges.renderOrder = 1;
  group.add(edges);

  var dummy = new THREE.Object3D();
  var inv = new THREE.Quaternion();
  var clock = new THREE.Clock();
  var pointer = { x: 0, y: 0 };
  var smooth = { x: 0, y: 0 };
  var scroll = 0;
  var raf = null;
  var visible = true;

  function applyTheme(theme) {
    var light = theme === 'light';
    cardMat.color.setHex(light ? 0x121a17 : 0xe4ebe7);
    cardMat.opacity = light ? 0.86 : 0.8;
    edgeMat.color.setHex(light ? 0x1c47f5 : 0x88a4ff);
    edgeMat.opacity = light ? 0.34 : 0.42;
  }

  applyTheme(document.documentElement.getAttribute('data-theme') || 'light');

  document.addEventListener('vmd:theme', function (event) {
    applyTheme(event.detail);
    if (!raf) draw();
  });

  function draw() {
    var t = reduce ? 0 : clock.getElapsedTime();

    group.rotation.y = t * 0.045 + smooth.x * 0.55 + scroll * 0.00035;
    group.rotation.x = smooth.y * 0.2 + Math.min(scroll, 900) * 0.00012;
    inv.copy(group.quaternion).invert();

    var n;
    for (n = 0; n < COUNT; n++) {
      var node = nodes[n];
      node.pos.set(
        node.base.x + Math.sin(t * node.speed + node.phase) * node.amp,
        node.base.y + Math.cos(t * node.speed * 0.8 + node.phase) * node.amp,
        node.base.z + Math.sin(t * node.speed * 0.6 + node.phase) * node.amp * 0.8
      );
      dummy.position.copy(node.pos);
      dummy.quaternion.copy(inv).multiply(camera.quaternion);
      dummy.scale.setScalar(node.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;

    for (n = 0; n < pairs.length; n++) {
      var p0 = nodes[pairs[n][0]].pos;
      var p1 = nodes[pairs[n][1]].pos;
      var o = n * 6;
      edgePos[o] = p0.x;
      edgePos[o + 1] = p0.y;
      edgePos[o + 2] = p0.z;
      edgePos[o + 3] = p1.x;
      edgePos[o + 4] = p1.y;
      edgePos[o + 5] = p1.z;
    }
    edgeGeo.attributes.position.needsUpdate = true;

    camera.updateMatrixWorld();
    renderer.render(scene, camera);
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    smooth.x += (pointer.x - smooth.x) * 0.045;
    smooth.y += (pointer.y - smooth.y) * 0.045;
    draw();
  }

  function start() {
    if (raf || reduce || !visible || document.hidden) return;
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = null;
  }

  function resize() {
    var w = canvas.clientWidth;
    var h = canvas.clientHeight;
    if (!w || !h) return;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);

    var aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    group.position.x = aspect > 1.12 ? 2.7 : 0;
    camera.position.z = aspect < 1.05 ? 18.5 : aspect < 1.45 ? 15.5 : 13.2;

    if (!raf) draw();
  }

  resize();
  canvas.classList.add('is-ready');

  if (window.ResizeObserver) {
    new ResizeObserver(resize).observe(hero);
  } else {
    window.addEventListener('resize', resize);
  }

  if (reduce) {
    draw();
    return;
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) start();
        else stop();
      },
      { threshold: 0.02 }
    ).observe(hero);
  } else {
    start();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop();
    else start();
  });

  window.addEventListener(
    'scroll',
    function () {
      scroll = window.pageYOffset || document.documentElement.scrollTop || 0;
    },
    { passive: true }
  );

  hero.addEventListener(
    'pointermove',
    function (event) {
      var rect = hero.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    },
    { passive: true }
  );

  hero.addEventListener('pointerleave', function () {
    pointer.x = 0;
    pointer.y = 0;
  });
})();
