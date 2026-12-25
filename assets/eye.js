// The eye of the app, on the page: the drawing of Eye.msl moved from Metal to WebGL, and the light of EyeOverlay.swift.
// It works only in its own theme, and only while the top of the page is in sight.
(() => {
  "use strict";
  const { where, screen, state, people, on, isCalm } = window.lanternkin;
  const root = document.documentElement;
  const [hero, air, picture, party] = ["hero", "air", "eye", "party"].map((id) => document.getElementById(id));
  const UNIT = 78 * 1.22, HEIGHT_ON_PHONE = 108;

  const vertex = `#version 300 es
out vec2 place;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  place = corner;
  gl_Position = vec4(corner.x * 2.0 - 1.0, 1.0 - corner.y * 2.0, 0.0, 1.0);
}`;
  const fragment = `#version 300 es
precision highp float;
in vec2 place;
out vec4 result;
uniform vec2 size;
uniform float unit, time, lift;
uniform vec2 gaze;
uniform sampler2D clouds;
float noise(float x, float y) { return texture(clouds, vec2(x, y)).r; }
float saturate(float x) { return clamp(x, 0.0, 1.0); }
void main() {
  vec2 position = place * size;
  float u = (position.x - size.x * 0.5) / unit;
  float v = (position.y - size.y * 0.52) / unit;
  float au = abs(u), av = abs(v);
  float lid = au < 1.0 ? 0.45 * lift * pow(1.0 - u * u, 0.85) : 0.0;
  float d = au < 1.0 ? av - lid : length(vec2(au - 1.0, v));
  float warm = 0.0, alpha = 0.0, dark = 1.0;
  float inside = saturate(0.5 - d / 0.022);
  if (inside > 0.0) {
    float dx = u - gaze.x - (noise(time * 0.05, 0.3) - 0.5) * 0.03;
    float dy = v - gaze.y;
    float r = length(vec2(dx, dy * 1.2));
    float turn = atan(dy, dx) / 6.283185307;
    float fibre = noise(turn * 3.0, r * 0.3 - time * 0.035) * 0.65 + noise(turn * 7.0, r * 0.12 + time * 0.02) * 0.35;
    warm = max(0.2, 1.12 - r + (fibre - 0.5) * 1.15);
    warm *= 0.5 + 0.5 * saturate(-d / 0.15);
    float slit = abs(dx) - 0.08 * (1.0 - (dy / 0.37) * (dy / 0.37));
    warm += exp(-max(0.0, slit) * 20.0) * 0.42;
    dark = saturate(slit / 0.022);
    alpha = 1.0;
  }
  if (inside < 1.0) {
    float up = saturate(0.5 - v * 5.0);
    float lick = noise(u * 0.5 + 0.13, d * 0.5 - time * 0.2) * 0.6 + noise(u * 1.3, d * 0.9 - time * 0.34) * 0.4;
    float away = max(0.0, d);
    float edge = saturate((1.56 - au) * 4.0) * saturate((1.0 - av) * 5.0);
    float flame = max(0.0, ((lick - 0.3) * 2.3 * exp(-away * (8.0 - 3.4 * up)) + exp(-away * 17.0) * 0.55) * edge);
    warm = warm * inside + flame * (1.0 - inside);
    alpha = inside + saturate(flame * 1.7) * (1.0 - inside);
  }
  vec3 fire = vec3(saturate(warm * 2.1 + 0.08), pow(saturate(warm * 1.25 - 0.2), 1.15), saturate(warm * 1.5 - 1.05)) * dark;
  result = vec4(fire * alpha, alpha);
}`;

  /** Clouds that repeat at the edges: the same numbers as in the app. */
  function makeClouds() {
    const side = 256, values = new Float32Array(side * side);
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [cells, strength] of [[8, 0.5], [16, 0.27], [32, 0.15], [64, 0.08]]) {
      const grid = Array.from({ length: cells * cells }, random);
      for (let y = 0; y < side; y++) {
        for (let x = 0; x < side; x++) {
          const [fx, fy] = [(x * cells) / side, (y * cells) / side];
          const [i, j] = [Math.floor(fx), Math.floor(fy)];
          const [a, b] = [fx - i, fy - j];
          const [sa, sb] = [a * a * (3 - 2 * a), b * b * (3 - 2 * b)];
          const [right, below] = [(i + 1) % cells, (j + 1) % cells];
          const top = grid[j * cells + i] * (1 - sa) + grid[j * cells + right] * sa;
          const bottom = grid[below * cells + i] * (1 - sa) + grid[below * cells + right] * sa;
          values[y * side + x] += strength * (top * (1 - sb) + bottom * sb);
        }
      }
    }
    return Uint8Array.from(values, (value) => Math.max(0, Math.min(255, value * 255)));
  }

  let drawing;
  function start() {
    const gl = picture.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, makeClouds());
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, name, gl.REPEAT);
    const at = Object.fromEntries(["size", "unit", "time", "gaze", "lift"].map((name) => [name, gl.getUniformLocation(program, name)]));
    return { gl, at };
  }

  // Without the graphics chip: an eye that does not burn, but looks.
  function plainEye(width, height, unit, look, lift) {
    const pen = picture.getContext("2d");
    if (!pen) return;
    const [x, y] = [width / 2, height * 0.52];
    pen.clearRect(0, 0, width, height);
    const fire = pen.createRadialGradient(x + look[0] * unit, y, 2, x, y, unit);
    [["0", "#FFE9A0"], [".4", "#FF9A1E"], ["1", "#8E2405"]].forEach(([stop, colour]) => fire.addColorStop(Number(stop), colour));
    pen.fillStyle = fire;
    pen.beginPath();
    pen.moveTo(x - unit, y);
    pen.quadraticCurveTo(x, y - unit * 0.9 * lift, x + unit, y);
    pen.quadraticCurveTo(x, y + unit * 0.9 * lift, x - unit, y);
    pen.fill();
    pen.fillStyle = "#120807";
    pen.beginPath();
    pen.ellipse(x + look[0] * unit, y + look[1] * unit, unit * 0.075, unit * 0.36 * lift, 0, 0, 7);
    pen.fill();
  }

  let isInSight = true, isRunning = false, last = 0, opened = 0, gaze = null, pointed = null, sizes = null;
  // During a pause of the phone the eye is half closed, over a ring: a picture, that does not move.
  const isEye = () => root.dataset.theme === "eye" && !state.isOwnerPaused;
  const sharp = () => Math.min(2, window.devicePixelRatio || 1);

  function measure() {
    const box = hero.getBoundingClientRect();
    const { left, top, scale } = screen();
    const unit = UNIT * scale;
    // Light spreads in a haze: half the pixels are enough, and four times cheaper.
    const haze = Math.min(1, sharp());
    sizes = { scale, unit, width: box.width, height: box.height, x: left - box.left + 195 * scale, y: top - box.top + HEIGHT_ON_PHONE * scale, haze };
    air.width = Math.round(box.width * haze);
    air.height = Math.round(box.height * haze);
    const [w, h] = [unit * 3.2, unit * 2.05];
    picture.width = Math.round(w * sharp());
    picture.height = Math.round(h * sharp());
    picture.style.cssText = `width:${w}px;height:${h}px;left:${sizes.x - w / 2}px;top:${sizes.y - h * 0.52}px`;
  }

  /** Whom it looks at: a figure of the table under the pointer, the person chosen on the phone, or one after the other. */
  function goal(seconds) {
    const box = hero.getBoundingClientRect();
    const inHero = ([x, y], light) => ({ x: x - box.left, y: y - box.top, light });
    if (pointed) {
      const figure = pointed.getBoundingClientRect();
      return inHero([figure.left + figure.width / 2, figure.top + figure.height * 0.6], 1);
    }
    const chosen = state.who && where(state.who);
    if (chosen) return inHero(chosen, 1);
    const lit = Object.keys(people).map(where).filter(Boolean);
    if (!lit.length) return { x: sizes.x, y: sizes.y + 200, light: 0 };
    return inHero(lit[isCalm() ? 0 : Math.floor(seconds / 5) % lit.length], 0.62);
  }

  function light(time) {
    const pen = air.getContext("2d");
    const { x, y, scale, haze } = sizes;
    pen.setTransform(haze, 0, 0, haze, 0, 0);
    pen.clearRect(0, 0, sizes.width, sizes.height);
    const radius = 215 * scale;
    const glow = pen.createRadialGradient(x, y, 20 * scale, x, y, radius);
    glow.addColorStop(0, "rgba(255,96,20,.34)");
    glow.addColorStop(1, "rgba(255,96,20,0)");
    pen.fillStyle = glow;
    pen.fillRect(x - radius, y - radius, radius * 2, radius * 2);

    const [dx, dy] = [gaze.x - x, gaze.y - y];
    const far = Math.hypot(dx, dy);
    if (gaze.light > 0.01 && far > 1) {
      const [nx, ny] = [-dy / far, dx / far];
      const beam = pen.createLinearGradient(x, y, gaze.x, gaze.y);
      beam.addColorStop(0, "rgba(255,170,80,0)");
      beam.addColorStop(0.3, `rgba(255,150,60,${0.05 * gaze.light})`);
      beam.addColorStop(1, `rgba(255,150,60,${0.034 * gaze.light})`);
      pen.fillStyle = beam;
      const angle = Math.atan2(ny, nx);
      // A longer beam opens more, as light does.
      const spread = scale * (1 + Math.max(0, far / scale - 420) / 700);
      for (let layer = 1; layer <= 16; layer++) {
        const [near, wide] = [layer * 0.5 * scale, layer * 2.8 * spread];
        pen.beginPath();
        pen.moveTo(x + nx * near, y + ny * near);
        pen.arc(gaze.x, gaze.y, wide, angle, angle + Math.PI, true);
        pen.lineTo(x - nx * near, y - ny * near);
        pen.closePath();
        pen.fill();
      }
    }
    for (let k = 0; k < 11; k++) {
      const speed = 0.5 + ((k * 7) % 10) / 14, from = ((k * 37) % 130) - 65;
      const rise = (k / 11 + time * 0.11 * speed) % 1;
      pen.fillStyle = `rgba(255,${Math.round(150 + 60 * (1 - rise))},80,${0.8 * Math.sin(rise * Math.PI)})`;
      pen.beginPath();
      pen.arc(x + (from + Math.sin(time * speed + from) * 7) * scale, y - (9 + rise * 86) * scale, (1.3 * speed + 0.3) * scale, 0, 7);
      pen.fill();
    }
  }

  function draw(time, lift) {
    drawing ??= start() ?? "plain";
    light(time);
    const [dx, dy] = [gaze.x - sizes.x, gaze.y - sizes.y];
    const far = Math.max(1, Math.hypot(dx, dy));
    const look = [(dx / far) * 0.3, (dy / far) * 0.1];
    if (drawing === "plain") { plainEye(picture.width, picture.height, sizes.unit * sharp(), look, lift); return; }
    const { gl, at } = drawing;
    gl.viewport(0, 0, picture.width, picture.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(at.size, sizes.unit * 3.2, sizes.unit * 2.05);
    gl.uniform1f(at.unit, sizes.unit);
    gl.uniform1f(at.time, time);
    gl.uniform1f(at.lift, lift);
    gl.uniform2f(at.gaze, look[0], look[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    if (!isEye() || !isInSight || document.hidden || isCalm()) { isRunning = false; return; }
    requestAnimationFrame(frame);
    if (now - last < 31) return;
    const passed = Math.min(0.2, (now - last) / 1000);
    last = now;
    const to = goal(now / 1000);
    gaze ??= to;
    const part = 1 - Math.exp(-passed * 5.8);
    for (const key of ["x", "y", "light"]) gaze[key] += (to[key] - gaze[key]) * part;
    // The lid opens when the theme is chosen, and at the end of a pause.
    const lift = 1 - (1 - Math.min(1, (now - opened) / 900)) ** 3;
    draw((now / 1000) % 6000, Math.max(0.02, lift));
  }

  function wake() {
    if (!isEye() || !isInSight) return;
    if (!sizes) measure();
    if (isCalm()) { gaze = goal(0); draw(2, 1); return; }
    if (isRunning) return;
    isRunning = true;
    requestAnimationFrame(frame);
  }

  let wasEye = false;
  function changeTheme() { // or the pause
    if (isEye() && !wasEye) { opened = performance.now(); gaze = null; sizes = null; }
    wasEye = isEye();
    wake();
  }
  document.addEventListener("themechange", changeTheme);
  document.addEventListener("visibilitychange", wake);
  on(() => { if (isEye() !== wasEye) changeTheme(); else if (isCalm()) wake(); });
  new ResizeObserver(() => { sizes = null; if (isEye()) { measure(); gaze = null; if (isCalm()) wake(); else gaze = goal(performance.now() / 1000); } }).observe(hero);
  new IntersectionObserver(([entry]) => { isInSight = entry.isIntersecting; wake(); }).observe(hero);

  const point = (figure) => { pointed = figure; if (isCalm()) wake(); };
  party.addEventListener("pointerover", (event) => { if (event.pointerType === "mouse") point(event.target.closest(".fighter")); });
  party.addEventListener("pointerleave", () => point(null));
  party.addEventListener("focusin", (event) => { if (event.target.matches(":focus-visible")) point(event.target.closest(".fighter")); });
  party.addEventListener("focusout", () => point(null));
  changeTheme();
})();
