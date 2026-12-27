import type { ReactNode } from "react";
import type { AppLanguage } from "../../miniapp/api";
import { matchText } from "./matchText";

/** The matches of one day under its name. */
function MatchDay({ name, games, wins, language, children }: {
  name: string; games: number; wins: number; language: AppLanguage; children: ReactNode;
}) {
  return (
    <section className="game-day">
      <header>
        <h2>{name}</h2>
        <p>{matchText[language].day(games, wins)}</p>
      </header>
      {children}
    </section>
  );
}

export default MatchDay;
