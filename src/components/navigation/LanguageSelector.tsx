import type { Language } from "../../types/language";

type LanguageSelectorProps = {
  language: Language;
  onLanguageChange: (language: Language) => void;
};

function LanguageSelector({
  language,
  onLanguageChange,
}: LanguageSelectorProps) {
  return (
    <select
      value={language}
      onChange={(event) =>
        onLanguageChange(event.target.value as Language)
      }
      aria-label="Language"
    >
      <option value="UZ">🇺🇿 UZ</option>
      <option value="RU">🇷🇺 RU</option>
      <option value="EN">🇬🇧 EN</option>
    </select>
  );
}

export default LanguageSelector;
