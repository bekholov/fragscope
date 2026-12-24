import { useEffect, useState } from "react";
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

export function useMoments(authenticated: boolean): MomentsState {
  const [state, setState] = useState<MomentsState>(initialState);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    void getFaceitDemoMoments().then((result) => {
      if (active) setState({ status: "ready", ...result });
    }).catch(() => {
      if (active) setState({ ...initialState, status: "error" });
    });
    return () => { active = false; };
  }, [authenticated]);

  return authenticated ? state : initialState;
}
