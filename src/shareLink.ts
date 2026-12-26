/** The server gives the path; the page lives on the same site as this one. */
export const shareUrl = (path: string) => `${window.location.origin}${path}`;

export const telegramShareUrl = (path: string) =>
  `https://t.me/share/url?url=${encodeURIComponent(shareUrl(path))}`;
