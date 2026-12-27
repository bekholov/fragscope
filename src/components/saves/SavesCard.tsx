import { useState } from "react";
import { Send } from "lucide-react";
import { foodArt, type Food } from "../../../backend/src/brand/foodArt";
import { friendsText } from "../../../backend/src/statistics/friendsText";
import {
  debtOf, foodRange, foodSteps, lastSaveText, savesText, timesText,
} from "../../../backend/src/statistics/savesText";
import type { AppLanguage } from "../../miniapp/api";
import type { Saves } from "../../statistics/api";
import "./saves.css";

type Props = {
  data: Saves;
  language: AppLanguage;
  /** Shares the debt book; true when the picture went to the bot's chat. */
  onPicture: () => Promise<boolean>;
  picturesGoToChat?: boolean;
};

function FoodPicture({ food }: { food: Food }) {
  return (
    <svg
      className="food" viewBox="0 0 200 145" aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: foodArt[food] }}
    />
  );
}

/** How often the player kept a teammate alive, and who owes whom. */
function SavesCard({ data, language, onPicture, picturesGoToChat = false }: Props) {
  const t = savesText[language];
  const words = friendsText[language];
  const [picture, setPicture] = useState<"idle" | "working" | "error" | "sent">("idle");
  const most = data.people.reduce<Saves["people"][number] | null>(
    (best, person) => person.saved > (best?.saved ?? 0) ? person : best, null,
  );
  const share = async () => {
    setPicture("working");
    try {
      setPicture(await onPicture() ? "sent" : "idle");
    } catch {
      setPicture("error");
    }
  };

  return (
    <div className="saves">
      <section className="saves-card">
        <div className="saves-rim" aria-hidden="true" />
        <div className="saves-main">
          <h2>
            <span className="saves-number">{data.saved}</span>{" "}
            <span>{timesText(data.saved, language)}</span>
          </h2>
          <p>{data.last ? lastSaveText(data.last, language) : t.none}</p>
          <img src="/qoplon-wave.svg" alt="" width={215} height={188} />
        </div>
        {data.saved + data.savedMe > 0 ? (
          <dl className="saves-facts">
            {most ? (
              <div>
                <dt>{t.most.replace("{n}", String(most.saved))}</dt>
                <dd>{most.name ?? t.mate}</dd>
              </div>
            ) : null}
            {data.closest === null ? null : (
              <div>
                <dt>{t.closest}</dt>
                <dd>{t.health.replace("{n}", String(data.closest))}</dd>
              </div>
            )}
            <div>
              <dt>{t.savedMe}</dt>
              <dd>{t.count.replace("{n}", String(data.savedMe))}</dd>
            </div>
          </dl>
        ) : null}
      </section>

      {data.people.length > 0 ? (
        <section className="debts">
          <div className="saves-rim" aria-hidden="true" />
          <div className="debts-head">
            <h2>{t.bookTitle}</h2>
            <p>{t.bookText}</p>
          </div>
          <table>
            <thead>
              <tr>
                <th>{t.mate}</th><th>{t.bookSaved}</th><th>{t.bookSavedMe}</th><th>{t.bookDebt}</th>
              </tr>
            </thead>
            <tbody>
              {data.people.map((person, index) => {
                const debt = debtOf(person, language);
                return (
                  <tr key={index}>
                    <th scope="row">{person.name ?? t.mate}</th>
                    <td>{person.saved}</td>
                    <td>{person.savedMe}</td>
                    <td className={`debt-${debt.kind}`}>
                      {debt.food ? <FoodPicture food={debt.food} /> : null}
                      <div>
                        {debt.text}
                        {debt.next ? (
                          <small>
                            <i aria-hidden="true"><b style={{ width: `${debt.next.part * 100}%` }} /></i>
                            {debt.next.text}
                          </small>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <button type="button" disabled={picture === "working"} onClick={() => void share()}>
            <Send size={16} aria-hidden="true" />
            {picture === "working"
              ? words.friendsPictureWorking
              : picturesGoToChat ? words.friendsToChat : words.friendsPicture}
          </button>
          {picture === "sent" ? <p className="debts-note" role="status">{words.friendsInChat}</p> : null}
          {picture === "error" ? (
            <p className="debts-note" role="alert">{words.friendsPictureError}</p>
          ) : null}
        </section>
      ) : null}
      <section className="debts saves-foods">
        <div className="saves-rim" aria-hidden="true" />
        <h2>{t.foodsTitle}</h2>
        <p>{t.foodsText}</p>
        <ol>
          {foodSteps.map(({ food }, index) => (
            <li key={food}>
              <FoodPicture food={food} />
              <strong>{t.foods[food]}</strong>
              <span>{foodRange(index)}</span>
            </li>
          ))}
        </ol>
      </section>
      <section className="debts saves-rule">
        <div className="saves-rim" aria-hidden="true" />
        <h2>{t.ruleTitle}</h2>
        <strong className="saves-stamp" aria-hidden="true">{t.ruleStamp}</strong>
        <ol>
          {t.ruleSteps.map((step) => <li key={step}>{step}</li>)}
        </ol>
        <p>{t.ruleNote.replace("{n}", String(data.matches))}</p>
      </section>
    </div>
  );
}

export default SavesCard;
