import type { ClipProgress } from "./statistics/api";
import "./clipSteps.css";

type Text = {
  // Each step: before it, while it runs, after it.
  steps: Record<ClipProgress["step"], [later: string, now: string, done: string]>;
  ahead: (count: number) => string;
  left: (minutes: number) => string;
  late: string;
  leave: string;
};

const texts: Record<"uz" | "ru" | "en", Text> = {
  uz: {
    steps: {
      queue: ["Navbat", "Navbatda", "Navbat keldi"],
      record: ["O‘yindan yozib olinadi", "O‘yindan yozib olinmoqda", "O‘yindan yozib olindi"],
      design: ["Dizayn qo‘shiladi", "Dizayn qo‘shilmoqda", "Dizayn qo‘shildi"],
      finish: ["Kliplaringizga qo‘shiladi", "Kliplaringizga qo‘shilmoqda", "Tayyor"],
    },
    ahead: (count) => `Oldingizda ${count} ta klip bor.`,
    left: (minutes) => minutes === 1 ? "Taxminan 1 daqiqa qoldi." : `Yana taxminan ${minutes} daqiqa.`,
    late: "Odatdagidan biroz uzoqroq davom etyapti.",
    leave: "Sahifani yopsangiz ham, klip tayyorlanaveradi.",
  },
  ru: {
    steps: {
      queue: ["Очередь", "В очереди", "Очередь подошла"],
      record: ["Запись из игры", "Записывается из игры", "Записан из игры"],
      design: ["Оформление", "Добавляется оформление", "Оформление готово"],
      finish: ["Появится в ваших клипах", "Сохраняется в ваши клипы", "Готово"],
    },
    ahead: (count) => `Клипов перед вами: ${count}.`,
    left: (minutes) => minutes === 1 ? "Осталась примерно минута." : `Осталось примерно ${minutes} мин.`,
    late: "Идёт немного дольше обычного.",
    leave: "Страницу можно закрыть, клип всё равно будет готов.",
  },
  en: {
    steps: {
      queue: ["Queue", "In the queue", "Your turn came"],
      record: ["Record it from the game", "Recording it from the game", "Recorded from the game"],
      design: ["Add the design", "Adding the design", "Design added"],
      finish: ["Add it to your clips", "Adding it to your clips", "Done"],
    },
    ahead: (count) => count === 1 ? "1 clip is ahead of yours." : `${count} clips are ahead of yours.`,
    left: (minutes) => minutes === 1 ? "About a minute left." : `About ${minutes} minutes left.`,
    late: "It is taking a little longer than usual.",
    leave: "You can close this page, the clip will still be made.",
  },
};
const order: ClipProgress["step"][] = ["queue", "record", "design", "finish"];

/** A clip on its way: what is done, what happens now and about how long is left. */
export function ClipSteps({ progress, language }: {
  progress: ClipProgress;
  language: "uz" | "ru" | "en";
}) {
  const text = texts[language];
  const current = order.indexOf(progress.step);
  return (
    <div className="clip-steps">
      <ol>
        {order.map((step, index) => {
          const [later, now, done] = text.steps[step];
          const state = index < current ? "done" : index === current ? "now" : "later";
          return (
            <li key={step} className={state} aria-current={state === "now" ? "step" : undefined}>
              {state === "done" ? done : state === "now" ? now : later}
            </li>
          );
        })}
      </ol>
      <p role="status">
        {progress.step === "queue" && progress.ahead > 0 && `${text.ahead(progress.ahead)} `}
        {progress.minutesLeft === null ? text.late : text.left(progress.minutesLeft)}
      </p>
      <p>{text.leave}</p>
    </div>
  );
}
