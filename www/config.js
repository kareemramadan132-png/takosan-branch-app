// إعدادات عامة للتطبيق. مفيش أسرار هنا: Supabase publishable key آمن مع RLS،
// ومتستخدمش service_role في التطبيق أبدًا.
window.APP_CONFIG={
  version:'1.0.15',
  supabaseUrl:'https://vgwbynqttikfkoomvwot.supabase.co',
  supabaseAnonKey:'sb_publishable_jcXGbiQTHCPKC9OY3yX74w_RQgjLwGq', // publishable (public) key
  // فحص التحديث من جوه التطبيق: version.json على فرع main،
  // وapkUrl اللي جواه بيشاور على أحدث GitHub Release.
  updateUrl:'https://raw.githubusercontent.com/kareemramadan132-png/takosan-branch-app/main/www/version.json',
  githubRepo:'kareemramadan132-png/takosan-branch-app'
};
