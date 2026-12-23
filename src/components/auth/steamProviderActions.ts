export async function confirmSteamUnlink(
  confirm: () => boolean,
  unlink: () => Promise<void>,
  refresh: () => Promise<void>,
): Promise<boolean> {
  if (!confirm()) return false;
  await unlink();
  await refresh();
  return true;
}
