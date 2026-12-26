// One pepper of a do'ppi; the pictures use the same one (backend/src/brand/brandArt.ts).
const outer = "M-1 16C-11 16-16.5 9-15.5 0C-14.5-10-6-14-3-22C0-31 9-36 17-31.5C19.5-30 19.5-26 16.5-25.5C12.5-26 10.5-22 11.5-17C13-11 15.5-6 14.5 2C13.5 11 8 16-1 16Z";
const cut = "M-1 11.5C-8 11.5-11.8 6.5-11 0C-10-7.5-3-11.5.5-19C2-11.5 11-7 10.2 1.5C9.4 8 5.5 11.5-1 11.5Z";
const inner = "M-1 7.5C-5.2 7.5-7.6 4.5-7 .5C-6.3-4-2-6.5.8-10.5C2.5-6 6.8-3.5 6.2 1.5C5.7 5.5 3 7.5-1 7.5Z";

/** Draw it with fill-rule "evenodd": the ring between the two is a hole. */
export const pepper = `${outer}${cut}${inner}`;
