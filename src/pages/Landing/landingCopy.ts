import type { Language } from "../../types/language";
import type { MomentGrade } from "../../statistics/momentGrade";

export type LandingCopy = {
  metaTitle: string;
  metaDescription: string;
  skip: string;
  navLabel: string;
  languageLabel: string;
  nav: { grades: string; steps: string; ai: string; price: string; faq: string };
  open: string;
  // Instead of signing in, for people who already have.
  openSignedIn: string;
  heroTitle: string;
  heroText: string;
  heroCta: string;
  heroBot: string;
  heroNote: string;
  videoLabel: string;
  videoCaption: string;
  sampleTitle: string;
  sampleHint: string;
  sampleRound: string;
  sampleMoments: Array<{
    id: string;
    round: number;
    grade: MomentGrade;
    title: string;
    detail: string;
  }>;
  gradesTitle: string;
  gradesText: string;
  grades: Array<{ grade: MomentGrade; name: string; rule: string }>;
  stepsTitle: string;
  steps: Array<{ title: string; text: string }>;
  stepsSafe: string;
  aiTitle: string;
  aiText: string;
  aiPoints: string[];
  aiFacts: string;
  aiFactsList: string[];
  aiSampleTitle: string;
  aiSampleText: string;
  aiSampleNote: string;
  botTitle: string;
  botText: string;
  botCaptionTitle: string;
  botCaption: string;
  botButton: string;
  botOpen: string;
  statusTitle: string;
  statuses: Array<{ name: string; state: "live" | "beta" | "soon"; label: string; text: string }>;
  priceTitle: string;
  priceText: string;
  pricePlan: string;
  priceAmount: string;
  pricePoints: string[];
  priceLater: string;
  faqTitle: string;
  faq: Array<{ question: string; answer: string }>;
  finalTitle: string;
  finalCta: string;
  footerNote: string;
};

export const landingCopy: Record<Language, LandingCopy> = {
  UZ: {
    metaTitle: "Nishon: CS2 highlight va kliplar, o‘z matchingizdan",
    metaDescription:
      "CS2 highlight yozib o‘tirmang. Nishon matchingiz demosidan ace, clutch va multi-kill momentlarini topadi, klip qiladi va Telegram’ga yuboradi. Oyiga 5 ta klip bepul.",
    skip: "Asosiy qismga o‘tish",
    navLabel: "Asosiy menyu",
    languageLabel: "Til",
    nav: { grades: "Darajalar", steps: "Qanday ishlaydi", ai: "AI sharhlovchi", price: "Narx", faq: "Savollar" },
    open: "Kirish",
    openSignedIn: "Kabinetim",
    heroTitle: "Siz o‘ynang. Klipni biz topamiz.",
    heroText:
      "Nishon CS2 matchingiz demosini raundma-raund o‘qiydi, eng zo‘r momentlaringizni topadi va tayyor klipni Telegram’ga yuboradi.",
    heroCta: "Steam bilan boshlash",
    heroBot: "Telegram botni ochish",
    heroNote: "Bepul: oyiga 5 ta klip. Karta kerak emas.",
    videoLabel: "Nishon yozib olgan haqiqiy CS2 klipi",
    videoCaption: "Inferno, 14-raund. Shu klipni Nishon o‘zi yozib oldi.",
    sampleTitle: "Bitta match, beshta moment",
    sampleHint: "Namuna match. Rangli raundni bosing.",
    sampleRound: "raund",
    sampleMoments: [
      { id: "a", round: 3, grade: "milspec", title: "AK-47 bilan double kill", detail: "2 kill, 1 headshot" },
      { id: "b", round: 8, grade: "restricted", title: "AWP bilan triple kill", detail: "3 kill, uchalasi bir pozitsiyadan" },
      { id: "c", round: 12, grade: "classified", title: "1 ga 2 clutch", detail: "Raund oxirida ikki raqibga qarshi" },
      { id: "d", round: 17, grade: "covert", title: "ACE", detail: "5 kill, butun jamoa" },
      { id: "e", round: 21, grade: "rare", title: "1 ga 4 clutch", detail: "Matchning eng noyob momenti" },
    ],
    gradesTitle: "Har bir momentning o‘z darajasi bor",
    gradesText:
      "Skinlardagi noyoblik ranglarini bilasiz. Biz momentlarni ham shunday baholaymiz: matchga bir qarab, nimani klip qilishni ko‘rasiz.",
    grades: [
      { grade: "milspec", name: "Mil-Spec", rule: "Double kill" },
      { grade: "restricted", name: "Restricted", rule: "Triple kill, 1 ga 1" },
      { grade: "classified", name: "Classified", rule: "Quad kill, 1 ga 2" },
      { grade: "covert", name: "Covert", rule: "ACE, 1 ga 3" },
      { grade: "rare", name: "★ Rare", rule: "1 ga 4 va 1 ga 5" },
    ],
    stepsTitle: "Bir marta ulaysiz, keyin faqat o‘ynaysiz",
    steps: [
      { title: "Steam’ni ulang", text: "Steam orqali kiring va match tarixi uchun ikkita kodni kiriting. Ularni Steam’ning yordam sahifasi beradi." },
      { title: "O‘ynang", text: "Yangi Competitive va Premier matchlar o‘zi topiladi. Demo yuklanadi va har bir raund tekshiriladi." },
      { title: "Klipni oling", text: "Momentni tanlab, “Klip yaratish”ni bosasiz, tayyor klip Telegram’ga keladi. Birinchi klip bizdan sovg‘a: eng zo‘r momentingizni o‘zimiz yozib yuboramiz." },
    ],
    stepsSafe: "Steam parolingizni hech qachon so‘ramaymiz. Kirish Steam’ning o‘z sahifasida bo‘ladi, kodlar esa shifrlab saqlanadi.",
    aiTitle: "Klipingizga AI sharhlovchi",
    aiText:
      "AI momentdagi faktlarni o‘qiydi va turnir sharhlovchisidek sarlavha, qisqa sharh hamda bitta maslahat yozadi. O‘zbek, rus yoki ingliz tilida.",
    aiPoints: ["Klip uchun tayyor sarlavha", "Do‘stlarga yuborsa bo‘ladigan sharh", "Keyingi match uchun bitta maslahat"],
    aiFacts: "Demodagi faktlar",
    aiFactsList: ["Inferno, 14-raund", "2 kill, 1 headshot", "HE, keyin Negev"],
    aiSampleTitle: "Granata eshik ochdi, Negev yopdi",
    aiSampleText: "14-raund, Inferno. Birinchisini granata oldi, ikkinchisiga Negev to‘g‘ri boshidan javob berdi. Shovqinli, lekin aniq!",
    aiSampleNote: "Yozuv namunasi. AI sharhlovchi beta bosqichida.",
    botTitle: "Klip Telegram’ga o‘zi keladi",
    botText:
      "Fayl qidirish, yuklab olish kerak emas. Bot videoni xarita, raund va daraja bilan yuboradi, uni darrov do‘stlarga uzatasiz.",
    botCaptionTitle: "Double kill, Negev",
    botCaption: "Inferno, 14-raund. 2 kill, 1 headshot",
    botButton: "Barcha kliplarim",
    botOpen: "@nishoncs2_bot",
    statusTitle: "Hozir nima ishlaydi",
    statuses: [
      { name: "Steam orqali kirish", state: "live", label: "Ishlaydi", text: "Rasmiy Steam sahifasi orqali." },
      { name: "Match tahlili va kliplar", state: "beta", label: "Yopiq beta", text: "Competitive demolarda sinalyapti. O‘rinlar bosqichma-bosqich ochiladi." },
      { name: "FACEIT", state: "beta", label: "Sinovda", text: "Demoni saytga fayl qilib yuklaysiz. Avtomatik qo‘shish hali yo‘q." },
    ],
    priceTitle: "Hozircha bitta tarif: bepul",
    priceText: "Beta davrida hech narsa to‘lamaysiz.",
    pricePlan: "Bepul",
    priceAmount: "0 so‘m",
    pricePoints: ["Oyiga 5 ta klip va bitta sovg‘a klip", "1080p gacha, 60 fps", "Telegram’ga yuborish: @nishoncs2 kanali obunachilariga", "Barcha momentlar darajasi bilan"],
    priceLater: "Oyiga ko‘proq klip beradigan pullik tariflar keyinroq chiqadi. Narxini oldindan e’lon qilamiz.",
    faqTitle: "Savollar",
    faq: [
      { question: "CS2 highlight qanday olinadi?", answer: "nishoncs.uz ga Steam orqali kiring va match kodlarini bir marta kiriting. Keyingi matchlaringizni Nishon o‘zi topadi, demodan eng zo‘r momentlarni ajratadi. Yoqqanini tanlaysiz va tayyor CS2 klipni saytda yoki Telegram’da olasiz. Bot klipni @nishoncs2 kanaliga obuna bo‘lganlarga yuboradi." },
      { question: "O‘yin paytida ekranni yozib borish kerakmi?", answer: "Yo‘q. Klip match demosidan yoziladi, kompyuteringizga dastur o‘rnatish ham shart emas." },
      { question: "Steam parolimni kiritishim kerakmi?", answer: "Yo‘q. Siz Steam’ning o‘z sahifasida kirasiz, bizga faqat ochiq SteamID keladi. Match tarixi kodlari faqat matchlarni topish uchun ishlatiladi, ularni istagan payt o‘chirasiz." },
      { question: "Qaysi matchlar hisobga olinadi?", answer: "Competitive va Premier matchlar. Hozirgacha Competitive demolar bilan sinaganmiz, Premier sinovi davom etyapti." },
      { question: "FACEIT matchidan klip olsa bo‘ladimi?", answer: "Bu qism sinovda: demoni FACEIT’dan yuklab olib, saytga fayl qilib qo‘yasiz. Matchlarni avtomatik qo‘shish uchun FACEIT’ning rasmiy ruxsati kerak." },
      { question: "Klip qancha vaqtda tayyor bo‘ladi?", answer: "Sinovlarda klip odatda besh daqiqagacha tayyor bo‘ldi. Navbat bo‘lsa ko‘proq vaqt ketadi." },
      { question: "Eski matchdan klip olsa bo‘ladimi?", answer: "Steam demolarni cheklangan vaqt saqlaydi. Demo hali mavjud bo‘lsa, bo‘ladi." },
    ],
    finalTitle: "Keyingi ACE yo‘qolib ketmasin",
    finalCta: "Steam bilan boshlash",
    footerNote: "Nishon mustaqil loyiha. Valve, Steam va FACEIT bilan rasmiy aloqasi yo‘q.",
  },
  RU: {
    metaTitle: "Nishon: хайлайты и клипы CS2 из ваших матчей",
    metaDescription:
      "Хайлайты CS2 без записи экрана. Nishon находит в демо ваших матчей эйсы, клатчи и мультикиллы, делает клип и отправляет его в Telegram. 5 клипов в месяц бесплатно.",
    skip: "Перейти к содержанию",
    navLabel: "Главное меню",
    languageLabel: "Язык",
    nav: { grades: "Редкость", steps: "Как это работает", ai: "ИИ-комментатор", price: "Цена", faq: "Вопросы" },
    open: "Войти",
    openSignedIn: "Мой кабинет",
    heroTitle: "Вы играете. Клипы находим мы.",
    heroText:
      "Nishon читает демо вашего матча CS2 раунд за раундом, находит лучшие моменты и присылает готовый клип в Telegram.",
    heroCta: "Начать со Steam",
    heroBot: "Открыть бота в Telegram",
    heroNote: "Бесплатно: 5 клипов в месяц. Карта не нужна.",
    videoLabel: "Настоящий клип CS2, записанный Nishon",
    videoCaption: "Inferno, раунд 14. Этот клип Nishon записал сам.",
    sampleTitle: "Один матч, пять моментов",
    sampleHint: "Пример матча. Нажмите на цветной раунд.",
    sampleRound: "раунд",
    sampleMoments: [
      { id: "a", round: 3, grade: "milspec", title: "Дабл-килл с AK-47", detail: "2 убийства, 1 в голову" },
      { id: "b", round: 8, grade: "restricted", title: "Трипл-килл с AWP", detail: "3 убийства с одной позиции" },
      { id: "c", round: 12, grade: "classified", title: "Клатч 1 на 2", detail: "Конец раунда против двоих" },
      { id: "d", round: 17, grade: "covert", title: "Эйс", detail: "5 убийств, вся команда" },
      { id: "e", round: 21, grade: "rare", title: "Клатч 1 на 4", detail: "Самый редкий момент матча" },
    ],
    gradesTitle: "У каждого момента своя редкость",
    gradesText:
      "Цвета редкости скинов вы знаете. Моменты мы оцениваем так же: один взгляд на матч, и понятно, что стоит превратить в клип.",
    grades: [
      { grade: "milspec", name: "Mil-Spec", rule: "Дабл-килл" },
      { grade: "restricted", name: "Restricted", rule: "Трипл-килл, 1 на 1" },
      { grade: "classified", name: "Classified", rule: "Квадра-килл, 1 на 2" },
      { grade: "covert", name: "Covert", rule: "Эйс, 1 на 3" },
      { grade: "rare", name: "★ Rare", rule: "1 на 4 и 1 на 5" },
    ],
    stepsTitle: "Подключаете один раз, дальше просто играете",
    steps: [
      { title: "Подключите Steam", text: "Войдите через Steam и введите два кода истории матчей. Их выдаёт страница поддержки Steam." },
      { title: "Играйте", text: "Новые матчи Competitive и Premier находятся сами. Демо скачивается, каждый раунд проверяется." },
      { title: "Получите клип", text: "Выбираете момент, нажимаете «Создать клип», и готовое видео приходит в Telegram. Первый клип в подарок: лучший момент запишем и пришлём сами." },
    ],
    stepsSafe: "Мы никогда не спрашиваем пароль Steam. Вход идёт на странице самого Steam, а коды хранятся в зашифрованном виде.",
    aiTitle: "ИИ-комментатор для вашего клипа",
    aiText:
      "ИИ читает факты момента и пишет заголовок, короткий комментарий в стиле турнирного кастера и один совет. На узбекском, русском или английском.",
    aiPoints: ["Готовый заголовок для клипа", "Комментарий, который не стыдно отправить друзьям", "Один совет на следующий матч"],
    aiFacts: "Факты из демо",
    aiFactsList: ["Inferno, раунд 14", "2 убийства, 1 в голову", "HE, затем Negev"],
    aiSampleTitle: "Граната начала, Negev закончил",
    aiSampleText: "Раунд 14, Inferno. Первого забирает граната, второму Negev отвечает точно в голову. Шумно, зато точно!",
    aiSampleNote: "Пример текста. ИИ-комментатор в бета-версии.",
    botTitle: "Клип сам приходит в Telegram",
    botText:
      "Не нужно искать и скачивать файл. Бот присылает видео с картой, раундом и редкостью, остаётся переслать его друзьям.",
    botCaptionTitle: "Дабл-килл, Negev",
    botCaption: "Inferno, раунд 14. 2 убийства, 1 в голову",
    botButton: "Все мои клипы",
    botOpen: "@nishoncs2_bot",
    statusTitle: "Что работает сейчас",
    statuses: [
      { name: "Вход через Steam", state: "live", label: "Работает", text: "Через официальную страницу Steam." },
      { name: "Разбор матчей и клипы", state: "beta", label: "Закрытая бета", text: "Проверяем на демо Competitive. Места открываем постепенно." },
      { name: "FACEIT", state: "beta", label: "Тест", text: "Вы загружаете демо на сайт файлом. Автоматического добавления пока нет." },
    ],
    priceTitle: "Пока один тариф: бесплатный",
    priceText: "Во время беты платить не нужно.",
    pricePlan: "Бесплатно",
    priceAmount: "0 сум",
    pricePoints: ["5 клипов в месяц и один клип в подарок", "До 1080p, 60 fps", "Отправка в Telegram: для подписчиков канала @nishoncs2", "Все моменты с редкостью"],
    priceLater: "Платные тарифы с большим числом клипов появятся позже. Цены объявим заранее.",
    faqTitle: "Вопросы",
    faq: [
      { question: "Как получить хайлайты CS2?", answer: "Войдите на nishoncs.uz через Steam и один раз введите коды матчей. Новые матчи Nishon находит сам и выбирает из демо лучшие моменты. Вы отмечаете понравившийся и получаете готовый клип на сайте или в Telegram. Бот отправляет клипы подписчикам канала @nishoncs2." },
      { question: "Нужно ли записывать экран во время игры?", answer: "Нет. Клип записывается из демо матча, устанавливать программы на компьютер тоже не нужно." },
      { question: "Нужно ли вводить пароль Steam?", answer: "Нет. Вы входите на странице самого Steam, к нам приходит только открытый SteamID. Коды истории матчей нужны лишь для поиска матчей, удалить их можно в любой момент." },
      { question: "Какие матчи учитываются?", answer: "Competitive и Premier. Пока мы проверили работу на демо Competitive, проверка Premier продолжается." },
      { question: "Можно ли сделать клип из матча FACEIT?", answer: "Эта часть проверяется: вы скачиваете демо с FACEIT и загружаете файл на сайт. Чтобы добавлять матчи автоматически, нужно официальное разрешение FACEIT." },
      { question: "Сколько ждать клип?", answer: "В тестах клип обычно был готов в пределах пяти минут. Если есть очередь, дольше." },
      { question: "Можно ли сделать клип из старого матча?", answer: "Steam хранит демо ограниченное время. Если демо ещё доступно, можно." },
    ],
    finalTitle: "Следующий эйс не потеряется",
    finalCta: "Начать со Steam",
    footerNote: "Nishon: независимый проект, не связанный официально с Valve, Steam и FACEIT.",
  },
  EN: {
    metaTitle: "Nishon: CS2 highlights and clips from your matches",
    metaDescription:
      "CS2 highlights without screen recording. Nishon finds the aces, clutches and multi-kills in your match demo, turns them into clips and sends them to Telegram. 5 free clips a month.",
    skip: "Skip to content",
    navLabel: "Main menu",
    languageLabel: "Language",
    nav: { grades: "Grades", steps: "How it works", ai: "AI caster", price: "Price", faq: "Questions" },
    open: "Sign in",
    openSignedIn: "My dashboard",
    heroTitle: "You play. We find the clips.",
    heroText:
      "Nishon reads your CS2 match demo round by round, finds your best moments and sends the finished clip to Telegram.",
    heroCta: "Start with Steam",
    heroBot: "Open the Telegram bot",
    heroNote: "Free: 5 clips a month. No card needed.",
    videoLabel: "A real CS2 clip recorded by Nishon",
    videoCaption: "Inferno, round 14. Nishon recorded this clip by itself.",
    sampleTitle: "One match, five moments",
    sampleHint: "Sample match. Click a coloured round.",
    sampleRound: "round",
    sampleMoments: [
      { id: "a", round: 3, grade: "milspec", title: "Double kill with the AK-47", detail: "2 kills, 1 headshot" },
      { id: "b", round: 8, grade: "restricted", title: "Triple kill with the AWP", detail: "3 kills from one position" },
      { id: "c", round: 12, grade: "classified", title: "1v2 clutch", detail: "End of the round against two" },
      { id: "d", round: 17, grade: "covert", title: "Ace", detail: "5 kills, the whole team" },
      { id: "e", round: 21, grade: "rare", title: "1v4 clutch", detail: "The rarest moment of the match" },
    ],
    gradesTitle: "Every moment has a grade",
    gradesText:
      "You already know skin rarity colours. We grade moments the same way, so one look at a match tells you what deserves a clip.",
    grades: [
      { grade: "milspec", name: "Mil-Spec", rule: "Double kill" },
      { grade: "restricted", name: "Restricted", rule: "Triple kill, 1v1" },
      { grade: "classified", name: "Classified", rule: "Quad kill, 1v2" },
      { grade: "covert", name: "Covert", rule: "Ace, 1v3" },
      { grade: "rare", name: "★ Rare", rule: "1v4 and 1v5" },
    ],
    stepsTitle: "Connect once, then just play",
    steps: [
      { title: "Connect Steam", text: "Sign in through Steam and enter two match history codes. Steam’s help page gives you both." },
      { title: "Play", text: "New Competitive and Premier matches are found for you. The demo is downloaded and every round is checked." },
      { title: "Get the clip", text: "Pick a moment, press “Create clip” and the video arrives in Telegram. The first clip is a gift: we record your best moment and send it ourselves." },
    ],
    stepsSafe: "We never ask for your Steam password. You sign in on Steam’s own page, and the codes are stored encrypted.",
    aiTitle: "An AI caster for your clip",
    aiText:
      "The AI reads the facts of the moment and writes a title, a short call in the style of a tournament caster and one tip. In Uzbek, Russian or English.",
    aiPoints: ["A title ready for the clip", "A call worth sending to friends", "One tip for the next match"],
    aiFacts: "Facts from the demo",
    aiFactsList: ["Inferno, round 14", "2 kills, 1 headshot", "HE, then Negev"],
    aiSampleTitle: "The grenade opened, the Negev closed",
    aiSampleText: "Round 14 on Inferno. The grenade takes the first, and the Negev answers the second straight to the head. Loud, but not careless!",
    aiSampleNote: "Sample text. The AI caster is in beta.",
    botTitle: "The clip comes to Telegram by itself",
    botText:
      "No searching for files, no downloads. The bot sends the video with its map, round and grade, ready to forward to friends.",
    botCaptionTitle: "Double kill, Negev",
    botCaption: "Inferno, round 14. 2 kills, 1 headshot",
    botButton: "All my clips",
    botOpen: "@nishoncs2_bot",
    statusTitle: "What works right now",
    statuses: [
      { name: "Steam sign-in", state: "live", label: "Working", text: "Through the official Steam page." },
      { name: "Match analysis and clips", state: "beta", label: "Closed beta", text: "Being tested on Competitive demos. Places open gradually." },
      { name: "FACEIT", state: "beta", label: "Testing", text: "You upload the demo to the site as a file. Matches are not added automatically yet." },
    ],
    priceTitle: "One plan for now: free",
    priceText: "You pay nothing during the beta.",
    pricePlan: "Free",
    priceAmount: "$0",
    pricePoints: ["5 clips a month and one gift clip", "Up to 1080p, 60 fps", "Telegram delivery for @nishoncs2 channel subscribers", "Every moment with its grade"],
    priceLater: "Paid plans with more clips come later. We will announce prices in advance.",
    faqTitle: "Questions",
    faq: [
      { question: "How do I get CS2 highlights?", answer: "Sign in to nishoncs.uz with Steam and enter your match codes once. Nishon finds your new matches itself and picks the best moments from the demo. You choose the one you like and get the finished clip on the site or in Telegram. The bot sends clips to subscribers of the @nishoncs2 channel." },
      { question: "Do I need to record my screen while playing?", answer: "No. The clip is recorded from the match demo, and there is nothing to install on your computer." },
      { question: "Do I have to enter my Steam password?", answer: "No. You sign in on Steam’s own page and we only receive your public SteamID. The match history codes are used only to find matches, and you can delete them at any time." },
      { question: "Which matches count?", answer: "Competitive and Premier. So far we have tested with Competitive demos; Premier testing continues." },
      { question: "Can I clip a FACEIT match?", answer: "This part is being tested: you download the demo from FACEIT and upload the file here. Adding matches automatically needs official permission from FACEIT." },
      { question: "How long does a clip take?", answer: "In our tests a clip was usually ready within five minutes. It takes longer when there is a queue." },
      { question: "Can I clip an old match?", answer: "Steam keeps demos for a limited time. If the demo is still available, yes." },
    ],
    finalTitle: "Don’t lose your next ace",
    finalCta: "Start with Steam",
    footerNote: "Nishon is an independent project with no official ties to Valve, Steam or FACEIT.",
  },
};
