// Passes input to the Blood code in plexus.wasm and draws what it reports.
import { createPainter, ROOM } from "./paint.js";
import { toSvg } from "./svg.js";

const VESSEL_FIELDS = 10, FOOD_FIELDS = 4;
const TICKS_A_SECOND = 60;
const $ = id => document.getElementById(id);
const canvas = $("dish");
const still = matchMedia("(prefers-reduced-motion: reduce)");

const { instance } = await WebAssembly.instantiateStreaming(fetch("plexus.wasm"));
const blood = instance.exports;
blood.__wasm_call_ctors?.();

/** A list of numbers in the Blood code's memory, read back after each `fill`. */
function table(limit, fields, write) {
  // Whole rows of 200, because the painter copies them that way.
  const length = Math.ceil(limit / 200) * 200 * fields, at = blood.blood_alloc(length * 4, 16) >>> 0;
  if (!at) throw new Error("Out of memory");
  return {
    count: 0, data: new Float32Array(), all: new Float32Array(),
    fill(dish) {
      this.count = write(dish, at, length);
      this.all = new Float32Array(blood.memory.buffer, at, length);
      this.data = this.all.subarray(0, this.count * fields);
    },
  };
}
const limits = { vessels: blood.plexus_vessel_limit() + ROOM, foods: blood.plexus_food_limit() };
const vessels = table(limits.vessels, VESSEL_FIELDS, blood.plexus_vessels);
const foods = table(limits.foods, FOOD_FIELDS, blood.plexus_foods);

let dish = 0n;          // the number the Blood code knows this dish by
let plan;               // { seed, width, height }
let view;               // how dish units map to the screen
let painter;
let tool = "feed";
let showPulse = !still.matches;

// ---- Seeds and links ----

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

/** A dish shaped like this screen. Small screens get a smaller dish, so vessels stay easy to see. */
function screenDish(seed) {
  const w = Math.max(innerWidth, 1), h = Math.max(innerHeight, 1);
  const area = Math.min(Math.max(w * h * 1.1, 480000), 1000000);
  const ratio = Math.min(Math.max(w / h, 0.4), 2.5);
  return { seed, width: Math.round(Math.sqrt(area * ratio)), height: Math.round(Math.sqrt(area / ratio)) };
}

/** Reads #seed=1a2b3c&dish=1200x800. Anything missing or odd is replaced. */
function readLink() {
  const q = new URLSearchParams(location.hash.slice(1));
  const seed = /^[0-9a-f]{1,8}$/i.test(q.get("seed") ?? "") ? parseInt(q.get("seed"), 16) : newSeed();
  const size = /^(\d{3,4})x(\d{3,4})$/.exec(q.get("dish") ?? "");
  if (size) {
    const width = +size[1], height = +size[2], area = width * height, ratio = width / height;
    if (area >= 400000 && area <= 1100000 && ratio > 0.35 && ratio < 2.8) return { seed, width, height };
  }
  return screenDish(seed);
}

const linkHash = () => `#seed=${plan.seed.toString(16)}&dish=${plan.width}x${plan.height}`;

function start(next) {
  if (dish) blood.plexus_free(dish);
  plan = next;
  dish = blood.plexus_new(plan.width, plan.height, plan.seed);
  blood.plexus_rate(dish, +$("rate").value);
  history.replaceState(null, "", linkHash());
  // Nobody meets an empty dish. With reduced motion most of the growing is already done.
  blood.plexus_step(dish, still.matches ? 1200 : 240);
  resize();
}

// ---- View ----

/** Fits the dish to the screen, turned a quarter if that fills it better. */
function resize() {
  const w = innerWidth, h = innerHeight;
  const turned = (plan.width > plan.height) !== (w > h) && Math.abs(Math.log(plan.width / plan.height)) > 0.2;
  const [dw, dh] = turned ? [plan.height, plan.width] : [plan.width, plan.height];
  const scale = Math.min(w / dw, h / dh);
  const [a, b] = turned ? [0, scale] : [scale, 0];
  // screen = (a·x - b·y + x0, b·x + a·y + y0)
  view = {
    a, b, scale,
    x0: w / 2 - (a * plan.width - b * plan.height) / 2,
    y0: h / 2 - (b * plan.width + a * plan.height) / 2,
  };
  painter.resize(w, h, view, plan);
}

function toDish(x, y) {
  const { a, b, scale, x0, y0 } = view, s = scale * scale;
  return [(a * (x - x0) + b * (y - y0)) / s, (a * (y - y0) - b * (x - x0)) / s];
}

// ---- Feeding and cutting ----

let hinted = false, fullNoted = 0;
function used() {
  if (!hinted) { hinted = true; $("note").classList.remove("on"); }
}

function note(text, seconds = 3) {
  $("note").textContent = text;
  $("note").classList.add("on");
  clearTimeout(note.timer);
  note.timer = setTimeout(() => $("note").classList.remove("on"), seconds * 1000);
}

function feed(x, y) {
  used();
  const taken = blood.plexus_drop(dish, ...toDish(x, y));
  const crowded = vessels.count >= blood.plexus_vessel_limit() || foods.count >= blood.plexus_food_limit();
  if (crowded && performance.now() > fullNoted) {
    fullNoted = performance.now() + 8000;
    note("The dish is full. Cut a vessel to make room.", 4);
  }
  return taken;
}

function cutAt(x, y, reach) {
  used();
  return blood.plexus_snip(dish, ...toDish(x, y), reach / view.scale);
}

function cutAlong(x0, y0, x1, y1) {
  used();
  return blood.plexus_cut(dish, ...toDish(x0, y0), ...toDish(x1, y1));
}

function choose(next) {
  tool = next;
  $("feed").setAttribute("aria-pressed", tool === "feed");
  $("cut").setAttribute("aria-pressed", tool === "cut");
  $("marker").classList.toggle("cut", tool === "cut");
}

// ---- Pointer ----

const FOOD_GAP = 30;
const drags = new Map();
let trail = [];

function drawTrail() {
  $("stroke").setAttribute("points", trail.map(p => p.join(",")).join(" "));
}

canvas.addEventListener("pointerdown", e => {
  if (e.pointerType === "mouse" && e.button === 1) return;
  const cutting = tool === "cut" || e.button === 2 || (e.button === 0 && e.ctrlKey);
  canvas.setPointerCapture(e.pointerId);
  drags.set(e.pointerId, { cutting, x: e.clientX, y: e.clientY, far: 0 });
  hideMarker();
  closePanel();
  if (cutting) {
    trail = [[e.clientX, e.clientY]];
    drawTrail();
    $("stroke").classList.add("on");
  } else feed(e.clientX, e.clientY);
});

canvas.addEventListener("pointermove", e => {
  const drag = drags.get(e.pointerId);
  if (!drag) return;
  const x = e.clientX, y = e.clientY, moved = Math.hypot(x - drag.x, y - drag.y);
  if (drag.cutting) {
    if (moved < 3) return;
    cutAlong(drag.x, drag.y, x, y);
    trail.push([x, y]);
    if (trail.length > 24) trail.shift();
    drawTrail();
    Object.assign(drag, { x, y, far: drag.far + moved });
    return;
  }
  // Food lands at even steps along the drag, however fast it goes.
  for (let left = moved; left >= FOOD_GAP; left -= FOOD_GAP) {
    drag.x += (x - drag.x) * FOOD_GAP / left;
    drag.y += (y - drag.y) * FOOD_GAP / left;
    feed(drag.x, drag.y);
  }
});

function endDrag(e) {
  const drag = drags.get(e.pointerId);
  if (!drag) return;
  drags.delete(e.pointerId);
  if (!drag.cutting) return;
  // A tap with the cut tool cuts the vessel under the finger.
  if (e.type === "pointerup" && drag.far < 6) cutAt(e.clientX, e.clientY, e.pointerType === "mouse" ? 12 : 22);
  $("stroke").classList.remove("on");
}
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);
canvas.addEventListener("contextmenu", e => e.preventDefault());

// ---- Keyboard ----

const marker = { x: 0, y: 0, shown: false };

function hideMarker() {
  marker.shown = false;
  $("marker").setAttribute("hidden", "");
}

function showMarker() {
  if (!marker.shown && !marker.x) Object.assign(marker, { x: innerWidth * 0.7, y: innerHeight * 0.4 });
  marker.x = Math.min(Math.max(marker.x, 8), innerWidth - 8);
  marker.y = Math.min(Math.max(marker.y, 8), innerHeight - 8);
  marker.shown = true;
  $("marker").removeAttribute("hidden");
  $("marker").setAttribute("transform", `translate(${marker.x} ${marker.y})`);
}

canvas.addEventListener("focus", () => {
  if (!canvas.matches(":focus-visible")) return;
  showMarker();
  note("Arrows move, Enter uses the tool, X cuts, F and C switch tools", 6);
});
canvas.addEventListener("blur", hideMarker);

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("rate-panel").hidden) {
    closePanel();
    $("heart").focus();
    return;
  }
  const at = document.activeElement;
  if ((at !== canvas && at !== document.body) || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase(), arrow = ARROWS[e.key];
  const uses = key === "enter" || key === " " || key === "x";
  if (arrow) {
    const step = e.shiftKey ? 80 : 16;
    marker.x += arrow[0] * step;
    marker.y += arrow[1] * step;
  } else if (key === "f" || key === "c") {
    choose(key === "f" ? "feed" : "cut");
  } else if (!uses) return;
  e.preventDefault();
  const wasShown = marker.shown;
  if (at !== canvas) canvas.focus();
  showMarker();
  if (!uses || !wasShown) return;
  if (key === "x" || tool === "cut") {
    note(cutAt(marker.x, marker.y, 24) ? "Cut" : "No vessel here to cut", 1.5);
  } else if (feed(marker.x, marker.y) && !e.repeat) note("Food dropped", 1.5);
});

// ---- Controls ----

function closePanel() {
  $("rate-panel").hidden = true;
  $("heart").setAttribute("aria-expanded", "false");
}

$("feed").onclick = () => choose("feed");
$("cut").onclick = () => choose("cut");
$("heart").onclick = () => {
  const open = $("rate-panel").hidden;
  $("rate-panel").hidden = !open;
  $("heart").setAttribute("aria-expanded", open);
};
$("rate").oninput = () => {
  const rate = $("rate").value;
  blood.plexus_rate(dish, +rate);
  $("heart-text").textContent = `${rate} bpm`;
  $("rate-text").textContent = `${rate} a minute`;
};

function setPulse(on) {
  showPulse = on;
  $("pulse").checked = on;
  $("rate").disabled = !on;
}
$("pulse").onchange = () => setPulse($("pulse").checked);
still.addEventListener("change", () => setPulse(!still.matches));

$("fresh").onclick = () => {
  start(screenDish(newSeed()));
  note("New seed planted");
};

$("share").onclick = async () => {
  const url = location.href.split("#")[0] + linkHash();
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try { await navigator.share({ title: "Plexus", url }); return; }
    catch (error) { if (error.name === "AbortError") return; }
  }
  try {
    await navigator.clipboard.writeText(url);
    note("Link copied. It grows this network from its seed.");
  } catch {
    note("Copy the link from the address bar to share this seed.", 5);
  }
};

$("save").onclick = () => {
  read();
  const file = new Blob([toSvg(plan, vessels, foods, showPulse)], { type: "image/svg+xml" });
  const link = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(file), download: `plexus-${plan.seed.toString(16)}.svg`,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  note("Picture saved");
};

addEventListener("resize", resize);
addEventListener("hashchange", () => { if (location.hash !== linkHash()) start(readLink()); });

// ---- Every frame ----

function read() {
  vessels.fill(dish);
  foods.fill(dish);
}

let last = 0, owed = 0;
function frame(now) {
  requestAnimationFrame(frame);
  // After a pause, such as a hidden tab, carry on from where it was.
  owed += Math.min((now - last) / 1000, 0.1) * TICKS_A_SECOND;
  last = now;
  const ticks = Math.max(Math.floor(owed), 0);
  owed -= ticks;
  blood.plexus_step(dish, ticks);
  read();
  painter.draw(vessels, foods, showPulse, now);
}

painter = createPainter(canvas, limits);
setPulse(showPulse);
choose("feed");
start(readLink());
note("Tap or drag to feed the vessels", 7);
requestAnimationFrame(now => { last = now; frame(now); });
