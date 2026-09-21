# پورتفولیوی هومن مدق — Hooman Modeq Portfolio

A Persian (RTL) portfolio inspired by the structure and chrome of **danielkiss.hu**,
re-built from scratch for a video editor / motion designer / vibe coder.
No dependencies — plain HTML + CSS + vanilla JS, fully offline-capable.

## اجرا / Run

هیچ build ای نمی‌خواهد؛ کافی است فولدر رو سرو کنی:

```bash
cd portfolio
python3 -m http.server 8070
# → http://localhost:8070
```

برای میزبانی رایگان: کل فولدر را روی **GitHub Pages**، **Netlify** یا **Vercel** درگ کن.
(به خاطر لینک‌ها و فونت‌های محلی، همه‌چیز جفت‌وجور به‌صورت استاتیک کار می‌کند.)

## ساختار / Structure

```
index.html          — همه‌ی بخش‌ها (پرلودر، سایدبار، هیرو، مهارت‌ها، دیوار کارها،
                      نوار نمونه‌کارها، مسیر/گواهی‌ها، تماس)
styles.css          — کل سیستم طراحی (تم تیره + کرم + قرمز #ff321d)
app.js              — پرلودر، خط‌کش‌ها، پارالاکس، نوار افقی کارها،
                      مدار گواهی‌ها، فیلد درگ تماس، کپی ایمیل
assets/
  work/show|wall|grid — عکس‌های کاور کارها (گرفته‌شده از اینستاگرام @bumimreal)
  work/meta.json     — کپشن/لینک کامل ریل‌ها (برای نسخه‌ی پشتیبان اطلاعات)
  wall-sprite.jpg    — پس‌زمینه‌ی شناور هیرو
  profile.jpg        — لوگوی بومیم (در سایدبار؛ عوضش کناگه عکس خودت رو خواستی)
  arrow.png          — فلاش دست‌کش برای مارک‌ها؛  favicon.png, fonts/
```

## ویرایش متن‌ها

- نام، تیترها و کپشن‌ها همه داخل `index.html` هستن.
- لیست نمونه‌کارها (عنوان، کلاینت، ویو، لینک ریل) داخل `app.js` در `WORKS`.
- برای تعویض عکس «سایدبار» فقط `assets/profile.jpg` رو با عکس خودت (مربعی) جایگزین کن؛
  گلیچ و افکت‌ها خودش اعمال میشه.
- ایمیل دو جا تعریفه: اتریبیوت `data-email` در `index.html` و لینک‌های mailto.

## تطبیق با مرجع (danielkiss.hu)

| مرجع | این نسخه |
|---|---|
| Make It Work, Then Make It Weird | اول کارش کن، بعد جادوش کن… |
| Creative & Motion / WordPress / Web Dev / Design | تدوین و روایت / رنگ و نور / موشن گرافیک / وایب‌کدینگ |
| WPKoi showcase (strip of 5 media) | نوار افقی ۱۱ کار واقعی + کانتر + لینک ریل |
| Awards orbit cards | سه گواهی‌ی رسمی Blackmagic Design در مدار چرخان |
| Made Some. Broke Some… / WPKoi wall | کات که زد، رندر که گرفت… / دیوار فریم‌ها + گرافیتی «بومیم» |
| Draggable contact field + copy email | درگ‌فیلد کاشی‌های کار + کپی‌شدن hnmodeq@gmail.com |
| Rulers / x-y-p-s readouts / corner marks / grain / tagline swap | همان‌ها، راست‌چین و فارسی (۴۴۶ → اعداد فارسی) |

## یادداشت‌ها

- سایت تک‌زبانه فارسی + RTL است؛ ریشه‌اش `dir="rtl"` در `html`.
- افکت‌ها به `prefers-reduced-motion` احترام می‌گذارن.
- لینک رزومه: https://jobvision.ir/cv/47050951-140900
- اینستاگرام نمونه‌کارها: https://www.instagram.com/bumimreal
