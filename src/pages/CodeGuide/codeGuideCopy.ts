import type { Language } from "../../types/language";

/** Opens Steam's own page with both codes. */
export const steamCodesUrl =
  "https://help.steampowered.com/en/wizard/HelpWithGameIssue/?appid=730&issueid=128";
export const steamFilm = {
  published: "2026-12-26",
  duration: { UZ: "PT36S", RU: "PT38S", EN: "PT38S" },
} as const;

type CodeGuideCopy = {
  metaTitle: string;
  metaDescription: string;
  linkText: string;
  title: string;
  intro: string;
  codes: Array<{ name: string; looks: string; text: string }>;
  stepsTitle: string;
  steps: Array<{ title: string; text: string }>;
  steamLink: string;
  filmTitle: string;
  gameTitle: string;
  gameText: string;
  missingTitle: string;
  missing: string[];
  safeTitle: string;
  safe: string[];
  ctaTitle: string;
  ctaText: string;
  cta: string;
  home: string;
};

export const codeGuideCopy: Record<Language, CodeGuideCopy> = {
  UZ: {
    metaTitle: "CS2 match kodi qayerdan olinadi? Ikkala Steam kodi | Nishon",
    metaDescription: "CS2 autentifikatsiya kodi va CSGO- bilan boshlanadigan match kodini Steam’dan olish: qadamlar, qisqa video va kod chiqmasa nima qilish kerakligi.",
    linkText: "Match kodlarini qayerdan olish",
    title: "CS2 match kodi qayerdan olinadi?",
    intro: "Statistika va klip saytlari matchlaringizni topishi uchun Steam ikkita kod beradi. Ikkalasi ham Steam’ning bitta sahifasida turadi.",
    codes: [
      { name: "Autentifikatsiya kodi", looks: "XXXX-XXXXX-XXXX", text: "Saytga match tarixingizni ko‘rishga ruxsat beradi. Uni Steam sahifasida o‘zingiz yaratasiz." },
      { name: "Match kodi", looks: "CSGO-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX", text: "Bitta tugagan matchni bildiradi. Qidiruv shu matchdan boshlanadi, keyingilari ketma-ket topiladi." },
    ],
    stepsTitle: "Kodlarni olish",
    steps: [
      { title: "Steam sahifasini oching", text: "Havola Steam Support’ning CS2 bo‘limini ochadi. Steam akkauntingizga o‘sha yerda kirasiz." },
      { title: "Autentifikatsiya kodini yarating", text: "Sahifadagi tugmani bosing va chiqqan kodni nusxalang." },
      { title: "Oxirgi match kodini nusxalang", text: "U shu sahifada, CSGO- bilan boshlanadi." },
      { title: "Ikkalasini saytga kiriting", text: "Nishon’da bu Profil sahifasidagi «Match kodlari» qatori. Bir marta kiritasiz, xolos." },
    ],
    steamLink: "Steam sahifasini ochish",
    filmTitle: "Qisqa video",
    gameTitle: "Match kodini o‘yindan olish",
    gameText: "CS2’da Watch → Your Matches’ni oching, matchni tanlang va «Copy match sharing code»ni bosing.",
    missingTitle: "Match kodi chiqmayaptimi?",
    missing: [
      "Kod faqat tugagan matchdan keyin paydo bo‘ladi. Premier yoki Competitive matchni oxirigacha o‘ynab, sahifani yangilang.",
      "Prime Status yo‘q bo‘lsa, Steam bu kodni bermaydi. Unda match demosini do‘stingizdan olib, Nishon’ga fayl qilib yuklang.",
    ],
    safeTitle: "Bu xavfsizmi?",
    safe: [
      "Kodlar parolingizni ham, inventaringizni ham ochmaydi. Ular faqat match tarixi uchun.",
      "Istalgan payt Steam sahifasida kodni bekor qilasiz yoki Nishon profilidan o‘chirasiz.",
      "Steam parolini yoki Guard kodini so‘ragan saytga ishonmang.",
    ],
    ctaTitle: "Kodlar tayyormi?",
    ctaText: "Ularni Nishon’ga kiriting: matchlaringizni o‘zi topadi, eng zo‘r momentlardan klip qiladi. Oyiga 5 ta klip bepul.",
    cta: "Kodlarni kiritish",
    home: "Bosh sahifa",
  },
  RU: {
    metaTitle: "Где взять код матча CS2 и код аутентификации Steam | Nishon",
    metaDescription: "Как получить код аутентификации CS2 и код матча, который начинается с CSGO-: шаги, короткое видео и что делать, если кода нет.",
    linkText: "Где взять коды матчей",
    title: "Где взять код матча CS2?",
    intro: "Чтобы сайты со статистикой и клипами находили ваши матчи, Steam даёт два кода. Оба лежат на одной странице Steam.",
    codes: [
      { name: "Код аутентификации", looks: "XXXX-XXXXX-XXXX", text: "Разрешает сайту смотреть историю матчей. Вы создаёте его сами на странице Steam." },
      { name: "Код матча", looks: "CSGO-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX", text: "Обозначает один завершённый матч. С него начинается поиск, следующие находятся по порядку." },
    ],
    stepsTitle: "Как получить коды",
    steps: [
      { title: "Откройте страницу Steam", text: "Ссылка ведёт в раздел CS2 службы поддержки Steam. В аккаунт вы входите там же." },
      { title: "Создайте код аутентификации", text: "Нажмите кнопку на странице и скопируйте появившийся код." },
      { title: "Скопируйте код последнего матча", text: "Он на той же странице и начинается с CSGO-." },
      { title: "Введите оба кода на сайте", text: "В Nishon это строка «Коды матчей» в профиле. Вводить нужно один раз." },
    ],
    steamLink: "Открыть страницу Steam",
    filmTitle: "Короткое видео",
    gameTitle: "Как взять код матча в игре",
    gameText: "В CS2 откройте Watch → Your Matches, выберите матч и нажмите «Copy match sharing code».",
    missingTitle: "Нет кода матча?",
    missing: [
      "Код появляется только после завершённого матча. Доиграйте матч в Премьере или соревновательном режиме и обновите страницу.",
      "Без Prime Status Steam этот код не даёт. Тогда возьмите демо матча у друга и загрузите файл в Nishon.",
    ],
    safeTitle: "Это безопасно?",
    safe: [
      "Коды не открывают ни пароль, ни инвентарь. Они нужны только для истории матчей.",
      "Код можно в любой момент отозвать на странице Steam или удалить в профиле Nishon.",
      "Не доверяйте сайту, который просит пароль Steam или код Guard.",
    ],
    ctaTitle: "Коды готовы?",
    ctaText: "Введите их в Nishon: он сам находит ваши матчи и делает клипы из лучших моментов. 5 клипов в месяц бесплатно.",
    cta: "Ввести коды",
    home: "Главная",
  },
  EN: {
    metaTitle: "Where to find your CS2 match sharing code and auth code | Nishon",
    metaDescription: "How to get the CS2 authentication code and the match sharing code that starts with CSGO-: the steps, a short video and what to do when there is no code.",
    linkText: "Where to find your match codes",
    title: "Where is my CS2 match sharing code?",
    intro: "Steam gives you two codes so that statistics and clip sites can find your matches. Both are on one Steam page.",
    codes: [
      { name: "Authentication code", looks: "XXXX-XXXXX-XXXX", text: "Lets a site read your match history. You create it yourself on the Steam page." },
      { name: "Match sharing code", looks: "CSGO-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX", text: "Stands for one finished match. The search starts there and finds the next ones in order." },
    ],
    stepsTitle: "Get both codes",
    steps: [
      { title: "Open the Steam page", text: "The link goes to the CS2 section of Steam Support. You sign in to Steam there." },
      { title: "Create the authentication code", text: "Press the button on the page and copy the code that appears." },
      { title: "Copy your latest match code", text: "It is on the same page and starts with CSGO-." },
      { title: "Enter both on the site", text: "In Nishon that is the “Match codes” row in your Profile. You do it only once." },
    ],
    steamLink: "Open the Steam page",
    filmTitle: "A short video",
    gameTitle: "Get a match code inside the game",
    gameText: "In CS2, open Watch → Your Matches, pick a match and press “Copy match sharing code”.",
    missingTitle: "No match code there?",
    missing: [
      "The code appears only after a finished match. Play a Premier or Competitive match to the end and refresh the page.",
      "Without Prime Status, Steam gives no such code. In that case get the match demo from a friend and upload the file to Nishon.",
    ],
    safeTitle: "Is it safe?",
    safe: [
      "The codes open neither your password nor your inventory. They are only for match history.",
      "You can revoke the code on the Steam page or delete it in your Nishon profile at any time.",
      "Don’t trust a site that asks for your Steam password or Guard code.",
    ],
    ctaTitle: "Got your codes?",
    ctaText: "Enter them in Nishon: it finds your matches by itself and turns the best moments into clips. 5 free clips a month.",
    cta: "Enter the codes",
    home: "Home",
  },
};
