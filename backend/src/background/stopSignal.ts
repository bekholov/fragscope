/**
 * Aborts when this program is asked to stop, or when the program that started
 * it is gone: Windows ends a parent without telling its children.
 */
export function stopSignal(): AbortSignal {
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  if (process.connected) {
    process.once("disconnect", stop);
    // Listening must not keep a finished program alive.
    process.channel?.unref();
  }
  return controller.signal;
}
