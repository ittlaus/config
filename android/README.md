# اسکنر کلودفلر v2.1.0 (`com.fazel.rezazadeh`)

پروژه کامل اندروید (Kotlin + Coroutines + WebView بومی) با شناسه بسته `com.fazel.rezazadeh`، آماده نصب مستقیم، انتشار در **مایکت (APK)** و **گوگل پلی (AAB)**.

## امضای نسخه انتشار (Release Keystore) در GitHub Secrets

برای دریافت فایل‌های امضاشده رسمی (لازم برای آپلود در مایکت و گوگل پلی)، در تنظیمات مخزن GitHub بخش **Secrets → Actions** این ۴ متغیر را تعریف کنید:
- `KEYSTORE_BASE64`: محتوای base64 فایل `.jks` شما
- `KEYSTORE_PASSWORD`: رمز keystore
- `KEY_ALIAS`: نام alias کلید
- `KEY_PASSWORD`: رمز کلید

پس از اجرای Actions، در بخش **Releases** این خروجی‌ها تولید می‌شوند:
- `app-debug.apk`: نصب مستقیم روی گوشی
- `app-release.apk`: آپلود در پنل توسعه‌دهندگان **مایکت**
- `app-release.aab`: آپلود در **Google Play Console**
