// Shapes of the Nishon brand as SVG text, shared by clips, reports and pictures.
// The website draws the same qalampir in src/components/moments/GradeMark.tsx.

const ink = "#0b0d13";
const thread = "#f4efe2";

const outer = "M-1 16C-11 16-16.5 9-15.5 0C-14.5-10-6-14-3-22C0-31 9-36 17-31.5C19.5-30 19.5-26 16.5-25.5C12.5-26 10.5-22 11.5-17C13-11 15.5-6 14.5 2C13.5 11 8 16-1 16Z";
const cut = "M-1 11.5C-8 11.5-11.8 6.5-11 0C-10-7.5-3-11.5.5-19C2-11.5 11-7 10.2 1.5C9.4 8 5.5 11.5-1 11.5Z";
const inner = "M-1 7.5C-5.2 7.5-7.6 4.5-7 .5C-6.3-4-2-6.5.8-10.5C2.5-6 6.8-3.5 6.2 1.5C5.7 5.5 3 7.5-1 7.5Z";

/** One pepper of a do'ppi, about 34 wide and 50 high around its base. */
export function qalampir(color: string, hole: string, transform = ""): string {
  return `<g transform="${transform}"><path d="${outer}" fill="${color}"/><path d="${cut}" fill="${hole}"/><path d="${inner}" fill="${color}"/></g>`;
}

// Atlas silk: blue, turquoise, pomegranate and gold, clockwise from the top.
const silk = ["#4b69ff", "#17b39a", "#ff5a4f", "#ffc53d"];

const cross = (distance: number, pepper: (color: string, transform: string) => string) =>
  silk.map((color, index) =>
    pepper(color, `rotate(${index * 90}) translate(0 ${-distance}) rotate(180)`)
  ).join("");

const placed = (x: number, y: number, size: number, content: string) =>
  `<g transform="translate(${x} ${y}) scale(${size / 200})">${content}</g>`;

// A do'ppi's rim seen from above, which is also the ring of a target.
const rimRing = `<g fill="none" stroke="${thread}"><circle r="97" stroke-width="3"/><circle r="69" stroke-width="2.5"/>${
  Array.from({ length: 20 }, (_, index) =>
    `<g transform="rotate(${index * 18}) translate(0 -82) scale(.62)"><path d="M-18 20V5A18 18 0 0 1 18 5V20" stroke-width="3.4"/><path d="M0-3L5 7L0 18L-5 7Z" fill="${thread}" stroke="none"/></g>`
  ).join("")
}</g>`;

/** The mark: a do'ppi from above, its four peppers standing where a crosshair has its arms. */
export function nishonMark(x: number, y: number, size: number): string {
  return placed(x, y, size, `<circle r="99" fill="${ink}"/>${rimRing}${
    cross(46, (color, transform) => qalampir(color, ink, `${transform} scale(1)`))
  }<path d="M-4.500-7.500L8.500 0L-4.500 7.500Z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>`);
}

/** The bare mark on a game picture: a thin dark edge keeps it clear on sky and sand. */
export function shadedMark(x: number, y: number, size: number): string {
  // As wide around the peppers as around the name beside them, whatever the size.
  const edge = Math.round(4 / (size / 200 * 1.7) * 10) / 10;
  return `<g stroke="${ink}" stroke-opacity=".6" stroke-width="${edge}" stroke-linejoin="round" paint-order="stroke">${bareMark(x, y, size)}</g>`;
}

/** Only the four peppers, with nothing behind them: the website's own logo. */
export function bareMark(x: number, y: number, size: number): string {
  return placed(x, y, size, cross(61, (color, transform) =>
    `<path transform="${transform} scale(1.7)" d="${outer}${inner}" fill="${color}" fill-rule="evenodd"/>`));
}

/** The arches around a do'ppi's rim, from the left edge, 44 high at scale 1. */
export function doppiRim(width: number, scale = 1, color = thread): string {
  const count = Math.ceil(width / (44 * scale));
  const arch = `<path d="M4 40V25A18 18 0 0 1 40 25V40" stroke-width="2.5"/><path d="M12 40V27A10 10 0 0 1 32 27V40" stroke-width="1.8"/><path d="M22 20L25.5 28L22 38L18.5 28Z" fill="${color}" stroke="none"/><circle cx="44" cy="12" r="2.5" fill="${color}" stroke="none"/>`;
  return `<g transform="scale(${scale})" fill="none" stroke="${color}">${
    Array.from({ length: count }, (_, index) =>
      `<g transform="translate(${index * 44} 0)">${arch}</g>`
    ).join("")
  }<path d="M0 42.7H${count * 44}" stroke-width="2.5"/></g>`;
}
