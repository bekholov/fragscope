# FRAGSCOPE: loyiha holati

Tekshirilgan sana: 2026-12-24. Manba: lokal working tree (`Desktop\FRAGSCOPE`), HANDOFF hujjati, amalda ishga tushirilgan testlar va bitta haqiqiy Competitive demo (`D:\demos`).
Bu fayl bilan kod farq qilsa, kodga ishoning va shu faylni yangilang.

Tekshirilmagan: ChatGPT chat tarixi (havola 503 berdi), `backend/.env` qiymatlari (ataylab o'qilmagan), production database.

## Mahsulot

CS2 statistikasi va highlight platformasi. Asosiy zanjir:
match data → demo yuklash → parsing → moment aniqlash → clip render → video kutubxona → Telegram.

Kod zanjirning hamma bosqichi uchun yozilgan. Haqiqiy demo bilan faqat parser va moment aniqlash sinaldi. FRAGSCOPE workerlari orqali boshidan oxirigacha hech qachon ishlamagan. Birinchi MP4 csdm bilan qo'lda olindi.

## Mahsulot qarori (2026-12-23)

- Raqobatchi va namuna: https://noscope.gg/ . Funksiya darajasida raqobat qilamiz, dizayn, matn va brendini ko'chirmaymiz.
- Asosiy demo manbasi: Steam (Premier, Competitive). FACEIT rasmiy ruxsat olingach. FACEIT kodi o'chirilmaydi.

Raqobatchi qanday ishlaydi (o'z saytidagi ma'lumot):
Steam'ga ikki kod bir marta ulanadi (authentication code va oxirgi match kodi) → match o'zi qo'shiladi → eng yaxshi moment Telegram'ga o'zi keladi → qolganlarini "Yaratish" tugmasi bilan. Bepul 720p60, 45 000 so'm 1080p60, 65 000 so'm 1080p120. To'lov: Click, Payme, Uzum, Uzcard, Humo, Visa.

Shuning uchun `.dem` faylni qo'lda yuklash faqat sinov bosqichi. Ommaviy versiyada avtomatik Steam ulanishi shart.

Bizda yetishmaydi:
- Ikki kodni saqlash formasi va shifrlash bor, lekin yangi match qidirish va demo olish yo'q.
- Matchdan keyin eng yaxshi momentni avtomatik render qilish yo'q (hozir faqat Create Clip). 6.5-qarorni qayta ko'rish kerak.
- Vertikal video formati, ADR, KAST, reyting va noscope aniqlash yo'q.
- O'zbek to'lov tizimlari yo'q (bazada faqat `manual` va `stripe`).
- Oylik clip ligasi yo'q (League sahifasi faqat FACEIT level va ELO ko'rsatadi).

Capture adapter uchun asosiy nomzod: CS Demo Manager (MIT), hujjat: https://cs-demo-manager.com/docs/cli
- `csdm video <demo> <start-tick> <end-tick> --focus-player <steamID64>`: sinaldi, 720p60 MP4 berdi. Avval `csdm analyze` kerak.
- csdm'ni to'g'ridan-to'g'ri adapter qilib bo'lmaydi. `renderWorker.ts` adapterni argumentsiz, `shell: false` bilan ishga tushirib, JSON'ni stdin orqali beradi. `csdm.cmd` esa argument kutadi va Windows'da bunday chaqiruvda `EINVAL` beradi. Oraliq dastur kerak.
- `--recording-system CS` bilan HLAE kerak emas. `--no-show-x-ray` qo'shish kerak. csdm video navbati pauzada bo'lsa, buyruq kutib qoladi.
- csdm videoni `--output` ichida o'zi yaratgan UUID papkaga `sequence-1-tick-...mp4` nomi bilan qo'yadi, `--output-file-name` ta'sir qilmadi.
- `csdm dl-valve <share-code>`: sinaldi, demoni yuklaydi va arxivdan ochadi. Steam ochiq bo'lishi kerak. Rasmiy Valve API'si emas, serverda alohida Steam akkaunt bilan sinash kerak.
- Production render uchun CS2 o'rnatilgan, videokartali alohida kompyuter kerak. Sinov uchun shu kompyuter yetadi (CS2, csdm 3.21.1, FFmpeg bor). Render.com'dagi server bunga yaramaydi.
- Adapterga o'yinchi SteamID'si ham uzatilishi kerak, hozirgi protokolda bu maydon yo'q.

## Eng muhim: highlight qismi hali GitHub'da yo'q

- `main` va `origin/main`: `200019b` "Fix PostgreSQL SSL configuration and safe diagnostics".
- Qolgan hamma ish `feature/highlight-pipeline` branch'ida lokal commit qilingan, push qilinmagan: butun `backend/src/highlights/`, migration 004-014, Matches sahifasi, Steam credential kodi, `vercel.json`, testlarning ko'pi.
- GitHub'dagi versiyada faqat login, FACEIT statistikasi va migration 001-003 bor.
- Render'da ham highlight qismi yo'q: 2026-12-23 da `/api/ready` "ready" (baza ulangan), `/api/player/highlights/library` esa 404 qaytardi.
- `git reset --hard`, `git clean`, `git checkout .` va `git stash -u` ni foydalanuvchi ruxsatisiz ishlatmang.

## Tuzilma

- `src/`: React 19, Vite 8, TypeScript. React Router yo'q: landing/dashboard `#dashboard` hash orqali, sahifalar `App.tsx` dagi `active` state orqali almashadi. Tillar: uz, ru, en.
- `backend/src/server.ts`: Fastify API. `config.ts`: env validatsiyasi (zod).
- `backend/src/highlights/`: demo yuklash, parser, render, kutubxona, Telegram.
- `backend/src/db/migrations/`: 001-014. Ro'yxat `migrate.ts` ichida qo'lda yoziladi.
- Navbat PostgreSQL'da (`FOR UPDATE SKIP LOCKED`). `REDIS_URL` configda bor, lekin hech qayerda ishlatilmaydi.
- Deploy: Vercel `/api/*` ni `https://fragscope.onrender.com` ga yo'naltiradi (`vercel.json`, hali push qilinmagan).

## Buyruqlar (Windows)

Frontend, ildizdan: `npm.cmd run dev | test | lint | build`
Backend, `backend/` dan: `npm.cmd run dev | start | migrate | typecheck | test`
Workerlar, har biri alohida jarayon: `worker` (demo yuklash), `parser-worker`, `render-worker`, `telegram-worker` (video yuborish), `telegram-link-worker` (akkaunt bog'lash).

Backendda `build` va `lint` skripti yo'q. Ildizdagi `lint` backendni ham tekshiradi.
Backend testlari to'ldirilgan `.env` talab qiladi. DB testlari: `RUN_DATABASE_TESTS=true`, faqat test bazasida.

## Tekshiruv natijalari (2026-12-24, Windows, vaqtinchalik PostgreSQL 18)

| Tekshiruv | Natija |
|---|---|
| Frontend test | 49/49 o'tdi |
| Frontend build | o'tdi |
| Backend typecheck | o'tdi |
| Lint | 0 xato |
| Backend test, DB'siz (haqiqiy demo testi bilan) | 135 o'tdi, 9 skip, 0 xato |
| `test/*-db.test.ts`, bo'sh bazada, soxta Telegram token bilan | 8/8 o'tdi |
| Migration 001-014, bo'sh bazada | o'tdi |

Haqiqiy demo testi: `CS2_DEMO_TEST_FILE` ga `.dem` yo'li beriladi.
DB testlari umumiy navbatdan ish oladi, shuning uchun ularni `--test-concurrency=1` bilan ishga tushiring.
`sql-statements-db.test.ts` koddagi hamma statik SQL so'rovni bazada `PREPARE` qilib tekshiradi.

## Topilgan xatolar va to'siqlar

1. **Tuzatildi (2026-12-23): tick rate, birinchi raund, clutch va clip chegarasi.** Tick rate endi demoning `CDemoFileInfo` qismidan o'qiladi (`demoFileInfo.ts`), bu qism bo'lmasa `null` qoladi. `game_time` dan hisoblamang: demoparser2 unda 64 ni qattiq yozgan. Haqiqiy demoda 23 raund va yutilgan 4 clutch csdm bilan mos chiqdi, hamma momentda clip chegarasi bor.
2. **FACEIT demo'sini hozirgi usulda yuklab bo'lmaydi.** FACEIT hujjatiga ko'ra Data API `demo_url` manzili yopiq: Downloads API orqali imzolangan havola va alohida ruxsatli token kerak. Kod `demo_url` ga to'g'ridan-to'g'ri murojaat qiladi. Hujjatda yangi arizalar qabuli yopilgani yozilgan. Allowlist to'ldirish bu muammoni hal qilmaydi.
   https://docs.faceit.com/getting-started/Guides/download-api
3. **Siqilgan demo rad etiladi.** FACEIT hujjatidagi misol `.dem.gz`. `storage.ts` faqat `PBDEMS2` bilan boshlanadigan faylni qabul qiladi, arxiv ochish kodi yo'q.
4. **Yangi `migrate` eski bazada to'xtaydi.** Commit qilingan versiya checksum yozmaydi, yangisi esa checksum'siz yozuvni ko'rsa `MIGRATION_CHECKSUM_MISSING` bilan to'xtaydi (sinaldi). Production'da 001-003 eski versiya bilan qo'llangan bo'lsa, avval checksum baseline'ini kelishib olish kerak.
5. **CS2 capture adapter yo'q.** Keyingi qadam. Usiz MP4 yaratilmaydi. Protokol: `backend/README.md`.
6. **Tuzatildi: `VIDEO_STORAGE_DIR`** endi API'da ham ishlatiladi.
7. **Tuzatildi: momentlar foydalanuvchi SteamID'si bo'yicha saralanadi** (`momentService.ts`). Steam ulanmagan bo'lsa, hamma moment ko'rinadi, chunki o'yinchi kimligi noma'lum.
8. **QR login alohida funksiya emas.** "QR orqali kirish" tugmasi ikkinchi tugma bilan bir xil OpenID sahifasini ochadi. QR'ni Steam sahifasining o'zi taklif qiladi.
9. Tarif rejalari bazada yo'q, ularni yaratish yoki biriktirish vositasi ham yo'q. Faol obunasiz clip yaratilmaydi. To'lov tizimi yo'q.
10. Media faqat lokal diskda saqlanadi.
11. Yangi frontendni eski backend bilan chiqarib bo'lmaydi: Steam ulanganini `verified_at` yoki `linkage_status` orqali biladi, `200019b` esa ularni qaytarmaydi. Ikkalasi birga chiqishi kerak.

12. **Tuzatildi, production'ga chiqarilmagan: Steam login brauzerga bog'landi.** `/start` `fragscope_steam_state` cookie'sini qo'yadi, callback uni `state` bilan solishtiradi. `main` da (`200019b`) hali tuzatilmagan. Production'da start va callback bir xil hostda bo'lishi shart, aks holda login ishlamaydi.
13. **Tuzatildi: render navbati.** Ishi bajarilmaydigan foydalanuvchi endi boshqalarni to'xtatmaydi. Demosi eskirgan ish `blocked` / `demo_expired` bo'ladi va band qilingan kvota qaytariladi.
14. **So'rov limiti umumiy bo'lishi mumkin.** `TRUST_PROXY=false` bo'lsa, proxy ortidagi hamma foydalanuvchi bir IP bilan ko'rinadi.
15. **Tuzatildi: Range so'rovlari.** Video fayli o'zgarmagan bo'lsa, qayta xeshlanmaydi (`videoStorage.ts`).
16. Clutch clipi raund oxirigacha davom etadi, sinov demosida 62 soniyagacha chiqdi. Uzunlik chegarasi yo'q, Telegram limiti 49 MB. Mahsulot qarori kerak.
17. **Tuzatildi: worker xatolari yozilmasdi.** Demo yuklash, parser, render va Telegram workerlarining xato holatini yozadigan so'rovlari hamda render'dan keyingi ota-ish yangilanishi PostgreSQL'da `42P08` bilan yiqilardi. `SET status = $n` va `$n = '...'` birga kelsa, `$n::varchar` yozing.
18. **Tuzatildi: migration checksum Windows va Linux'da har xil edi** (CRLF/LF). Endi LF bo'yicha yoziladi, eski CRLF checksum ham qabul qilinadi.

## HANDOFF bilan kod orasidagi farqlar

| HANDOFF | Haqiqatda |
|---|---|
| Migration 009 da UPDATE bor, completed yozuvlarga ta'sir qiladi | Hozirgi 009 da bunday UPDATE yo'q, jadval, ustun va trigger qo'shadi. Haqiqiy migration xavfi: checksum (4-band) |
| Production konfiguratsiyasi to'liq validatsiya qilinmagan | Lokal `config.ts` HTTPS, secret, proxy va origin'ni tekshiradi, graceful shutdown ham bor. GitHub versiyasida bu tekshiruvlar yo'q |
| Steam match-history uchun rasmiy API aniqlanmagan | Valve wiki'sida `ICSGOPlayers_730/GetNextMatchSharingCode/v1` hujjatlashtirilgan. U faqat keyingi sharing code'ni beradi, demo havolasini emas. Sahifa CS:GO davridan, CS2 bilan sinash kerak. Kodda hali chaqirilmaydi |
| FACEIT demo uchun allowlist sozlash yetarli | Downloads API ruxsati va arxiv ochish ham kerak (2 va 3-band) |
| React Router ishlatilishi noma'lum | Ishlatilmaydi |
| Redis tasdiqlanmagan | Ishlatilmaydi |
| Kutubxona funksiyalari qisman pending | Tablar, qidiruv, filterlar, retry, thumbnail, ko'rish va yuklab olish kodda bor. Haqiqiy video bilan sinalmagan |
| QR login tasdiqlanmagan | Alohida QR login yo'q (8-band) |
| HANDOFF.md va CLAUDE.md mavjudligini tekshirish | Loyiha papkasida ikkalasi ham yo'q edi |

`backend/README.md` dagi "Valve match-sharing API hujjatlashtirilmagan" degan qism eskirgan.

Valve sahifasi: https://developer.valvesoftware.com/wiki/Counter-Strike:_Global_Offensive_Access_Match_History

## Noma'lum

- Render va Vercel'dagi aniq commit.
- Production bazasida qaysi migrationlar qo'llangani. VS Code'dagi Copilot hisobotida oldingi auditda baza bo'sh bo'lgani yozilgan, qayta tekshirilmagan.
- FACEIT demosini parsing qilish, bizning worker orqali MP4 render va Telegram'ga video yuborish natijasi.
- Premier demo (sinalgani Competitive edi).

## Tavsiya etilgan tartib

1. (Commit qilindi) Lokal ish `feature/highlight-pipeline` branch'ida. Zaxira uchun push qilish kerak.
2. (Bajarildi) Haqiqiy demo bilan qo'lda sinov: tick rate, birinchi raund, clutch va clip chegarasi tuzatildi, `csdm video` bilan MP4 olindi.
3. Migration 015: demo, moment va video qismini Steam uchun ochish. Momentlarni foydalanuvchi SteamID'si bo'yicha saralash.
4. Capture adapter (csdm) va birinchi haqiqiy MP4, keyin Telegram'ga yuborish.
5. Avtomatik Steam oqimi: `GetNextMatchSharingCode` → demo yuklash → `.bz2` ochish → parsing.
6. Frontend va backendni birga production'ga chiqarish, yopiq beta.
7. To'lov, tariflar, liga.

## Ish qoidalari

- `.env` va secret'larni o'qimang, chiqarmang, commit qilmang. Steam paroli, Guard kodi yoki cookie so'ralmaydi.
- Migrationni production'da faqat backup va foydalanuvchi tasdig'i bilan ishga tushiring. Qo'llangan migration faylini o'zgartirmang (checksum).
- Demo URL tekshiruvlari (HTTPS, aniq host, DNS/IP, redirect, hajm), CSRF va ownership tekshiruvlarini susaytirmang.
- Steam (login, ochiq statistika) va FACEIT (matchlar) ma'lumotini aralashtirmang.
- Mock bilan o'tgan testni "ishlaydi" deb e'lon qilmang.
- Katta arxitektura o'zgarishidan oldin foydalanuvchidan so'rang. Bitta vazifani tugatib, keyin boshqasiga o'ting.
- Har o'zgarishdan keyin test, lint, typecheck va build natijasini ko'rsating, so'ng shu faylni yangilang.
