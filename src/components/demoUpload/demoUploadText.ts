import type { AppLanguage as Language } from "../../miniapp/api";

type Text = {
  title: string;
  hint: string;
  link: string;
  downloadLink: string;
  next: string;
  or: string;
  file: string;
  otherMatch: string;
  roomTitle: string;
  roomText: string;
  openRoom: string;
  stepOpen: string;
  stepBring: string;
  copyTitle: string;
  copyText: string;
  sending: string;
  stop: string;
  fetching: string;
  fetchingText: string;
  checking: string;
  done: string;
  errors: Record<string, string> & { other: string };
};

export const demoUploadText: Record<Language, Text> = {
  uz: {
    title: "FACEIT match qo‘shish",
    hint: "O‘zingiz o‘ynagan match havolasini tashlang yoki demo faylini tanlang.",
    link: "FACEIT havolasi",
    downloadLink: "Yuklash havolasi",
    next: "Davom etish",
    or: "yoki",
    file: "Demo faylni tanlash",
    otherMatch: "Boshqa match",
    roomTitle: "Endi demosini oling",
    roomText: "FACEIT demoni faqat o‘z saytida beradi, shuning uchun ikki qadam qoldi.",
    openRoom: "Matchni FACEIT’da ochish",
    stepOpen: "Matchni oching va “Watch demo” tugmasini bosing. Demo yuklana boshlaydi.",
    stepBring: "Yuklangan faylni shu yerda tanlang. Yuklash havolasini tashlasangiz ham bo‘ladi.",
    copyTitle: "Yuklash havolasini qanday olaman?",
    copyText: "Kompyuterda brauzerning yuklab olishlar ro‘yxatini oching (Ctrl+J), demo ustida o‘ng tugmani bosib, havolasidan nusxa oling. U 5 daqiqa ishlaydi, demoni serverimiz o‘zi oladi.",
    sending: "Yuklanmoqda",
    stop: "To‘xtatish",
    fetching: "Demoni FACEIT’dan olyapmiz",
    fetchingText: "Sahifani yopsangiz ham davom etadi.",
    checking: "Demo keldi, tekshirilmoqda. Bu bir necha daqiqa olishi mumkin.",
    done: "Match qo‘shildi. Raundlari tayyor bo‘lgach, pastdagi ro‘yxatda chiqadi.",
    errors: {
      steam_account_not_linked: "Avval Profil sahifasida Steam’ni ulang: demoda sizni SteamID bo‘yicha topamiz.",
      file_too_large: "Fayl 700 MB dan katta. Siqilgan (.dem.gz yoki .dem.zst) faylni yuklang.",
      unsupported_demo_file: "Bu fayl CS2 demosi emas yoki oxirigacha yuklab olinmagan.",
      player_not_in_demo: "Bu matchda siz yo‘qsiz. Ulangan Steam akkauntingiz bilan o‘ynagan matchni qo‘shing.",
      upload_in_progress: "Oldingi demo hali tekshirilmoqda. U tugagach, qayta urining.",
      uploads_paused: "Demo yuklash vaqtincha to‘xtatilgan. Keyinroq urinib ko‘ring.",
      daily_upload_limit_reached: "Bir kunda 10 tagacha demo yuklash mumkin. Ertaga davom eting.",
      demo_link_not_allowed: "Bu FACEIT match yoki demo havolasi emas. Match sahifasining havolasini tashlang.",
      demo_link_expired: "Havolaning 5 daqiqalik muddati tugagan. “Watch demo”ni qayta bosing yoki yuklangan faylni tanlang.",
      demo_link_unavailable: "Hozir havoladan ololmaymiz. Yuklangan faylni tanlang, u baribir qabul qilinadi.",
      other: "Demoni qabul qilib bo‘lmadi. Internetni tekshirib, qayta urining.",
    },
  },
  ru: {
    title: "Добавить матч FACEIT",
    hint: "Вставьте ссылку на матч, в котором вы играли, или выберите файл демо.",
    link: "Ссылка FACEIT",
    downloadLink: "Ссылка на скачивание",
    next: "Продолжить",
    or: "или",
    file: "Выбрать файл демо",
    otherMatch: "Другой матч",
    roomTitle: "Теперь возьмите демо",
    roomText: "FACEIT отдаёт демо только на своём сайте, поэтому осталось два шага.",
    openRoom: "Открыть матч на FACEIT",
    stepOpen: "Откройте матч и нажмите «Watch demo». Демо начнёт скачиваться.",
    stepBring: "Выберите здесь скачанный файл. Можно вставить и ссылку на скачивание.",
    copyTitle: "Где взять ссылку на скачивание?",
    copyText: "На компьютере откройте список загрузок браузера (Ctrl+J), нажмите на демо правой кнопкой и скопируйте ссылку. Она работает 5 минут, демо заберёт наш сервер.",
    sending: "Загружается",
    stop: "Остановить",
    fetching: "Забираем демо с FACEIT",
    fetchingText: "Страницу можно закрыть, загрузка продолжится.",
    checking: "Демо получено, проверяем. Это может занять несколько минут.",
    done: "Матч добавлен. Когда раунды будут готовы, он появится в списке ниже.",
    errors: {
      steam_account_not_linked: "Сначала подключите Steam в профиле: мы находим вас в демо по SteamID.",
      file_too_large: "Файл больше 700 МБ. Загрузите сжатый файл (.dem.gz или .dem.zst).",
      unsupported_demo_file: "Это не демо CS2 или файл скачан не до конца.",
      player_not_in_demo: "Вас нет в этом матче. Добавьте матч, сыгранный с подключённого аккаунта Steam.",
      upload_in_progress: "Предыдущее демо ещё проверяется. Попробуйте, когда проверка закончится.",
      uploads_paused: "Загрузка демо временно остановлена. Попробуйте позже.",
      daily_upload_limit_reached: "В день можно загрузить до 10 демо. Продолжите завтра.",
      demo_link_not_allowed: "Это не ссылка на матч или демо FACEIT. Вставьте ссылку на страницу матча.",
      demo_link_expired: "Пять минут, пока работает ссылка, прошли. Нажмите «Watch demo» ещё раз или выберите скачанный файл.",
      demo_link_unavailable: "Сейчас не можем забрать демо по ссылке. Выберите скачанный файл, его мы примем.",
      other: "Не удалось принять демо. Проверьте интернет и попробуйте ещё раз.",
    },
  },
  en: {
    title: "Add a FACEIT match",
    hint: "Paste the link of a match you played, or choose its demo file.",
    link: "FACEIT link",
    downloadLink: "Download link",
    next: "Continue",
    or: "or",
    file: "Choose demo file",
    otherMatch: "Another match",
    roomTitle: "Now get its demo",
    roomText: "FACEIT gives demos only on its own site, so there are two steps left.",
    openRoom: "Open the match on FACEIT",
    stepOpen: "Open the match and press “Watch demo”. The demo starts downloading.",
    stepBring: "Choose the downloaded file here. You can also paste its download link.",
    copyTitle: "Where do I find the download link?",
    copyText: "On a computer, open your browser’s downloads (Ctrl+J), right-click the demo and copy its link. It works for 5 minutes and our server fetches the demo.",
    sending: "Uploading",
    stop: "Stop",
    fetching: "Getting the demo from FACEIT",
    fetchingText: "It goes on even if you close this page.",
    checking: "Demo received, checking it. This can take a few minutes.",
    done: "Match added. It appears in the list below when its rounds are ready.",
    errors: {
      steam_account_not_linked: "Connect Steam in Profile first: we find you in the demo by your SteamID.",
      file_too_large: "The file is over 700 MB. Upload the compressed file (.dem.gz or .dem.zst).",
      unsupported_demo_file: "This is not a CS2 demo, or it was not downloaded completely.",
      player_not_in_demo: "You are not in this match. Add one you played with your connected Steam account.",
      upload_in_progress: "Your previous demo is still being checked. Try again when it is done.",
      uploads_paused: "Uploading demos is paused for now. Please try again later.",
      daily_upload_limit_reached: "You can upload up to 10 demos a day. Continue tomorrow.",
      demo_link_not_allowed: "This is not a FACEIT match or demo link. Paste the link of the match page.",
      demo_link_expired: "The link’s 5 minutes are over. Press “Watch demo” again or choose the downloaded file.",
      demo_link_unavailable: "We cannot fetch from a link right now. Choose the downloaded file, it will be accepted.",
      other: "We could not accept the demo. Check your connection and try again.",
    },
  },
};

export function demoErrorText(language: Language, code: string): string {
  const { errors } = demoUploadText[language];
  const same: Record<string, string> = {
    invalid_demo_format: "unsupported_demo_file",
    demo_archive_broken: "unsupported_demo_file",
    demo_http_404: "demo_link_expired",
  };
  return errors[same[code] ?? code] ?? errors.other;
}
