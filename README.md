# Room Translator

لوحة تحكم عربية لبوت Discord يتيح لك اختيار الرومات التي تريد تعريبها، مراجعة الأسماء المقترحة وتعديلها قبل الحفظ. لا يستخدم خدمة ترجمة مدفوعة أو API خارجي للترجمة؛ الاقتراحات مبنية على قاموس داخلي، والكلمات غير المعروفة تُترك كما هي لتعديلها يدوياً.

## المتطلبات
- Node.js 20 أو أحدث
- تطبيق Bot من Discord Developer Portal

## الإعداد
1. أنشئ تطبيقاً من https://discord.com/developers/applications ثم أضف Bot.
2. انسخ Bot Token و Client ID و Client Secret.
3. فعّل صلاحية **Manage Channels** للبوت عند دعوته إلى السيرفر. لا يحتاج البوت إلى Administrator.
4. من OAuth2 أضف Redirect URL مطابقاً تماماً لقيمة `DISCORD_REDIRECT_URI`، مثلاً `http://localhost:3000/auth/discord/callback`.
5. انسخ `.env.example` إلى ملف باسم `.env` واملأ القيم:
   - `DISCORD_CLIENT_ID`
   - `DISCORD_CLIENT_SECRET`
   - `DISCORD_BOT_TOKEN`
   - `DISCORD_REDIRECT_URI`
   - `SESSION_SECRET` (اكتب قيمة عشوائية طويلة)
6. ثبّت وشغّل:

```bash
npm install
npm start
```

ثم افتح `http://localhost:3000`.

## النشر
على الاستضافة، عيّن متغيرات البيئة نفسها، واضبط `DISCORD_REDIRECT_URI` على رابط HTTPS الفعلي لمسار `/auth/discord/callback`، وأضف الرابط نفسه في Discord Developer Portal. استخدم تخزين جلسات دائم/مناسب للإنتاج بدلاً من ذاكرة جلسات Express الافتراضية عند النشر متعدد النسخ أو إعادة التشغيل.

## ملاحظات
- يلزم أن يكون المستخدم مسجلاً عبر Discord ويملك Manage Channels في السيرفر.
- يلزم أن يملك البوت Manage Channels.
- لا يتم إرسال تغييرات إلى Discord إلا بعد الضغط على «تعريب وحفظ» وتأكيد نافذة التأكيد.
- الأسماء المقترحة من قاموس مبدئي وليست ترجمة آلية شاملة. يمكن تعديل كل اقتراح يدوياً قبل الحفظ.
- البوت يغيّر أسماء القنوات فقط؛ لا يغيّر الرتب أو الصلاحيات ولا يحذف القنوات.
