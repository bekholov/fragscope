import { useState } from "react";
import { flushSync } from "react-dom";

export const roundId = (matchId: string, round: number) => `round-${matchId}-${round}`;

/** Opens the list and brings the round into view. */
export function useRoundList(matchId: string, startsOpen: boolean) {
  const [open, setOpen] = useState(startsOpen);
  return {
    list: { matchId, open, onToggle: () => setOpen(!open) },
    show: (round: number) => {
      flushSync(() => setOpen(true));
      document.getElementById(roundId(matchId, round))?.scrollIntoView({ block: "center" });
    },
  };
}
