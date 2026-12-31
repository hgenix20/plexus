// Turns the network into an SVG file that stands on its own.

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const n1 = v => (Math.round(v * 10) / 10).toString();
const n2 = v => (Math.round(v * 100) / 100).toString();

/** Follows each branch from its fork to the next one. Its width is the same all the way. */
function branches({ count, data }) {
  const F = 10, children = Array.from({ length: count }, () => []);
  for (let i = 1; i < count; i++) if (data[i * F + 8] === 1) children[data[i * F + 9]].push(i);
  const found = [], open = children[0]?.map(c => [0, c]) ?? [];
  while (open.length) {
    let [from, at] = open.pop();
    const points = [[data[from * F + 2], data[from * F + 3]]];
    let glow = 0;
    for (;;) {
      points.push([data[at * F + 2], data[at * F + 3]]);
      glow = Math.max(glow, data[at * F + 7]);
      // Long branches are split so that the pulse shows partway along.
      if (children[at].length !== 1 || points.length > 6) break;
      at = children[at][0];
    }
    found.push({ points, glow, radius: data[at * F + 5] });
    for (const c of children[at]) open.push([at, c]);
  }
  return found.sort((a, b) => a.radius - b.radius);
}

/** A smooth curve through the points. */
function curve(points) {
  let d = `M${n1(points[0][0])} ${n1(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i], [u, v] = points[i + 1];
    d += `Q${n1(x)} ${n1(y)} ${n1((x + u) / 2)} ${n1((y + v) / 2)}`;
  }
  const end = points.at(-1);
  return `${d}L${n1(end[0])} ${n1(end[1])}`;
}

export function toSvg(plan, vessels, foods, showPulse) {
  const { width, height, seed } = plan;
  const all = branches(vessels).map(b => ({ ...b, d: curve(b.points), glow: showPulse ? b.glow : 0 }));
  const layer = (attributes, stroke) => `<g ${attributes}>${all.map(stroke).join("")}</g>`;
  const color = b => mix(mix([214, 52, 52], [158, 10, 26], Math.min(b.radius / 3.5, 1)), [255, 92, 58], b.glow * 0.8);
  const F = 10, d = vessels.data, heart = d[5] * 1.7;
  let food = "";
  for (let i = 0; i < foods.count; i++) {
    const [x, y, left, mine] = foods.data.subarray(i * 4, i * 4 + 4);
    food += `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(mine ? 2 + 4 * Math.sqrt(left) : 1.4)}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
<title>Plexus, seed ${seed.toString(16)}</title>
<defs>
<radialGradient id="tissue" cx=".5" cy=".46" r=".75"><stop offset="0" stop-color="#f3c3b0"/><stop offset=".6" stop-color="#dc9685"/><stop offset="1" stop-color="#8d4547"/></radialGradient>
<filter id="grain" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="4" seed="${seed % 1000}"/><feColorMatrix values="0 0 0 0 .55  0 0 0 0 .16  0 0 0 0 .16  .9 .5 0 0 -.45"/></filter>
<filter id="soft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="4"/></filter>
</defs>
<rect width="100%" height="100%" fill="url(#tissue)"/>
<rect width="100%" height="100%" filter="url(#grain)" opacity=".32"/>
<g fill="none" stroke-linecap="round" stroke-linejoin="round">
${layer(`stroke="#7d2230" opacity=".3" filter="url(#soft)" transform="translate(2 3)"`, b => `<path d="${b.d}" stroke-width="${n2(b.radius * 2.6)}"/>`)}
${layer(`stroke="#8e1420" opacity=".75"`, b => `<path d="${b.d}" stroke-width="${n2(b.radius * 2)}"/>`)}
${layer(`opacity=".9"`, b => `<path d="${b.d}" stroke="rgb(${color(b)})" stroke-width="${n2(b.radius * 1.5)}"/>`)}
${layer(`stroke="#ffe3d6" opacity=".4" transform="translate(-.5 -.7)"`, b => b.radius > 1.3 ? `<path d="${b.d}" stroke-width="${n2(b.radius * 0.3)}"/>` : "")}
</g>
<circle cx="${n1(d[2])}" cy="${n1(d[3])}" r="${n1(heart)}" fill="#8e1220"/>
<circle cx="${n1(d[2] - heart * 0.3)}" cy="${n1(d[3] - heart * 0.35)}" r="${n1(heart * 0.3)}" fill="#ffd9cb" opacity=".45"/>
<g fill="#ffe08a" stroke="#c98a2e" stroke-width=".6" opacity=".9">${food}</g>
</svg>
`;
}
