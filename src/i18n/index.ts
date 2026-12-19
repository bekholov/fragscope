import type { Language } from "../types/language";
import { en } from "./translations/en";
import { ru } from "./translations/ru";
import { uz } from "./translations/uz";
import type { Translations } from "./types";

export const translations: Record<Language, Translations> = {
  UZ: uz,
  RU: ru,
  EN: en,
};
