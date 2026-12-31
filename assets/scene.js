// BS VYNE — lightweight WebGL orbit enhancement with a CSS-first fallback.
(() => {
  'use strict';

  const host = document.querySelector('.phoenix-stage');
  if (!host || !('WebGLRenderingContext' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'phoenix-webgl';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'absolute', inset: '0', width: '100%', height: '100%',
    zIndex: '1', pointerEvents: 'none'
  });

  let gl;
  try {
    gl = canvas.getContext('webgl', {
      alpha: true, antialias: false, powerPreference: 'low-power'
    });
  } catch (_) {
    return; // CSS orbit animation remains visible.
  }
  if (!gl) return;
  host.prepend(canvas);

  const cleanup = () => {
    if (canvas.isConnected) canvas.remove();
  };
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cleanup(); // Preserve the CSS-only visual fallback.
  }, { once: true });

  const vertexSource = `
    attribute vec3 position;
    uniform mat4 transform;
    void main() {
      gl_Position = transform * vec4(position, 1.0);
      gl_PointSize = 2.0;
    }
  `;
  const fragmentSource = `
    precision mediump float;
    uniform vec4 tint;
    void main() { gl_FragColor = tint; }
  `;

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };

  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    cleanup();
    return;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    cleanup();
    return;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    cleanup();
    return;
  }

  gl.useProgram(program);
  const buffer = gl.createBuffer();
  const position = gl.getAttribLocation(program, 'position');
  const transform = gl.getUniformLocation(program, 'transform');
  const tint = gl.getUniformLocation(program, 'tint');
  if (!buffer || position < 0 || !transform || !tint) {
    if (buffer) gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    cleanup();
    return;
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.DEPTH_TEST);

  const perspective = (fov, aspect, near, far) => {
    const q = 1 / Math.tan(fov / 2);
    const nf = 1 / (near - far);
    return [
      q / aspect, 0, 0, 0, 0, q, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ];
  };
  const multiply = (a, b) => {
    const out = new Array(16);
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 4; row++) {
        out[col * 4 + row] =
          a[row] * b[col * 4] + a[4 + row] * b[col * 4 + 1] +
          a[8 + row] * b[col * 4 + 2] + a[12 + row] * b[col * 4 + 3];
      }
    }
    return out;
  };
  const rotate = (x, y, z) => {
    const cx = Math.cos(x), sx = Math.sin(x);
    const cy = Math.cos(y), sy = Math.sin(y);
    const cz = Math.cos(z), sz = Math.sin(z);
    return [
      cy * cz, cy * sz, -sy, 0,
      sx * sy * cz - cx * sz, sx * sy * sz + cx * cz, sx * cy, 0,
      cx * sy * cz + sx * sz, cx * sy * sz - sx * cz, cx * cy, 0,
      0, 0, 0, 1
    ];
  };
  const translate = z => [
    1, 0, 0, 0, 0, 1, 0, 0,
    0, 0, 1, 0, 0, 0, z, 1
  ];

  const rings = [
    { radius: 2.05, color: [0.86, 0.12, 0.20, 0.58] },
    { radius: 2.45, color: [0.78, 0.83, 0.92, 0.38] },
    { radius: 1.72, color: [0.95, 0.45, 0.48, 0.44] }
  ];
  const ringData = rings.map(ring => {
    const points = [];
    for (let i = 0; i < 240; i++) {
      const angle = (i / 240) * Math.PI * 2;
      points.push(
        Math.cos(angle) * ring.radius,
        Math.sin(angle) * ring.radius * 0.48,
        Math.sin(angle * 2) * 0.06
      );
    }
    return new Float32Array(points);
  });

  const particles = new Float32Array(120 * 3);
  for (let i = 0; i < 120; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 2 + Math.random() * 1.25;
    particles[i * 3] = Math.cos(angle) * radius;
    particles[i * 3 + 1] = (Math.random() - 0.5) * 3.6;
    particles[i * 3 + 2] = Math.sin(angle) * radius * 0.45;
  }

  let width = 1, height = 1, raf = 0, visible = true;
  let elapsed = 0, lastFrame = 0, pointerX = 0, pointerY = 0;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(resize);
    observer.observe(host);
  } else {
    window.addEventListener('resize', resize, { passive: true });
  }
  resize();

  host.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const rect = host.getBoundingClientRect();
    pointerX = (event.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    pointerY = (event.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
  }, { passive: true });

  const draw = (data, color, mode) => {
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
    gl.uniform4fv(tint, color);
    gl.drawArrays(mode, 0, data.length / 3);
  };

  const frame = now => {
    if (!visible || document.hidden) {
      raf = 0;
      return;
    }
    // Cap this decorative layer at 30fps to reduce mobile GPU/battery use.
    if (now - lastFrame >= 33) {
      lastFrame = now;
      elapsed += 0.006;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const projection = perspective(0.68, width / height, 0.1, 30);
      const rotation = rotate(
        0.08 + pointerY * 0.12,
        elapsed * 0.2 + pointerX * 0.16,
        Math.sin(elapsed * 0.3) * 0.08
      );
      const matrix = multiply(projection, multiply(translate(-7.8), rotation));
      gl.uniformMatrix4fv(transform, false, new Float32Array(matrix));
      rings.forEach((ring, index) => draw(ringData[index], ring.color, gl.LINE_LOOP));
      draw(particles, [0.9, 0.91, 0.98, 0.52], gl.POINTS);
    }
    raf = requestAnimationFrame(frame);
  };

  const start = () => {
    if (visible && !document.hidden && !raf) {
      lastFrame = 0;
      raf = requestAnimationFrame(frame);
    }
  };
  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      if (visible) start();
      else stop();
    }, { threshold: 0.02 });
    observer.observe(host);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });
  start();

  // Interactive 3D stage: pointer parallax on desktop, drag rotation on touch.
  const hero = host.closest('.hero');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  let dragging = false, startX = 0, startY = 0, dragX = 0, dragY = 0;
  let baseX = 0, baseY = 0;
  const applyStagePose = () => {
    host.style.setProperty('--tilt-x', (baseX + dragY).toFixed(2) + 'deg');
    host.style.setProperty('--tilt-y', (baseY + dragX).toFixed(2) + 'deg');
  };
  host.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragging = true;
    startX = event.clientX;
    startY = event.clientY;
    host.classList.add('is-dragging');
    if (host.setPointerCapture) host.setPointerCapture(event.pointerId);
  }, { passive: true });
  host.addEventListener('pointermove', event => {
    const rect = host.getBoundingClientRect();
    pointerX = (event.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    pointerY = (event.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    host.style.setProperty('--pointer-x', (pointerX * 100 + 50).toFixed(1) + '%');
    host.style.setProperty('--pointer-y', (pointerY * 100 + 50).toFixed(1) + '%');
    if (dragging) {
      dragX = Math.max(-16, Math.min(16, (event.clientX - startX) * 0.12));
      dragY = Math.max(-12, Math.min(12, (event.clientY - startY) * -0.10));
      applyStagePose();
    } else if (finePointer) {
      baseX = Math.max(-7, Math.min(7, -pointerY * 12));
      baseY = Math.max(-9, Math.min(9, pointerX * 16));
      applyStagePose();
    }
  }, { passive: true });
  const releaseStage = () => {
    dragging = false;
    dragX = 0;
    dragY = 0;
    baseX = 0;
    baseY = 0;
    host.classList.remove('is-dragging');
    applyStagePose();
  };
  host.addEventListener('pointerup', releaseStage, { passive: true });
  host.addEventListener('pointercancel', releaseStage, { passive: true });
  host.addEventListener('lostpointercapture', releaseStage, { passive: true });
  host.addEventListener('pointerleave', () => {
    if (!dragging) {
      baseX = 0;
      baseY = 0;
      applyStagePose();
      host.style.setProperty('--pointer-x', '50%');
      host.style.setProperty('--pointer-y', '50%');
    }
  }, { passive: true });

  // Keep the decorative WebGL layer responsive without running it off-screen.
  host.setAttribute('aria-label', 'Interactive 3D BS VYNE phoenix emblem. Drag to rotate.');
})();