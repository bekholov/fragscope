import type { Language } from "../../types/language";

type PrivacyCopy = {
  title: string;
  updated: string;
  intro: string;
  home: string;
  sections: Array<{ title: string; items: string[] }>;
  contactTitle: string;
  contactText: string;
  contactLink: string;
};

// Every line describes what the code does today. Change both together.
export const privacyCopy: Record<Language, PrivacyCopy> = {
  UZ: {
    title: "Maxfiylik siyosati",
    updated: "Yangilangan sana: 27-dekabr, 2026",
    intro: "Nishon siz haqingizda nimani saqlaydi, kimga beradi va buni qanday o‘chirasiz.",
    home: "Bosh sahifa",
    sections: [
      {
        title: "Nimani saqlaymiz",
        items: [
          "Steam: SteamID, ism, avatar va profilingiz ochiq bo‘lsa, CS2 statistikangiz.",
          "Telegram’ni ulasangiz yoki botni ochsangiz: Telegram ID va tanlagan til. Akkaunt ulansa, ism va rasm ham.",
          "Match kodlari: Steam authentication code va oxirgi match kodi. Ular bazada shifrlangan holda turadi.",
          "Matchlar: o‘yin yozuvi (demo) va undan olingan raundlar, kill va momentlar. Demoda matchdagi boshqa o‘yinchilarning ismi va SteamID’si ham bo‘ladi.",
          "Siz yaratgan yoki avtomatik yozilgan kliplar.",
          "Do‘st taklifi: sizni kim taklif qilgani va kimlarni taklif qilganingiz. Do‘stingiz qo‘shilib, birinchi matchi tahlil qilinsa, sizga uning Steam’dagi ismini yozamiz.",
          "Haftalik gazeta: qaysi haftaniki yuborilgani. Matni va rasmi saqlanmaydi. Botning sozlamalarida o‘chiriladi.",
          "Do‘stlar bo‘limi: Steam’dagi ochiq do‘stlar ro‘yxatingiz va do‘stlaringizning ochiq CS2 statistikasi Steam’dan olinadi va bazaga yozilmaydi. Do‘stingiz bilan bir jamoada o‘ynagan bo‘lsangiz, uning Nishon’da tahlil qilingan matchlari bo‘yicha umumiy ko‘rsatkichlari, matchlari soni va darajasi solishtiriladi. Steam ro‘yxatingiz yopiq bo‘lsa, siz bilan bir jamoada o‘ynaganlar chiqadi. Kim kimni necha marta qutqargani ham shu matchlardan sanaladi. Siz ham ularga shunday ko‘rinasiz.",
          "Kirish ma’lumoti: brauzer nomi va IP manzilning xeshi. IP manzilning o‘zi bazaga yozilmaydi, lekin server jurnallarida ko‘rinishi mumkin.",
        ],
      },
      {
        title: "Nimani so‘ramaymiz",
        items: [
          "Steam parolingiz va Steam Guard kodini hech qachon so‘ramaymiz. Kirish Steam’ning o‘z sahifasida bo‘ladi.",
          "Saytda reklama va kuzatuvchi skriptlar yo‘q. Ma’lumotingizni sotmaymiz.",
        ],
      },
      {
        title: "Kimlar bilan ishlaymiz",
        items: [
          "Steam: kirish, statistika va matchlarni topish uchun.",
          "Telegram: bot orqali klip va xabar yuborish, @nishoncs2 kanaliga obunani tekshirish uchun.",
          "Botda adminga yozsangiz, xabaringiz, Telegram ismingiz va akkauntingiz holati (Steam ismi, matchlar va kliplar soni, oxirgi xato) adminning yopiq Telegram guruhiga boradi. Bazada xabar matni saqlanmaydi, faqat javobni sizga yetkazish uchun xabar raqami 90 kun turadi. Guruhdagi xabarni o‘chirishni so‘rashingiz mumkin.",
          "Vercel va Render: sayt, server va baza shu xizmatlarda ishlaydi.",
          "Cloudflare: klip fayllari, bazaning zaxira nusxasi va siz yuklayotgan demo tekshirilguncha yopiq omborda turadi.",
          "Anthropic (Claude): faqat AI sharh tugmasini bossangiz, o‘sha momentning o‘yin faktlari yuboriladi. Ismingiz va SteamID’ingiz yuborilmaydi.",
        ],
      },
      {
        title: "Cookie",
        items: [
          "Faqat kirish uchun kerakli cookie’lar bor: sessiya va uni himoya qiluvchi kod. Ular 7 kun turadi.",
          "Brauzeringizda tanlagan til, «bu mening kompyuterim» degan javobingiz va orqa fon uchun oxirgi match xaritasining nomi saqlanadi. Taklif havolasi bilan kelsangiz, uning kodi 30 kungacha yoki siz kirguningizcha turadi.",
        ],
      },
      {
        title: "Qancha saqlanadi va qanday o‘chiriladi",
        items: [
          "Demo fayllar yuklanganidan 30 kun o‘tgach o‘chiriladi. Undan olingan momentlar ro‘yxati qoladi.",
          "FACEIT demosida o‘yinchilarning ovozli suhbati ham yozilgan bo‘ladi. Klipga ular tushmaydi. Klip yaratishda “Sheriklar ovozi”ni o‘zingiz yoqsangiz, faqat jamoadoshlaringizning ovozi eshitiladi. Bunday klipni ulashsangiz, ovozlarni havolani olganlar ham eshitadi.",
          "Klipni o‘zingiz ulashmasangiz, uni boshqalar ko‘rmaydi. Ulashsangiz, havolani olgan har kim klipni, o‘yindagi ismingizni va match faktlarini ko‘radi. Havolani istalgan payt yopasiz, lekin ochib turgan odam videoni yana 3 soatgacha ko‘rishi yoki saqlab olgan bo‘lishi mumkin.",
          "Klipni saytdagi Kliplar sahifasida, ilovada yoki botda o‘chirasiz. Fayl serverdan ham o‘chadi, Telegram chatiga kelgan video esa chatda qoladi.",
          "Bazaning zaxira nusxalari taxminan 14 kun turadi. O‘chirilgan yozuvlar shu muddatdan keyin ulardan ham yo‘qoladi.",
          "Match kodlarini va Telegram ulanishini saytdagi Profil sahifasida o‘chirasiz.",
          "Akkauntni butunlay o‘chirish ham Profil sahifasida. Hamma ma’lumotingiz va kliplaringiz darhol, demo fayllar taxminan bir soat ichida o‘chadi. Boshqa foydalanuvchi bilan birga o‘ynagan match uning tarixida qoladi.",
          "Oylik limit qayta ochilmasligi uchun faqat shu oyda yozilgan kliplaringiz soni qoladi. U akkauntingizning xeshi bilan saqlanadi va keyingi oyda kerak bo‘lmay, o‘chiriladi. Sovg‘a klip va taklif uchun kliplar bir marta berilishi uchun Steam akkauntingizning xeshi ham qoladi, undan akkauntning o‘zini bilib bo‘lmaydi.",
        ],
      },
    ],
    contactTitle: "Savollar",
    contactText: "Savolingiz bo‘lsa yoki akkauntni o‘chira olmasangiz, Telegram’da adminga yozing. Steam parolingiz va match kodlaringizni yubormang.",
    contactLink: "Bizga yozish",
  },
  RU: {
    title: "Политика конфиденциальности",
    updated: "Обновлено 27 декабря 2026 года",
    intro: "Что Nishon хранит о вас, кому передаёт и как это удалить.",
    home: "Главная",
    sections: [
      {
        title: "Что мы храним",
        items: [
          "Steam: SteamID, имя, аватар и, если профиль открыт, статистику CS2.",
          "Если вы подключили Telegram или открыли бота: Telegram ID и выбранный язык. При подключённом аккаунте также имя и фото.",
          "Коды матчей: Steam authentication code и код последнего матча. В базе они лежат в зашифрованном виде.",
          "Матчи: запись игры (демо) и полученные из неё раунды, убийства и моменты. В демо есть имена и SteamID других игроков матча.",
          "Клипы, которые вы создали или которые записались автоматически.",
          "Приглашения: кто пригласил вас и кого пригласили вы. Когда первый матч друга разобран, мы сообщаем вам его имя в Steam.",
          "Газета недели: за какую неделю она отправлена. Текст и картинка не хранятся. Отключается в настройках бота.",
          "Раздел «Друзья»: ваш открытый список друзей и открытая статистика CS2 друзей берутся из Steam и в базу не записываются. Если вы играли с другом в одной команде, сравниваются общие показатели, число матчей и уровень по его матчам, разобранным в Nishon. Если список в Steam скрыт, показываем тех, кто играл с вами в одной команде. По этим же матчам считаем, кто кого сколько раз спас. Так же и они видят вас.",
          "Данные входа: название браузера и хеш IP-адреса. Сам IP-адрес в базу не записывается, но может быть виден в журналах сервера.",
        ],
      },
      {
        title: "Чего мы не просим",
        items: [
          "Мы никогда не спрашиваем пароль Steam и код Steam Guard. Вход проходит на странице самого Steam.",
          "На сайте нет рекламы и следящих скриптов. Мы не продаём ваши данные.",
        ],
      },
      {
        title: "С кем мы работаем",
        items: [
          "Steam: вход, статистика и поиск матчей.",
          "Telegram: отправка клипов и сообщений через бота, проверка подписки на канал @nishoncs2.",
          "Если вы пишете админу через бота, сообщение, ваше имя в Telegram и состояние аккаунта (имя в Steam, число матчей и клипов, последняя ошибка) приходят в закрытую Telegram-группу админа. Текст в базе не хранится, только номер сообщения на 90 дней, чтобы доставить вам ответ. Вы можете попросить удалить сообщение из группы.",
          "Vercel и Render: на них работают сайт, сервер и база.",
          "Cloudflare: файлы клипов, резервная копия базы и загружаемое вами демо до проверки лежат в закрытом хранилище.",
          "Anthropic (Claude): только если вы нажали кнопку AI-комментария, туда уходят игровые факты этого момента. Имя и SteamID не передаются.",
        ],
      },
      {
        title: "Cookie",
        items: [
          "Есть только cookie, нужные для входа: сессия и защищающий её код. Они живут 7 дней.",
          "В браузере сохраняются выбранный язык, ваш ответ «это мой компьютер» и название карты последнего матча для фона. Если вы пришли по приглашению, его код хранится до входа, но не дольше 30 дней.",
        ],
      },
      {
        title: "Сколько хранится и как удалить",
        items: [
          "Файлы демо удаляются через 30 дней после загрузки. Список моментов из них остаётся.",
          "В демо FACEIT записан и голосовой чат игроков. В клип они не попадают. Если при создании клипа вы сами включите «Голоса союзников», будет слышно только ваших союзников. Если вы поделитесь таким клипом, эти голоса услышат и те, у кого есть ссылка.",
          "Никто не видит клип, пока вы им не поделитесь. Если поделитесь, любой, у кого есть ссылка, увидит клип, ваше имя в игре и факты о матче. Ссылку можно закрыть в любой момент, но тот, у кого страница уже открыта, сможет смотреть видео ещё до 3 часов или мог его сохранить.",
          "Клип можно удалить на странице «Клипы», в приложении или в боте. Файл удаляется и с сервера, а видео, уже присланное в чат Telegram, остаётся в чате.",
          "Резервные копии базы хранятся около 14 дней. После этого удалённые записи исчезают и из них.",
          "Коды матчей и подключение Telegram удаляются на странице профиля на сайте.",
          "Там же можно удалить аккаунт целиком. Все ваши данные и клипы удаляются сразу, файлы демо примерно в течение часа. Матч, сыгранный вместе с другим пользователем, остаётся в его истории.",
          "Чтобы месячный лимит нельзя было сбросить, остаётся только число клипов за этот месяц. Оно хранится под хешем аккаунта и удаляется, когда месяц закончится. Чтобы клип в подарок и клипы за приглашение выдавались один раз, остаётся и хеш вашего аккаунта Steam, сам аккаунт по нему узнать нельзя.",
        ],
      },
    ],
    contactTitle: "Вопросы",
    contactText: "Если есть вопросы или не получается удалить аккаунт, напишите админу в Telegram. Не отправляйте пароль Steam и коды матчей.",
    contactLink: "Написать нам",
  },
  EN: {
    title: "Privacy policy",
    updated: "Updated 27 December 2026",
    intro: "What Nishon stores about you, who receives it and how to delete it.",
    home: "Home",
    sections: [
      {
        title: "What we store",
        items: [
          "Steam: your SteamID, name, avatar and, if your profile is public, your CS2 statistics.",
          "If you connect Telegram or open the bot: your Telegram ID and chosen language. With a connected account, also your name and photo.",
          "Match codes: your Steam authentication code and latest match code. They are encrypted in our database.",
          "Matches: the game recording (demo) and the rounds, kills and moments taken from it. A demo also holds the names and SteamIDs of the other players in the match.",
          "Clips you created or that were recorded automatically.",
          "Invites: who invited you and whom you invited. When a friend’s first match is analysed, we tell you their Steam name.",
          "Weekly paper: which week’s issue was sent. The text and picture are not stored. You can turn it off in the bot’s settings.",
          "Friends page: your public friends list and your friends’ public CS2 statistics are read from Steam and not written to the database. For a friend who played on your team, we compare totals, number of matches and level over their matches analysed by Nishon. If your Steam list is hidden, we show people who played on your team. Who saved whom, and how often, is counted from the same matches. They see you the same way.",
          "Sign-in details: your browser's name and a hash of your IP address. The IP address itself is not written to the database, but it can appear in server logs.",
        ],
      },
      {
        title: "What we never ask for",
        items: [
          "We never ask for your Steam password or Steam Guard code. You sign in on Steam's own page.",
          "The site has no ads and no tracking scripts. We do not sell your data.",
        ],
      },
      {
        title: "Who we work with",
        items: [
          "Steam: sign-in, statistics and finding your matches.",
          "Telegram: sending clips and messages through the bot, checking membership of the @nishoncs2 channel.",
          "If you message the admin through the bot, your message, your Telegram name and the state of your account (Steam name, number of matches and clips, last error) go to the admin’s private Telegram group. The text is not kept in the database, only the message number for 90 days so the answer can reach you. You can ask for the message in the group to be deleted.",
          "Vercel and Render: they run the site, the server and the database.",
          "Cloudflare: clip files, the backup copy of the database and, until it is checked, a demo you upload are kept in private storage.",
          "Anthropic (Claude): only when you press the AI caster button, the game facts of that moment are sent. Your name and SteamID are not.",
        ],
      },
      {
        title: "Cookies",
        items: [
          "There are only the cookies sign-in needs: the session and the code that protects it. They last 7 days.",
          "Your browser keeps your chosen language, your \"this is my computer\" answer and the name of your last match's map for the background. If you came by an invite link, its code is kept until you sign in, 30 days at most.",
        ],
      },
      {
        title: "How long it stays and how to delete it",
        items: [
          "Demo files are deleted 30 days after they are downloaded. The list of moments found in them stays.",
          "A FACEIT demo also holds the players' voice chat. They are left out of the clip. If you turn on “Teammates’ voices” when creating it, only your teammates are heard. If you share such a clip, anyone with the link hears those voices too.",
          "Nobody else sees a clip unless you share it. If you do, anyone with the link sees the clip, your in-game name and the match facts. You can close the link at any time, but someone who already has the page open may watch the video for up to 3 more hours or may have saved it.",
          "You can delete a clip on the Clips page, in the app or in the bot. The file is removed from the server too; a video already sent to your Telegram chat stays in the chat.",
          "Backup copies of the database are kept for about 14 days. After that, deleted records are gone from them too.",
          "You can remove your match codes and the Telegram connection on the site's Profile page.",
          "You can delete your whole account there too. All your data and clips are deleted at once, demo files within about an hour. A match you played with another user stays in their history.",
          "So that the monthly limit cannot be reset, only the number of clips you made this month is kept. It is stored under a hash of your account and removed once the month is over. So that the gift clip and the clips for an invite are given only once, a hash of your Steam account is kept too; the account cannot be read from it.",
        ],
      },
    ],
    contactTitle: "Questions",
    contactText: "If you have a question or cannot delete your account, message the admin on Telegram. Don’t send your Steam password or match codes.",
    contactLink: "Contact us",
  },
};
