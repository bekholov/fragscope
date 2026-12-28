import { useSyncExternalStore } from "react";
import {
  cancelDemoUpload, finishDemoUpload, getLatestDemoUpload, sendDemoPart, startDemoLink,
  startDemoUpload,
  type DemoUpload,
} from "./api";

export type UploadState =
  | { step: "idle" }
  | { step: "sending"; percent: number }
  /** The server gets the demo by its link; null while it has not begun. */
  | { step: "fetching"; percent: number | null }
  | { step: "checking" }
  | { step: "done" }
  | { step: "failed"; code: string };

const lanes = 3;
const checkEveryMs = 3_000;

// Kept outside the page, so opening another section does not stop the sending.
let state: UploadState = { step: "idle" };
let controller: AbortController | null = null;
const listeners = new Set<() => void>();

function show(next: UploadState): void {
  state = next;
  for (const listener of listeners) listener();
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const errorCode = (error: unknown) =>
  error instanceof Error && /^[a-z_]+$/.test(error.message) ? error.message : "upload_failed";

function keepPageOpen(event: BeforeUnloadEvent): void {
  event.preventDefault();
}

const isBusy = () => !["idle", "done", "failed"].includes(state.step);

/** What a demo the server already has looks like from here. */
const serverStep = (upload: DemoUpload): UploadState =>
  upload.part_count === null && (upload.percent ?? 0) < 100
    ? { step: "fetching", percent: upload.percent }
    : { step: "checking" };

async function followCheck(first: UploadState): Promise<void> {
  show(first);
  for (let failures = 0; failures < 20;) {
    let upload: DemoUpload | null;
    try {
      upload = await getLatestDemoUpload();
      failures = 0;
    } catch {
      failures += 1;
      await wait(checkEveryMs);
      continue;
    }
    if (upload?.status === "completed") return show({ step: "done" });
    if (!upload || upload.status === "failed") {
      return show({ step: "failed", code: upload?.error_code ?? "upload_failed" });
    }
    show(serverStep(upload));
    await wait(checkEveryMs);
  }
  show({ step: "failed", code: "upload_failed" });
}

export async function sendDemo(file: File): Promise<void> {
  if (isBusy()) return;
  const current = new AbortController();
  controller = current;
  show({ step: "sending", percent: 0 });
  window.addEventListener("beforeunload", keepPageOpen);
  let id: string | null = null;
  try {
    const upload = await startDemoUpload(file.size);
    id = upload.id;
    const count = upload.part_count ?? 0;
    let next = 0;
    let sent = 0;
    const sendNext = async () => {
      const part = next;
      next += 1;
      const start = part * upload.part_bytes;
      await sendDemoPart(
        upload.id, part, file.slice(start, start + upload.part_bytes), current.signal,
      );
      sent += 1;
      if (!current.signal.aborted) {
        show({ step: "sending", percent: Math.floor(sent / count * 100) });
      }
    };
    // The first part shows whether this is a demo at all.
    await sendNext();
    await Promise.all(Array.from({ length: lanes }, async () => {
      while (next < count) await sendNext();
    }));
    current.signal.throwIfAborted();
    await finishDemoUpload(upload.id);
  } catch (error) {
    const stopped = current.signal.aborted;
    // The other lanes stop too.
    current.abort();
    if (id) void cancelDemoUpload(id).catch(() => undefined);
    show(stopped ? { step: "idle" } : { step: "failed", code: errorCode(error) });
    return;
  } finally {
    window.removeEventListener("beforeunload", keepPageOpen);
  }
  await followCheck({ step: "checking" });
}

/** Asks the server to get the demo behind FACEIT's download link. */
export async function sendDemoLink(url: string): Promise<void> {
  if (isBusy()) return;
  show({ step: "fetching", percent: null });
  try {
    await startDemoLink(url);
  } catch (error) {
    show({ step: "failed", code: errorCode(error) });
    return;
  }
  await followCheck({ step: "fetching", percent: null });
}

export function stopSending(): void {
  controller?.abort();
}

/** Picks up a check that was going on when the page was last closed. */
export async function resumeUpload(): Promise<void> {
  if (state.step !== "idle") return;
  const upload = await getLatestDemoUpload().catch(() => null);
  if (state.step === "idle" && (upload?.status === "queued" || upload?.status === "processing")) {
    await followCheck(serverStep(upload));
  }
}

export function useDemoUpload(): UploadState {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, () => state);
}
