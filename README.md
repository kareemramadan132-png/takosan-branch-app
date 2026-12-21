# سيستم إدارة الفرع — تطبيق أندرويد + ويب

تطبيق واحد بمستويين صلاحيات حسب تسجيل الدخول:
- **الفريق:** يدخل الأرقام بس (جرد: أول اليوم/طلبية/ويست/مستهلك/جرد فعلي + مبيعات). ميقدرش يعدل منتجات ولا معادلات ولا يشوف الحضور.
- **المدير:** كل الصلاحيات + داشبورد متابعة الفرع (مبيعات، عجز/زيادة بالعدد حسب الصنف، حضور، أيام ناقصة، تنبيهات، آخر 7 أيام) + حضور وانصراف (مدير بس) + إدارة منتجات وموظفين + **إدارة الدخول**.

الأصناف: خضار، بروتين، صوصات، دراي، باكينج، بار — 148 منتج جاهز (منها أصناف ورقة طلبية Lake House ببورشناتها).
العجز والزيادة **بالعدد والكمية بس، من غير فلوس**.

## إدارة الدخول (مين فتح التطبيق)
- كل حساب جديد بيبدأ **pending (بانتظار موافقة المدير)**: التطبيق بيوريه شاشة انتظار، وRLS في Supabase بيمنعه من أي بيانات تشغيلية.
- المدير من تبويب **إدارة الدخول** في الداشبورد يشوف كل اللي فتحوا التطبيق: الاسم/الإيميل، آخر فتح، الجهاز والمنصة وإصدار التطبيق، والحالة — ويقدر **يوافق** أو **يحظر** أو **يفك الحظر** بزرار.
- **blocked (محظور):** التطبيق مش هيشتغل عنده (شاشة حظر) وRLS بيمنع بياناته، حتى لو كان مسجل دخول قبل كده — الحالة بتتفحص مع كل فتح.
- كل فتح بيتسجل في `access_events` وآخر ظهور/جهاز على `profiles` (`last_seen_at`, `device_name`, `platform`, `app_version`) عن طريق دالة `record_app_open`؛ المستخدم ميقدرش يغيّر دوره أو حالته بنفسه.
- أول مدير بس يتعيّن يدويًا مرة واحدة بعد ما ينشئ حسابه من التطبيق (`kareemramadan132@gmail.com`): SQL Editor أو Table Editor ← profiles حط `role='manager'` و`status='approved'` (انظر «ربط Supabase» تحت).
- الوضع التجريبي المحلي فيه محاكاة: دخول بانتظار الموافقة/محظور، وتبويب إدارة الدخول عند المدير يوافق/يحظر مستخدمين تجريبيين.

## التنبيهات
- مركز تنبيهات جوه التطبيق + تذكيرات محلية يومية (Capacitor Local Notifications):
  فريق 12:00 طلبية و22:00 إدخال أرقام؛ مدير 09:00 أيام ناقصة و22:30 مراجعة.
- تنبيه لو اليوم متسجلش (جرد/مبيعات للكل، حضور للمدير بس) + تنبيه عجز للمدير.
- Push اختياري: Supabase Edge Function + FCM (انظر supabase/notifications.sql)، الأسرار في Supabase بس.

## التشغيل محليًا (وضع تجريبي من غير سحابة)
```bash
npm test && npm run build
npx serve dist   # أو افتح www/index.html
```

## ربط Supabase (السحابة)
1. المشروع جاهز: `https://vgwbynqttikfkoomvwot.supabase.co` (Project URL + publishable key محطوطين في `www/config.js` و`.env.example`).
2. SQL Editor: شغّل `supabase/schema.sql` ثم `supabase/migration_access_control.sql` ثم `supabase/seed.sql` ثم `supabase/notifications.sql` (فيه View `stock_analysis` اللي دالة التنبيهات محتاجاها). لو المشروع شغال أصلًا و`stock_analysis` مش موجودة، شغّل `supabase/migration_stock_analysis.sql` لوحده مرة واحدة وبعدين اختبر `select public.generate_daily_alerts(current_date);`.
3. إنشاء الحسابات من التطبيق نفسه: كل واحد يدوس **إنشاء حساب جديد** (الاسم + الإيميل + كلمة السر) وبيبدأ pending. لو تأكيد الإيميل مفعّل في Supabase Auth، لازم يؤكد إيميله الأول وبعدين يسجل دخول.
4. **أول مدير (bootstrap، مرة واحدة):** كريم ينشئ حسابه من التطبيق بإيميله `kareemramadan132@gmail.com`، وبعدين في Supabase SQL Editor يشغّل:
   ```sql
   update public.profiles set role='manager', status='approved'
   where email='kareemramadan132@gmail.com';
   ```
   (أو من Table Editor ← profiles يعدّل نفس الصف). بعدها كريم يدوس «فحص الحالة تاني» في التطبيق فيدخل كمدير، ويوافق على الفريق من تبويب إدارة الدخول.
5. Project URL والـ publishable key محطوطين خلاص في `www/config.js` (آمن مع RLS؛ متستخدمش service_role في التطبيق).

## GitHub + بناء APK يتثبت على الأندرويد
1. الـ repo: https://github.com/kareemramadan132-png/takosan-branch-app — ارفع المشروع عليه (`git push -u origin main` بعد تسجيل دخول GitHub).
2. Actions → Android APK/AAB → Run workflow: هيطلع APK في Artifacts، ابعت لينكه لأي حد يثبته.
3. إصدار جديد: اعمل tag زي `v1.1.0` وادفعه: هيتنشر GitHub Release فيه APK.
4. تحديث من جوه التطبيق: حط في `www/config.js` قيمة updateUrl =
   `https://raw.githubusercontent.com/kareemramadan132-png/takosan-branch-app/main/www/version.json` (محطوط خلاص في `www/config.js`، و`apkUrl` في `www/version.json` بيشاور على أحدث Release).
   وحدّث version و apkUrl في `www/version.json` مع كل إصدار؛ التطبيق هينبه المستخدم وينزل الجديد.
5. نسخة الويب/PWA بتتنشر تلقائيًا على GitHub Pages من workflow web.yml.

## توقيع الإصدار الرسمي (AAB لمتجر Play)
محتاج keystore خاص بيك يتحط في GitHub Secrets:
ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD.
الـ debug APK بيشتغل للتثبيت المباشر من غير توقيع رسمي.

## اللي محتاج حساباتك
- تسجيل دخول GitHub على الجهاز اللي هيرفع (`gh auth login`) عشان الـ push والـ Releases.
- تشغيل ملفات SQL في Supabase، وإنشاء حساب كريم من التطبيق وتعيينه أول مدير (bootstrap).
- keystore التوقيع لو عايز Play Store.
