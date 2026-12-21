// Minimal Supabase REST/Auth client (no SDK dependency). Active only when config filled.
window.Cloud={
 get on(){return !!(window.APP_CONFIG.supabaseUrl&&window.APP_CONFIG.supabaseAnonKey)},
 token(){return localStorage.getItem('sb_token')||''},
 headers(extra){return Object.assign({apikey:APP_CONFIG.supabaseAnonKey,
   Authorization:'Bearer '+(this.token()||APP_CONFIG.supabaseAnonKey)},extra||{})},
 // التطبيق بيظبطها: بتتنادى لما الجلسة تنتهي فعلًا والتجديد يفشل،
 // عشان يمسح الحالة ويرجع لشاشة الدخول برسالة عربية بدل الفشل الصامت.
 onSessionExpired:null,
 _refreshing:null,
 sessionExpiredError(){const e=new Error('انتهت الجلسة، سجل دخول تاني عشان تكمل');
   e.code='session_expired';e.status=401;return e},
 clearSession(){localStorage.removeItem('sb_token');localStorage.removeItem('sb_refresh')},
 expireSession(){this.clearSession();
   if(this.onSessionExpired)try{this.onSessionExpired()}catch(e){}
   throw this.sessionExpiredError()},
 // تجديد التوكن بـ sb_refresh. single-flight: نداءات متوازية بتشارك تجديد واحد.
 // رفض صريح من خادم الدخول (400/401) = الجلسة انتهت. فشل شبكة/5xx = مش انتهاء:
 // منمسحش الجلسة ونسيب الخطأ يطلع عشان طابور الحفظ يعيد المحاولة.
 refreshSession(){
   if(this._refreshing)return this._refreshing;
   const rt=localStorage.getItem('sb_refresh');
   if(!rt)return Promise.reject(this.sessionExpiredError());
   this._refreshing=(async()=>{
     let r;
     try{r=await fetch(APP_CONFIG.supabaseUrl+'/auth/v1/token?grant_type=refresh_token',
       {method:'POST',headers:{apikey:APP_CONFIG.supabaseAnonKey,'Content-Type':'application/json'},
        body:JSON.stringify({refresh_token:rt})});}
     catch(e){throw e} // أوفلاين: الجلسة لسه موجودة محليًا
     if(!r.ok){
       if(r.status===400||r.status===401)this.expireSession();
       const e=new Error('مش قادر أجدد الجلسة دلوقتي');e.status=r.status;throw e;}
     const d=await r.json();
     if(!d.access_token)this.expireSession();
     localStorage.setItem('sb_token',d.access_token);
     if(d.refresh_token)localStorage.setItem('sb_refresh',d.refresh_token);
     return d.access_token;
   })().finally(()=>{this._refreshing=null});
   return this._refreshing;
 },
 // كل نداءات البيانات (قراءة/كتابة/فحص حالة) بتعدي هنا: عند 401 نجدد
 // الجلسة ونعيد المحاولة مرة واحدة بالتوكن الجديد. الدخول/التسجيل بره ده.
 async request(path,options){
   options=options||{};
   const usedToken=this.token();
   const send=()=>fetch(APP_CONFIG.supabaseUrl+path,Object.assign({},options,
     {headers:this.headers(options.headers)}));
   let r=await send();
   if(r.status!==401||!usedToken)return r;
   // توكن اتجدد أصلًا من نداء متوازي؟ جرب بيه على طول من غير تجديد تاني.
   if(this.token()&&this.token()!==usedToken)r=await send();
   else{
     if(!localStorage.getItem('sb_refresh'))this.expireSession();
     await this.refreshSession(); // بيرمي session_expired لو التجديد اترفض
     r=await send();
   }
   if(r.status===401)this.expireSession();
   return r;
 },
 async checked(r){if(!r.ok){const e=new Error(await r.text());e.status=r.status;throw e}return r},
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
     if(m.includes('rate')||r.status===429)throw new Error('محاولات كتير في وقت قصير، استنى شوية وجرب تاني');
     if(m.includes('email'))throw new Error('اكتب إيميل صحيح: '+email);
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
   const r=await this.checked(await this.request('/rest/v1/rpc/'+fn,{method:'POST',
     headers:{'Content-Type':'application/json'},body:JSON.stringify(args||{})}));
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
   const r=await this.checked(await this.request('/rest/v1/profiles?id=eq.'+encodeURIComponent(id),
     {method:'PATCH',headers:{'Content-Type':'application/json',Prefer:'return=representation'},
      body:JSON.stringify({status})}));
   return r.json();
 },
 async setRole(id,role){ // مدير بس — RLS + trigger يرفضوا غير المدير
   const r=await this.checked(await this.request('/rest/v1/profiles?id=eq.'+encodeURIComponent(id),
     {method:'PATCH',headers:{'Content-Type':'application/json',Prefer:'return=representation'},
      body:JSON.stringify({role})}));
   return r.json();
 },
 // إزالة شخص: حظر الأول (يقف دخوله فورًا) وبعدين حذف البروفايل.
 // لو فتح تاني هيظهر طلب جديد pending من غير أي بيانات لحد ما المدير يوافق.
 async removeUser(id){
   await this.setAccess(id,'blocked');
   await this.checked(await this.request('/rest/v1/profiles?id=eq.'+encodeURIComponent(id),{method:'DELETE'}));
   return true;
 },
 // سجل مين فتح التطبيق وإمتى ومن أي جهاز (مدير بس — RLS)
 async listAccessEvents(limit){
   return this.get('access_events?select=email,status_at_open,device_name,platform,app_version,opened_at'+
     '&order=opened_at.desc&limit='+(limit||50));
 },
 async get(path){
   const r=await this.checked(await this.request('/rest/v1/'+path,{}));
   return r.json();
 },
 async upsert(table,rows,onConflict){
   await this.checked(await this.request('/rest/v1/'+table+'?on_conflict='+onConflict,{method:'POST',
     headers:{'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},
     body:JSON.stringify(rows)}));
   return true;
 }

 ,async loadProducts(){return this.get('products?select=id,name,category,unit,par_level,active&order=id')},
 async loadStock(date){return this.get('stock_entries?select=*&business_date=eq.'+date)},
 async loadSales(date){const r=await this.get('sales_days?select=*&business_date=eq.'+date);return r[0]||null},
 async saveStock(date,productId,row,uid){const base={business_date:date,product_id:productId,
   opening:+row.opening||0,incoming:+row.incoming||0,waste:+row.waste||0,consumed:+row.consumed||0,
   counted:(row.counted===''||row.counted==null)?null:+row.counted,entered_by:uid||null,updated_at:new Date().toISOString()};
   try{return await this.upsert('stock_entries',[{...base,order_shortage:Math.max(0,+row.orderShortage||0)}],'business_date,product_id')}
   catch(e){ // قبل تشغيل migration_order_shortage.sql: احفظ باقي الجرد بدل ما الحفظ كله يقع
     if(!/order_shortage|PGRST204/i.test(e.message||''))throw e;
     return this.upsert('stock_entries',[base],'business_date,product_id')}},
 async saveSales(date,sales,uid){const n=v=>(v===''||v==null)?null:+v;
   return this.upsert('sales_days',[{business_date:date,net:n(sales.net),takeaway:n(sales.takeaway),dine_in:n(sales.dinein),
   delivery:n(sales.delivery),transactions:n(sales.transactions),sushi_pop:n(sales.sushiPop),sushi_burger:n(sales.sushiBurger),
   app_orders:n(sales.appOrders),entered_by:uid||null,updated_at:new Date().toISOString()}],'business_date')},
 async loadEmployees(){return this.get('employees?select=id,name,role,shift,active&order=id')},
 async addEmployee(name){const r=await this.checked(await this.request('/rest/v1/employees',{method:'POST',
   headers:{'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({name})}));
   return (await r.json())[0]},
 async deleteEmployee(id){await this.checked(await this.request('/rest/v1/employees?id=eq.'+id,{method:'DELETE'}));
   return true},
 async loadAttendance(date){return this.get('attendance?select=employee_id,status,check_in,check_out&business_date=eq.'+date)},
 async saveAttendance(date,employeeId,a){return this.upsert('attendance',[{business_date:date,employee_id:employeeId,
   status:a.status||null,check_in:a.in||null,check_out:a.out||null}],'business_date,employee_id')},
 async addProduct(prod){const r=await this.checked(await this.request('/rest/v1/products',{method:'POST',
   headers:{'Content-Type':'application/json',Prefer:'return=representation'},
   body:JSON.stringify({name:prod.name,category:prod.category,unit:prod.unit})}));
   return (await r.json())[0]},
 async setProductActive(id,active){await this.checked(await this.request('/rest/v1/products?id=eq.'+id,
   {method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({active})}));
   return true}
};
