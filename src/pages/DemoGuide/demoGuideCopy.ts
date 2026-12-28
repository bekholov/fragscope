import type { Language } from "../../types/language";

type DemoGuideCopy = {
  metaTitle: string;
  metaDescription: string;
  linkText: string;
  title: string;
  intro: string;
  stepsTitle: string;
  steps: Array<{ title: string; text: string }>;
  faceitLink: string;
  filmTitle: string;
  usesTitle: string;
  uses: Array<{ title: string; steps: string[] }>;
  missingTitle: string;
  missing: string[];
  safeTitle: string;
  safe: string[];
  ctaTitle: string;
  ctaText: string;
  cta: string;
  home: string;
};

export const demoGuideCopy: Record<Language, DemoGuideCopy> = {
  UZ: {
    metaTitle: "FACEIT demosini qanday yuklash va ko‘rish (CS2) | Nishon",
    metaDescription: "CS2 FACEIT demosini yuklab olish: Watch demo tugmasi, .dem.zst faylni ochish, o‘yinda playdemo bilan ko‘rish va demodan klip olish.",
    linkText: "FACEIT demosini yuklash",
    title: "FACEIT demosini qanday yuklash mumkin?",
    intro: "Demo bu matchning to‘liq yozuvi. Uni CS2 ichida qayta ko‘rasiz yoki undan klip va statistika olasiz. Yuklash uchun FACEIT akkauntingizga kirgan bo‘lishingiz kerak.",
    stepsTitle: "Demoni yuklash",
    steps: [
      { title: "Match sahifasini oching", text: "FACEIT profilingizdagi match tarixidan kerakli o‘yinni tanlang." },
      { title: "«Watch demo» tugmasini bosing", text: "U match sahifasida turadi. Kompyuterda bossangiz qulayroq." },
      { title: "Fayl tushishini kuting", text: "Nomi .dem.zst bilan tugaydi, bu siqilgan demo. Odatda bir necha yuz megabayt bo‘ladi." },
    ],
    faceitLink: "FACEIT’ni ochish",
    filmTitle: "Demodan tayyorlangan klip",
    usesTitle: "Endi demo bilan nima qilasiz?",
    uses: [
      { title: "Klip va statistika olish", steps: [
        "Nishon’ga Steam orqali kiring va Matchlar bo‘limini oching.",
        "Faylni o‘zi turganicha tanlang, ochish shart emas.",
        "Raundlar tayyor bo‘lgach, yoqqanini klip qiling.",
      ] },
      { title: "CS2 ichida ko‘rish", steps: [
        "Faylni 7-Zip’ning yangi versiyasi bilan oching, ichidan .dem chiqadi.",
        "Uni o‘yin papkasidagi game\\csgo ichiga qo‘ying va qisqa nom bering, masalan match.dem.",
        "O‘yin sozlamalarida konsolni yoqing va unga playdemo match deb yozing.",
      ] },
    ],
    missingTitle: "Demo yuklanmayaptimi?",
    missing: [
      "FACEIT demolarni taxminan 30 kun saqlaydi. Eski matchda tugma bo‘lmasligi mumkin.",
      "Match endigina tugagan bo‘lsa, biroz kutib, sahifani yangilang.",
      "Yuklash havolasi 5 daqiqa ishlaydi. Eskirgan bo‘lsa, «Watch demo»ni qayta bosing.",
      "Yuklash yarmida uzilgan fayl ochilmaydi, uni qaytadan yuklab oling.",
    ],
    safeTitle: "Bu xavfsizmi?",
    safe: [
      "Demoda o‘yin yozuvi bor: harakatlar, o‘qlar va ovozli suhbat. Parolingiz unda yo‘q.",
      "Nishon FACEIT parolingizni so‘ramaydi, demoni o‘zingiz yuklab olasiz.",
      "Demo yuklash uchun FACEIT yoki Steam parolini so‘ragan boshqa saytga ishonmang.",
    ],
    ctaTitle: "Demo tayyormi?",
    ctaText: "Uni Nishon’ga tashlang: raundlaringiz, reytingingiz va eng zo‘r momentlaringiz chiqadi. Oyiga 5 ta klip bepul.",
    cta: "Demoni qo‘shish",
    home: "Bosh sahifa",
  },
  RU: {
    metaTitle: "Как скачать демо с FACEIT и посмотреть его в CS2 | Nishon",
    metaDescription: "Как скачать демо матча CS2 с FACEIT: кнопка Watch demo, чем открыть файл .dem.zst, просмотр через playdemo и клип из демо.",
    linkText: "Как скачать демо с FACEIT",
    title: "Как скачать демо с FACEIT?",
    intro: "Демо это полная запись матча. Её можно пересмотреть в CS2 или получить из неё клип и статистику. Для скачивания нужно войти в свой аккаунт FACEIT.",
    stepsTitle: "Скачиваем демо",
    steps: [
      { title: "Откройте страницу матча", text: "Выберите нужную игру в истории матчей своего профиля FACEIT." },
      { title: "Нажмите «Watch demo»", text: "Кнопка находится на странице матча. Удобнее делать это с компьютера." },
      { title: "Дождитесь загрузки файла", text: "Его имя заканчивается на .dem.zst, это сжатое демо. Обычно оно весит несколько сотен мегабайт." },
    ],
    faceitLink: "Открыть FACEIT",
    filmTitle: "Клип, сделанный из демо",
    usesTitle: "Что делать с демо дальше?",
    uses: [
      { title: "Получить клип и статистику", steps: [
        "Войдите в Nishon через Steam и откройте раздел «Матчи».",
        "Выберите файл как есть, распаковывать его не нужно.",
        "Когда раунды будут готовы, сделайте клип из любого.",
      ] },
      { title: "Посмотреть в CS2", steps: [
        "Распакуйте файл новой версией 7-Zip, внутри будет .dem.",
        "Положите его в папку игры game\\csgo и дайте короткое имя, например match.dem.",
        "Включите консоль в настройках игры и введите playdemo match.",
      ] },
    ],
    missingTitle: "Демо не скачивается?",
    missing: [
      "FACEIT хранит демо примерно 30 дней. У старого матча кнопки может не быть.",
      "Если матч только что закончился, немного подождите и обновите страницу.",
      "Ссылка на скачивание работает 5 минут. Если она устарела, нажмите «Watch demo» ещё раз.",
      "Файл, загрузка которого прервалась, не откроется. Скачайте его заново.",
    ],
    safeTitle: "Это безопасно?",
    safe: [
      "В демо записана игра: движения, выстрелы и голосовой чат. Вашего пароля там нет.",
      "Nishon не просит пароль FACEIT, демо вы скачиваете сами.",
      "Не доверяйте другим сайтам, которые просят пароль FACEIT или Steam ради демо.",
    ],
    ctaTitle: "Демо готово?",
    ctaText: "Добавьте его в Nishon: увидите свои раунды, рейтинг и лучшие моменты. 5 клипов в месяц бесплатно.",
    cta: "Добавить демо",
    home: "Главная",
  },
  EN: {
    metaTitle: "How to download a FACEIT demo and watch it in CS2 | Nishon",
    metaDescription: "Download a CS2 demo from FACEIT: the Watch demo button, opening the .dem.zst file, watching it with playdemo and making a clip from it.",
    linkText: "How to download a FACEIT demo",
    title: "How do I download a FACEIT demo?",
    intro: "A demo is the full recording of a match. You can watch it again in CS2, or get clips and statistics from it. You need to be signed in to FACEIT to download one.",
    stepsTitle: "Download the demo",
    steps: [
      { title: "Open the match page", text: "Pick the game in the match history of your FACEIT profile." },
      { title: "Press “Watch demo”", text: "The button is on the match page. It is easier on a computer." },
      { title: "Wait for the file", text: "Its name ends in .dem.zst, which is a compressed demo. It is usually a few hundred megabytes." },
    ],
    faceitLink: "Open FACEIT",
    filmTitle: "A clip made from a demo",
    usesTitle: "What can you do with it?",
    uses: [
      { title: "Get clips and statistics", steps: [
        "Sign in to Nishon with Steam and open Matches.",
        "Choose the file as it is, there is no need to unpack it.",
        "When the rounds are ready, turn any of them into a clip.",
      ] },
      { title: "Watch it in CS2", steps: [
        "Unpack the file with a recent version of 7-Zip, there is a .dem inside.",
        "Put it in the game\\csgo folder of the game and give it a short name, such as match.dem.",
        "Turn on the console in the game settings and type playdemo match.",
      ] },
    ],
    missingTitle: "Can’t download it?",
    missing: [
      "FACEIT keeps demos for about 30 days. An older match may have no button.",
      "If the match has only just ended, wait a little and refresh the page.",
      "The download link works for 5 minutes. If it is too old, press “Watch demo” again.",
      "A file whose download was cut off will not open. Download it again.",
    ],
    safeTitle: "Is it safe?",
    safe: [
      "A demo holds the game: movement, shots and voice chat. Your password is not in it.",
      "Nishon does not ask for your FACEIT password, you download the demo yourself.",
      "Don’t trust other sites that ask for your FACEIT or Steam password to get a demo.",
    ],
    ctaTitle: "Got your demo?",
    ctaText: "Add it to Nishon to see your rounds, your rating and your best moments. 5 free clips a month.",
    cta: "Add the demo",
    home: "Home",
  },
};
