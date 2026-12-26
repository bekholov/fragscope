export type SampleLanguage = "uz" | "ru" | "en";

/** The still of the sample clip, whose name card is in the reader's language. */
export const samplePicture = (language: SampleLanguage) => `/media/klip-namuna-${language}.jpg`;
