# 📲 WhatsApp Server (Baileys)

سيرفر Node.js لإرسال رسائل واتساب حقيقية عبر مكتبة Baileys (مفتوحة المصدر).

## 🚀 النشر على Railway (مجاني)

### الخطوة 1: حساب Railway
1. روح [railway.app](https://railway.app)
2. سجّل بـ GitHub
3. اضغط **New Project** → **Deploy from GitHub repo**

### الخطوة 2: رفع الكود
ارفع محتويات هذا المجلد إلى GitHub repo خاص بك، ثم اربطه مع Railway.

### الخطوة 3: متغيرات البيئة
في Railway Dashboard، روح **Variables** وأضف:

```
PORT=3001
WEBHOOK_URL=
API_KEY=<نص-عشوائي-قوي>
LOG_LEVEL=info
```

### الخطوة 4: انتظر النشر
Railway يبني الصورة من Dockerfile تلقائياً. بعد 2-3 دقائق، يعطيك URL مثل:
`https://your-app.up.railway.app`

### الخطوة 5: مسح QR
1. افتح: `https://your-app.up.railway.app/qr` في المتصفح
2. ستظهر صورة QR
3. من واتساب المخصص ← **الأجهزة المرتبطة** ← **ربط جهاز**
4. امسح الـ QR
5. ✅ متصل!

## 🛠️ تشغيل محلي (للاختبار)

```bash
# تثبيت
npm install

# تشغيل
npm start

# أو مع hot-reload
npm run dev
```

السيرفر يفتح على `http://localhost:3001`.

## 📡 API Endpoints

### GET /
فحص حالة السيرفر
```json
{"service": "Restaurant WhatsApp Server", "status": "connected"}
```

### GET /status
حالة الاتصال المفصلة
```json
{
  "connected": true,
  "status": "connected",
  "hasQR": false,
  "error": null
}
```

### GET /qr
الحصول على QR Code (Base64)
```json
{"qr": "data:image/png;base64,..."}
```

### POST /send
إرسال رسالة نصية
```json
{
  "to": "966501234567",
  "body": "مرحباً من النظام 🍽️"
}
```

### POST /send (مع صورة)
```json
{
  "to": "966501234567",
  "body": "إثبات إنجاز المهمة",
  "mediaBase64": "data:image/jpeg;base64,...",
  "mediaType": "image/jpeg"
}
```

### POST /logout
تسجيل خروج

### POST /restart
إعادة تشغيل الاتصال

## 🔒 الأمان

- استخدم `API_KEY` في متغيرات البيئة
- في الواجهة، أضف المفتاح في `Config` أو HTTP Headers
- Railway يدعم HTTPS تلقائياً

## ⚠️ ملاحظات مهمة

1. **استخدم رقم مخصص** للمطعم، مش رقمك الشخصي
2. **فعّل 2FA** على واتساب قبل البدء
3. **لا ترسل رسائل كثيرة دفعة واحدة** - Meta قد تحظر
4. **Volume** للـ `auth_info` ضروري عشان ما تضطر تمسح QR كل مرة

## 🐛 حل المشاكل

### QR لا يظهر
- تأكد من PORT صحيح
- امسح مجلد `auth_info` وأعد التشغيل

### "Connection closed" متكرر
- Meta حظرت الرقم مؤقتاً
- استخدم رقم جديد
- قلل عدد الرسائل

### الصور لا تُحفظ
- راجع WEBHOOK_URL
- تأكد من الـ firewall على السيرفر المستقبل

## 💡 بدائل

| الحل | التكلفة | الموثوقية |
|------|---------|-----------|
| Baileys (هذا) | مجاني | ⚠️ متوسطة |
| WhatsApp Business API | مدفوع | ✅ عالية |
| Twilio | مدفوع | ✅ عالية |
| MessageBird | مدفوع | ✅ عالية |

ابدأ بـ Baileys، وانتقل لـ API رسمي عندما يكبر مطعمك.
