# Nishon (avvalgi nomi FRAGSCOPE): loyiha holati

Tekshirilgan sana: 2026-12-25. Manba: lokal working tree (`Desktop\FRAGSCOPE`), HANDOFF hujjati, amalda ishga tushirilgan testlar va bitta haqiqiy Competitive demo (`D:\demos`).
Bu fayl bilan kod farq qilsa, kodga ishoning va shu faylni yangilang.

Tekshirilmagan: ChatGPT chat tarixi (havola 503 berdi), `backend/.env` qiymatlari (ataylab o'qilmagan).

## Mahsulot

CS2 statistikasi va highlight platformasi. Asosiy zanjir:
match data → demo yuklash → parsing → moment aniqlash → clip render → video kutubxona → Telegram.

2026-12-24 da haqiqiy Competitive demo lokal, vaqtinchalik bazada boshidan oxirigacha o'tdi: demo saqlash → parser worker → Create Clip → render worker (csdm, CS2) → MP4 → video API. Demo qo'lda berildi, match va obuna sinov yozuvlari edi. Telegram'ga yuborish ham o'sha kuni lokal ishladi: 23 MB klip birinchi urinishda, 6 soniyada qabul qilindi (Bot API `ok`).

## Mahsulot qarori (2026-12-23)

- Raqobatchi va namuna: https://noscope.gg/ . Funksiya darajasida raqobat qilamiz, dizayn, matn va brendini ko'chirmaymiz.
- Asosiy demo manbasi: Steam (Premier, Competitive). FACEIT rasmiy ruxsat olingach. FACEIT kodi o'chirilmaydi.

Raqobatchi qanday ishlaydi (o'z saytidagi ma'lumot):
Steam'ga ikki kod bir marta ulanadi (authentication code va oxirgi match kodi) → match o'zi qo'shiladi → eng yaxshi moment Telegram'ga o'zi keladi → qolganlarini "Yaratish" tugmasi bilan. 2026-12-26 dagi narxi: Force Buy (1080p60) 3 oyga 94 500, yiliga 270 000 so'm; Full Buy (1080p120, raqib nigohi) 3 oyga 136 500, yiliga 390 000 so'm. Bu aksiya narxi (31-dekabrgacha), oddiysi oyiga 45 000 va 65 000. Klip soni saytida yozilmagan. FACEIT matchlari ham avtomatik, KAST va reyting, skin sovg'ali oylik liga bor. Ikkinchi raqib csdemo.uz: 37 ko'rsatkich, 2D replay, ochiq kliplar lentasi, kunlik bepul tangalar, o'zbek tili. To'lov: Click, Payme, Uzum, Uzcard, Humo, Visa.

Shuning uchun `.dem` faylni qo'lda yuklash faqat sinov bosqichi. Ommaviy versiyada avtomatik Steam ulanishi shart.

Bizda yetishmaydi:
- Yangi matchni topish va demosini yuklash yozildi (`npm run steam-worker`), 2026-12-24 da haqiqiy Steam kodlari bilan lokal ishladi: Steam kodlarni qabul qildi, kiritilgan matchning demosi yuklandi va momentlari chiqdi. O'sha kuni keyingi (yangi) match ham o'zi topildi: Steam yangi kodni berdi, demo (171 MB, Ancient, 20 raund) taxminan 1 daqiqada yuklandi va tahlil qilindi. Production'da ishlamaydi.
- Matchdan keyin eng yaxshi momentni avtomatik klip qilish yozildi (`queueAutomaticClip`), 2026-12-24 da haqiqiy matchda ishladi: klip o'zi navbatga tushdi, yozildi va Telegramga ketdi (qayta tahlildan taxminan 2 daqiqa). Moment chiqmagan o'yinchiga `eventDetection.ts` dagi `bestRound` bitta raund beradi: 30 soniya ichida kamida 2 kill, turi oddiy double/triple/quad kill, `evidence.slow` belgisi va pastroq ball bilan.
- Match hisoboti (2026-12-24, migration 021, `matchReport.ts`, `matchReportImage.ts`): tahlildan keyin bot bitta rasm yuboradi (karta, hisob, K/D, ADR, headshot, killar bo'yicha o'rin, raundlardagi killar) va ostida klip holati: yozilyapti, oylik limit tugadi, o'zingiz tanlang, moment yo'q. Klip yuborish yoqilganlarga boradi, har match bir marta, navbati `telegram_match_reports`. Rasm `@resvg/resvg-js` va `backend/assets/fonts` bilan chiziladi. Hisobot tugmalari `new:` bilan boshlanadi, shunda hisobot o'rnida qoladi.
- Klip dizayni (2026-12-24, `clipDesign.ts`, `composeClip`): ism kartasi, kill yozuvlari va hisoblagichi, killar orasidagi va boshidagi kutishni kesish, oxirida logo. Matn Telegram botdagi tilda (bo'lmasa uz), rang moment darajasidan. Clutch kesilmaydi, klip o'yinchining o'limidan oldin tugaydi. Kill belgisi `evidence.killTags` da, eski momentda faqat umumiy `tags` bor. Dizayn chiqmasa, oddiy klip beriladi va jurnalga `clip_design` yoziladi. Haqiqiy demo vaqtinchalik bazada to'liq o'tdi: 11,9 soniyalik klip 187 soniyada, 25 MB. Foydalanuvchining haqiqiy klipi ham shu dizayn bilan yozildi va Telegramga yuborildi (Bot API qabul qildi).
- Maxsus killar: noscope, ko'r holatda, devor orqali, tutun orqali (`killTagsOf` parserda, `specialMoment` aniqlashda). Boshqa momentda ko'rinmagan bo'lsa, alohida moment bo'ladi; tutun orqali yakka kill hisoblanmaydi. Haqiqiy demoda devor va tutun orqali killar topildi, noscope va ko'r holatdagisi faqat testda.
- Match qayta tahlil qilinsa (`faceit_demo_parses` o'chirilsa), uning kliplari ham bazadan o'chadi. Eski matchga yangi ma'lumotni qo'shib yozing.
- Vertikal nusxa (2026-12-24, migration 022, `verticalOverlaySvg`, `composeClip(..., true)`): 2026-12-27 dan faqat tanlansa (pastdagi "Video turi"), 9:16 video ham yasaladi, o'sha yozuvning o'zidan, CS2 qayta ochilmaydi. Bazada `vertical_*` ustunlari. Chiqmasa yoki joy yetmasa, oddiy klip baribir beriladi (jurnalda `vertical_clip`). Telegramga oddiy klip boradi, ostida "TikTok uchun" tugmasi (`tall:<id>`, `send_vertical`), saytda va mini app'da ham tanlash bor (`?format=vertical`). Eski kliplarda yo'q, chunki xom yozuv saqlanmaydi. Haqiqiy demo vaqtinchalik bazada to'liq o'tdi: 9,6 soniyalik klip, oddiysi 25 MB, vertikali 17 MB, jami 152 soniya. Sayt va mini app brauzerda sinaldi, 2026-12-24 da vertikal nusxa haqiqiy Telegramga ham yuborildi (Bot API qabul qildi).
- Klip effektlari (`piecesOf`): faqat oxirgi kill ikki barobar sekin (`slow`, klip 0,6 soniya uzayadi), oddiy va vertikal klipda ham, clutchda ham. Kadrning killda, boshida va sekin qismda yaqinlashishi foydalanuvchilar so'rovi bilan 2026-12-27 da olib tashlandi, qaytarmang.
- Klip holati bosqichlar bilan (2026-12-24, migration 023, `clipProgress.ts`, `telegramProgress.ts`, `src/ClipSteps.tsx`): foiz o'rniga navbat, yozib olish, dizayn, yuborish va qolgan vaqt botda, saytda va mini app'da. Vaqt oxirgi 20 klipning `started_at` dan `completed_at` gacha davomidan olinadi (75%-lik qiymat, hali o'lchov bo'lmasa 4 daqiqa), oshib ketsa raqam o'rniga "odatdagidan uzoqroq" chiqadi. Bot xabari `telegram_progress_messages` da saqlanadi va bot jarayoni uni o'zi tahrirlaydi (4 soniyada bir tekshiradi), tugma bosilsa kuzatish to'xtaydi. Render navbati endi eng uzoq kutgan odamdan boshlanadi (avval obunasi yangirog'i oldin olinardi). Saytda va mini app'da brauzerda sinaldi. Haqiqiy Telegramda foydalanuvchi sinab, ishlaganini tasdiqladi: klip 261 soniyada yozildi va yuborildi, xabar kuzatuvi o'zi yopildi. Xato bo'lgan klip xabari haqiqiy Telegramda kuzatilmagan.
- Kelishilgan, hali qilinmagan (2026-12-24): logo (burchakdagi belgi va oxiridagi karta) pullik obunada olib tashlanadi, bepulda qoladi; raqib nigohi (oxirgi kill o'ldirilgan o'yinchi ko'zi bilan) faqat namuna, qo'shish pullik obuna ishga tushganda qayta muhokama qilinadi. Raqib yozuvi uchun `playerSteamId` ga `victim_steam_id` berilsa yetadi, 5,5 soniyalik yozuv 86 soniyada chiqdi, uning niki yashirilishi kerak.
- Klipga filtr yo'q.
- O'zbek to'lov tizimlari yo'q (bazada faqat `manual` va `stripe`).
- Oylik clip ligasi yo'q (League sahifasi faqat FACEIT yoqilganda chiqadi, level va ELO ko'rsatadi).

Capture adapter uchun asosiy nomzod: CS Demo Manager (MIT), hujjat: https://cs-demo-manager.com/docs/cli
- `csdm video <demo> <start-tick> <end-tick> --focus-player <steamID64>`: sinaldi, 720p60 MP4 berdi. Avval `csdm analyze` kerak.
- Adapter `cs-demo-manager.exe` ni `ELECTRON_RUN_AS_NODE=1` va `resources/app.asar/cli.js` bilan chaqiradi: `csdm.cmd` shell'siz ishga tushmaydi.
- `--recording-system CS` bilan HLAE kerak emas. csdm video navbati pauzada bo'lsa, buyruq kutib qoladi.
- csdm videoni `--output` ichida o'zi yaratgan UUID papkaga `sequence-1-tick-...mp4` nomi bilan qo'yadi, `--output-file-name` ta'sir qilmadi.
- `csdm dl-valve` xato bo'lsa ham 0 kodini qaytaradi, natijani JSON va fayl bo'yicha tekshiring. 251 MB demo 32 soniyada yuklandi.
- `csdm dl-valve <share-code>`: sinaldi, demoni yuklaydi va arxivdan ochadi. Steam ochiq bo'lishi kerak. Rasmiy Valve API'si emas, serverda alohida Steam akkaunt bilan sinash kerak.
- Production render uchun CS2 o'rnatilgan, videokartali alohida kompyuter kerak. Sinov uchun shu kompyuter yetadi (CS2, csdm 3.21.1, FFmpeg bor). Render.com'dagi server bunga yaramaydi.
- Protokolga `playerSteamId` maydoni qo'shildi.

## Production holati (2026-12-26)

- Sayt manzili `https://nishoncs.uz` (2026-12-26 dan). `www` va eski `fragscope.vercel.app` unga 308 bilan yo'naltiriladi (Vercel, Domains). Vercel va Render (`fragscope`, root `backend`) `main` dan avtomatik deploy qiladi, shuning uchun `main` ga push saytni o'zgartiradi.
- Vercel `/api/*` va `/k/*` ni Render'ga uzatadi. Render Start Command: `npm run migrate && npm start`, ya'ni push migration'ni ham qo'llaydi. Migration 001-037, 039 va 040 qo'llangan.
- Pullik rejalar: server 7$ va baza 6$ (0,1 CPU, 256 MB, 1 GB joy), jami oyiga 13$. Bazani oxirgi 3 kunning istalgan paytiga qaytarish mumkin (Render, Recovery).
- Telegram, Steam, R2 va klip sozlamalari Render'da bor. `RUN_TELEGRAM_BOT` yoqilgan: bot va klip yuborish serverda, shu token bilan lokal `telegram-link-worker` va `telegram-worker` ni ishga tushirmang. `RUN_DATABASE_BACKUP`: birinchi nusxa R2'ga yozildi.
- Windows'dan internetdagi bazaga `npm run backup` ishlamaydi (`pg_dump` tizim sertifikatlarini topmaydi): `PGSSLROOTCERT` ga Node'ning `tls.rootCertificates` ro'yxatini fayl qilib bering, `verify-full` qolsin.
- Sahifalar, `/api/ready` va Steam'ga yo'naltirish tekshirildi. Haqiqiy Steam login, bot va mini app internetda hali tasdiqlanmagan.
- Klip kompyuteri hozircha foydalanuvchining noutbuki, `clip-computer` yoqilgan paytdagina match topiladi va klip yoziladi. Lokal bazadagi match va kliplar production'da yo'q.
- Manzil almashsa birga o'zgaradi: `src/features.ts` dagi `siteUrl`, `public/robots.txt`, Render'dagi `FRONTEND_ORIGIN`, `STEAM_REALM`, `STEAM_RETURN_URL`, `TELEGRAM_SITE_URL` va botning menyu tugmasi. Render yangi nusxani qo'ygach, eski nusxa botni yana 2 daqiqacha ushlab turadi.
- `git reset --hard`, `git clean`, `git checkout .` va `git stash -u` ni foydalanuvchi ruxsatisiz ishlatmang.

## Internetdagi birinchi klip (2026-12-26)

- Shu noutbuk internetdagi bazaga `backend/.env.online` bilan ulanadi (gitga kirmaydi, foydalanuvchi to'ldirgan). 2026-12-27 dan `clip-computer` ish papkasidan emas, saytga chiqqan kod nusxasidan (`D:\nishon\app`, git worktree) yoqiladi, aks holda hali chiqarilmagan kod internetdagi bazada ishlab ketadi. Yoqish, `D:/nishon/app/backend` dan: `DOTENV_CONFIG_PATH=C:/Users/bek/Desktop/FRAGSCOPE/backend/.env.online DEMO_STORAGE_DIR=D:/nishon/demos npm.cmd run clip-computer`. Har chiqarishdan keyin u yerda `git checkout --detach origin/main` qilib, qayta yoqing. Demo papkasi lokal bazanikidan alohida bo'lsin: `steam-worker` bazada yo'q demolarni o'chiradi.
- To'liq zanjir internetda o'tdi: match topildi, 15 moment chiqdi, klip 183 soniyada yozildi, serverdagi bot uni Telegramga yubordi (birinchi urinish `telegram_network_error`, ikkinchisi o'tdi).
- Admin panel va mini app haqiqiy Telegram ichida ochildi. Botning chap pastdagi "Nishon" tugmasi mini app'ni ochadi (`setChatMenuButton`), manzil almashsa uni ham yangilang. Telegram yangi tugmani 2-3 daqiqa kechikib ko'rsatadi.
- `nishoncs.uz` ga o'tish tekshirildi: sahifalar, `/api/ready`, Steam'ga yo'naltirishdagi qaytish manzili va cookie, eski manzildan yo'naltirish, bot tugmasi. Yangi manzilda haqiqiy Steam login va mini app Telegram ichida hali tasdiqlanmagan. Domen muddati 2027-yil dekabrda tugaydi. Kanal posti (`namunalar/kanal/`) 2026-12-26 da `@nishoncs2` ga joylandi va qadaldi.

## Sovg'a klip (2026-12-26, migration 029, production'da)

- Avtomatik klip endi har matchdan emas: to'liq ro'yxatdan o'tgan odamga (Steam, match kodlari, Telegram va klip yuborish yoqilgan) bir marta sovg'a (`welcomeClip.ts`, `db/welcomeClips.ts`). Oylik limitga kirmaydi: o'sha oyga `bonus_highlights` ga 1 qo'shiladi. Pastdagi "avtomatik klip" haqidagi eski yozuvlar o'z kuchini yo'qotgan.
- Sovg'a match tahlilidan keyin yoki, match avval tahlil qilingan bo'lsa, Telegram ulanganda beriladi. Olgani Steam ID xeshi bilan `welcome_clips` da qoladi (akkaunt o'chirilsa ham, `SESSION_SECRET` ga bog'liq). Avval avtomatik klip olganlarga berilmaydi. Chiqmasa, odamga xabar va "Qayta urinish" boradi.
- Bot birinchi til tanlangandan keyin namuna klipni o'zi yuboradi. Sozlamalardagi avtomatik klip tugmasi bot va mini app'dan olindi, `auto_clips_enabled` ustuni ishlatilmaydi. Paneldagi `auto_clips` kaliti sovg'ani boshqaradi.

## Tuzilma

- `src/`: React 19, Vite 8, TypeScript. React Router yo'q: landing/dashboard `#dashboard` hash orqali, landing tillari `/`, `/ru`, `/en`, bo'limlar ham hash orqali: `#dashboard/matches`, `/clips`, `/friends`, `/profile` (`src/dashboardRoute.ts`). Tillar: uz, ru, en.
- `backend/src/server.ts`: Fastify API. `config.ts`: env validatsiyasi (zod).
- `backend/src/highlights/`: demo yuklash, parser, render, kutubxona, Telegram.
- `backend/src/storage/r2.ts`: Cloudflare R2 (S3 API, `aws4fetch`). `backend/src/background/`: API ichida ishlaydigan bot, klip yuborish va zaxira nusxa.
- `backend/src/db/migrations/`: 001-037, 039 va 040, hammasi production'da qo'llangan (034-037, 039 va 040: 2026-12-28). Ro'yxat `migrate.ts` va `test/migrate.test.ts` ichida qo'lda yoziladi.
- Navbat PostgreSQL'da (`FOR UPDATE SKIP LOCKED`). `REDIS_URL` configda bor, lekin hech qayerda ishlatilmaydi.
- Deploy: Vercel `/api/*` ni `https://fragscope.onrender.com` ga yo'naltiradi (`vercel.json`).

## Buyruqlar (Windows)

Frontend, ildizdan: `npm.cmd run dev | test | lint | build`
Backend, `backend/` dan: `npm.cmd run dev | start | migrate | typecheck | test`
Workerlar, har biri alohida jarayon: `worker` (FACEIT demo yuklash), `steam-worker` (Steam matchini topish va demosini yuklash), `parser-worker`, `render-worker`, `telegram-worker` (video yuborish), `telegram-link-worker` (bot: buyruqlar va akkaunt bog'lash).
`npm run backup`: bazaning nusxasini hozir R2'ga yozadi, `npm run backup -- --download` oxirgisini yuklab oladi. Tiklash: bo'sh bazaga `pg_restore --no-owner --no-acl -d <baza> <fayl>`.
`npm run telegram-setup`: botning ochiq profilini (ikonka, buyruqlar menyusi, tavsif) yozadi. Faqat foydalanuvchi ruxsati bilan.

Backendda `build` va `lint` skripti yo'q. Ildizdagi `lint` backendni ham tekshiradi.
Backend testlari to'ldirilgan `.env` talab qiladi. DB testlari: `RUN_DATABASE_TESTS=true`, faqat test bazasida.

## Tekshiruv natijalari (2026-12-24, Windows, vaqtinchalik PostgreSQL 18)

| Tekshiruv | Natija |
|---|---|
| Frontend test (2026-12-29) | 97/97 o'tdi |
| Frontend build | o'tdi |
| Backend typecheck | o'tdi |
| Lint | 0 xato |
| Backend test, DB'siz (`*-db` testlarisiz, 2026-12-29) | 300 o'tdi, 2 skip, 0 xato |
| `test/*-db.test.ts`, vaqtinchalik bazada, soxta Telegram token bilan (2026-12-29) | 33/33 o'tdi |
| Migration 001-037, 039 va 040, vaqtinchalik bazada | o'tdi |

Haqiqiy demo testi: `CS2_DEMO_TEST_FILE` ga `.dem` yo'li beriladi.
DB testlari umumiy navbatdan ish oladi, shuning uchun ularni `--test-concurrency=1` bilan ishga tushiring.
`sql-statements-db.test.ts` koddagi hamma statik SQL so'rovni bazada `PREPARE` qilib tekshiradi.

## Topilgan xatolar va to'siqlar

1. **Tuzatildi (2026-12-23): tick rate, birinchi raund, clutch va clip chegarasi.** Tick rate endi demoning `CDemoFileInfo` qismidan o'qiladi (`demoFileInfo.ts`), bu qism bo'lmasa `null` qoladi. `game_time` dan hisoblamang: demoparser2 unda 64 ni qattiq yozgan. Haqiqiy demoda 23 raund va yutilgan 4 clutch csdm bilan mos chiqdi, hamma momentda clip chegarasi bor.
2. **FACEIT demo'sini hozirgi usulda yuklab bo'lmaydi.** FACEIT hujjatiga ko'ra Data API `demo_url` manzili yopiq: Downloads API orqali imzolangan havola va alohida ruxsatli token kerak. Kod `demo_url` ga to'g'ridan-to'g'ri murojaat qiladi. Hujjatda yangi arizalar qabuli yopilgani yozilgan. Allowlist to'ldirish bu muammoni hal qilmaydi.
   https://docs.faceit.com/getting-started/Guides/download-api
3. **Siqilgan demo havola orqali yuklashda rad etiladi** (saytga fayl qilib yuklashda `.gz` va `.zst` ochiladi, `demoArchive.ts`). FACEIT hujjatidagi misol `.dem.gz`. `storage.ts` faqat `PBDEMS2` bilan boshlanadigan faylni qabul qiladi, arxiv ochish kodi yo'q.
4. **Hal qilindi: migration checksum.** Production bazasi bo'sh edi, 001-014 yangi `migrate` bilan qo'llandi.
5. **Bajarildi: capture adapter** (`backend/adapters/csdm-capture.mjs`). `CS2_CAPTURE_ADAPTER` ga shu fayl yo'li, `CS2_CAPTURE_ADAPTER_VERSION` ga masalan `csdm-3.21.1` beriladi. 15 soniyalik klip 111 soniyada tayyor bo'ldi (720p60, 18 MB). 2026-12-24 dan 1080p60 yozadi, to'liq o'yin paneli (`--no-show-only-death-notices`), `--true-view` va devor ortidagi o'yinchilar konturi (`--show-x-ray`) bilan: 23 soniyalik sinov 2,5 daqiqada yozildi. Taxminan 48 soniyadan uzun klip 720p ga tushiriladi. Panel tili CS2 o'rnatilgan kompyuter tiliga bog'liq. CS2 ochiq bo'lsa, `capture_game_already_running` xatosini beradi. Yozish to'xtatilsa CS2 yopiladi, lekin csdm navbati pauzasiz qolishi mumkin.
6. **Tuzatildi: `VIDEO_STORAGE_DIR`** endi API'da ham ishlatiladi.
7. **Tuzatildi: momentlar foydalanuvchi SteamID'si bo'yicha saralanadi** (`momentService.ts`). Steam ulanmagan bo'lsa, hamma moment ko'rinadi, chunki o'yinchi kimligi noma'lum.
8. **QR login alohida funksiya emas.** "QR orqali kirish" tugmasi ikkinchi tugma bilan bir xil OpenID sahifasini ochadi. QR'ni Steam sahifasining o'zi taklif qiladi.
9. **Tuzatildi: bepul tarif.** (Faqat lokal bazada foydalanuvchining o'z akkauntiga `owner` rejasi berilgan: 8 GB, oylik limiti 1 000 000 (shundan boshlab hamma joyda "∞" ko'rinadi: `unlimitedClips`, `src/clipLimit.ts`). Kodda va migration'da yo'q, bepul tarif 5 tada qolgan.) Migration 016 `free` rejasini qo'shadi: oyiga 5 klip, 2 GB, bir vaqtda 1 render. U kirishda o'zi biriktiriladi (`identity.ts`), boshqa rejani almashtirmaydi. Pullik rejalar, ularni biriktirish vositasi va to'lov tizimi yo'q. 2 GB to'lsa yangi klip saqlanmaydi, joyni klip o'chirib bo'shatish mumkin. Pullik obuna tugaganda uning `status` i `expired` qilinishi kerak, aks holda bepul reja qaytmaydi.
10. **Kod tayyor: kliplar R2'da** (`r2VideoStorage.ts`). `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` to'rttasi berilsa yoqiladi, aks holda lokal disk. API ham, render worker ham bir xil qiymat olishi kerak. Brauzer klipni 3 soatlik imzolangan havola orqali to'g'ridan-to'g'ri R2'dan oladi (CSP `media-src` shunga ochilgan). 2026-12-24 da haqiqiy R2 bilan lokal sinaldi (`fragscope` bucketi, yopiq): yuklash, xesh tekshiruvi, Range, yuklab olish nomi (`response-content-disposition`) va o'chirish ishladi, imzosiz yoki buzilgan havola rad etildi, klip saytda o'ynadi. Eski 2 klip R2'ga bir martalik skript bilan nusxalandi (kodda ko'chirish vositasi yo'q). Yangi klip ham to'liq o'tdi: saytdan o'chirildi (R2'dan ham ketdi), qayta yaratildi, render worker uni R2'ga yozdi (taxminan 90 soniya), Telegram worker R2'dan olib 16 soniyada yubordi (Bot API qabul qildi), saytda o'ynadi. Kalitlar lokal `backend/.env` da, Render'da hali yo'q.
11. **Hal qilindi:** frontend va backend birga chiqarildi.

12. **Tuzatildi va production'da: Steam login brauzerga bog'landi.** `/start` `nishon_steam_state` cookie'sini qo'yadi, callback uni `state` bilan solishtiradi. `STEAM_RETURN_URL` Vercel domenida qolishi shart. `SESSION_SECRET` da katta-kichik harf, raqam va belgi bo'lishi kerak.
13. **Tuzatildi: render navbati.** Ishi bajarilmaydigan foydalanuvchi endi boshqalarni to'xtatmaydi. Demosi eskirgan ish `blocked` / `demo_expired` bo'ladi va band qilingan kvota qaytariladi.
14. **Qisman tuzatildi: so'rov limiti** (`requestLimits.ts`). Kirgan odam (sessiya, Telegram imzosi yoki klip kaliti) alohida sanaladi: daqiqasiga 200. Kirmaganlar IP bo'yicha: 600, proxy ortida bu limit hali ham umumiy bo'lishi mumkin. Tekshirilmagan cookie yoki sarlavhani kalit qilmang.
15. **Tuzatildi: Range so'rovlari.** Video fayli o'zgarmagan bo'lsa, qayta xeshlanmaydi (`videoStorage.ts`).
16. **Tuzatildi: uzun kliplar.** Clutch clipi 62 soniyagacha chiqadi. `encodeArguments` (`renderWorker.ts`) bitrate'ga chegara qo'yadi, klip Telegram'ning 49 MB limitiga sig'adi, qisqartirilmaydi. Haqiqiy klipdan yasalgan 62 soniyalik video: 93 MB dan 46 MB ga tushdi.
17. **Tuzatildi: worker xatolari yozilmasdi.** Demo yuklash, parser, render va Telegram workerlarining xato holatini yozadigan so'rovlari hamda render'dan keyingi ota-ish yangilanishi PostgreSQL'da `42P08` bilan yiqilardi. `SET status = $n` va `$n = '...'` birga kelsa, `$n::varchar` yozing.
18. **Tuzatildi: migration checksum Windows va Linux'da har xil edi** (CRLF/LF). Endi LF bo'yicha yoziladi, eski CRLF checksum ham qabul qilinadi.

19. **Tuzatildi: klip yaratish xatosi va jarayoni ko'rinmasdi.** Endi xato, bosqich va "tayyor" holati moment kartasida chiqadi, tayyor video kutubxonada o'zi paydo bo'ladi. 2026-12-24 da foydalanuvchi lokal saytda haqiqiy klip yaratdi: 92 soniya, 720p, 15 soniyalik, 23 MB.
20. `.env` o'zgarsa, API va workerlarni qayta ishga tushiring: `tsx watch` `.env` ni kuzatmaydi. `render-worker` ning kirish fayli `videoWorker.ts`, `renderWorker.ts` emas.
21. Steam orqali topilgan matchda `matches.map` bo'sh qoladi (xarita faqat `faceit_demo_parses.map_name` da bor).

22. **Tuzatildi (2026-12-25): sayt kamchiliklari.** Sahifa yangilansa ham bo'lim saqlanadi va "orqaga" ishlaydi. "Tahlil qilingan matchlar" `parsed_at` bo'yicha sanaladi. Matchlar sahifasida hisob, natija, kill / o'lim va ADR bor (`matchResult.ts`, API'dagi `processing[].player`, migration 021 dan oldin tahlil qilingan matchda `null`). Telefon va tor oynada menyu yozuvlari to'liq. Nomlar bir xil: "moment" (topilgan vaziyat) va "klip" (video), "highlight" va "haylayt" yozilmaydi. Istisno: bosh sahifaning qidiruv sarlavhasi, tavsifi va "Savollar" bo'limi, chunki odamlar "CS2 highlight" deb qidiradi. Landing'da 1080p va avtomatik klip yozilgan. Brauzerda o'ylab topilgan ma'lumot bilan sinaldi.

## FACEIT demosini fayl bilan yuklash (2026-12-26)

- Matchlar sahifasida (`src/components/demoUpload/DemoUpload.tsx`, `src/statistics/demoUpload.ts`): `.dem`, `.dem.gz`, `.dem.zst`, 700 MB gacha (`DEMO_UPLOAD_MAX_BYTES`), ochilgani 2 GB gacha, kuniga 10 ta. Bepul tarifda ham bor, klip shu 5 talik limitga kiradi.
- Fayl 4 MB qismlarda API'ga boradi (`demoUploadRoutes.ts`, jadval `demo_uploads`, migration 024), R2 yoqilgan bo'lsa `uploads/` da, bo'lmasa `DEMO_STORAGE_DIR` da turadi (u holda API va parser bitta papkani ko'rishi kerak). `parser-worker` qismlarni yig'adi, ochadi, tahlil qiladi va o'chiradi (`demoUploadWorker.ts`).
- Demoda foydalanuvchining SteamID'si bo'lishi shart. Match `provider = 'steam'` bilan saqlanadi, chunki egasi SteamID bo'yicha aniqlanadi. FACEIT ekani demo ichidagi server nomidan bilinadi (`readDemoServerName`), `provider_match_id` `faceit-` bilan boshlanadi va saytda "FACEIT" yozuvi chiqadi.
- Brauzerda 251 MB haqiqiy Steam demosi (server nomi FACEIT'ga almashtirilib, 179 MB `.zst` qilingan) to'liq o'tdi. Haqiqiy FACEIT demosi 2026-12-27 da ishladi. Vercel orqali ham sinalmagan.

## FACEIT match havolasi (2026-12-28, migration 037, production'da)

- Bitta oyna (`src/components/demoUpload/`), saytda ham, mini app'da ham (`/api/app/demo-uploads`, Telegram imzosi bilan). Match havolasi tashlansa, matchni FACEIT'da ochib, "Watch demo" ni bosish va faylni tanlash ko'rsatiladi: demoni serverimiz match havolasidan ololmaydi (2-band).
- Yuklash havolasi tashlansa (FACEIT'ning o'zi bergan, 5 daqiqa ishlaydi), uni klip kompyuteridagi `parser-worker` to'g'ridan-to'g'ri oladi (`demoLink.ts`), Render trafigi sarflanmaydi. Kompyuter o'chiq bo'lsa, havola darrov rad etiladi va fayl tanlash taklif qilinadi. Havola va fayl alohida navbatda ishlanadi.
- Ruxsat berilgan server nomi `demoLinkHosts` da, ochiq manbadan olingan (imzosiz so'rovga 401 beradi). Noutbukning IPv6 aloqasi beqaror, shuning uchun avval IPv4 olinadi (`resolvePublicDemoAddress`). FACEIT boshqa server ishlatsa, jurnalga `unknown_faceit_host` va faqat server nomi yoziladi: uni tekshirib qo'shing. Havola faylni ochadigan kalit, shuning uchun jurnalga yozilmaydi va ish tugagach bazadan o'chiriladi (`source_url`).
- Testlar va lokal brauzerda (390, 1280 piksel, o'ylab topilgan ma'lumot) sinaldi. Haqiqiy yuklash havolasi, mini app'dan katta fayl yuborish va haqiqiy Telegram ichida hali sinalmagan.

## FACEIT qo'llanmasi (2026-12-28, production'da)

- FACEIT demosini yuklash qo'llanmasi (`src/pages/DemoGuide/`): `/faceit-demo-yuklash`, `/ru/kak-skachat-demo-faceit`, `/en/download-faceit-demo`. Match kodi sahifasi bilan bitta ko'rinish (`GuideTop.tsx`, `codeGuide.css`). Endi 12 ta sahifa HTML qilib yoziladi.

## Raund kataklari, qutqarganlar va Prime matni (2026-12-28, production'da)

- Katakda 1 yoki 2 kill qalampir bilan, 3 tadan boshlab moment darajasi belgisi bilan (`GradeMark`): 3 Restricted, 4 Classified, 5 Covert, clutchda yuqoriroq bo'lishi mumkin. Ma'nosi kataklar ostida.
- Olov (molotov, incendiary) bilan kill bo'lgan raundda katakning pasti yonadi, tepasi yutilgan yoki yutqazilganini ko'rsatadi (`fire`, `roundRows.ts`).
- Qutqarishlar kartasida kim, necha marta va oxirgi marta qaysi raundda qutqargani chiqadi (`savers`, `statistics/saves.ts`).
- Asosiy sahifa match kodlari haqidagi javob kelguncha "Uch qadam" ni ko'rsatmaydi, o'rnida bo'sh karta turadi (`held`, `SiteSaves.tsx`). 4 soniya kechiktirilgan javob bilan brauzerda sinaldi.
- Matnlarda: Prime Status bo'lmasa, Steam ikkinchi kodni bermaydi (foydalanuvchi sinovi, Valve hujjatida tasdiqlanmagan). Premier demosi ishlashini foydalanuvchi sinab tasdiqladi.

## Tiniq sherik ovozi va granata belgisi (2026-12-28, production'da)

- CS2 demoni qayta o'ynaganda sheriklar gapining bir qismini yo'qotadi, qolganini o'q ovozi bosadi. Shuning uchun ovoz demodan olinadi (`readVoices`, `backend/adapters/demoVoice.mjs`), har kishining gapi bir xil balandlikka keltiriladi va klipga qo'shiladi (`clipVoices.ts`). Kimdir gapirganda o'yin ovozi o'zi pasayadi (`clipFilter` dagi `sidechaincompress`).
- O'yin faqat kim gapirayotganini ko'rsatadi (`voiceSound: false`). Demodan ovoz o'qilmasa, eskicha o'yinning o'zi o'ynaydi (jurnalda `clip_voices`). Raqib va o'yinchining o'z ovozi avvalgidek chiqmaydi. Sekin qismda ovoz sekinlashmaydi, kesilgan joydagi gap qo'shilmaydi.
- Haqiqiy FACEIT demosida (Mirage, 20-raund) eski klip va noscope klipi bilan solishtirildi: eski klipda eshitilmagan gaplar yangisida bor.
- Granata (HE) bilan kill bo'lgan raundda katak sariq hoshiyali, pastidan nur sochadi (`is-blast`, `thrownKinds`, `roundRows.ts`).

## Nishon Plus, 1-bosqich: tarif va limitlar (2026-12-28, migration 040, production'da, sotuv o'chiq)

- Kelishilgan tarif: bepul 2 kunda 1 klip, 500 MB; Plus (27 000 so'm / 30 kun) kuniga 10 klip, 15 GB. Paneldagi `plus` kaliti o'chiq turadi: o'chiq paytda hamma uchun eski qoida (oyiga 5 klip, 2 GB), Plus hech qayerda ko'rinmaydi. Kalitni sotuv boshlanadigan kuni foydalanuvchi yoqadi.
- Limit kalendar kun bo'yicha (Toshkent): `reserveClips` va `settleClips` (`subscriptions.ts`), sanoq `user_clip_days` da. Avval tarif klipi, keyin sovg'a va taklif kliplari (`bonus_highlights`) sarflanadi. Chiqmagan klip qaytadi.
- Joy to'lsa eng eski klip o'chadi, "Saqlab qo'yish" belgilangani qoladi (`clipStorage.ts`, `highlight_videos.is_kept`). Hammasi belgilangan bo'lsa, yangi klip boshlanmaydi. Kalit yoqilganda ham, Plus tugaganda ham 30 kun hech narsa o'chmaydi, bot oldindan ogohlantiradi.
- Navbatda bugun kamroq klip olgan odam oldin (`claimNextRenderJob`, `clipProgress.ts` dagi tartib bir xil qolsin). Matnlar `limitText.ts` da, sayt ham import qiladi: Node kodi qo'shmang.
- Botda "Saqlab qo'yish" tugmasi yo'q, ogohlantirish mini app'ni ochadi. Boshqa matnlardagi "oylik limit" (bosh sahifa, Savollar, bot) 3-bosqichda yangilanadi.
- Test bazasida va o'ylab topilgan ma'lumot bilan brauzerda (sayt 390 va 1280, mini app 390; kalit yoqiq va o'chiq) sinaldi. Haqiqiy Telegram va haqiqiy klip bilan hali yo'q. Keyingi bosqichlar: Plus tahlili, tariflar sahifasi va rozilik katagi, Payme va Click.

## O'sish bo'limi (2026-12-29, migration kerak emas, production'da)

- Saytda `#dashboard/growth`, mini app'da "Yutuqlar" o'rnidagi tab (yutuqlar va qutqarishlar shu sahifa pastida). Ko'rinishi `src/components/growth/`, hisobi `backend/src/statistics/growth.ts`, matni `growthText.ts` (sayt ham import qiladi, Node kodi qo'shmang).
- Do'ppidagi to'rt qalampir (Nishon, Hujum, Jamoa, Chidam) oxirgi 10 matchdan, 50 = shu demolardagi qolgan o'yinchilar o'rtachasi, kamida 3 match. Uslub oxirgi 30 matchdan, kamida 10 match. "Kim bilan yutasiz": u bilan ham, usiz ham kamida 5 match.
- Haftalik reja bazada saqlanmaydi: dushanba 00:00 (Toshkent) gacha bo'lgan matchlardan qayta hisoblanadi, shu haftaniki sanaladi. Yangi odamga birinchi 3 matchidan.
- `plus` kaliti yoqiq va odam bepul tarifda bo'lsa, haftalik reja, grafik, xarita va qurollar serverdan chiqmaydi (`isLocked`). Kalit o'chiq paytda hammaga ochiq.
- Raundning nechanchi soniyasida o'lgani ko'rsatilmaydi: `start_tick` freeze vaqtini ham oladi. O'rniga jamoada nechanchi bo'lib yiqilgani.
- Match ichidagi Qoplon maslahatiga mashq natijasi (sarlavhada), yutqazilgan matchda zaif tomon va "Qimmatga tushgan xatolar" qo'shildi (`mistakesOf`, 3 tagacha: javobsiz o'lim va yutqazilgan raund).
- Test bazasi va o'ylab topilgan 44 match bilan brauzerda (320, 390, 1280 piksel, uch til, `plus` yoqiq va o'chiq, kam matchli va kirmagan odam) sinaldi. Haqiqiy matchlar va haqiqiy Telegram bilan hali yo'q.

## noscope "Progress" bo'limi (2026-12-28 da ko'rildi)

- Unda bor: pro o'yinchiga o'xshatish, davr taqqosi (30 kun, 12 hafta, yil), maqsad, do'stlar bilan va usiz natija, xaritalar, murabbiy (fokus, topshiriqlar zanjiri, razminka, norma bilan taqqos), o'limlar xaritada, hafta yakuni.
- Bizniki yuqoridagi "O'sish bo'limi" (namunasi `35-osish-*.png`). Pro o'yinchi o'rnida o'z uslublarimiz (Botir, Mergan, Qasoskor, Sabrli, Yolg'iz bo'ri), norma o'rnida demodagi qolgan o'yinchilarning o'rtachasi. "U bilan / usiz" ikkala tomonda kamida 5 match bo'lsa chiqadi.
- Boshqa namunalar (2026-12-28; do'ppi va match xulosasi tanlandi, yo'l qolib ketdi): do'ppi (`37-osish-doppi.png`: to'rt mahorat to'rt qalampirda, 50 birga o'ynaganlarning o'rtachasi), yo'l (`37-osish-yol.png`: oxirgi 10 match keyingi darajagacha yo'lda), match ichidagi Qoplon xulosasi (`38-match-qoplon.png`).
- Qoplonning 3D nusxasi tanlandi ("Momiq", 2026-12-28), pastdagi "Momiq Qoplon" bo'limi.
- O'limlarni xaritada ko'rsatish uchun parser joylashuvni (X, Y) saqlashi kerak, hozir bazada yo'q.

## Momiq Qoplon (2026-12-28, production'da)

- Qoplon endi 3D va momiq yungli. Modeli va chizuvchisi `backend/src/brand/qoplon3d/` (`scene.glsl` shakl, `moods.json` holatlar), rasmlari `backend/assets/qoplon/`. `backend/` dan: `npm run draw-qoplon` (Chrome va videokarta kerak, bir rasm 15-40 soniya, `-- hello` bitta holat), keyin `npm run draw-brand`.
- Sayt va mini app'da `public/qoplon.webp`, `qoplon-calm.webp`, `qoplon-worried.webp` (eski `.svg` lar olib tashlandi, qo'l silkitish harakati ham). Botda salomlashish, ulandi, limit, xato rasmlari va hisobotdagi yuz.
- Eski chizma faqat premium belgida qolgan (`qoplonHead`, `botEmoji.ts`). Bot ikonkasi va guruh rasmi fayllari yangi, haqiqiy Telegramda almashtirilmagan: foydalanuvchi ruxsati kerak.
- Lokal brauzerda o'ylab topilgan ma'lumot bilan ko'rildi (sayt 1280, mini app va panel 390). Haqiqiy Telegramda hali yo'q.

## Admin odamlari va mini app kliplari (2026-12-28, production'da)

- Paneldagi Odamlar: jami soni sarlavhada, guruhlar (hammasi, matchi bor, matchi yo'q, bloklangan) soni bilan (`countUsers`, `userGroups`), Steam rasmi, match yo'q bo'lsa odam qaysi qadamda to'xtagani (`missingStep`). Qidirilganda sonlar topilganlarniki.
- Mini app'dagi Kliplar: tik kadrlar ikki ustunda, pasti do'ppi hoshiyasidek, rangi moment darajasidan (`.shelf`). Klip sahifasida har kill bitta qalampir, qizili headshot, amallar belgili tugmalarda (`.tools`). Saytdagi klip kartasi ("Afisha") o'zgarmadi.
- O'ylab topilgan ma'lumot bilan lokal brauzerda (panel 390 va 1280, mini app 360 va 390) ko'rildi. Haqiqiy Telegram ichida hali yo'q.

## Qoplon maslahati (2026-12-28, migration 039, production'da)

- Har match ichida (sayt va mini app) Qoplon bitta maqtov, bitta kamchilik va mashq aytadi (`backend/src/statistics/coach.ts`, matni `coachText.ts`: sayt ham import qiladi, Node kodi qo'shmang; ko'rinishi `src/components/coach/`). Hammasi demodagi raqamlardan, AI ishlatilmaydi.
- 5 ta mashq: sherik yonida, birinchi bo'lib yiqilma, boshga ol, ko'proq zarar, har raundda foyda. Maqsad odamning oxirgi 30 matchidagi odatdagi natijasidan olinadi. Maqsad bajarilgan har match bitta qalampir, 4 tasi yig'ilsa do'ppi tayyor. 10 raunddan qisqa match hisobga kirmaydi.
- Bir vaqtda bitta mashq (`coach_drills`). Bot match hisoboti ostida maslahatni yozadi va "Mashqni boshlash" tugmasini beradi (`new:drill:<tur>`), u boshlangan mashqni almashtirmaydi.
- O'ylab topilgan matchlar bilan brauzerda (390, 1280 piksel, mini app) sinaldi. Haqiqiy Telegram va haqiqiy matchlar bilan hali yo'q.

## Xarita foni va yorug'roq ranglar (2026-12-28, production'da)

- Kabinet va mini app tepasida oxirgi match xaritasi turadi (`src/components/backdrop/`, rasmlar `public/maps/`). Xarita nomi brauzerda `nishon_last_map` da saqlanadi, matchlar kelganda yangilanadi, chiqishda o'chadi. Match yo'q, rasmi yo'q xarita yoki kirmagan odam bo'lsa, kun xaritasi chiqadi: har kuni boshqasi (`mapOfTheDay`).
- Kun xaritasi, yon menyu ortida ham davom etadigan xarita (shisha, `App.css`; sekin telefonda va shaffoflik o'chirilganda tekis rang) va bosh sahifada o'ynayotgan namuna klipning xaritasi (`HeroMap.tsx`, `sampleClips` dagi `map`; yangi klip qo'shilsa, uni ham yozing).
- Xarita ekranga qotirilgan (`position: fixed`) va sahifa oxirigacha ko'rinadi, pastga aylantirilganda to'qroq bo'ladi (`backdrop-dim`). Kirmagan odamga kabinet sahifalari oxirida Qoplon va havolalar chiqadi (`VisitorFooter.tsx`, `visitor`), kirish tekshirilayotganda chiqmaydi.
- Hamma sahifa ranglari yorug'roq: `src/index.css` dagi `--ink`, `--panel` va boshqalar. Yangi qismda qattiq yozilgan to'q rang ishlatmang.
- Brauzerda o'ylab topilgan ma'lumot bilan sinaldi. Admin panelining ma'lumotli sahifalari va haqiqiy Telegram ichida ko'rilmagan.

## Admin panel saytda (2026-12-26, migration 025)

- Manzil `/admin.html`: saytda ham, Telegram ichida ham bitta panel (`src/admin/`, server `backend/src/admin/`). Saytda kirish: Steam yoki Telegram bilan kirgan akkauntga ulangan Telegram ID `TELEGRAM_ADMIN_IDS` da bo'lsa ochiladi (`siteAdmin.ts`), alohida parol yo'q. Havola yon menyu va profilda faqat egaga ko'rinadi. Shu env API'da ham bo'lishi shart.
- Sessiya bilan kelgan o'zgartirish so'rovlari CSRF tokenini talab qiladi (`adminRoutes.ts` ichidagi hook). `/api/admin/` umumiy CSRF tekshiruvidan ozod, shuning uchun bu hookni olib tashlamang.
- Holat: 5 xizmat (bot, sender, parser, finder, recorder) har 30 soniyada `service_heartbeats` ga yozadi, 2 daqiqa jim tursa "to'xtagan". 5 daqiqa jim tursa API egaga Telegram xabari yuboradi (`ownerAlerts.ts`), qaytsa ham. API o'zi to'xtasa, xabar bermaydi: buning uchun tashqi kuzatuvchi kerak.
- Muammolar (`problemRows`): match topish, demo yuklash, tahlil, klip, Telegram, yuklangan fayl. Qayta urinish, yopish (yana xato bo'lsa qaytadi), navbatdagi klipni bekor qilish.
- Odamlar: shu oyga qo'shimcha klip (`user_monthly_usage.bonus_highlights`), tarif almashtirish, bloklash (`users.blocked_at`, sessiyalari yopiladi, bot va mini app'da akkaunt ulanmagandek ko'rinadi). Panel egasini bloklab bo'lmaydi.
- Kalitlar (`siteSwitches.ts`): yangi odamlar, klip yaratish, avtomatik klip, demo yuklash, Steam qidiruvi. Yozuv yo'q bo'lsa yoqilgan. E'lon uch tilda, saytda va mini app'da chiqadi (`SiteNotice.tsx`, `/api/notice`). Har amal `admin_actions` jurnaliga yoziladi.
- Panel dasturni qayta ishga tushira olmaydi (serverdagi jarayonlarni boshqarish yo'q) va kod xatosini tuzatmaydi.
- Brauzerda vaqtinchalik baza va o'ylab topilgan ma'lumot bilan sinaldi. Haqiqiy Telegram ichida, ogohlantirish xabari va production'da hali sinalmagan.

## Serverdan oldingi tayyorgarlik (2026-12-26, migration 026)

- Steam yopiq yoki akkauntga kirilmagan bo'lsa (`backend/adapters/steam.mjs`, reestrdagi `ActiveUser`), klip va demo urinishni sarflamay kutadi (`computerBusyCodes`, `deferredCodes`). Panelda "Steam" alohida xizmat: 5 daqiqa tayyor bo'lmasa, egaga xabar boradi.
- `npm run clip-computer` (`clipComputer.ts`): `steam-worker`, `parser-worker` va `render-worker` ni bitta dasturda yoqadi, to'xtaganini qayta ko'taradi, yopiq Steam'ni ochadi, jurnali `backend/var/private/logs/`. O'zi to'xtasa, uchalasi ham to'xtaydi. Windows'da ulanish uzilgan jarayon `close` bermaydi, `exit` ni kuting.
- `backend/scripts/clip-computer-autostart.ps1` uni Windows'ga kirilganda yonadigan qiladi (`-Check`, `-Remove`). Bu kompyuterda yoqilmagan. Yo'riqnoma: `KLIP-KOMPYUTER.md`.
- Akkauntni o'chirish: Profil sahifasida, "NISHON" deb yozib tasdiqlanadi (`accountDeletion.ts`, `DELETE /api/account`). Avval fayllar, keyin baza: ombor javob bermasa, akkaunt qoladi. Boshqa odam bilan umumiy match o'chmaydi. Foydalanuvchi ma'lumoti `user_id` siz yangi jadvalda saqlansa, uni shu faylga ham qo'shing. Bot va mini app'da bu tugma yo'q.
- Shu oydagi kliplar soni akkaunt xeshi bilan `deleted_account_usage` da qoladi, qayta kirgan odamga limit yangilanmaydi. Xesh `SESSION_SECRET` ga bog'liq.
- Sinaldi: vaqtinchalik bazada jarayonni o'ldirib qayta yonishi, brauzerda o'ylab topilgan akkauntni o'chirish. Haqiqiy klip bilan ham (Inferno, 10,2 soniya): Steam yopiq paytda `capture_steam_not_running` bilan 0 urinishda kutdi, `clip-computer` Steam'ni 8 soniyada ochdi, klip birinchi urinishda 245 soniyada yozildi va Telegramga ketdi (Bot API qabul qildi, 140 soniya, internet sekin edi; shundan keyin yuborish muddati 300 soniyaga uzaytirildi). Sinalmagan: Steam akkauntdan chiqib ketgan holat, avtomatik yonish (faqat `-Check`), haqiqiy R2'dan akkaunt fayllarini o'chirish.

## KAST va Nishon reytingi (2026-12-26, migration 028)

- `playerRating.ts`: KAST (kill, assist, tirik qolish yoki 5 soniyada javob qaytarilgan o'lim) va reyting. Bazada faqat sanoqlar (`faceit_demo_players.assists`, `kast_rounds`), foiz va reyting o'qiyotganda hisoblanadi, shuning uchun formulani o'zgartirsa eski matchlar ham yangilanadi. Formula HLTV 2.0 ning ochiq taxminiy ko'rinishi, bir raunddagi ko'p killar alohida hisobga olinmaydi.
- Haqiqiy demoda (Competitive, 23 raund) csdm bilan solishtirildi: 10 o'yinchidan 7 tasida KDA, ADR, KAST va reyting aynan mos. Qolganida: matchdan chiqib ketgan o'yinchini csdm "tirik" deb sanaydi, biz yo'q; `world` orqali o'zini o'ldirish bizda o'lim, csdm'da emas.
- Ko'rinadi: Matchlar sahifasi va mini app (natija, K/D, ADR bilan birga, izohi ochiladigan qatorda), bot yuboradigan match rasmi. Ma'lumot yo'q bo'lsa sayt ko'rsatmaydi, rasmda "—".
- Lokal bazadagi 2 matchga demosidan bir martalik skript bilan qo'shildi (kodda yo'q). Yangi rasm haqiqiy Telegramga hali yuborilmagan.

## Klipni havola bilan ulashish (2026-12-26, migration 027)

- Klip kartasida (`ShareVideo.tsx`) va mini app'da (`ShareClip`) "Ulashish": klipga `/k/<16 belgi>` manzili beriladi (`highlight_videos.share_id`, `clipSharing.ts`), uni kirmagan odam ham ochadi. Yopilsa `NULL` bo'ladi, qayta ulashilsa yangi manzil chiqadi. Klip o'chsa yoki egasi bloklansa, havola ham ishlamaydi. Botda bu tugma yo'q.
- Ochiq sahifani API o'zi HTML qilib beradi (`clipSharingRoutes.ts`, `sharedClipPage.ts`), skriptsiz: Telegram kabi chatlar rasmli ko'rinishni `og:` belgilaridan oladi. Tili brauzer tilidan, bo'lmasa uz. Qidiruvga kirmaydi (`noindex`). O'yinchi ismi demodan keladi, shuning uchun `escape` dan o'tkazing.
- Sahifaning o'z CSP'si bor (`pagePolicy`). Vercel `/k/*` ni ham Render'ga uzatadi (`vercel.json`), lokalda `vite.config.ts` dagi proxy. Shriftlari `public/fonts/` da.
- Havola yopilgandan keyin ham R2'ning imzolangan manzili 3 soatgacha ishlaydi, maxfiylik sahifasida yozilgan.
- Brauzerda o'ylab topilgan ma'lumot bilan sinaldi. Haqiqiy Telegramdagi rasmli ko'rinish, haqiqiy R2 va Vercel orqali hali sinalmagan (internetdagi manzil kerak).

## Yuklama va so'nggi ko'rik (2026-12-26)

- `planned.query` (`db/pool.ts`): har sahifada ishlaydigan ko'p jadvalli so'rovlar rejasi ulanishda saqlanadi. Usiz kutubxona so'rovini baza 27 ms rejalab, 0,06 ms bajarardi. Bitta sahifa ochilishi bazada 37 ms dan 2,5 ms ga tushdi.
- O'lchov: 300 ta o'ylab topilgan foydalanuvchi (har birida 10 match) bir vaqtda sahifa ochdi (8 tadan so'rov), API bitta yadroda: hammasi 1 soniyada javob oldi, xato yo'q, xotira 172 MB. Bu shu kompyuterda; Render'da o'lchanmagan (Starter 0,5 CPU, baza 0,1 CPU).
- Render'ning Hobby rejasida oyiga 5 GB trafik bepul. Bot klipni R2'dan olib Telegramga yuborganda (25 MB) shu trafik sarflanadi, shuning uchun `telegram-worker` ni klip kompyuterida ishlatish arzonroq (`RUN_TELEGRAM_BOT` uni API ichida ham yoqadi, ikkalasi birga ishlamasin).
- Kirmagan odamga Matchlar va Kliplar sahifasida ham Steam orqali kirish tugmasi chiqadi. Klipi tayyor moment "Momentlar" da takrorlanmaydi.
- `nishon.uz` domeni band, shuning uchun `nishoncs.uz` olindi.

## Klip kartasi "Afisha" va panel "Zanjir" (2026-12-26)

- Klip kartasi (`src/components/clips/VideoCard.tsx`, `videoCard.css`): katta kadr, nomi kadr ustida moment darajasi rangida, bitta "Yuklab olish" menyusi (oddiy va TikTok nusxasi), o'chirish belgi bilan. Video faqat bosilganda yuklanadi.
- Panelning Holat sahifasi: tepada Qoplon nechta ish borligini aytadi, ostida zanjir (match topish, demo tahlili, klip yozish, Telegramga yuborish). Qaysi xizmat va xato turi qaysi halqaga tegishli ekani `src/admin/chainSteps.ts` da. Yangi xizmat yoki muammo turi qo'shilsa, uni ham shu yerga yozing, aks holda zanjirda ko'rinmaydi.
- Panelga kirish: menyuda muammolar soni bilan "Admin" bo'limi (tor oynada va telefonda ham), profilda alohida blok (`AdminLink.tsx`, `useProblemCount.ts`). Faqat egaga chiqadi.
- Brauzerda o'ylab topilgan ma'lumot bilan 1280, 800 va 375 pikselda sinaldi. Haqiqiy kliplar bilan va Telegram ichida hali ko'rilmagan.

## Do'ppi shishasi (2026-12-26)

- Pastki menyu (saytning telefon ko'rinishi va mini app, `.glass-menu`) suzib turadi: tutunrang shisha, tepasida do'ppi hoshiyasi, ochiq bo'limda qalampir (`NavPepper.tsx`). Video ustidagi tugmalar va vaqt yozuvi ham shisha. Ranglari `src/index.css` dagi `--glass-*` da, boshqa joyga shisha qo'shmang: matn o'qilishi yomonlashadi.
- Sekin Android telefonlarda (`src/slowDevice.ts`: Telegram "LOW" degan, 4 yadrogacha yoki 2 GB gacha xotira) va shaffoflikni o'chirgan odamda xiralashtirish yo'q, fon to'q. Haqiqiy telefonda tezligi o'lchanmagan.

## Steam statistikasi bo'limi (2026-12-26)

- Asosiy sahifadagi bo'lim (`SteamStatisticsSection.tsx`, hisobi `src/statistics/steamSummary.ts`): K/D, headshot, yutilgan matchlar, MVP, o'yin vaqti, eng ko'p kill qilgan qurol, eng yaxshi natija bergan qurol va qurollar ro'yxati. Oldingi xom ro'yxat (`total_kills` kabi nomlar) olib tashlandi.
- Qurollar kill bo'yicha saralanadi, o'q soni aldaydi (haqiqiy akkauntda Negev birinchi chiqardi). "Eng yaxshi natija": 100 ta o'qqa kill, snayper va shotgunlarsiz, jami killning kamida 5% i. Steam M4A4 bilan M4A1-S ni, USP-S bilan P2000 ni birga sanaydi deb yozilgan (Steam hujjatida tasdiqlanmagan).
- Steam hamma rejimni birga sanaydi, Mirage kabi xaritalarni umuman bermaydi, `total_shots_hit` noto'g'ri: shuning uchun xarita va umumiy aniqlik ko'rsatilmaydi.
- Haqiqiy akkaunt raqamlari bilan lokal brauzerda 375 va 1280 pikselda sinaldi.

## Yutuqlar va do'stlar (2026-12-26)

- "Yutuqlaringiz" asosiy sahifada (`Achievements.tsx`, ro'yxati `AchievementList.tsx`, chizmasi `backend/src/brand/badgeArt.ts`, hisobi `backend/src/statistics/achievements.ts`): 9 ta do'ppi nishoni: ACE, clutch, 4 kill, pichoq, Zeus, granata, molotov, noscope va devor orqali killar. Birorta tahlil qilingan match bo'lmasa, bo'lim chiqmaydi. Migration kerak bo'lmadi, eski matchlar ham sanaladi. Noscope va devor `killTags` dan olinadi, u yo'q eski momentlar sanalmaydi.
- "Do'stlar" menyuda liga o'rnida (`faceitEnabled` `true` bo'lsa liga qaytadi, eski `#dashboard/league` manzili do'stlarni ochadi). Kimlar chiqishi pastdagi "Steam do'stlari" bo'limida. Faqat KAST va assist bor matchlar sanaladi. Hisob va daraja pastdagi "Do'stlar dueli" bo'limida.
- "Rasm qilib yuborish": `GET /api/player/friends/:steamId/picture` (`friendsImage.ts`), telefonda ulashish oynasi, kompyuterda fayl. Shriftda yo'q belgilar rasmdagi ismdan olib tashlanadi.
- Oylik liga haqidagi "tayyorlanmoqda" sahifasi olib tashlandi.
- Brauzerda haqiqiy API, vaqtinchalik baza va o'ylab topilgan matchlar bilan 375 va 1280 pikselda sinaldi. Haqiqiy matchlar bilan ko'rilmagan, telefondagi ulashish oynasi ham sinalmagan.

## Taklif sovg'asi, mini app va botdagi yangi bo'limlar (2026-12-26, migration 030, production'da)

- Do'st taklif qilish (`backend/src/statistics/invites.ts`, `InviteCard.tsx`): har odamning o'z havolasi `/?invite=<kod>`. Kod brauzerda `nishon_invite` cookie'sida 30 kun turadi (`src/invite.ts`), yangi akkaunt ochilganda server uni yozib oladi va o'chiradi. Do'st match kodlarini kiritib, birinchi matchi tahlil qilingach, taklif qilganga shu oyga +2 klip (`bonus_highlights`) qo'shiladi va bot xabar beradi. Oyiga 5 ta do'stgacha, qolgani keyingi oyga o'tadi. Soni `friendsText.ts` dagi `clipsPerFriend` va `friendsPerMonth`.
- Mukofotni serverdagi bot jarayoni har daqiqada tekshiradi (`telegramLinkWorker.ts`). Bitta Steam akkaunt bir marta sanaladi: xeshi `invite_rewards` da akkaunt o'chirilsa ham qoladi (`SESSION_SECRET` ga bog'liq).
- Mini app'da "Yutuqlar" va "Do'stlar" bo'limlari, botda `/achievements`, `/friends`, `/invite` va tugmalari bor. Rasm Telegram chatga yuboriladi (`achievementsImageSvg`, `friendsImageSvg`). Botning buyruqlar menyusi `npm run telegram-setup` dan keyin yangilanadi.
- Sayt `backend/src` dagi uchta sof faylni import qiladi: `badgeArt.ts`, `friendsText.ts`, `achievementCards.ts`. Ularga Node yoki baza kodini import qilmang: Vercel saytni `backend/node_modules` siz yig'adi (shu holatda build tekshirildi).
- Steam statistikasidagi qurollar ro'yxatiga Zeus, HE granata va Molotov qo'shildi, "eng yaxshi natija" ga kirmaydi.
- Sinaldi: vaqtinchalik baza va o'ylab topilgan ma'lumot bilan brauzerda (mini app 375, sayt 1280 piksel), taklif kodi Telegram orqali kirishda API'da, mukofot DB testida. Sinalmagan: haqiqiy Telegramdagi ko'rinish va rasm yuborish, Steam orqali kirgan taklif, molotov killining haqiqiy demodagi nomi (`inferno` deb olingan).

## Botdagi premium belgilar (2026-12-26)

- Bot xabarlari va tugmalarida Nishon'ning o'z belgilari: "Rangli katak" uslubi, chizmasi `backend/src/brand/botEmoji.ts`, to'plam ochiq: `https://t.me/addemoji/nishon_by_nishoncs2_bot` (26 ta). Bot egasida Telegram Premium bo'lgandagina ko'rinadi, shart: bot faqat o'zi yuborgan xabarda ishlatadi.
- Matnlarda oddiy emoji yoziladi, `telegramEmoji.ts` uni yuborishdan oldin almashtiradi (HTML matn va tugma boshidagi emoji). Telegram 400 qaytarsa, xabar oddiy emoji bilan qayta yuboriladi. Buyruqlar menyusi va tavsifda premium belgi mumkin emas (Bot API).
- Chizma o'zgarsa yoki yangi belgi qo'shilsa: `npm run telegram-emoji` (`backend/` dan), u to'plamni yangilaydi va `telegramEmojiIds.ts` ni qayta yozadi. ID'lar almashadi, shuning uchun darrov commit va push qiling. Faqat foydalanuvchi ruxsati bilan.
- Ilova tugmasi: "‹ Menyu" bor har xabarda yonida "Ilova" (`withAppButton`), chap pastdagi tugma nomi odamning tilida (`appMenuButton`, /start da va til almashganda yoziladi). Ekran pastiga qotiriladigan klaviatura tugmasi qilmang: undan ochilgan ilovaga Telegram `initData` bermaydi, kirish ishlamaydi.
- Haqiqiy Telegramga sinov xabari yuborildi: 26 ta belgi va 7 ta tugma belgisi qabul qilindi. Botning ochiq tavsifi va buyruqlar menyusi (B variant) ham yozildi.

## Profil "O'yinchi pasporti" va mayda tuzatishlar (2026-12-26)

- Profil (`src/pages/Profile/`): do'ppi hoshiyali karta (`PlayerPassport.tsx`: rasm, ism, tarif, shu oydagi kliplar, uchta ulanish qalampiri), ostida ulanishlar ro'yxati (`components/auth/ConnectionRow.tsx`). Ulangan qator yopiq turadi, bosilsa ID va uzish tugmasi chiqadi; ulanmagani ochiq turadi. "Sessiyani yangilash" tugmasi olib tashlandi.
- Kliplar: "Yaratilmagan / Jarayonda" tablari olib tashlandi (ular doim bo'sh edi), qidiruv va filtrlar 3 tadan ko'p klip bo'lganda chiqadi. Moment kartasida bo'sh yoki 0 qiymatlar ko'rsatilmaydi.
- Sana "26-dekabr", vaqt "5 daqiqa oldin" ko'rinishida: `src/dayText.ts`, mini app ham shundan oladi. "Umumiy kompyuterdamisiz?" oynasi telefonda chiqmaydi.
- Bosh sahifada tarif va savollarda bot klipni faqat `@nishoncs2` obunachilariga yuborishi yozilgan. Botdagi obuna matnlari yumshatildi.
- Lokal brauzerda o'ylab topilgan ma'lumot bilan 390, 800 va 1280 pikselda sinaldi. Ko'rilmagan: haqiqiy akkaunt, 3 tadan ko'p klip bilan filtrlar, profildagi admin bloki.

## Do'stlar dueli va Steam video qo'llanmasi (2026-12-26)

- Do'stlar bo'limi "Duel" kartasida (`FriendsPage.tsx`): ikki o'yinchi, hisob, daraja va jadval. Solishtirish birinchi matchdan ochiq, "3 match birga" sharti olib tashlandi.
- Hisob har kimning birinchi tahlil qilingan matchidan hozirgacha: sizning matchlaringiz va do'stning o'z akkauntidagi matchlar, bir demo bir marta (`friends.ts`). Do'st Nishon'da bo'lmasa, faqat sizning matchlaringizdagi natijasi bor. Nishon'dan oldingi o'yinlar hisobga kirmaydi. Ro'yxatga baribir faqat bir jamoada o'ynaganlar chiqadi, 10 tagacha.
- Daraja reyting bo'yicha 5 ta (`levelOf`): Shogird, Chaqqon (0,80), Usta (0,95), Polvon (1,10), Afsona (1,30). Clutch endi har matchga o'rtacha.
- Video qo'llanma `public/media/steam-ulash-{uz,ru,en}.mp4` (o'zbekchasi 36, qolganlari 38 soniya; past musiqa `guideMusic.ts` da kod bilan yozilgan, begona huquq yo'q; o'zbekchasida foydalanuvchining o'z ovozi `backend/assets/guide/voice-uz.ogg` ("Tetik" ishlovi: 7% tez, `pace`; xom yozuv `namunalar/` da, gitda yo'q), ruscha va inglizchasida faqat musiqa: `voice-ru.ogg` qo'shilsa, `steamGuide.ts` dagi vaqtlar o'zbekcha yozuvniki, avval til bo'yicha ajrating), kod bilan chiziladi: `npm run draw-guide` (`backend/` dan, FFmpeg kerak, `-- --uz` bitta til, `-- --stills <papka>` faqat kadrlar). Saytdagi tugma nomlari yoki Steam sahifasi o'zgarsa, `steamGuide.ts` ni ham yangilang. Undagi kodlar o'ylab topilgan.
- Video joylari: Steam orqali kirish bloki, profildagi match kodlari qatori, mini app'dagi qadamlar ostida (`SteamGuide.tsx`) va botda "Steam'ni qanday ulash" tugmasi (`guide`).
- O'ylab topilgan ma'lumot bilan lokal brauzerda ko'rildi. Botdagi video haqiqiy Telegramga hali yuborilmagan.

## Ikkinchi kod chiqmasa (2026-12-27)

- Prime yo'q akkauntda Steam sahifasida faqat autentifikatsiya kodi chiqdi, `CSGO-` kodi yo'q (foydalanuvchining sinovi: Competitive o'ynalgandan keyin ham yo'q). Sababi Valve hujjatida tasdiqlanmagan. Bitta kod foyda bermaydi: `GetNextMatchSharingCode` ga ma'lum match kodi shart.
- `NoMatchCode.tsx`: sababi, o'yindan kod olish va demo yuklash yo'li. Profildagi kodlar shaklida (kod saqlanmagan bo'lsa) va mini app'da (Steam ulangan, kod yo'q bo'lsa), botda video izohining ostida. Lokal brauzerda sinaldi.
- "Jamoadoshga ham match" (do'stning matchini bir jamoadagi a'zolarga o'zi qo'shish) yozilgan edi, 2026-12-27 da foydalanuvchi kerak emas deb qaror qildi: chiqarilmadi, qayta taklif qilmang. Prime'siz odamning yo'li: do'stidan demo olib, saytga yuklash.
- Prime'siz: Premier yopiq, Competitive ochiq (unvonsiz). FACEIT ham 2025-yil yanvaridan yangi ulanganlardan Prime so'raydi (uchinchi tomon manbalari, FACEIT'ning o'z sahifasi ochilmadi), shuning uchun Prime'siz odamga FACEIT'ni asosiy yo'l qilib ko'rsatmang.

## Kirish holati va mayda tuzatishlar (2026-12-27)

- Kirgan odam bosh sahifa va maxfiylik sahifasida "Kirish" o'rnida "Kabinetim" ko'radi (`src/auth/signedIn.ts`): bu `nishon_csrf` cookie'siga qaraydi, faqat ko'rinish uchun, hech narsa ochmaydi. Sessiya bekor bo'lgan bo'lsa, `useAuth` cookie'ni o'chiradi. Oldindan yozilgan HTML hammaga bir xil, shuning uchun holat sahifa ochilgandan keyin o'qiladi.
- "Nishon haqida" tanlangan tildagi bosh sahifani ochadi, telefonda u profil pastida. Logo doim Asosiyga olib boradi; Asosiyda turganda bosilsa, sahifa tepaga chiqib yangidan yuklanadi. Telefonda logo tepadagi panelda, admin panelidagi logo ham saytga qaytaradi (Telegram ichida emas).
- Bosh sahifadagi chat namunasida "Barcha kliplarim" Kliplar sahifasini ochadi, kirmagan odamga u yerda Steam orqali kirish chiqadi.
- Kirish tekshirilayotganda "Yuklanmoqda", server javob bermasa "Qayta urinish" chiqadi. Chiqish xato bo'lsa, odam kirgan holatda qoladi.
- Demosi eskirgan momentda "Klip yaratish" o'rnida sababi yoziladi (`demo_available`). Xotira hajmi 1000 lik gigabaytda.
- Sahifa tepasiga o'tishda `behavior: "instant"` yozing: silliq aylantirish sahifa almashganda yarim yo'lda to'xtaydi.
- Lokal brauzerda o'ylab topilgan ma'lumot bilan sinaldi. Ko'rilmagan: 3 tadan ko'p klipda bo'sh filtr yozuvi, admin panelining ma'lumotli sahifalari, haqiqiy Steam login.

## Steam do'stlari, Savollar va admin (2026-12-27)

- "Do'stlar" endi Steam do'stlar ro'yxatidan (`backend/src/providers/steamFriends.ts`: `GetFriendList`, ismlar va CS2 statistikasi). Bazaga yozilmaydi, xotirada 1 soat turadi. 60 tagacha do'st so'raladi (o'yindagi va yaqinda kirganlar oldin), CS2 statistikasi yopiq yoki yo'qlari chiqmaydi, ko'pi bilan 40 ta ko'rinadi.
- Do'st bilan bir jamoada o'ynalgan va tahlil qilingan match bo'lsa, avvalgidek Nishon matchlari bo'yicha (`source: "matches"`), bo'lmasa Steam'dagi umumiy hisob bo'yicha (`"steam"`): K/D, har raundda kill, headshot, yutilgan matchlar, MVP; daraja K/D dan. Steam'ning `total_damage_done` soni ishonchsiz (raundiga 200 dan oshadi), ADR qilib ko'rsatmang.
- Steam ro'yxati yopiq yoki Steam javob bermasa, jamoadoshlar chiqadi va sababi yoziladi (`note`). Bot 12 tagacha do'stni ko'rsatadi.
- "Savollar" bo'limi (`src/pages/Help/`, `#dashboard/help`): kompyuterda yon menyuda, telefonda tepadagi "?" belgisi, mini app'da Sozlamalar ostida. Savollar matni `helpCopy.ts` da, bosh sahifa ham shundan oladi. "Adminga yozish" `@nishoncs_admin` ga (`adminUrl`, `src/features.ts`).
- "Nishon suhbat" guruhi yopildi (`t.me/nishoncs2_chat` endi ishlamaydi), bot unda admin: faqat xabar o'chirish va qadash huquqi. Murojaatlar shu guruhga boradi (pastdagi "Bot yordami" bo'limi).
- Haqiqiy akkaunt bilan so'rov sinaldi (18 do'stdan 13 tasida statistika ochiq), sahifalar lokal brauzerda o'ylab topilgan ma'lumot bilan 390 va 1280 pikselda ko'rildi.

## Bot yordami: adminga yozish (2026-12-27, migration 031, production'da)

- Botdagi Yordam: muammoni tanlash (klip, match, Steam) → "Adminga yozish" → savol yopiq guruhga karta bo'lib boradi (`support.ts`, `supportStore.ts`, `supportCopy.ts`). Admin guruhda shu kartaga Reply qilsa, javob odamga bot orqali keladi. Faqat panel egalari va guruh adminlarining javobi yuboriladi.
- Bir savolga bir necha admin javob bera oladi. "Yordam kerak" tugmasi boshqa adminlarni chaqiradi va savolni yana kutayotganlarga qaytaradi (`sup:help`). `//` bilan boshlangan Reply odamga yuborilmaydi.
- Guruhni ulash: egasi (`TELEGRAM_ADMIN_IDS`) yopiq guruhda `/support` yozadi. Anonim admin bo'lib yozilsa, faqat guruhni egasi yaratgan bo'lsa qabul qilinadi (`fromOwner`). Ochiq guruhga ulanmaydi. Guruh ulanmagan bo'lsa, odamlar `@nishoncs_admin` ga yo'naltiriladi.
- Savol matni bazada saqlanmaydi, faqat xabar raqamlari (`support_messages`, 90 kun). Soatiga 20 ta xabar. Panelning Holat sahifasida javob kutayotganlar soni bor.
- `t.me/<bot>?start=ask` savol yozish oynasini ochadi, saytdagi "Botda yozish" tugmasi shunga olib boradi.
- 2026-12-27 da "Nishon suhbat" guruhi haqiqiy Telegramda ulandi. Savol va javobning o'zi hali faqat testlarda sinalgan.

## Savollar dizayni, bosh sahifa effektlari va SEO (2026-12-27)

- Savollar (`HelpList.tsx`, `help.css`): muammolar rangli kartalarda, umumiy savollar qalampir belgili ro'yxatda, adminga yozish alohida kartada. Mini app'da ham shu.
- Bosh sahifa harakatlari: `motion.css` va `useMotion.ts`. `data-move` bo'sh bo'lsa, qism shunchaki ko'rinadi: JavaScript'siz, qidiruv robotiga va harakatni o'chirgan odamga hech narsa yashirilmaydi. Yangi qism qo'shsangiz `data-move=""` yozing. Telegram qismi to'liq suhbat ko'rinishida (`ChatScene.tsx`), undagi klip faqat ekranda turganda o'ynaydi.
- Qo'l silkitayotgan Qoplon: `public/qoplon.webp`.
- Qidiruvdan topiladigan yangi sahifa: match kodini qayerdan olish (`src/pages/CodeGuide/`): `/cs2-match-kodi`, `/ru/kod-matcha-cs2`, `/en/cs2-match-code`. Steam sahifasi yoki profildagi nomlar o'zgarsa, matnini ham yangilang.
- `vercel.json` da `trailingSlash: false`, sitemap'da `x-default`, `public/404.html`.
- Lokal brauzerda 390 va 1280 pikselda sinaldi. Haqiqiy telefonda tezligi o'lchanmagan.

## Qutqarishlar (2026-12-27, migration 032, production'da)

- Qutqarish: raqib sherigingizga o'q tekkizgan, siz uni 3 soniya ichida o'ldirgansiz va sherigingiz yana kamida 3 soniya yashagan (`backend/src/highlights/saves.ts`). Granata va olov hisobga kirmaydi. Jadval `faceit_demo_saves`; avval tahlil qilingan matchda `saves_known = false`, u sanalmaydi.
- Asosiy sahifaning tepasida (sanalgan match bo'lsa) va mini app'ning "Yutuqlar" bo'limida: katta raqam va qanday sanalishi (`src/components/saves/`, hisobi `statistics/saves.ts`, matni `savesText.ts`: sayt ham import qiladi, Node kodi qo'shmang).
- "Qarz daftari" (choy, somsa, osh) foydalanuvchi qarori bilan 2026-12-27 da olib tashlandi: qarzi yo'q odamni qarzdor deb yozmaymiz. "Rahmat daftari" ham rad etildi, ikkalasini qayta taklif qilmang.
- Ikkita haqiqiy demo vaqtinchalik bazada to'liq o'tdi: Inferno'da 2, Ancient'da 0. Ko'rinishi o'ylab topilgan ma'lumot bilan lokal brauzerda sinaldi. Internetdagi 4 ta eski match bir martalik skript bilan sanaldi (kodda yo'q).

## Match qatori, eng zo'r 3 raund va kataklar (2026-12-28, production'da)

- Matchlar sahifasi va mini app'da matchlar kun bo'yicha guruhlanadi (`matchDays.ts`), har match bitta qator (`MatchCard.tsx`): karta, vaqti, hisob, kill. Bosilsa ochiladi, oldingisi yopiladi, eng yangisi ochiq turadi. Hammasi `src/components/match/` da, matni `matchText.ts`.
- Ichida (`MatchRounds.tsx`): to'rtta raqam, "Eng zo'r 3 raundingiz" (`bestRounds`: avval noyoblik, keyin kill soni) va har raundga bitta katak. Katak bosilsa, o'sha raund ostida ochiladi. Raundlar ma'lumoti yo'q eski matchda `MatchTimeline` chiqadi.
- Qator foni: xaritaning o'yindan o'zimiz olgan surati (`public/maps/*.webp`, 10 ta xarita), chap cheti do'ppi hoshiyasi bilan kesilgan, yutuqda kunduzgi, mag'lubiyatda tungi rang. Noma'lum xaritada oddiy fon. Yangi xarita qo'shilsa, `mapPicture.ts` ga ham yozing. Klipning o'z kadri sinaldi va olib tashlandi: qorong'i, o'yin yozuvlari ko'rinadi.
- Match o'ynalgan vaqt: csdm demo yonida qoldiradigan `.info` faylidan (`steamMatchInfo.ts`), `matches.finished_at` ga yoziladi. Faqat yangi yuklangan Steam matchlarida bor; eskisi va FACEIT fayllarida kun tahlil vaqtidan olinadi, soat ko'rsatilmaydi. Yuklash paytida yozilishi haqiqiy matchda hali kuzatilmagan (fayl o'qish haqiqiy faylda sinaldi).
- Raundlar API'da `player.rounds` (`backend/src/highlights/roundPath.ts`), eski matchlarda ham bor. O'yinchining tomoni (CT/T) bazada yo'q: killlardan olinadi va `rounds_won` bilan solishtiriladi, mos kelmasa rang kulrang qoladi. Raunddan tashqaridagi o'lim ko'rinmasligi mumkin.
- O'ylab topilgan matchlar bilan sayt (390, 900, 1280 piksel) va mini app (390) brauzerda ko'rildi. Haqiqiy Telegram ichida hali yo'q.

## Haftalik gazeta (2026-12-27, migration 033, production'da)

- "Nishon gazetasi" (A ko'rinish, "Eski gazeta"): yakshanba 19:00 dan (Toshkent) dushanba 12:00 gacha serverdagi bot har kimga o'z haftasini bitta rasm qilib yuboradi. Hafta: yakshanba 19:00 dan yakshanba 19:00 gacha tahlil qilingan matchlar (`parsed_at`). Match bo'lmagan odamga bormaydi.
- Fayllar: `backend/src/statistics/weeklyPaper.ts` (ma'lumot va yuborish), `weeklyPaperText.ts` (gaplar, uch tilda), `weeklyPaperImage.ts` (rasm). Har gap haqiqiy raqamdan. Sarlavha tartibi: ACE, clutch, 4 kill, qutqarishlar, 3 kill, natijalar. Ob-havo: xaritada ko'p yutilsa quyosh, yutqazilsa yomg'ir.
- Eng yaxshi momentning klipi bor bo'lsa, uning kadri chiqadi, bo'lmasa Qoplon. Klip o'zi yozilmaydi.
- Telegram botga rasmni do'stga yuborish tugmasini bermaydi: "Do'stlarga yuborish" qanday uzatishni aytadi, taklif havolasi rasm ostida, uzatilganda birga ketadi.
- "Hafta jumbog'i": haftada eng ko'p kill qilingan qurol, uch variant, javobi teskari yozilgan. Killi teng qurol variantga kirmaydi.
- Gazetada qarz haqida hech narsa yo'q (foydalanuvchi qarori, 2026-12-27: qarzi yo'q odamni qarzdor deyish shariat jihatidan savol tug'dirdi). Shu sabab "Osh tayyor!" xabari ham chiqarilmadi. Munajjimlik (goroskop) ham qo'shmang.
- Gazeta bot va mini app sozlamalarida o'chiriladi (`paper_enabled`).
- 2026-12-27 soat 19:00 da birinchi gazetalar 3 kishiga haqiqiy Telegramda yuborildi, birinchi urinishda qabul qilindi.

## Raundlar ro'yxati, takror momentlar va mikrofon belgilari (2026-12-27, migration 034-036, production'da 2026-12-28)

- Istagan raunddan klip: har raunddagi kill, qurol, headshot va natija (`roundRows.ts`), kill yo'q raundda raund natijasiga qarab tushuntirish. Ko'rinishi yuqoridagi "Match qatori" bo'limida.
- Server: `roundClip.ts` (`createUserRoundClip`). Raundning hamma killini ko'rsatadigan moment bo'lsa, o'sha ishlatiladi, bo'lmasa `round:<raund>:<steamId>` kalitli yangi moment ochiladi (`single_kill` turi migration 034 da). Oylik limitga oddiy klipdek kiradi. Demosi eskirgan matchda yangi klip bo'lmaydi.
- Bir xil killar ikki nom bilan chiqmaydi (`momentRepeats.ts`): aniqlashda ham, ro'yxat o'qilganda ham. Clutch va klipi bor moment qoladi.
- FACEIT demosida hamma o'yinchining ovozi yozilgan. Klipda ovoz o'chirilgan bo'lsa ham, CS2 gapirayotganning ismi va mikrofonini chizadi, 10 ta o'yin buyrug'idan birortasi uni yashirmadi. Shuning uchun `backend/adapters/demoVoice.mjs` yoziladigan qismning ovozsiz nusxasini qiladi (310 MB demo 1 soniyada) va csdm o'shani o'ynaydi. Demo o'qilmasa, asl nusxa ishlatiladi. Haqiqiy FACEIT demosida qayta yozildi: belgilar yo'q, 114 soniya.
- Haqiqiy FACEIT demosi 2026-12-27 da production'da to'liq o'tdi: yuklash, tanish, tahlil (Mirage, 23 raund) va klip.
- Moment endi raundning hamma killini oladi (`wholeRound`, `eventDetection.ts`): avval 33 soniya keyingi uchinchi kill klipga kirmagan edi. Clutch o'zgarmadi. Avval tahlil qilingan matchdagi to'liqsiz moment klip so'ralganda shu ID bilan to'ldiriladi (`createUserMomentClip`). Klipda har keyingi killdan oldin 4 soniya ko'rsatiladi, ortig'i kesiladi (`beforeKill`). Haqiqiy FACEIT raundi: 47,7 soniyalik yozuvdan 15,9 soniyalik klip, yozish 245 soniya.
- Klip odatda sheriklar ovozisiz (foydalanuvchi qarori, 2026-12-27). "Klip yaratish" bosilganda avval sozlamalar oynasi chiqadi (`src/components/clipSettings/`, sayt va mini app'da bitta), FACEIT matchida "Sheriklar ovozi"ni yoqish mumkin, tasdiqlagandan keyingina klip navbatga tushadi. Botda oyna o'rnida moment ekranidagi tugmalar, mini app va saytdagi so'rovda `{voices, format}`. Tanlov `highlight_render_jobs.with_voices` da (migration 035), qayta urinishda o'sha tanlov qoladi. Yoqilgan bo'lsa `renderWorker` `listTeammates` topgan sheriklarni `voiceSteamIds` da yuboradi, adapter demo nusxasida faqat shularning ovozini qoldiradi. Raqib va o'yinchining o'z ovozi chiqmaydi.
- Video turi (migration 036, 2026-12-27): oynada va botda Oddiy 16:9 (odatda), TikTok 9:16 yoki Ikkalasi tanlanadi. Ikkalasi limitdan 2 ta klip oladi (`highlight_render_jobs.clip_cost`), chunki xom yozuv saqlanmaydi, ikkinchisini keyin yasab bo'lmaydi. Ikkinchi nusxa chiqmasa, 1 ta klip limitga qaytadi. Faqat TikTok tanlansa, u `highlight_videos` ning asosiy faylida turadi (`height > width`), `vertical_*` bo'sh. Sovg'a klip ikki nusxada, narxi 1. Eski navbatdagi ishlar ham shunday. Botdagi tanlov tugma ichida: `make:<id>:both+` (`+` sheriklar ovozi).
- Raund qatori "Kartochkalar" ko'rinishida (foydalanuvchi tanladi, 2026-12-27): killar soni yonida daraja belgisi (`GradeMark`), har kill bitta kartochka, boshiga otilgani qizil hoshiyali. Belgi rangi moment darajasidan, shuning uchun clutchda killar sonidan yuqoriroq bo'lishi mumkin. Daraja nomlari (Mil-Spec, Restricted, Classified, Covert, Rare) o'zgarmaydi, o'zbekcha nomlar taklif qilindi va rad etildi.
- Oxirgi bosqichda qolgan vaqt 1 daqiqadan oshmaydi (`clipProgress.ts`).
- Brauzerda o'ylab topilgan matchlar bilan 390 va 1280 pikselda sinaldi. 90 soniyalik uzluksiz yozuv 400 soniyada tayyor bo'ldi (chegara 900). Sinalmagan: raund klipining saytdan Telegramgacha to'liq yo'li haqiqiy match bilan.

## Majburiy kanal obunasi (2026-12-26)

- Bot klipni faqat `@nishoncs2` kanali obunachisiga beradi (`channelMembership.ts`, `getChatMember`). Obunasiz odamga momentlar, kliplar, yutuqlar, do'stlar va klip yaratish o'rnida sababi yozilgan obuna ekrani chiqadi. Til, sozlamalar, yordam, klipni o'chirish va Telegram'ni uzish ochiq qoladi.
- Kanaldan chiqqan odamga bot darrov ogohlantirish yuboradi (`chat_member` xabari, `followChannel`). Tayyor klip `blocked` / `channel_not_joined` bo'lib turadi (`keptBack`), odam qaytsa yoki "Obuna bo'ldim"ni bossa o'zi yuboriladi. Bu holat panelda muammo sanalmaydi.
- Bot kanalda admin bo'lishi shart, aks holda Telegram javob bermaydi va tekshiruv hammani o'tkazib yuboradi (jurnalda xato yoziladi). Mini app'dagi "chatga yuborish" ham tekshiriladi; mini app va saytda ko'rish, yuklab olish tekshirilmaydi.

## Nishon nomi va milliy dizayn (2026-12-25)

- Sayt nomi FRAGSCOPE'dan **Nishon**ga almashdi: sayt, mini app, bot matnlari, klip, match hisoboti, maxfiylik sahifasi. Matnda "Nishon", logo yonida "NISHON" yoziladi.
- 2026-12-26: kod, cookie, localStorage, protokol, paket va env nomlari ham `nishon` ga o'tdi (`VITE_NISHON_API_URL`, `nishon_session`, `x-nishon-csrf`). Eski qolgan: Render xizmati va bazasi, `vercel.json` dagi `fragscope.onrender.com`, R2 bucket, lokal baza, GitHub repo va loyiha papkasi. R2'dagi `backups/fragscope-*` nusxalari ham o'qiladi. Bot, kanal va guruhning nomi, rasmi va tavsifi 2026-12-26 da haqiqiy Telegramda yangilandi: "Nishon", "Nishon", "Nishon suhbat". Botning nomini ham `npm run telegram-setup` yozadi.
- Yangi dizayndagi haqiqiy klip (2026-12-26): Inferno, 9,6 soniya, oddiy va vertikal nusxasi bilan yozildi va yangi botga yuborildi. O'shanda Steam yopiq bo'lgani uchun yozish yiqilgan edi, tuzatildi (pastdagi bo'lim).
- Bot (2026-12-26): yangi `@nishoncs2_bot` ishlayapti, eski `@FRAGSCOPE_bot` ishlatilmaydi (hali o'chirilmagan). Haqiqiy Telegramda sinaldi: /start akkauntni tanidi, eski klip qayta yuklanib keldi. Bot tokeni almashsa: `telegram_bot_state.update_offset` ni 0 qiling, API, bot va `telegram-worker` ni qayta ishga tushiring, `telegram-setup` ni bajaring. Har bir odam yangi botga /start bosishi kerak.
- Logo (2026-12-26, `brandArt.ts`): tepadan ko'ringan do'ppi, ichida nishon chiziqlari o'rnida to'rt rangli qalampir. `nishonMark` hoshiyali katta nusxa, `shadedMark` klip ustidagi kichik nusxa (fonsiz, yengil soyali). Kanal va guruh rasmi `backend/assets/telegram/` da, qo'lda yuklanadi. Saytdagi logo va brauzer belgisi (`favicon.svg`) 2026-12-28 dan fonsiz, faqat qalampirlar (`bareMark`); telefon ikonkalari, bot rasmlari va klip oxiridagi katta logoda to'q fon qolgan.
- Qahramonlar: **Qoplon** botda, mini app'da va match hisobotida, **Nishoncha** saytda. Ikkalasi do'ppi bilan birga o'yin jihozida (quloqchin, jilet, kamar, ombir), qurol va niqob ataylab yo'q. Chizmasi `backend/src/brand/mascots.ts` da, logo, qalampir va do'ppi hoshiyasi `brandArt.ts` da.
- Hamma rasm (`backend/assets/bot/`, `public/` dagi ikonkalar, `og-*.png`, `nishoncha.svg`, `rim.svg`) kod bilan chiziladi: `npm run draw-brand` (`backend/` dan, FFmpeg kerak). Rasmlarni qo'lda o'zgartirmang. Saytdagi qalampir nusxasi `GradeMark.tsx` da.
- Moment darajasi qanchalik noyob bo'lsa, naqsh shuncha boy (`GradeMark.tsx`): 1, 2, 4, 8 qalampir, eng noyobida halqa ham bor. Do'ppi hoshiyasi faqat bosh sahifa tepasida, hisobot va klip oxirida.
- Botda Qoplon holatlari: salomlashish, Telegram ulandi (`linked.jpg`), klip chiqmadi (`failed.jpg`), limit yoki joy tugadi (`limit.jpg`). Xato xabari endi rasm bilan boradi, tugmalari yangi xabar ochadi (`new:`).
- Sayt va mini app brauzerda, klip kadrlari va hisobot rasmda ko'rildi. Klip va bot haqiqiy Telegramda sinaldi (pastga qarang).

## Yangi dizayn, AI, bot va SEO (2026-12-24)

- Dizayn: moment darajasi CS2 skin noyobligi ranglari bilan (`src/statistics/momentGrade.ts`), belgisi raundlar chizig'i (`MatchTimeline.tsx`). Ranglar va shriftlar `src/index.css` da. noscope.gg dizayni ko'chirilmagan.
- FACEIT `src/features.ts` dagi `faceitEnabled = false` bilan yashirilgan, kodi joyida. `true` qilinsa eski FACEIT sahifalari qaytadi.
- AI sharhlovchi: `momentCaster.ts`, `POST /api/player/highlights/moments/:id/commentary`. `ANTHROPIC_API_KEY` bo'lmasa tugma ko'rinmaydi. Claude'ga faqat o'yin faktlari boradi, ism va Steam ID bormaydi. Natija saqlanadi, kunlik limit bor (foydalanuvchiga 20, jami 300). Haqiqiy API bilan hali sinalmagan. Uslubi (2026-12-27): sarlavha va sharh bitta o'xshatish yoki xalq maqoli atrofida yoziladi, haqiqiy odamga gap to'qilmaydi (`systemPrompt`).
- Bot: `telegramBot.ts` (mantiq), `telegramBotStore.ts` (baza), `telegramApi.ts`. /start, /clips, /status, /notifications, /language, /help. Klip `telegram_file_id` orqali qayta yuklamasdan yuboriladi. `TELEGRAM_SITE_URL` bo'lmasa sayt tugmalari chiqmaydi. 2026-12-24 da haqiqiy Telegram bilan lokal sinaldi, klip 5 soniyada keldi, ko'rinishini foydalanuvchi tasdiqladi.
- Bot, yangi oqim (2026-12-24 da lokal ishga tushirildi, foydalanuvchi haqiqiy Telegramda tasdiqladi): birinchi /start tilni so'raydi, keyin rasm bilan salomlashadi (`backend/assets/bot/`). Menyu bitta xabar ichida almashadi. Botdan klip yaratish (`/moments`), `/settings`, namuna klip, Telegram'ni uzish bor. Matnlar `telegramBotCopy.ts` da. Telegram ulanganda klip yuborish o'zi yoqiladi.
- Bot admin paneli (`telegramAdmin.ts`, /admin): statistika, navbat, xatolar, hammaga xabar. Faqat `TELEGRAM_ADMIN_IDS` dagi Telegram ID'lar uchun, boshqalarga noma'lum buyruqdek ko'rinadi. ID'ni bot `/id` buyrug'i bilan aytadi.
- Bot, 2026-12-24 dagi to'ldirish (migration 020; testlar o'tdi. Yangi kod bilan botdan so'ralgan haqiqiy klip 112 soniyada yozildi va 6 soniyada Telegramga keldi. Xato xabari, uzun klip va tarqatishni davom ettirish haqiqiy Telegramda hali kuzatilmagan):
  - Foydalanuvchi so'ragan klip chiqmasa, `telegram-worker` sababi va "Qayta urinish" tugmasi bilan bir marta xabar beradi. Avtomatik klip chiqmasa, xabar bermaydi.
  - Avtomatik klip: demo tahlil qilingach eng yuqori balli moment navbatga qo'yiladi. Telegram ulangan va klip yuborish yoqilgan bo'lsa ishlaydi, oylik limitga kiradi, /settings da o'chiriladi.
  - Klip yozadigan kompyuterda CS2 ochiq bo'lsa, klip urinishni sarflamay 2 daqiqadan keyin qayta uriniladi.
  - Hammaga xabar `telegram_broadcasts` da saqlanadi, bot qayta ishga tushsa to'xtagan joyidan davom etadi (24 soatdan eski bo'lsa davom etmaydi).
- Admin mini app (2026-12-24, faqat lokal va o'ylab topilgan ma'lumot bilan brauzerda sinaldi, haqiqiy Telegram ichida hali ochilmagan): `admin.html` + `src/admin/`, server `backend/src/admin/`, manzil `/api/admin/*`. Holat (14 kunlik grafiklar), xatolar (klipni qayta yozish), odamlar (qidiruv). Sessiya va cookie yo'q: har so'rovda Telegram imzolagan `Authorization: tma <initData>` (1 soat amal qiladi) va `TELEGRAM_ADMIN_IDS` tekshiriladi. Shuning uchun bu manzil CSRF cookie'sidan ozod, Origin tekshiruvi qolgan. Ochish tugmasi /admin da faqat `TELEGRAM_SITE_URL` (HTTPS) bo'lsa chiqadi. API serverida `TELEGRAM_BOT_TOKEN` va `TELEGRAM_ADMIN_IDS`, qayta yozish uchun `CS2_CAPTURE_ADAPTER` ham bo'lishi kerak. Tarif berish yo'q, chunki pullik rejalar yo'q.
- Foydalanuvchi mini app'i (2026-12-24, faqat lokal: haqiqiy API, vaqtinchalik baza va o'ylab topilgan ma'lumot bilan telefon o'lchamida brauzerda sinaldi, haqiqiy Telegram ichida hali ochilmagan): `app.html` + `src/miniapp/`, server `backend/src/miniapp/`, manzil `/api/app/*`. Matchlar va momentlar, klip yaratish, klipni ko'rish va chatga yuborish, sozlamalar, uch til. Steam ulash va match kodlari saytda qoladi.
  - Kirish admin panel bilan bir xil: har so'rovda `Authorization: tma <initData>` (24 soat amal qiladi), cookie yo'q, CSRF cookie'sidan ozod, Origin tekshiruvi qolgan. Umumiy kod: `src/telegramRequest.ts`, `src/useLoad.ts`, `telegramUserFromHeader`.
  - `<video>` sarlavha yubora olmaydi, shuning uchun klip manzilida 3 soatlik imzolangan `?key=` bor (`clipKey.ts`). U bitta foydalanuvchining bitta klipini ochadi.
  - Botdagi "Ilovani ochish" tugmasi faqat `TELEGRAM_SITE_URL` (HTTPS) bo'lsa chiqadi. Chatdagi menyu tugmasini `npm run telegram-setup` shu ilovaga ulaydi, u ham HTTPS manzil bilan va foydalanuvchi ruxsati bilan ishga tushiriladi.
- Klipni o'chirish (`videoDeletion.ts`): saytda, mini app'da va botda, tasdiq bilan. Fayl va joy bo'shaydi, moment qayta klip qilinishi mumkin, oylik limit qaytmaydi. Klip manzilidagi `?key=` faqat GET/HEAD uchun, o'chirishga ruxsat bermaydi. Sayt va mini app lokal brauzerda sinaldi, botdagi tugma faqat testda.
- Maxfiylik sahifasi: `/privacy`, `/ru/privacy`, `/en/privacy` (`src/pages/Privacy/`). Matn kod bajaradigan ishni yozadi, kod o'zgarsa matnni ham yangilang. Murojaat manzili `src/features.ts` dagi `adminUrl` (`https://t.me/nishoncs_admin`). Yangiliklar kanali: `https://t.me/nishoncs2`.
- Umumiy kompyuter eslatmasi (`SharedComputerNote.tsx`): kirgandan keyin chiqadi, javob akkaunt bo'yicha brauzerda saqlanadi, Telegram ichida chiqmaydi.
- `RUN_TELEGRAM_BOT=true`: bot va klip yuborish API ichida ishlaydi. Shunda `telegram-link-worker` va `telegram-worker` ni shu bot tokeni bilan boshqa joyda (shu kompyuterda ham) ishga tushirmang. Ikki nusxadan bittasi ishlashini bazadagi advisory lock ta'minlaydi, baza uzilsa o'zi qayta ulanadi (lokal sinaldi).
- `RUN_DATABASE_BACKUP=true`: kuniga bir marta `pg_dump` nusxasi R2'dagi `backups/` ga yoziladi, oxirgi 14 tasi qoladi, xato bo'lsa adminga Telegram xabari boradi. Haqiqiy dump bo'sh bazaga tiklab sinaldi. 2026-12-24 da lokal bazaning nusxasi haqiqiy R2'ga yozildi, qayta yuklandi va `pg_restore --list` uni o'qidi. Windows'da `pg_dump` PATH'da bo'lmasa, `PG_DUMP_PATH` ga to'liq yo'lini bering (`C:/Program Files/PostgreSQL/18/bin/pg_dump.exe`), aks holda `pg_dump_not_started` chiqadi. Render'dagi `pg_dump` versiyasi bazanikidan past bo'lsa ishlamaydi, birinchi ishga tushirishda jurnalni tekshiring.
- Klip yozilayotganda match ishi (`highlight_jobs`) qayta navbatga tushadi, shuning uchun match tayyorligini `status` emas, `parsed_at` bo'yicha aniqlang.
- `@twa-dev/sdk` ni to'g'ridan-to'g'ri import qilmang, `src/telegramWebApp.ts` dan oling: build qilingan saytda paket yana bitta `default` ichida keladi. Shu sabab build'da Telegram orqali avtomatik kirish ishlamagan edi, tuzatildi.
- Google Search Console (2026-12-26): `https://nishoncs.uz/` foydalanuvchining Google akkauntida tasdiqlangan, `sitemap.xml` yuborilgan. `public/google503699f48f0a8425.html` ni o'chirmang, tasdiq shunga bog'liq.
- Yandex Webmaster (2026-12-27): `https://nishoncs.uz` foydalanuvchining Yandex akkauntida tasdiqlangan, tasdiq `public/yandex_2214b6bcee6eea64.html` ga bog'liq, uni o'chirmang.
- SEO: `npm run build` oxirida `scripts/prerender.mjs` bosh sahifani uch tilda HTML qilib yozadi va `sitemap.xml` yaratadi. Manzil o'zgarsa `src/features.ts` dagi `siteUrl` va `public/robots.txt` ni yangilang.
- `vercel.json` da CSP va boshqa himoya sarlavhalari bor. Tashqi skript, shrift yoki API qo'shilsa, CSP'ni ham yangilang.
- `public/media/klip-namuna-{uz,ru,en}.mp4`: bosh sahifa, bot (`sample`) va mini app birinchi sahifasidagi namuna (`SampleVideo.tsx`). Foydalanuvchining haqiqiy momenti (Inferno, 14-raund), begona niklar ko'rinmasin deb o'yin panelisiz qayta yozilgan, dizayni `composeClip` niki, ism o'rnida "Sizning nikingiz". Klip dizayni o'zgarsa, namunani ham yangilang. Repo ochiq.
- Bosh sahifa va mini app'dagi namunalar (2026-12-27): 4 klip (`samplePicture.ts` dagi `sampleClips`), hammasi foydalanuvchining o'z matchlaridan: Inferno 14 va 13-raund, Ancient 18 va 10-raund. Har kirgan odamga tasodifiy klip birinchi chiqadi, tugasa keyingisi boshlanadi (`useSampleReel.ts`). Bot hali ham faqat `klip-namuna` ni yuboradi. Yangi klip qo'shish: o'yin panelisiz yozib, `composeClip` bilan uch tilda chizing (nom o'rnida "Sizning nikingiz"), begona nik ko'rinmasin, boshqa odamning matchini uning ruxsatisiz olmang.

## HANDOFF bilan kod orasidagi farqlar

| HANDOFF | Haqiqatda |
|---|---|
| Migration 009 da UPDATE bor, completed yozuvlarga ta'sir qiladi | Hozirgi 009 da bunday UPDATE yo'q, jadval, ustun va trigger qo'shadi. Haqiqiy migration xavfi: checksum (4-band) |
| Production konfiguratsiyasi to'liq validatsiya qilinmagan | Lokal `config.ts` HTTPS, secret, proxy va origin'ni tekshiradi, graceful shutdown ham bor. GitHub versiyasida bu tekshiruvlar yo'q |
| Steam match-history uchun rasmiy API aniqlanmagan | Valve wiki'sida `ICSGOPlayers_730/GetNextMatchSharingCode/v1` hujjatlashtirilgan. U faqat keyingi sharing code'ni beradi, demo havolasini emas. Sahifa CS:GO davridan, CS2 bilan sinash kerak. `steam-worker` chaqiradi |
| FACEIT demo uchun allowlist sozlash yetarli | Downloads API ruxsati va arxiv ochish ham kerak (2 va 3-band) |
| React Router ishlatilishi noma'lum | Ishlatilmaydi |
| Redis tasdiqlanmagan | Ishlatilmaydi |
| Kutubxona funksiyalari qisman pending | Tablar, qidiruv, filterlar, retry, thumbnail, ko'rish va yuklab olish kodda bor. 2026-12-24 da haqiqiy klip lokal sahifada ochildi va o'ynadi |
| QR login tasdiqlanmagan | Alohida QR login yo'q (8-band) |
| HANDOFF.md va CLAUDE.md mavjudligini tekshirish | Loyiha papkasida ikkalasi ham yo'q edi |

`backend/README.md` dagi "Valve match-sharing API hujjatlashtirilmagan" degan qism eskirgan.

Valve sahifasi: https://developer.valvesoftware.com/wiki/Counter-Strike:_Global_Offensive_Access_Match_History

## Noma'lum

- Hozircha yo'q.

## Tavsiya etilgan tartib

1. (Bajarildi) `feature/highlight-pipeline` `main` ga push qilindi va production'ga chiqdi.
2. (Bajarildi) Haqiqiy demo bilan qo'lda sinov: tick rate, birinchi raund, clutch va clip chegarasi tuzatildi, `csdm video` bilan MP4 olindi.
3. (Bajarildi) Migration 015: demo, moment va video qismi Steam uchun ham ochiq. Demo hozircha `npm run import-steam-demo -- <fayl.dem> <SteamID64>` bilan qo'lda qo'shiladi (`steamDemoImport.ts`). Jadval nomlari `faceit_demo_*` bo'lib qoldi, manbani `matches.provider` va `source_provider` ajratadi.
4. (Bajarildi) Capture adapter va worker orqali birinchi haqiqiy MP4. Telegram'ga yuborish ham ishladi.
5. (Kod yozildi) Avtomatik Steam oqimi: `steamMatchSync.ts` → `steamDemoDownload.ts` → parser. Haqiqiy match kodi bo'yicha demo yuklash va parsing sinaldi. `GetNextMatchSharingCode` haqiqiy kalit bilan "yangi match yo'q" javobini berdi. Yangi kod qaytgan javob ham kuzatildi. 412 ma'nosi hali tasdiqlanmagan.
6. Frontend va backendni birga production'ga chiqarish, yopiq beta.
7. To'lov, pullik tariflar, liga.

## Ish qoidalari

- `.env` va secret'larni o'qimang, chiqarmang, commit qilmang. Steam paroli, Guard kodi yoki cookie so'ralmaydi.
- Migrationni production'da faqat backup va foydalanuvchi tasdig'i bilan ishga tushiring. Qo'llangan migration faylini o'zgartirmang (checksum).
- Demo URL tekshiruvlari (HTTPS, aniq host, DNS/IP, redirect, hajm), CSRF va ownership tekshiruvlarini susaytirmang.
- Steam (login, ochiq statistika) va FACEIT (matchlar) ma'lumotini aralashtirmang.
- Mock bilan o'tgan testni "ishlaydi" deb e'lon qilmang.
- Katta arxitektura o'zgarishidan oldin foydalanuvchidan so'rang. Bitta vazifani tugatib, keyin boshqasiga o'ting.
- Har o'zgarishdan keyin test, lint, typecheck va build natijasini ko'rsating, so'ng shu faylni yangilang.
