// Draws the dish with WebGL 2, or with a plain canvas where that is missing.
//
// Each frame has three steps. Every vessel is drawn into a texture as height,
// pulse and life, keeping the highest value where vessels meet, so branches
// melt into each other. One pass over the screen then lights that relief like
// wet, translucent tissue. Last come the drops of food.

const FIELDS = 10;
export const ROOM = 3;  // for the lobes of the heart, which are drawn like vessels
const ACROSS = 200;  // vessels or foods in one row of a data texture
const QUAD = `vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;`;
// Two triangles for each item. Its numbers are read from a texture, two at a
// time, which is far faster than one instance each on slow devices.
const PULL = `
uniform highp sampler2D items;
vec2 item(int i, int pair, int pairs) { return texelFetch(items, ivec2(i % ${ACROSS} * pairs + pair, i / ${ACROSS}), 0).xy; }
const vec2 CORNERS[6] = vec2[6](vec2(-1, -1), vec2(1, -1), vec2(-1, 1), vec2(-1, 1), vec2(1, -1), vec2(1, 1));
`;
const HEAD = `#version 300 es
precision highp float;
uniform vec2 size;    // pixels
uniform vec4 view;    // a, b, x0, y0 in pixels
uniform float scale;  // pixels in one dish unit
vec2 toScreen(vec2 p) { return vec2(view.x * p.x - view.y * p.y, view.y * p.x + view.x * p.y) + view.zw; }
vec4 toClip(vec2 p) { return vec4(p.x / size.x * 2.0 - 1.0, 1.0 - p.y / size.y * 2.0, 0.0, 1.0); }
`;

const VESSEL_VERTEX = `${HEAD}${PULL}uniform float pulse;
out vec2 at;
flat out vec2 a, b;
flat out vec4 w;
flat out float alive;
void main() {
  int i = gl_VertexID / 6;
  vec2 corner = CORNERS[gl_VertexID % 6];
  a = toScreen(item(i, 0, 5)); b = toScreen(item(i, 1, 5));
  vec2 glow = item(i, 3, 5) * pulse;
  w = vec4(max(item(i, 2, 5) * scale * (1.0 + 0.22 * glow), 0.55), glow);
  alive = item(i, 4, 5).x;
  vec2 along = b - a;
  float len = length(along);
  along = len > 0.001 ? along / len : vec2(1.0, 0.0);
  float pad = max(w.x, w.y) + 1.5;
  at = (a + b) * 0.5 + along * corner.x * (len * 0.5 + pad) + vec2(-along.y, along.x) * corner.y * pad;
  gl_Position = toClip(at);
}`;

const VESSEL_FRAGMENT = `${HEAD}
in vec2 at;
flat in vec2 a, b;
flat in vec4 w;
flat in float alive;
out vec4 relief;  // height, pulse, life, cover
void main() {
  vec2 ab = b - a;
  float t = clamp(dot(at - a, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
  float r = mix(w.x, w.y, t), d = distance(at, a + ab * t);
  float cover = clamp(r - d + 0.5, 0.0, 1.0);
  if (cover <= 0.0) discard;
  float height = sqrt(max(r * r - d * d, 0.0)) / (12.0 * scale);
  relief = vec4(height, mix(w.z, w.w, t) * cover, alive * cover, cover);
}`;

const SCREEN_VERTEX = `${HEAD}
out vec2 uv;
void main() { ${QUAD} uv = corner * 0.5 + 0.5; gl_Position = vec4(corner, 0.0, 1.0); }`;

// The tissue under the vessels. It is drawn once and kept.
const TISSUE_FRAGMENT = `${HEAD}
in vec2 uv;
uniform float seed;
out vec4 color;
vec2 hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i).x, hash(i + vec2(1, 0)).x, f.x), mix(hash(i + vec2(0, 1)).x, hash(i + vec2(1, 1)).x, f.x), f.y);
}
float cloud(vec2 p) {
  float v = 0.0, k = 0.5;
  for (int i = 0; i < 5; i++) { v += k * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; k *= 0.5; }
  return v;
}
// Distance to the nearest cell center, and to the wall between cells.
vec2 cells(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float near = 9.0, next = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = g + 0.15 + 0.7 * hash(i + g) - f;
    float d = length(o);
    if (d < near) { next = near; near = d; } else next = min(next, d);
  }
  return vec2(near, next - near);
}
void main() {
  vec2 p = vec2(uv.x, 1.0 - uv.y) * size / scale + seed;
  vec2 bend = vec2(cloud(p * 0.012), cloud(p * 0.012 + 40.0)) - 0.5;
  float broad = cloud(p * 0.005 + bend * 1.6);
  float fine = cloud(p * 0.05 + bend * 3.0);
  vec2 cell = cells(p * 0.075 + bend * 2.2);
  float wall = 1.0 - smoothstep(0.0, 0.2, cell.y);
  float nucleus = 1.0 - smoothstep(0.08, 0.24, cell.x);
  float fiber = pow(1.0 - abs(noise(p * vec2(0.011, 0.03) + bend * 9.0) * 2.0 - 1.0), 9.0);
  vec3 c = mix(vec3(0.80, 0.47, 0.41), vec3(0.97, 0.78, 0.69), smoothstep(0.22, 0.75, broad));
  c *= 0.90 + 0.2 * fine;
  c += wall * vec3(0.045, 0.035, 0.03) * (0.4 + broad);
  c -= nucleus * vec3(0.03, 0.06, 0.045);
  c += fiber * vec3(0.05, 0.045, 0.04);
  // Red capillary haze, too fine to see as vessels.
  float haze = pow(1.0 - abs(noise(p * 0.045 + bend * 7.0) * 2.0 - 1.0), 7.0);
  c -= haze * vec3(0.02, 0.09, 0.08) * smoothstep(0.7, 0.35, broad);
  color = vec4(c, fine);
}`;

const LIGHT_FRAGMENT = `${HEAD}
in vec2 uv;
uniform sampler2D relief, tissue;
uniform float pulse;
out vec4 color;
void main() {
  vec2 px = 1.0 / size;
  vec4 v = texture(relief, uv);
  float l = texture(relief, uv - vec2(px.x, 0.0)).r, r = texture(relief, uv + vec2(px.x, 0.0)).r;
  float d = texture(relief, uv - vec2(0.0, px.y)).r, u = texture(relief, uv + vec2(0.0, px.y)).r;
  vec2 slope = vec2(r - l, u - d) * 6.0;  // height over distance; both in pixels
  slope *= scale;
  vec3 n = normalize(vec3(-slope, 1.0));

  // Blurred copies: a soft shadow, and the flush of a pulse in the tissue around it.
  float lod = log2(scale) + 1.6;
  vec4 near = textureLod(relief, uv, lod), wide = textureLod(relief, uv, lod + 1.7);
  float shade = textureLod(relief, uv + vec2(-1.6, 2.6) * scale * px, lod).a;

  // The tissue, bent a little where a round vessel lies in it.
  vec4 t = texture(tissue, uv + n.xy * v.a * 5.0 * scale * px);
  vec3 c = t.rgb;
  c *= 1.0 - vec3(0.16, 0.30, 0.27) * shade * (1.0 - 0.6 * v.a);
  c *= 1.0 - vec3(0.02, 0.17, 0.15) * wide.a;

  // Light passing through blood loses its green and blue. Thicker is darker.
  float thick = v.r * 12.0;
  float alive = clamp(v.b / max(v.a, 0.01), 0.0, 1.0);
  vec3 absorb = mix(vec3(0.42, 0.62, 0.80), vec3(0.17, 0.92, 0.80), alive);
  vec3 through = c * exp(-absorb * (0.55 + thick * 0.62));
  through += vec3(0.20, 0.018, 0.03) * alive * (1.0 - exp(-thick * 0.5));  // light scattered back
  float rim = 1.0 - n.z;
  through *= 1.0 - 0.30 * rim * rim;
  float glow = v.g;
  through = mix(through, vec3(1.0, 0.34, 0.20) * (0.62 + 0.5 * n.z), min(glow * 0.80, 0.85));
  c = mix(c, through, v.a * mix(0.5, 1.0, alive) * smoothstep(0.0, 0.25, alive + 0.02));

  c += vec3(0.50, 0.12, 0.05) * (near.g * 0.55 + wide.g * 0.9) * (1.0 - 0.7 * v.a);

  // Wet highlights, broken up by the grain of the tissue.
  vec3 light = normalize(vec3(-0.45, 0.62, 0.75));
  float shine = max(dot(n, normalize(light + vec3(0.0, 0.0, 1.0))), 0.0);
  float wet = smoothstep(0.3, 0.6, t.a);
  c += vec3(1.0, 0.90, 0.84) * (pow(shine, 70.0) * 0.55 * (0.35 + wet) + pow(shine, 12.0) * 0.07)
     * v.a * smoothstep(0.5, 2.2, thick) * (0.35 + 0.65 * alive);

  // The microscope's lamp: bright in the middle, falling off to the edge.
  vec2 q = (uv - vec2(0.5, 0.54)) * vec2(1.0, 1.0);
  float fall = dot(q, q);
  c *= mix(vec3(1.06, 1.04, 1.02), vec3(0.50, 0.32, 0.34), smoothstep(0.05, 0.62, fall));
  color = vec4(c, 1.0);
}`;

const FOOD_VERTEX = `${HEAD}${PULL}out vec2 at;
flat out vec2 kind;
void main() {
  int i = gl_VertexID / 6;
  vec2 corner = CORNERS[gl_VertexID % 6];
  vec4 food = vec4(item(i, 0, 2), item(i, 1, 2));  // x, y, how much is left, from a visitor
  kind = vec2(food.w, min(food.z * 3.0, 1.0));
  float r = (food.w > 0.5 ? 2.0 + 4.6 * sqrt(food.z) : 1.5) * scale;
  at = corner * 2.6;
  gl_Position = toClip(toScreen(food.xy) + at * vec2(1.0, -1.0) * r);
}`;

const FOOD_FRAGMENT = `${HEAD}
in vec2 at;
flat in vec2 kind;
out vec4 color;
void main() {
  float d = length(at);
  float body = 1.0 - smoothstep(0.86, 1.06, d);
  float halo = exp(-d * d * 0.9) * 0.55 * kind.x;
  float shadow = (1.0 - smoothstep(0.5, 1.7, length(at - vec2(0.25, -0.4)))) * 0.28 * kind.x;
  float z = sqrt(max(1.0 - d * d, 0.0));
  vec3 yolk = mix(vec3(0.86, 0.52, 0.16), vec3(1.0, 0.86, 0.47), z);
  yolk += pow(max(1.0 - length(at - vec2(-0.34, 0.40)) * 2.2, 0.0), 1.5) * 0.9;
  float solid = body * mix(0.6, 0.92, kind.x);
  vec3 c = yolk * solid + (vec3(1.0, 0.80, 0.42) * halo + vec3(0.25, 0.05, 0.05) * shadow) * (1.0 - solid);
  color = vec4(c, solid + (halo * 0.55 + shadow) * (1.0 - solid)) * kind.y;
}`;

export function createPainter(canvas, limits) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
  return gl ? glPainter(canvas, gl, limits) : plainPainter(canvas);
}

/** The heart is a little cluster of lobes around the first vessel. */
function heartLobes(data, pulse) {
  const x = data[2], y = data[3], beat = data[7] * pulse, r = data[5] * (1.25 + 0.22 * beat);
  const lobe = (dx, dy, k) => [x, y, x + dx * r, y + dy * r, r, r * k, beat, beat, 1, 0];
  return new Float32Array([...lobe(0.75, -0.35, 0.95), ...lobe(-0.7, -0.45, 0.85), ...lobe(0.05, 0.85, 0.8)]);
}

function glPainter(canvas, gl, limits) {
  let p, target, size, quality = 1, layout;
  const pace = { last: 0, sum: 0, frames: 0, tried: 0, before: 1, done: false };

  function program(vertex, fragment) {
    const it = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(it, shader);
    }
    gl.linkProgram(it);
    if (!gl.getProgramParameter(it, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(gl.getProgramInfoLog(it) || "A shader did not compile");
    }
    const at = {};
    for (const name of ["size", "view", "scale", "pulse", "seed", "relief", "tissue", "items"]) at[name] = gl.getUniformLocation(it, name);
    return { it, at };
  }

  /** A texture that holds the numbers for up to `limit` items. */
  function store(limit, fields) {
    const it = gl.createTexture(), rows = Math.ceil(limit / ACROSS);
    gl.bindTexture(gl.TEXTURE_2D, it);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG32F, ACROSS * fields / 2, rows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return { it, fields };
  }

  function setUp() {
    p = {
      vessel: program(VESSEL_VERTEX, VESSEL_FRAGMENT),
      tissue: program(SCREEN_VERTEX, TISSUE_FRAGMENT),
      light: program(SCREEN_VERTEX, LIGHT_FRAGMENT),
      food: program(FOOD_VERTEX, FOOD_FRAGMENT),
      vessels: store(limits.vessels, FIELDS),
      foods: store(limits.foods, 4),
      blank: gl.createVertexArray(),
      deep: !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float"),
    };
    target = null;
  }

  function texture(w, h, format, levels) {
    const it = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, it);
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, it, 0);
    return { it, frame };
  }

  function use({ it, at }) {
    const { view } = layout, k = size.k;
    gl.useProgram(it);
    gl.uniform2f(at.size, size.w, size.h);
    gl.uniform4f(at.view, view.a * k, view.b * k, view.x0 * k, view.y0 * k);
    gl.uniform1f(at.scale, view.scale * k);
  }

  /** Makes the textures for the current size, and draws the tissue once. */
  function allocate() {
    const k = Math.min(devicePixelRatio || 1, 2) * quality;
    size = { k, w: Math.max(Math.round(layout.w * k), 1), h: Math.max(Math.round(layout.h * k), 1) };
    canvas.width = size.w;
    canvas.height = size.h;
    if (target) for (const old of [target.relief, target.tissue]) {
      gl.deleteTexture(old.it);
      gl.deleteFramebuffer(old.frame);
    }
    const levels = Math.min(8, Math.floor(Math.log2(Math.max(size.w, size.h))) + 1);
    target = { relief: texture(size.w, size.h, p.deep ? gl.RGBA16F : gl.RGBA8, levels), tissue: texture(size.w, size.h, gl.RGBA8, 1) };
    gl.viewport(0, 0, size.w, size.h);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(p.blank);
    use(p.tissue);
    gl.uniform1f(p.tissue.at.seed, layout.plan.seed % 977);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function drawAll({ it, fields }, items, count) {
    const width = ACROSS * fields / 2, rows = Math.ceil(count / ACROSS);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, it);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, rows, gl.RG, gl.FLOAT, items.all);
    gl.bindVertexArray(p.blank);
    gl.drawArrays(gl.TRIANGLES, 0, count * 6);
  }

  /** Draws fewer pixels on a device that can't keep up, as long as that helps. */
  function keepUp(now) {
    const took = Math.min(now - pace.last, 500);
    pace.last = now;
    pace.sum += took;
    if (++pace.frames < 40) return;
    const average = pace.sum / pace.frames;
    Object.assign(pace, { sum: 0, frames: 0 });
    if (pace.tried && average > pace.tried * 0.92) {
      quality = pace.before;
      pace.done = true;
      allocate();
    } else if (average > 24 && !pace.done && quality * Math.min(devicePixelRatio || 1, 2) > 0.8) {
      Object.assign(pace, { tried: average, before: quality });
      quality *= 0.8;
      allocate();
    } else pace.tried = 0;
  }

  canvas.addEventListener("webglcontextlost", e => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => { setUp(); allocate(); });
  setUp();

  return {
    resize(w, h, view, plan) {
      layout = { w, h, view, plan };
      if (!gl.isContextLost()) allocate();
    },
    draw(vessels, foods, showPulse, now) {
      if (gl.isContextLost()) return;
      keepUp(now);
      const pulse = showPulse ? 1 : 0;

      gl.bindFramebuffer(gl.FRAMEBUFFER, target.relief.frame);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.MAX);
      use(p.vessel);
      gl.uniform1f(p.vessel.at.pulse, pulse);
      vessels.all.set(heartLobes(vessels.data, pulse), vessels.count * FIELDS);
      drawAll(p.vessels, vessels, vessels.count + ROOM);
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, target.tissue.it);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, target.relief.it);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindVertexArray(p.blank);
      use(p.light);
      gl.uniform1i(p.light.at.relief, 0);
      gl.uniform1i(p.light.at.tissue, 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (!foods.count) return;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      use(p.food);
      drawAll(p.foods, foods, foods.count);
      gl.disable(gl.BLEND);
    },
  };
}

/** A simpler picture for browsers without WebGL 2. */
function plainPainter(canvas) {
  const pen = canvas.getContext("2d");
  let layout;
  return {
    resize(w, h, view, plan) {
      layout = { w, h, view, plan };
      canvas.width = w;
      canvas.height = h;
    },
    draw(vessels, foods, showPulse) {
      const { w, h, view } = layout, d = vessels.data;
      const lamp = pen.createRadialGradient(w / 2, h * 0.46, 0, w / 2, h * 0.46, Math.hypot(w, h) * 0.6);
      lamp.addColorStop(0, "#f0bfad");
      lamp.addColorStop(0.6, "#d99383");
      lamp.addColorStop(1, "#8a4245");
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.fillStyle = lamp;
      pen.fillRect(0, 0, w, h);
      pen.setTransform(view.a, view.b, -view.b, view.a, view.x0, view.y0);
      pen.lineCap = "round";
      for (let i = 0; i < vessels.count; i++) {
        const o = i * FIELDS, glow = showPulse ? d[o + 7] : 0;
        const r = d[o + 5] * (1 + 0.22 * glow) * (i ? 1 : 1.7);
        pen.strokeStyle = `rgb(${150 + 100 * glow} ${24 + 60 * glow} ${38 + 20 * glow} / ${0.85 * d[o + 8]})`;
        pen.lineWidth = r * 2;
        pen.beginPath();
        pen.moveTo(d[o], d[o + 1]);
        pen.lineTo(d[o + 2], d[o + 3]);
        pen.stroke();
      }
      pen.fillStyle = "#ffdc82";
      for (let i = 0; i < foods.count; i++) {
        const [x, y, left, mine] = foods.data.subarray(i * 4, i * 4 + 4);
        pen.beginPath();
        pen.arc(x, y, mine ? 2 + 4.6 * Math.sqrt(left) : 1.4, 0, 7);
        pen.fill();
      }
    },
  };
}
