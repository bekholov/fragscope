import { CircleHelp } from "lucide-react";
import type { SampleLanguage } from "../clips/samplePicture";
import "./noMatchCode.css";

type Copy = {
  title: string;
  why: string;
  steps: Array<{ head: string; text: string }>;
  upload: string;
};

const copy: Record<SampleLanguage, Copy> = {
  uz: {
    title: "Ikkinchi kod chiqmayaptimi?",
    why: "“CSGO-” bilan boshlanadigan kodni Steam tugagan matchdan keyin beradi. Nima qilish akkauntingizda Prime borligiga bog‘liq.",
    steps: [
      { head: "Prime bor", text: "Premier yoki Competitive matchni oxirigacha o‘ynab, Steam sahifasini yangilang." },
      { head: "Baribir chiqmadi", text: "CS2’da Watch → Your Matches’ni oching. Match ko‘rinsa, “Copy match sharing code”ni bosing." },
      { head: "Prime yo‘q", text: "Steam bu kodni odatda bermaydi, Competitive o‘ynagan bo‘lsangiz ham. Kodsiz davom eting: birga o‘ynagan do‘stingizdan match demosini olib, yuklang. FACEIT’da o‘ynay olsangiz, uning demosi ham bo‘ladi. Natija, momentlar va kliplar shu matchdan chiqadi." },
    ],
    upload: "Demo yuklashga o‘tish",
  },
  ru: {
    title: "Нет второго кода?",
    why: "Код, который начинается с «CSGO-», Steam даёт после завершённого матча. Что делать, зависит от того, есть ли у вас Prime.",
    steps: [
      { head: "Prime есть", text: "Доиграйте матч в Премьере или соревновательном режиме и обновите страницу Steam." },
      { head: "Код всё равно не появился", text: "В CS2 откройте Watch → Your Matches. Если матч там есть, нажмите «Copy match sharing code»." },
      { head: "Prime нет", text: "Обычно Steam не даёт этот код, даже после соревновательного матча. Продолжайте без него: возьмите демо матча у друга, с которым играли, и загрузите его. Если вам доступен FACEIT, подойдёт и его демо. Результат, моменты и клипы будут из этого матча." },
    ],
    upload: "Перейти к загрузке демо",
  },
  en: {
    title: "No second code?",
    why: "Steam gives the code that starts with “CSGO-” after a finished match. What to do depends on whether you have Prime.",
    steps: [
      { head: "You have Prime", text: "Finish a Premier or Competitive match, then refresh the Steam page." },
      { head: "Still no code", text: "In CS2, open Watch → Your Matches. If the match is there, press “Copy match sharing code”." },
      { head: "You don’t have Prime", text: "Steam usually gives no code, even after a Competitive match. Go on without it: get the match demo from a friend you played with and upload it. If you can play on FACEIT, its demo works too. The result, moments and clips come from that match." },
    ],
    upload: "Go to demo upload",
  },
};

/** What to do when Steam shows only the authentication code. */
function NoMatchCode({ language, onUpload }: {
  language: SampleLanguage;
  /** The mini app opens the site itself; on the site a link is enough. */
  onUpload?: () => void;
}) {
  const t = copy[language];
  return (
    <details className="no-match-code">
      <summary>
        <CircleHelp size={20} aria-hidden="true" />
        {t.title}
      </summary>
      <div className="no-match-code-body">
        <p>{t.why}</p>
        <ul>
          {t.steps.map(({ head, text }) => (
            <li key={head}>
              <strong>{head}</strong>
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <a
          href="/#dashboard/matches"
          onClick={onUpload && ((event) => {
            event.preventDefault();
            onUpload();
          })}
        >
          {t.upload}
        </a>
      </div>
    </details>
  );
}

export default NoMatchCode;
