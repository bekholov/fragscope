// Food of the debt book as SVG text, 200 by 145, for the site and the pictures.
// The site imports this file, so nothing here may need Node.
export type Food = "tea" | "somsa" | "osh" | "feast";

const steam = '<path d="M78 34c-8-9 8-14 0-24M100 30c-8-9 8-14 0-24M122 34c-8-9 8-14 0-24" fill="none" stroke="#a89a78" stroke-width="4" stroke-linecap="round"/>';

const plate = '<ellipse cx="100" cy="112" rx="88" ry="25" fill="#1f3f9e"/>' +
  '<ellipse cx="100" cy="107" rx="88" ry="25" fill="#f7f4ea"/>' +
  '<ellipse cx="100" cy="107" rx="80" ry="21" fill="none" stroke="#2f57c9" stroke-width="5" stroke-dasharray="9 6"/>' +
  '<ellipse cx="100" cy="106" rx="66" ry="16" fill="#e2dcc8"/>';

const rice = '<path d="M36 106Q52 46 100 42Q148 46 164 106Q100 126 36 106Z" fill="#e0a23a"/>' +
  '<g fill="none" stroke-linecap="round">' +
  '<path d="M52 92l9 4M70 76l9-4M84 98l10 2M108 104l9-4M128 92l9 4M118 70l9 4M90 60l9-3M62 104l9 2M144 101l-8 3M100 84l9 3" stroke="#f7d58a" stroke-width="5"/>' +
  '<path d="M60 84l22 7M112 58l20 9M122 82l22 3M78 68l12-10M92 96l20-7" stroke="#d9601f" stroke-width="6"/></g>' +
  '<path d="M82 52q18-18 38 0q3 14-18 15q-20 0-20-15z" fill="#6e3a1e"/>' +
  '<path d="M90 50q10-8 20-2" stroke="#9a5a33" stroke-width="4" fill="none" stroke-linecap="round"/>';

export const foodArt: Record<Food, string> = {
  tea: steam +
    '<path d="M42 50h116q-2 56-34 70v9H76v-9Q44 106 42 50z" fill="#f7f4ea"/>' +
    '<path d="M45 70q3 22 12 34h86q9-12 12-34z" fill="#2f57c9"/>' +
    '<path d="M62 87l9-10 9 10-9 10zM91 87l9-10 9 10-9 10zM120 87l9-10 9 10-9 10z" fill="#f7f4ea"/>' +
    '<ellipse cx="100" cy="50" rx="58" ry="13" fill="#e2dcc8"/>' +
    '<ellipse cx="100" cy="52" rx="49" ry="9" fill="#a8641c"/>',
  somsa: plate +
    '<path d="M100 26Q108 26 112 34L152 98Q156 108 144 110Q100 118 56 110Q44 108 48 98L88 34Q92 26 100 26Z" fill="#d98a2b"/>' +
    '<g fill="none" stroke-linecap="round"><path d="M100 30Q92 72 60 104M100 30Q108 72 140 104M100 30V108" stroke="#a85f16" stroke-width="4"/>' +
    '<path d="M84 62l5 3M116 58l4 4M78 90l5 2M118 92l6-2M108 78l4 3M90 84l4 3" stroke="#fbe9c4" stroke-width="5"/></g>',
  osh: plate + rice,
  feast: steam + `<g transform="translate(14 2) scale(.86)">${rice}</g>` +
    '<path d="M18 84h164q-8 52-82 52T18 84z" fill="#2b2f3a"/>' +
    '<rect x="10" y="78" width="180" height="13" rx="6" fill="#454b5c"/>' +
    '<g fill="none" stroke-linecap="round"><path d="M10 84q-10 2-6 16M190 84q10 2 6 16" stroke="#454b5c" stroke-width="7"/>' +
    '<path d="M40 104q10 20 34 25" stroke="#5b6379" stroke-width="5"/></g>',
};
