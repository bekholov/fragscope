# Klip kompyuterini sozlash

Ijaradagi server uchun ham, o'zingiz yig'gan kompyuter uchun ham bir xil.

Bu kompyuter uch ishni bajaradi: yangi matchlarni topadi, demolarni tahlil qiladi va CS2 orqali klip yozadi. Hammasi bitta buyruq bilan yonadi.

## 1. O'rnatish

1. Windows 11, NVIDIA drayveri, Node.js 22 yoki yangiroq, Git, FFmpeg.
2. Steam va CS2. Shaxsiy emas, **alohida Steam akkaunt** bilan kiring. "Meni eslab qol" belgisini qo'ying.
3. [CS Demo Manager](https://cs-demo-manager.com). Uni va CS2'ni bir marta qo'lda ochib, yoping.
4. Loyihani yuklab, `backend` papkasida `npm.cmd install` ni bajaring.
5. `backend/.env` faylini to'ldiring. Baza va R2 qiymatlari saytdagi serverniki bilan bir xil bo'lsin.

## 2. Sinab ko'rish

`backend` papkasidan:

```powershell
npm.cmd run clip-computer
```

Oynada `finder`, `parser` va `recorder` uchun `started` yozuvi chiqadi. Admin paneldagi Holat sahifasida ular va Steam "ishlayapti" bo'lishi kerak. To'xtatish: Ctrl+C. Jurnal: `backend/var/private/logs/clip-computer.log`.

## 3. O'zi yonadigan qilish

```powershell
powershell -ExecutionPolicy Bypass -File scripts\clip-computer-autostart.ps1
```

O'chirish uchun oxiriga `-Remove` qo'shing.

Dasturlar Windows akkauntiga **kirilgandan keyin** yonadi. Tok o'chib yonganda ham o'zi ishlashi uchun:

- BIOS'da "Restore on AC Power Loss" ni yoqing (o'zingizning kompyuteringizda).
- Windows'ga parolsiz avtomatik kirishni yoqing. Parolni o'zingiz kiritasiz, hech kimga bermang.
- Uyqu rejimi va ekran qulfini o'chiring.
- Monitor bo'lmasa, HDMI dummy plug ulang.

## 4. Nima o'zi hal bo'ladi, nima sizdan

| Holat | Nima bo'ladi |
|---|---|
| Dastur to'xtab qoldi | 15 soniyadan keyin o'zi qayta yonadi |
| Steam yopilib qoldi | O'zi ochiladi, klip urinishini yo'qotmay kutadi |
| Steam akkauntdan chiqib ketdi | Klip kutadi, 5 daqiqadan keyin Telegramga xabar keladi. **Qo'lda kirish kerak** |
| CS2 yangilanayapti yoki ochiq turibdi | CS2 ochiq bo'lsa klip kutadi. Yangilanish vaqtida klip xato berishi mumkin |
| Kompyuter o'chib qoldi | 5 daqiqadan keyin Telegramga xabar keladi |

Masofadan boshqarish uchun oddiy "Remote Desktop" (RDP) o'rniga Parsec yoki AnyDesk kabi dastur ishlating: RDP yopilganda Windows ekrani qulflanadi va CS2 yoza olmasligi mumkin.
