/* Bandwave's line renderer, ported from its DirectX 11 code to WebGL:
   line_pipeline.hpp (the line shader and dithering), stage_chain.hpp (the glow) and editor_chain.hpp (fills).
   Positions are in CSS pixels, colours are premultiplied. */
function createLines(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
  if (!gl) return null;

  const LINE_VS = `
    attribute vec2 p; attribute vec3 e; attribute vec4 c;
    uniform vec2 size;
    varying vec2 at; varying vec3 edge; varying vec4 colour;
    void main() { at = p; edge = e; colour = c; gl_Position = vec4(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2., 0., 1.); }`;
  // A line has blurred edges, at least 0.8 pixels each way. With the app's one-pixel edges a thin line got brighter
  // and dimmer as it slid between pixels, and moving waves shimmered.
  // Everything also fades out near the top and bottom (fade), and near the left and right (side).
  const LINE_FS = `
    precision highp float;
    varying vec2 at; varying vec3 edge; varying vec4 colour;
    uniform vec3 fade; uniform vec3 side;
    float upTo(float x) { return 1. / (1. + exp(clamp(-1.7 * x, -40., 40.))); } // the area under a bell curve
    void main() {
      float cover = upTo((edge.y - edge.x) / edge.z) - upTo((-edge.y - edge.x) / edge.z);
      if (fade.z > 0.) cover *= clamp((at.y - fade.x) / fade.z, 0., 1.) * clamp((fade.y - at.y) / fade.z, 0., 1.);
      if (side.z > 0.) cover *= clamp((at.x - side.x) / side.z, 0., 1.) * clamp((side.y - at.x) / side.z, 0., 1.);
      gl_FragColor = colour * cover;
    }`;
  const FULL_VS = 'attribute vec2 p; varying vec2 uv; void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';
  const BLUR_FS = `
    precision highp float;
    varying vec2 uv; uniform sampler2D image; uniform vec2 stride; uniform float deviation;
    void main() {
      float sum = 0., total = 0.;
      for (int i = -10; i <= 10; i++) {
        float x = float(i), w = exp(-x * x / (2. * deviation * deviation));
        sum += texture2D(image, uv + stride * x).a * w; total += w;
      }
      gl_FragColor = vec4(sum / total);
    }`;
  // A tight halo and a wide bloom in the music's colour, eased to black at the top and bottom.
  const GLOW_FS = `
    precision highp float;
    varying vec2 uv; uniform sampler2D halo, bloom; uniform vec4 colour; uniform vec4 stage; uniform vec2 fades;
    float shade(float t) { t = clamp(t, 0., 1.); return t < .55 ? t / .55 * .6 : .6 + (t - .55) / .45 * .4; }
    void main() {
      vec2 inside = (uv * stage.xy + stage.z) / (stage.xy + 2. * stage.z);
      float glow = min(1., min(1., texture2D(halo, inside).a * 3.4) + min(1., texture2D(bloom, inside).a * 1.24));
      float y = (1. - uv.y) * stage.y;
      gl_FragColor = vec4(colour.rgb * colour.a * glow * (1. - shade(1. - y / fades.x)) * (1. - shade(1. - (stage.y - y) / fades.y)), 1.);
    }`;
  // About one step of noise, added in one pass and taken away in another, so dark gradients don't show bands.
  const GRAIN_FS = `
    precision highp float;
    uniform float seed;
    float noise(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    void main() { gl_FragColor = vec4(vec3(noise(gl_FragCoord.xy + seed) * 1.5 / 255.), 0.); }`;

  let programs, buffer, quad, halo, bloom, strokes;
  let data = new Float32Array(1 << 17), used = 0;

  function program(vs, fs, attributes) {
    const id = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(id, shader);
    });
    attributes.forEach((name, i) => gl.bindAttribLocation(id, i, name));
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(id));
    const uniforms = {};
    for (let i = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const { name } = gl.getActiveUniform(id, i);
      uniforms[name] = gl.getUniformLocation(id, name);
    }
    return { id, ...uniforms };
  }
  function surface() {
    const texture = gl.createTexture(), frame = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    return { texture, frame, w: 0, h: 0 };
  }
  function fit(target, w, h) {
    w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h));
    if (target.w === w && target.h === h) return;
    Object.assign(target, { w, h });
    gl.bindTexture(gl.TEXTURE_2D, target.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.texture, 0);
  }
  function setUp() {
    programs = {
      line: program(LINE_VS, LINE_FS, ['p', 'e', 'c']),
      blur: program(FULL_VS, BLUR_FS, ['p']),
      glow: program(FULL_VS, GLOW_FS, ['p']),
      grain: program(FULL_VS, GRAIN_FS, ['p']),
    };
    buffer = gl.createBuffer();
    quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    strokes = surface();
    halo = [surface(), surface()];
    bloom = [surface(), surface()];
    gl.enableVertexAttribArray(0);
  }
  setUp();
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', setUp);

  function vertex(x, y, across, half, soft, [r, g, b, a]) {
    if (used + 9 > data.length) { const more = new Float32Array(data.length * 2); more.set(data); data = more; }
    data[used++] = x; data[used++] = y; data[used++] = across; data[used++] = half; data[used++] = soft;
    data[used++] = r; data[used++] = g; data[used++] = b; data[used++] = a;
  }
  // One line as a strip of quads, offset along its normal. points: [x, y, x, y, ...]
  function line(points, half, soft, colour, scale, dx = 0, dy = 0) {
    const n = points.length / 2;
    if (n < 2 || colour[3] <= 0) return;
    half *= scale;
    const blur = Math.max(0.8, soft * scale * 0.29), reach = half + blur * 3.5; // 0.29: the same spread as the app's straight ramp
    let lx, ly, rx, ry;
    for (let k = 0; k < n; k++) {
      const a = Math.max(0, k - 1) * 2, b = Math.min(n - 1, k + 1) * 2;
      const tx = points[b] - points[a], ty = points[b + 1] - points[a + 1], length = Math.hypot(tx, ty) || 1;
      const x = (points[k * 2] + dx) * scale, y = (points[k * 2 + 1] + dy) * scale, nx = -ty / length * reach, ny = tx / length * reach;
      if (k) {
        vertex(lx, ly, -reach, half, blur, colour); vertex(rx, ry, reach, half, blur, colour); vertex(x - nx, y - ny, -reach, half, blur, colour);
        vertex(rx, ry, reach, half, blur, colour); vertex(x + nx, y + ny, reach, half, blur, colour); vertex(x - nx, y - ny, -reach, half, blur, colour);
      }
      lx = x - nx; ly = y - ny; rx = x + nx; ry = y + ny;
    }
  }
  // The area between a line and the height `to`, from one colour at the line to another at the far end.
  function fill(points, to, near, far, scale) {
    for (let k = 0; k + 3 < points.length; k += 2) {
      const x0 = points[k] * scale, y0 = points[k + 1] * scale, x1 = points[k + 2] * scale, y1 = points[k + 3] * scale, y = to * scale;
      vertex(x0, y0, 0, 1e5, 1, near); vertex(x1, y1, 0, 1e5, 1, near); vertex(x0, y, 0, 1e5, 1, far);
      vertex(x1, y1, 0, 1e5, 1, near); vertex(x1, y, 0, 1e5, 1, far); vertex(x0, y, 0, 1e5, 1, far);
    }
  }
  function flush(target, w, h, fade = [0, 0, 0], side = [0, 0, 0]) {
    if (!used) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, w, h);
    gl.useProgram(programs.line.id);
    gl.uniform2f(programs.line.size, w, h);
    gl.uniform3fv(programs.line.fade, fade);
    gl.uniform3fv(programs.line.side, side);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, used), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 36, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 8);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 36, 20);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, used / 9);
    gl.disable(gl.BLEND);
    used = 0;
  }
  function full(p, target, x, y, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(x, y, w, h);
    gl.useProgram(p.id);
    gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  function blur(from, [half, done], deviation) {
    [[from, half, 1 / half.w, 0], [half, done, 0, 1 / half.h]].forEach(([source, target, x, y]) => {
      full(programs.blur, target.frame, 0, 0, target.w, target.h);
      gl.bindTexture(gl.TEXTURE_2D, source.texture);
      gl.uniform2f(programs.blur.stride, x, y);
      gl.uniform1f(programs.blur.deviation, deviation);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }

  return {
    // Matches the canvas to the screen's own pixels, and clears it to black. The page shows this window larger or
    // smaller than its layout (zoom), and lines resized afterwards would shimmer as they move. Returns the scale.
    begin(width, height, zoom) {
      const scale = Math.min(3, (devicePixelRatio || 1) * zoom), w = Math.round(width * scale), h = Math.round(height * scale);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return scale;
    },
    line, fill,
    draw(scale, { top = 0, bottom = 0, fade = 0, left = 0, right = 0, side = 0 } = {}) {
      flush(null, canvas.width, canvas.height, [top * scale, bottom * scale, fade * scale], [left * scale, right * scale, side * scale]);
    },
    // The lines' union, blurred twice and tinted. The lines are white and the faintest go first, so crossings can't flare.
    glow(lines, weights, { width, height, top, pad, fades }, colour, scale) {
      const small = scale / 2, w = width + 2 * pad, h = height + 2 * pad;
      fit(strokes, w * small, h * small);
      halo.forEach((target) => fit(target, w * small / 2, h * small / 2));
      bloom.forEach((target) => fit(target, w * small / 8, h * small / 8));
      gl.bindFramebuffer(gl.FRAMEBUFFER, strokes.frame);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      weights.map((weight, i) => [weight, i]).sort((a, b) => a[0] - b[0]).forEach(([weight, i]) => line(lines[i], 1.5, 0, [weight, weight, weight, weight], small, pad, pad - top));
      flush(strokes.frame, strokes.w, strokes.h);
      blur(strokes, halo, 5 * small / 2);
      blur(halo[1], bloom, 23.5 * small / 8);
      const p = programs.glow;
      full(p, null, 0, canvas.height - Math.round((top + height) * scale), Math.round(width * scale), Math.round(height * scale));
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bloom[1].texture);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, halo[1].texture);
      gl.uniform1i(p.halo, 0); gl.uniform1i(p.bloom, 1);
      gl.uniform4fv(p.colour, colour);
      gl.uniform4f(p.stage, width, height, pad, 0);
      gl.uniform2fv(p.fades, fades);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dither() {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      [gl.FUNC_ADD, gl.FUNC_REVERSE_SUBTRACT].forEach((equation, i) => {
        gl.blendEquation(equation);
        full(programs.grain, null, 0, 0, canvas.width, canvas.height);
        gl.uniform1f(programs.grain.seed, 37.31 * (i + 1)); // the same noise every frame, so it never flickers
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      });
      gl.disable(gl.BLEND);
    },
  };
}
