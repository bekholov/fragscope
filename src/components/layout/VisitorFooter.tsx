import { adminUrl, telegramBotUrl, telegramChannelUrl } from "../../features";
import type { AppLanguage } from "../../miniapp/api";
import "./visitorFooter.css";

const text: Record<AppLanguage, {
  title: string; note: string; bot: string; channel: string; help: string; admin: string;
}> = {
  uz: {
    title: "Keyingi klip sizniki bo‘lsin",
    note: "Yangiliklar va eng zo‘r kliplar kanalimizda.",
    bot: "Telegram bot",
    channel: "Kanal",
    help: "Savollar",
    admin: "Adminga yozish",
  },
  ru: {
    title: "Пусть следующий клип будет вашим",
    note: "Новости и лучшие клипы в нашем канале.",
    bot: "Телеграм-бот",
    channel: "Канал",
    help: "Вопросы",
    admin: "Написать админу",
  },
  en: {
    title: "Make the next clip yours",
    note: "News and the best clips are in our channel.",
    bot: "Telegram bot",
    channel: "Channel",
    help: "Questions",
    admin: "Message the admin",
  },
};

/** Ends every page of the dashboard for people who have not signed in. */
function VisitorFooter({ language }: { language: AppLanguage }) {
  const t = text[language];
  const outside = { target: "_blank", rel: "noreferrer" };
  return (
    <footer className="visitor-footer">
      <div>
        <h2>{t.title}</h2>
        <p>{t.note}</p>
        <nav aria-label={t.title}>
          <a href={telegramBotUrl} {...outside}>{t.bot}</a>
          <a href={telegramChannelUrl} {...outside}>{t.channel}</a>
          <a href="#dashboard/help">{t.help}</a>
          <a href={adminUrl} {...outside}>{t.admin}</a>
        </nav>
        <small>Nishon © 2026</small>
      </div>
      <img src="/qoplon-wave.svg" alt="" width={215} height={188} />
    </footer>
  );
}

export default VisitorFooter;
