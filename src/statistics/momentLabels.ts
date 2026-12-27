import type { FaceitDemoMomentType } from "./api";
import type { Translations } from "../i18n/types";

export const momentTitleKey: Record<
  FaceitDemoMomentType,
  keyof Translations
> = {
  single_kill: "momentSingleKill",
  double_kill: "momentDoubleKill",
  triple_kill: "momentTripleKill",
  quad_kill: "momentQuadKill",
  ace: "momentAce",
  awp_multi_kill: "momentAwpMultiKill",
  ak47_multi_kill: "momentAk47MultiKill",
  headshot_streak: "momentHeadshotStreak",
  clutch_1v1: "momentClutch1v1",
  clutch_1v2: "momentClutch1v2",
  clutch_1v3: "momentClutch1v3",
  clutch_1v4: "momentClutch1v4",
  clutch_1v5: "momentClutch1v5",
  noscope: "momentNoscope",
  blind_kill: "momentBlindKill",
  wallbang: "momentWallbang",
  smoke_kill: "momentSmokeKill",
};
