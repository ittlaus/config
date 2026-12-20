# اسکنر کلودفلر و VPN Xray v2.3.0 (`com.fazel.rezazadeh`)

پروژه اندروید شامل رابط فعلی اسکنر و VPN، خلاصه نتایج، Kotlin و WebView بومی با شناسه بسته `com.fazel.rezazadeh`، آماده انتشار در **مایکت (APK)** و **گوگل پلی (AAB)**.

## امضای نسخه انتشار (Release Keystore) در GitHub Secrets

برای دریافت فایل‌های امضاشده رسمی (لازم برای آپلود در مایکت و گوگل پلی)، در تنظیمات مخزن GitHub بخش **Secrets → Actions** این ۴ متغیر را تعریف کنید:
- `KEYSTORE_BASE64`: محتوای base64 فایل `.jks` شما
- `KEYSTORE_PASSWORD`: رمز keystore
- `KEY_ALIAS`: نام alias کلید
- `KEY_PASSWORD`: رمز کلید

پس از اجرای Actions، در بخش **Releases → `v2.3.0`** این خروجی‌ها تولید می‌شوند:
- `app-release.apk`: نسخه ریلیز امضاشده برای **نصب مستقیم روی گوشی** و آپلود در **مایکت** (اگر قبلاً `app-debug.apk` نصب داشتید، ابتدا آن را حذف کنید).
- `app-release.aab`: آپلود در **Google Play Console**
- `app-debug.apk`: فقط نسخه تست پشتیبان

