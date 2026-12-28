const room = /^(?:https?:\/\/)?(?:[a-z0-9-]+\.)?faceit\.com\/(?:[^?#]*\/)?room\/(1-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:[/?#]|$)/i;

/** The page of a FACEIT match, from any link to it, or null. */
export function matchRoomUrl(text: string): string | null {
  const id = room.exec(text.trim())?.[1];
  return id ? `https://www.faceit.com/en/cs2/room/${id.toLowerCase()}` : null;
}
