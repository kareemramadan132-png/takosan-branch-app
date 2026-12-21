// Minimal Supabase REST/Auth client (no SDK dependency). Active only when config filled.
window.Cloud={
 get on(){return !!(window.APP_CONFIG.supabaseUrl&&window.APP_CONFIG.supabaseAnonKey)},
 token(){return localStorage.getItem('sb_token')||''},
 headers(extra){return Object.assign({apikey:APP_CONFIG.supabaseAnonKey,
   Authorization:'Bearer '+(this.token()||APP_CONFIG.supabaseAnonKey)},extra||{})},
 deviceInfo(){
   let id=localStorage.getItem('branch_device_id');
   if(!id){id=(crypto.randomUUID?crypto.randomUUID():'dev-'+Date.now()+'-'+Math.random().toString(36).slice(2));
     localStorage.setItem('branch_device_id',id)}
   const ua=navigator.userAgent||'';
   const platform=/Android/i.test(ua)?'Android':/iPhone|iPad/i.test(ua)?'iOS':navigator.platform||'Web';
   return {device_id:id,device_name:platform+' · '+(navigator.language||''),platform,
     user_agent:ua.slice(0,300),app_version:APP_CONFIG.version};
 },
 async login(email,password){email=window.BranchLogic?BranchLogic.normalizeEmail(email):String(email||'').trim().toLowerCase();
   const r=await fetch(APP_CONFIG.supabaseUrl+'/auth/v1/token?grant_type=password',{method:'POST',
     headers:{apikey:APP_CONFIG.supabaseAnonKey,'Content-Type':'application/json'},
     body:JSON.stringify({email,password})});
   if(!r.ok)throw new Error('بيانات الدخول غلط، أو الحساب لسه محتاج تأكيد الإيميل');
   const d=await r.json();localStorage.setItem('sb_token',d.access_token);
   if(d.refresh_token)localStorage.setItem('sb_refresh',d.refresh_token);
   return d.user;
 },
 // إنشاء حساب جديد: بيبدأ pending لحد موافقة المدير.
 // لو تأكيد الإيميل مفعّل في Supabase، مفيش session لحد ما يؤكد من إيميله.
 async signup(name,email,password){email=window.BranchLogic?BranchLogic.normalizeEmail(email):String(email||'').trim().toLowerCase();
   const r=await fetch(APP_CONFIG.supabaseUrl+'/auth/v1/signup',{method:'POST',
     headers:{apikey:APP_CONFIG.supabaseAnonKey,'Content-Type':'application/json'},
     body:JSON.stringify({email,password,data:{full_name:name}})});
   const d=await r.json().catch(()=>({}));
   if(!r.ok){
     const m=(d.msg||d.message||d.error_description||'').toLowerCase();
     if(m.includes('already')||m.includes('registered'))throw new Error('الإيميل ده مسجل قبل كده، سجل دخول بيه');
     if(m.includes('password'))throw new Error('كلمة السر ضعيفة، خليها 6 حروف أو أرقام على الأقل');
     if(m.includes('email'))throw new Error('اكتب إيميل صحيح');
     throw new Error(d.msg||d.message||'مش قادر أنشئ الحساب دلوقتي، جرب تاني');
   }
   // إيميل مسجل قبل كده: Supabase بيرجع user من غير identities (حماية من كشف الحسابات)
   const user=d.user||d;
   if(user&&Array.isArray(user.identities)&&user.identities.length===0)
     throw new Error('الإيميل ده مسجل قبل كده، سجل دخول بيه');
   if(d.access_token){localStorage.setItem('sb_token',d.access_token);
     if(d.refresh_token)localStorage.setItem('sb_refresh',d.refresh_token);
     return {user,session:true};}
   return {user,session:false}; // محتاج تأكيد إيميل الأول
 },
 async rpc(fn,args){
   const r=await fetch(APP_CONFIG.supabaseUrl+'/rest/v1/rpc/'+fn,{method:'POST',
     headers:this.headers({'Content-Type':'application/json'}),body:JSON.stringify(args||{})});
   if(!r.ok)throw new Error(await r.text());
   const t=await r.text();return t?JSON.parse(t):null;
 },
 // ينشئ/يحدّث بروفايل المستخدم الحالي (pending افتراضيًا) ويسجل آخر فتح + الجهاز.
 // بيرجع البروفايل بحالته: pending/approved/blocked. الحظر/الموافقة من المدير بس (RLS).
 async profile(){
   const rows=await this.rpc('record_app_open',{p_device:this.deviceInfo()});
   const p=Array.isArray(rows)?rows[0]:rows;
   return p||{role:'team',status:'pending'};
 },
 async role(){return this.profile()},
 async listProfiles(){
   return this.get('profiles?select=id,full_name,email,role,status,last_seen_at,first_seen_at,'+
     'device_name,platform,app_version,approved_at,blocked_at&order=last_seen_at.desc.nullslast');
 },
 async setAccess(id,status){ // مدير بس — RLS يرفض غير المدير
   const r=await fetch(APP_CONFIG.supabaseUrl+'/rest/v1/profiles?id=eq.'+encodeURIComponent(id),
     {method:'PATCH',headers:this.headers({'Content-Type':'application/json',Prefer:'return=representation'}),
      body:JSON.stringify({status})});
   if(!r.ok)throw new Error(await r.text());return r.json();
 },
 async get(path){
   const r=await fetch(APP_CONFIG.supabaseUrl+'/rest/v1/'+path,{headers:this.headers()});
   if(!r.ok)throw new Error(await r.text());return r.json();
 },
 async upsert(table,rows,onConflict){
   const r=await fetch(APP_CONFIG.supabaseUrl+'/rest/v1/'+table+'?on_conflict='+onConflict,{method:'POST',
     headers:this.headers({'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'}),
     body:JSON.stringify(rows)});
   if(!r.ok)throw new Error(await r.text());return true;
 }
};
