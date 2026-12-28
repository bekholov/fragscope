export type SampleLanguage = "uz" | "ru" | "en";

type Words = { title: string; place: string; detail: string };

export type SampleClip = {
  /** /media/<file>-<language>.mp4 and .jpg: the name card is in the reader's language. */
  file: string;
  weapon: string;
  map: string;
} & Record<SampleLanguage, Words>;

/** Real clips of the owner's own matches, recorded without other people's names. */
export const sampleClips: SampleClip[] = [
  {
    file: "klip-namuna",
    weapon: "Negev",
    map: "inferno",
    uz: { title: "Double kill, Negev", place: "Inferno, 14-raund", detail: "2 kill, 1 headshot" },
    ru: { title: "Дабл-килл, Negev", place: "Inferno, раунд 14", detail: "2 убийства, 1 в голову" },
    en: { title: "Double kill, Negev", place: "Inferno, round 14", detail: "2 kills, 1 headshot" },
  },
  {
    file: "klip-ancient-18",
    weapon: "P90",
    map: "ancient",
    uz: { title: "Double kill, P90", place: "Ancient, 18-raund", detail: "2 kill, 1 headshot" },
    ru: { title: "Дабл-килл, P90", place: "Ancient, раунд 18", detail: "2 убийства, 1 в голову" },
    en: { title: "Double kill, P90", place: "Ancient, round 18", detail: "2 kills, 1 headshot" },
  },
  {
    file: "klip-inferno-13",
    weapon: "Dual Berettas",
    map: "inferno",
    uz: { title: "Double kill, Dual Berettas", place: "Inferno, 13-raund", detail: "2 kill" },
    ru: { title: "Дабл-килл, Dual Berettas", place: "Inferno, раунд 13", detail: "2 убийства" },
    en: { title: "Double kill, Dual Berettas", place: "Inferno, round 13", detail: "2 kills" },
  },
  {
    file: "klip-ancient-10",
    weapon: "AK-47",
    map: "ancient",
    uz: { title: "Devor orqali kill, AK-47", place: "Ancient, 10-raund", detail: "2 kill" },
    ru: { title: "Прострел, AK-47", place: "Ancient, раунд 10", detail: "2 убийства" },
    en: { title: "Wallbang, AK-47", place: "Ancient, round 10", detail: "2 kills" },
  },
];
