# الإدارة الصفية

تطبيق الإدارة الصفية لمعلم اللغة العربية في مدرسة غرس، يعمل على Cloudflare Workers مع قاعدة بيانات D1.

- `app/index.html`: التطبيق نفسه.
- `src/shim.js`: يربط التطبيق بقاعدة بيانات الموقع وتسجيل الدخول.
- `src/worker.js`: الخادم: تسجيل الدخول، حفظ البيانات، النسخ الاحتياطية اليومية.
- `dist/worker.js`: الملف النهائي الذي يُرفع (يُبنى بـ `python3 build.py`).

يتحدّث الموقع تلقائيًا عند كل دفع إلى الفرع main عن طريق Cloudflare Workers Builds.
كلمة السر تُحفظ في Cloudflare كـ Secret باسم PASSWORD، وليست في هذا المستودع.

إعدادات Cloudflare Builds: الفرع main، أمر البناء فارغ، أمر الرفع `npx wrangler deploy`.
