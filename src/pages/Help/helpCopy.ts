import type { Language } from "../../types/language";

export type Question = {
  question: string;
  answer: string;
  /** Answers that depend on the player's account. */
  cases?: Array<{ head: string; text: string }>;
};

/** The questions of the first page, which signed-in people see too. */
export const faqCopy: Record<Language, Question[]> = {
  UZ: [
    { question: "CS2 highlight qanday olinadi?", answer: "nishoncs.uz ga Steam orqali kiring va match kodlarini bir marta kiriting. Keyingi matchlaringizni Nishon o‘zi topadi, demodan eng zo‘r momentlarni ajratadi. Yoqqanini tanlaysiz va tayyor CS2 klipni saytda yoki Telegram’da olasiz. Bot klipni @nishoncs2 kanaliga obuna bo‘lganlarga yuboradi." },
    { question: "O‘yin paytida ekranni yozib borish kerakmi?", answer: "Yo‘q. Klip match demosidan yoziladi, kompyuteringizga dastur o‘rnatish ham shart emas." },
    { question: "Steam parolimni kiritishim kerakmi?", answer: "Yo‘q. Siz Steam’ning o‘z sahifasida kirasiz, bizga faqat ochiq SteamID keladi. Match tarixi kodlari faqat matchlarni topish uchun ishlatiladi, ularni istagan payt o‘chirasiz." },
    { question: "Qaysi matchlar hisobga olinadi?", answer: "Premier va Competitive matchlaringizni o‘zimiz topamiz. FACEIT matchini Matchlar bo‘limida havolasi yoki demo fayli bilan qo‘shasiz." },
    { question: "FACEIT matchidan klip olsa bo‘ladimi?", answer: "Ha. Matchlar bo‘limiga match havolasini tashlang: demosini qanday olishni ko‘rsatamiz. Demo faylini yuklasangiz ham bo‘ladi, saytda ham, Telegram’dagi ilovada ham. Matchlarni avtomatik qo‘shish uchun FACEIT’ning rasmiy ruxsati kerak." },
    { question: "Klip qancha vaqtda tayyor bo‘ladi?", answer: "Sinovlarda klip odatda besh daqiqagacha tayyor bo‘ldi. Navbat bo‘lsa ko‘proq vaqt ketadi." },
    { question: "Eski matchdan klip olsa bo‘ladimi?", answer: "Steam demolarni cheklangan vaqt saqlaydi. Demo hali mavjud bo‘lsa, bo‘ladi." },
  ],
  RU: [
    { question: "Как получить хайлайты CS2?", answer: "Войдите на nishoncs.uz через Steam и один раз введите коды матчей. Новые матчи Nishon находит сам и выбирает из демо лучшие моменты. Вы отмечаете понравившийся и получаете готовый клип на сайте или в Telegram. Бот отправляет клипы подписчикам канала @nishoncs2." },
    { question: "Нужно ли записывать экран во время игры?", answer: "Нет. Клип записывается из демо матча, устанавливать программы на компьютер тоже не нужно." },
    { question: "Нужно ли вводить пароль Steam?", answer: "Нет. Вы входите на странице самого Steam, к нам приходит только открытый SteamID. Коды истории матчей нужны лишь для поиска матчей, удалить их можно в любой момент." },
    { question: "Какие матчи учитываются?", answer: "Матчи Premier и Competitive мы находим сами. Матч FACEIT можно добавить в разделе матчей: ссылкой или файлом демо." },
    { question: "Можно ли сделать клип из матча FACEIT?", answer: "Да. Вставьте ссылку на матч в разделе матчей: мы покажем, как взять его демо. Можно загрузить и файл демо, на сайте или в приложении в Telegram. Чтобы добавлять матчи автоматически, нужно официальное разрешение FACEIT." },
    { question: "Сколько ждать клип?", answer: "В тестах клип обычно был готов в пределах пяти минут. Если есть очередь, дольше." },
    { question: "Можно ли сделать клип из старого матча?", answer: "Steam хранит демо ограниченное время. Если демо ещё доступно, можно." },
  ],
  EN: [
    { question: "How do I get CS2 highlights?", answer: "Sign in to nishoncs.uz with Steam and enter your match codes once. Nishon finds your new matches itself and picks the best moments from the demo. You choose the one you like and get the finished clip on the site or in Telegram. The bot sends clips to subscribers of the @nishoncs2 channel." },
    { question: "Do I need to record my screen while playing?", answer: "No. The clip is recorded from the match demo, and there is nothing to install on your computer." },
    { question: "Do I have to enter my Steam password?", answer: "No. You sign in on Steam’s own page and we only receive your public SteamID. The match history codes are used only to find matches, and you can delete them at any time." },
    { question: "Which matches count?", answer: "We find your Premier and Competitive matches ourselves. A FACEIT match is added in the matches section, by its link or demo file." },
    { question: "Can I clip a FACEIT match?", answer: "Yes. Paste the match link on the matches page and we show how to get its demo. You can also upload the demo file, here or in the Telegram app. Adding matches automatically needs official permission from FACEIT." },
    { question: "How long does a clip take?", answer: "In our tests a clip was usually ready within five minutes. It takes longer when there is a queue." },
    { question: "Can I clip an old match?", answer: "Steam keeps demos for a limited time. If the demo is still available, yes." },
  ],
};

type HelpCopy = {
  title: string;
  text: string;
  problemsTitle: string;
  problems: Question[];
  generalTitle: string;
  adminTitle: string;
  adminText: string;
  adminButton: string;
  adminProfile: string;
};

export const helpCopy: Record<Language, HelpCopy> = {
  UZ: {
    title: "Savollar",
    text: "Ko‘p so‘raladigan savollarga javoblar. Topa olmasangiz, adminga yozing.",
    problemsTitle: "Nimadir ishlamayaptimi?",
    problems: [
      { question: "Matchim nega chiqmayapti?", answer: "Avval Profilda match kodlari kiritilganini tekshiring. Nishon faqat Competitive va Premier matchlarni topadi, ular tugagandan keyin demosi tayyor bo‘lishi uchun biroz vaqt ketadi. Kodlar joyida bo‘lsa, birozdan keyin Matchlar sahifasini yangilang." },
      {
        question: "Ikkinchi kod (CSGO- bilan boshlanadigan) Steam’da yo‘q. Nima qilay?",
        answer: "Avval akkauntingizda Prime Status borligini tekshiring: bu kod shunga bog‘liq.",
        cases: [
          { head: "Prime yo‘q", text: "Steam ikkinchi kodni bermaydi, Competitive o‘ynagan bo‘lsangiz ham. Bu xato emas, kodsiz ham bo‘ladi: birga o‘ynagan do‘stingizdan match demosini oling va Matchlar sahifasiga yuklang." },
          { head: "Prime bor", text: "Kod tugagan matchdan keyin chiqadi. Premier yoki Competitive matchni oxirigacha o‘ynab, Steam sahifasini yangilang." },
        ],
      },
      { question: "Klip Telegram’ga nega kelmadi?", answer: "Uch narsani tekshiring: Profilda Telegram ulangan va klip yuborish yoqilgan bo‘lsin, siz @nishoncs2 kanaliga obuna bo‘lgan bo‘ling. Klip saytdagi Kliplar sahifasida ham turadi, uni o‘sha yerdan yuklab olsangiz bo‘ladi." },
      { question: "Do‘stim nega ro‘yxatda yo‘q?", answer: "Do‘stlar sahifasida Steam do‘stlaringiz chiqadi. Do‘stingiz Steam’da o‘yin ma’lumotlarini yopib qo‘ygan yoki CS2 o‘ynamagan bo‘lsa, uni solishtirib bo‘lmaydi. O‘zingizning do‘stlar ro‘yxatingiz ham Steam’da ochiq bo‘lishi kerak." },
    ],
    generalTitle: "Umumiy savollar",
    adminTitle: "Javob topmadingizmi?",
    adminText: "Botimizda adminga yozing, javob ham o‘sha yerga keladi. Steam parolingiz va match kodlaringizni hech kimga yubormang.",
    adminButton: "Botda yozish",
    adminProfile: "Adminning profili",
  },
  RU: {
    title: "Вопросы",
    text: "Ответы на частые вопросы. Если не нашли свой, напишите админу.",
    problemsTitle: "Что-то не работает?",
    problems: [
      { question: "Почему нет моего матча?", answer: "Сначала проверьте в Профиле, введены ли коды матчей. Nishon находит только Competitive и Premier, и после игры нужно немного времени, пока появится демо. Если коды на месте, обновите страницу матчей чуть позже." },
      {
        question: "В Steam нет второго кода (он начинается с CSGO-). Что делать?",
        answer: "Сначала проверьте, есть ли у аккаунта Prime Status: код зависит от него.",
        cases: [
          { head: "Prime нет", text: "Steam не даёт второй код, даже после матча Competitive. Это не ошибка, можно и без него: возьмите демо матча у друга, с которым играли, и загрузите на странице матчей." },
          { head: "Prime есть", text: "Код появляется после завершённого матча. Доиграйте Premier или Competitive до конца и обновите страницу Steam." },
        ],
      },
      { question: "Почему клип не пришёл в Telegram?", answer: "Проверьте три вещи: в Профиле подключён Telegram и включена отправка клипов, а вы подписаны на канал @nishoncs2. Клип есть и на сайте, на странице клипов, его можно скачать оттуда." },
      { question: "Почему друга нет в списке?", answer: "На странице друзей показаны ваши друзья из Steam. Если друг скрыл игровые данные в Steam или не играл в CS2, сравнить его нельзя. Ваш собственный список друзей в Steam тоже должен быть открыт." },
    ],
    generalTitle: "Общие вопросы",
    adminTitle: "Не нашли ответ?",
    adminText: "Напишите админу через нашего бота, ответ придёт туда же. Никому не отправляйте пароль Steam и коды матчей.",
    adminButton: "Написать в боте",
    adminProfile: "Профиль админа",
  },
  EN: {
    title: "Questions",
    text: "Answers to common questions. If yours is not here, message the admin.",
    problemsTitle: "Something not working?",
    problems: [
      { question: "Why is my match missing?", answer: "First check in your Profile that the match codes are saved. Nishon finds only Competitive and Premier matches, and the demo takes a little while to appear after the game. If the codes are there, refresh the matches page a bit later." },
      {
        question: "Steam shows no second code (the one starting with CSGO-). What now?",
        answer: "First check whether your account has Prime Status: the code depends on it.",
        cases: [
          { head: "Without Prime", text: "Steam gives no second code, even after a Competitive match. Nothing is broken, and you can go on without it: get the match demo from a friend you played with and upload it on the matches page." },
          { head: "With Prime", text: "The code appears after a finished match. Play a Premier or Competitive match to the end, then refresh the Steam page." },
        ],
      },
      { question: "Why did my clip not arrive in Telegram?", answer: "Check three things: Telegram is connected in your Profile, clip delivery is on, and you follow the @nishoncs2 channel. The clip is also on the clips page of the site, where you can download it." },
      { question: "Why is my friend not on the list?", answer: "The friends page shows your Steam friends. If a friend hides their game details on Steam or has never played CS2, there is nothing to compare. Your own Steam friends list has to be public too." },
    ],
    generalTitle: "General questions",
    adminTitle: "No answer here?",
    adminText: "Message the admin through our bot, and the answer comes there too. Never send anyone your Steam password or match codes.",
    adminButton: "Write in the bot",
    adminProfile: "Admin’s profile",
  },
};
