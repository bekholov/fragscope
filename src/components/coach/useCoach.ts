import { useEffect, useState } from "react";
import type { Coach, DrillKind } from "../../../backend/src/statistics/coachText";

export type CoachState = {
  /** Null until it is read; the pages work without it. */
  data: Coach | null;
  /** The drill being started, or null while one is being stopped. */
  saving: DrillKind | null | undefined;
  failed: boolean;
  start: (kind: DrillKind | null) => Promise<void>;
};

/** Read again when another match is ready. "read" must be stable. */
export function useCoach(
  read: (kind?: DrillKind | null) => Promise<Coach>,
  enabled: boolean,
  matches: number,
): CoachState {
  const [data, setData] = useState<Coach | null>(null);
  const [saving, setSaving] = useState<DrillKind | null>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled || matches === 0) return;
    let active = true;
    void read().then((coach) => {
      if (active) setData(coach);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [read, enabled, matches]);

  return {
    data: enabled ? data : null,
    saving,
    failed,
    start: async (kind) => {
      setSaving(kind);
      setFailed(false);
      try {
        setData(await read(kind));
      } catch {
        setFailed(true);
      }
      setSaving(undefined);
    },
  };
}
