import { useCallback, useEffect, useState } from "react";
import { newestMap, rememberMap } from "../components/backdrop/lastMap";
import {
  getFaceitDemoMoments,
  type FaceitDemoMoment,
  type FaceitDemoProcessing,
} from "./api";

type MomentsState = {
  status: "loading" | "ready" | "error";
  moments: FaceitDemoMoment[];
  processing: FaceitDemoProcessing[];
  aiCaster: boolean;
};

const initialState: MomentsState = {
  status: "loading",
  moments: [],
  processing: [],
  aiCaster: false,
};

export function useMoments(authenticated: boolean): MomentsState & { reload: () => void } {
  const [state, setState] = useState<MomentsState>(initialState);
  const [round, setRound] = useState(0);
  const reload = useCallback(() => setRound((current) => current + 1), []);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    void getFaceitDemoMoments().then((result) => {
      if (!active) return;
      setState({ status: "ready", ...result });
      rememberMap(newestMap(result.processing.filter((match) => match.parsed_at).map((match) => ({
        map: match.map_name, at: match.played_at ?? match.found_at ?? match.parsed_at,
      }))));
    }).catch(() => {
      // A list already on the screen stays there.
      if (active) {
        setState((current) =>
          current.status === "ready" ? { ...current } : { ...initialState, status: "error" });
      }
    });
    return () => { active = false; };
  }, [authenticated, round]);

  // A match that is being read shows its moments without a page refresh.
  useEffect(() => {
    // So does a clip that is being made.
    const reading = state.processing.some((match) =>
      match.parsed_at === null && (match.status === "queued" || match.status === "processing")) ||
      state.moments.some((moment) =>
        moment.render_status === "queued" || moment.render_status === "processing");
    if (!authenticated || !reading) return;
    const timer = setTimeout(reload, 5_000);
    return () => clearTimeout(timer);
  }, [authenticated, state, reload]);

  return { ...(authenticated ? state : initialState), reload };
}
