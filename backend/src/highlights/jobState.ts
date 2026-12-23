export type HighlightJobStatus =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "blocked"
  | "cancelled";

const allowedTransitions: Record<HighlightJobStatus, HighlightJobStatus[]> = {
  queued: ["processing", "blocked", "cancelled"],
  processing: ["queued", "completed", "failed", "blocked"],
  completed: [],
  failed: ["queued", "cancelled"],
  blocked: ["queued", "cancelled"],
  cancelled: [],
};

export function assertHighlightJobTransition(
  current: HighlightJobStatus,
  next: HighlightJobStatus,
): void {
  if (!allowedTransitions[current].includes(next)) {
    throw new Error(`Invalid highlight job transition: ${current} -> ${next}`);
  }
}
