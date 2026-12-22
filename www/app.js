const L=window.BranchLogic,$=s=>document.querySelector(s);
// وضع فاتح/غامق محفوظ على الجهاز
function applyTheme(t){document.documentElement.dataset.theme=t==='light'?'light':'dark';
 localStorage.setItem('branchTheme',document.documentElement.dataset.theme)}
applyTheme(localStorage.getItem('branchTheme')||'dark');
window.toggleTheme=()=>{applyTheme(document.documentElement.dataset.theme==='light'?'dark':'light');render()};
function themeButtonHtml(){const light=document.documentElement.dataset.theme==='light';
 return `<button class="ghost" onclick="toggleTheme()" aria-label="تبديل الوضع الفاتح والغامق">${light?'🌙 غامق':'☀️ فاتح'}</button>`}
let state=JSON.parse(localStorage.getItem('branchApp')||'null')||{
 role:null,name:'',email:'',accessStatus:null,profileId:null,accessUsers:null,
 products:window.SEED_PRODUCTS,employees:[],days:{},alerts:[],date:L.cairoToday(),cat:'الكل',tab:'dash'};
// محاكاة محلية لإدارة الدخول (وضع تجريبي من غير سحابة)
function demoUsers(){if(!state.accessUsers)state.accessUsers=[
 {id:'demo-manager',full_name:'المدير',email:'kareemramadan132@gmail.com',role:'manager',status:'approved',last_seen_at:new Date().toISOString(),device_name:'Android · تجريبي',platform:'Android'},
 {id:'demo-supervisor',full_name:'مشرف فريق',email:'supervisor@demo',role:'supervisor',status:'approved',last_seen_at:new Date().toISOString(),device_name:'Android · تجريبي',platform:'Android'},
 {id:'demo-team',full_name:'عضو فريق',email:'team@demo',role:'team',status:'approved',last_seen_at:new Date().toISOString(),device_name:'Android · تجريبي',platform:'Android'},
 {id:'demo-new',full_name:'مستخدم جديد',email:'new@demo',role:'team',status:'pending',last_seen_at:new Date().toISOString(),device_name:'Android · تجريبي',platform:'Android'}];
 return state.accessUsers}
function save(){localStorage.setItem('branchApp',JSON.stringify(state))}
function dayFor(date){if(!state.days[date])state.days[date]={stock:{},sales:{},attendance:{}};
 // الجرد اليومي مقفول وبيترحل من الجرد الفعلي لليوم اللي قبله على طول.
 const prev=state.days[L.addDaysKey(date,-1)];
 if(prev)L.carryOpening(state.days[date].stock,prev.stock);
 return state.days[date]}
function day(){return dayFor(state.date)}
// عند إعادة فتح التطبيق نرجع لليوم الحالي (القاهرة) دايمًا؛ اختيار تاريخ قديم
// يدويًا للمراجعة بيشتغل جوه نفس الجلسة بس ومبيتلزقش لتاني يوم.
let manualDate=false;
state.date=L.cairoToday();save();
const mgr=()=>state.role==='manager';
const sup=()=>state.role==='supervisor';
const ops=()=>mgr()||sup(); // مشرف: داشبورد/جرد/مبيعات/تنبيهات، من غير حضور/إدارة دخول/إعدادات
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

function refreshAlerts(){
 const d=day();let a=[...L.missingChecks(d,state.role)];
 if(ops())a=a.concat(L.shortageAlerts(state.products,d.stock));
 // أيام ناقصة سابقة (مدير/مشرف)
 if(ops()){const today=L.cairoToday();
   for(let i=1;i<=7;i++){const k=L.addDaysKey(today,-i);
     const dd=state.days[k];if(!dd||!Object.values(dd.stock||{}).some(r=>r.counted!==''&&r.counted!=null)||!dd.sales?.net)
       a.push({type:'missing_day',audience:'manager',title:'يوم ناقص تسجيل: '+k,body:'الجرد أو المبيعات مش مكتملين لليوم ده'});}}
 state.alerts=a;return a;
}
let updateInfo=null,updateChecking=false,updatePromptedVersion='';
function updateButtonHtml(){
 const has=updateInfo&&L.compareVersion(APP_CONFIG.version,updateInfo.version)<0;
 return `<button class="update-btn${has?' has-update':''}" onclick="checkUpdate(true)" aria-label="فحص التحديثات" title="فحص التحديثات">
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>
  <span>${updateChecking?'بيفحص…':has?'تحديث جديد':'التحديثات'}</span>${has?`<span class="badge">${esc(updateInfo.version)}</span>`:''}</button>`;
}
function updateBannerHtml(){
 const has=updateInfo&&L.compareVersion(APP_CONFIG.version,updateInfo.version)<0;
 if(!has)return '';
 return `<div class="card update-banner"><b>فيه تحديث جديد ${esc(updateInfo.version)}</b>
  <p>${esc(updateInfo.notes||'')}</p><button onclick="downloadUpdate()">تنزيل وتثبيت التحديث</button></div>`;
}
window.downloadUpdate=()=>{if(updateInfo&&updateInfo.apkUrl)location.href=updateInfo.apkUrl;else checkUpdate(true)};
async function checkUpdate(manual){
 const url=APP_CONFIG.updateUrl;if(!url){if(manual)alert('لينك التحديث لسه متظبطش (GitHub)');return}
 if(updateChecking)return;updateChecking=true;if(state.role)render();
 try{const bust=Date.now()+'-'+Math.random().toString(36).slice(2);
  // No custom headers: they trigger a CORS preflight that raw.githubusercontent rejects (403).
  const r=await fetch(url+'?t='+bust,{cache:'no-store'});if(!r.ok)throw 0;const v=await r.json()
  updateInfo=v;
  updateChecking=false;
  if(L.compareVersion(APP_CONFIG.version,v.version)<0){
    // تحديث تلقائي: فحص عند الفتح/الرجوع للتطبيق، وتنزيل بضغطة واحدة.
    // التثبيت الصامت مش متاح على أندرويد من غير Play Store، فالضغطة دي
    // بتنزّل الـAPK وأندرويد بيطلب تأكيد التثبيت مرة واحدة.
    // منكررش التنبيه لنفس الإصدار في نفس الجلسة لو المستخدم أجل.
    if((manual||updatePromptedVersion!==v.version)&&confirm('فيه تحديث جديد '+v.version+'\n'+(v.notes||'')+'\nتنزله وتثبته دلوقتي؟')&&v.apkUrl)location.href=v.apkUrl;
    updatePromptedVersion=v.version;
  }else if(manual)alert('انت على آخر إصدار '+APP_CONFIG.version);
 }catch(e){updateChecking=false;if(manual)alert('مش قادر أوصل لخادم التحديث')}
 if(state.role)render();
}
let authMode='login',authMsg='';
window.setAuthMode=m=>{authMode=m;authMsg='';render()};
function loginView(){
 const signup=authMode==='signup';
 $('#app').innerHTML=`<main><div class="card"><h1>سيستم مظبوط</h1>
 <p>تطبيق واحد، مستويين صلاحيات حسب تسجيل الدخول.</p>
 ${authMsg?`<p class="gold">${esc(authMsg)}</p>`:''}
 ${Cloud.on?`
 <div class="grid"><button class="${signup?'ghost':''}" onclick="setAuthMode('login')">تسجيل الدخول</button>
 <button class="${signup?'':'ghost'}" onclick="setAuthMode('signup')">إنشاء حساب جديد</button></div>
 ${signup?`<label>الاسم</label><input id="nm" autocomplete="name" placeholder="اسمك">`:''}
 <label>الإيميل</label><input id="em" type="email" dir="ltr" style="text-align:left" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" inputmode="email" placeholder="name@email.com">
 <label>كلمة السر</label><input id="pw" type="password" autocomplete="${signup?'new-password':'current-password'}">
 ${signup?`<p><small>الحساب الجديد بيبدأ بانتظار موافقة المدير، ومش هيشوف أي بيانات قبل الموافقة.</small></p>
 <p><button onclick="cloudSignup()">إنشاء حساب جديد</button></p>`
 :`<p><button onclick="cloudLogin()">تسجيل الدخول</button></p>
 <p><small>لسه معندكش حساب؟ دوس «إنشاء حساب جديد» فوق.</small></p>`}
 <hr style="border-color:#3a3120">
 <p class="gold">معاينة تجريبية من غير حساب (بيانات محلية بس):</p>
 <div class="grid"><button class="ghost" onclick="demoLogin('manager')">تجربة المدير</button>
 <button class="ghost" onclick="demoLogin('supervisor')">تجربة المشرف</button>
 <button class="ghost" onclick="demoLogin('team')">تجربة الفريق</button></div>`
 :`<p class="gold">وضع تجريبي محلي (Supabase لسه متصلش). اختر الدخول:</p>
 <div class="grid"><button onclick="demoLogin('manager')">دخول المدير</button>
 <button class="ghost" onclick="demoLogin('supervisor')">دخول المشرف</button>
 <button class="ghost" onclick="demoLogin('team')">دخول الفريق</button>
 <button class="ghost" onclick="demoLogin('pending')">تجربة: بانتظار الموافقة</button>
 <button class="ghost" onclick="demoLogin('blocked')">تجربة: محظور</button></div>`}
 <p>الإصدار ${APP_CONFIG.version} <button class="ghost" onclick="checkUpdate(true)">فحص التحديثات</button> ${themeButtonHtml()}</p></div></main>`;
}
window.demoLogin=async r=>{localStorage.removeItem('sb_token');localStorage.removeItem('sb_refresh');demoUsers();
 if(r==='pending'||r==='blocked'){state.role='team';state.name='مستخدم جديد';state.email='new@demo';
   state.profileId='demo-new';state.accessStatus=r;
   const u=state.accessUsers.find(x=>x.id==='demo-new');u.status=r;u.last_seen_at=new Date().toISOString();}
 else{state.role=r;state.name=L.roleLabel(r);state.email=r==='manager'?L.OWNER_EMAIL:r+'@demo';
   state.profileId='demo-'+r;state.accessStatus='approved';
   const u=state.accessUsers.find(x=>x.id===state.profileId);if(u)u.last_seen_at=new Date().toISOString();}
 save();await Notify.permission();
 if(L.canAccess({status:state.accessStatus}))await Notify.scheduleDaily(state.role);
 render();checkUpdate(false)};
async function applyProfile(p){state.role=p.role||'team';state.name=p.full_name||p.email||'';state.email=p.email||'';
 state.profileId=p.id||null;state.accessStatus=p.status||'pending';save();
 if(L.canAccess(p)){await Notify.permission();await Notify.scheduleDaily(state.role)}}
const isCloudUser=()=>Cloud.on&&!!Cloud.token()&&state.profileId&&!String(state.profileId).startsWith('demo-');
let saveStatus='';
const saveQueue=L.createSaveQueue({delay:400,retryDelays:[1000,3000,8000],
 onStatus:st=>{saveStatus=st;paintSaveStatus()}});
function saveStatusHtml(){
 if(!isCloudUser())return'';
 if(!saveStatus)return'<small id="saveStatus"></small>';
 const t={saving:'بيحفظ على السحابة…',saved:'اتحفظ ✓',
   error:'في مشكلة في الحفظ — دوس لإعادة المحاولة'}[saveStatus]||'';
 const c=saveStatus==='error'?'red':saveStatus==='saved'?'green':'gold';
 return ` <small id="saveStatus" class="${c}" ${saveStatus==='error'?'onclick="saveQueue.retryFailed()" style="cursor:pointer"':''}>${t}</small>`}
function paintSaveStatus(){const el=document.getElementById('saveStatus');
 if(el)el.outerHTML=saveStatusHtml()||'<small id="saveStatus"></small>';
 else if(saveStatus&&state.role&&L.canAccess({status:state.accessStatus}))render()}
// كل كيان بمفتاحه: تعديل سريع على منتج ما يلغييش حفظ المبيعات أو الحضور.
// الـ payload بيتحفظ في صندوق صادر على الجهاز لحد ما الحفظ ينجح فعلًا.
const outbox=L.createOutbox(localStorage,'branchOutbox');
function cloudPush(key,fn,payload){if(!isCloudUser()||!L.canAccess({status:state.accessStatus}))return;
 if(payload)outbox.set(key,payload);
 saveQueue.push(key,async()=>{await fn();if(payload)outbox.removeIf(key,payload)})}
function taskForPayload(p){
 if(p.kind==='stock')return()=>Cloud.saveStock(p.date,p.id,p.row,state.profileId);
 if(p.kind==='sales')return()=>Cloud.saveSales(p.date,p.sales,state.profileId);
 if(p.kind==='att')return()=>Cloud.saveAttendance(p.date,p.id,p.a);
 if(p.kind==='product')return()=>Cloud.setProductActive(p.id,p.active);
 return null}
// بعد الدخول/إعادة الفتح: رجّع اللي كان واقف للطابور قبل أي مزامنة،
// عشان المزامنة ما تكتبش فوقه وهو لسه ما اتبعتش.
function restoreOutbox(){const all=outbox.all();
 for(const key of Object.keys(all)){if(saveQueue.hasPending(key))continue;
   const fn=taskForPayload(all[key]);if(fn)cloudPush(key,fn,all[key])}
 saveQueue.retryFailed()}
// الجلسة انتهت والتجديد فشل: نرجع لشاشة الدخول برسالة واضحة.
Cloud.onSessionExpired=()=>{state.role=null;state.email='';state.accessStatus=null;state.profileId=null;
 authMode='login';authMsg='انتهت الجلسة، سجل دخول تاني عشان تكمل. تعديلاتك اللي لسه ما اتحفظتش محفوظة على الجهاز وهتتبعت بعد الدخول.';
 save();render()};
async function syncFromCloud(){if(!isCloudUser()||!L.canAccess({status:state.accessStatus}))return;
 const date=state.date;
 try{const prods=await Cloud.loadProducts();
  if(prods&&prods.length)state.products=prods.map(x=>{const local=state.products.find(p=>p.id===x.id);
    return{id:x.id,name:x.name,category:x.category,unit:x.unit,parLevel:x.par_level||0,
      active:saveQueue.hasPending('product:'+x.id)&&local?local.active:x.active!==false}});
  const d=dayFor(date);
  const pendingIds=(prefix,forDate)=>new Set(saveQueue.pendingKeys()
    .filter(k=>k.startsWith(prefix+(forDate||date)+':')).map(k=>k.slice((prefix+(forDate||date)+':').length)));
  const stock=await Cloud.loadStock(date);
  L.applyCloudStock(d.stock,stock,pendingIds('stock:'));
  // ترحيل الجرد اليومي: جرد امبارح الفعلي هو جرد النهاردة، مقفول على الكل.
  const prevDate=L.addDaysKey(date,-1),prevDay=dayFor(prevDate);
  const prevStock=await Cloud.loadStock(prevDate);
  L.applyCloudStock(prevDay.stock,prevStock,pendingIds('stock:',prevDate));
  const before={};for(const r of stock||[])before[r.product_id]=r.opening;
  L.carryOpening(d.stock,prevDay.stock);
  // لو صف النهاردة موجود أصلًا في السحابة برقم قديم، صلحه. منعملش صفوف جديدة
  // لكل المنتجات؛ أول إدخال لأي منتج هيحفظ الجرد المرحل معاه.
  for(const r of prevStock||[]){if(r.counted==null)continue;
    const row=d.stock[r.product_id];
    if(row&&(String(r.product_id)in before)&&+before[r.product_id]!==+row.opening){
      const copy={...row};
      cloudPush('stock:'+date+':'+r.product_id,
        ()=>Cloud.saveStock(date,r.product_id,copy,state.profileId),
        {kind:'stock',date,id:r.product_id,row:copy});}}
  const sales=await Cloud.loadSales(date);
  if(sales&&!saveQueue.hasPending('sales:'+date))d.sales={net:sales.net??'',takeaway:sales.takeaway??'',dinein:sales.dine_in??'',delivery:sales.delivery??'',
    transactions:sales.transactions??'',sushiPop:sales.sushi_pop??'',sushiBurger:sales.sushi_burger??'',appOrders:sales.app_orders??''};
  if(mgr()){const emps=await Cloud.loadEmployees().catch(()=>null);
   if(emps)state.employees=emps.filter(e=>e.active!==false);
   const att=await Cloud.loadAttendance(date).catch(()=>[]);
   L.applyCloudAttendance(d.attendance,att,pendingIds('att:'));}
  save();render();
 }catch(e){/* أوفلاين: نكمل بالبيانات المحلية. انتهاء الجلسة بيعالجه onSessionExpired */}}
window.changeDate=async v=>{manualDate=v!==L.cairoToday();state.date=v;save();render();await syncFromCloud()};
// التطبيق فضل مفتوح وعدى نص الليل: نرجع لليوم الجديد لو مفيش مراجعة يدوية لتاريخ قديم.
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')return;checkUpdate(false);if(manualDate)return;
 const t=L.cairoToday();if(state.date!==t){state.date=t;save();render();syncFromCloud()}});
window.cloudLogin=async()=>{const raw=$('#em').value,em=L.normalizeEmail(raw);$('#em').value=em;const pw=$('#pw').value;
 if(!L.isValidEmail(em))return alert('اكتب إيميل صحيح. اللي كتبته: '+(raw.trim()||'(فاضي)')+'\nمثال: name@gmail.com');
 if(!pw)return alert('اكتب كلمة السر');
 try{await Cloud.login(em,pw);
 await applyProfile(await Cloud.profile());authMsg='';render();restoreOutbox();await syncFromCloud();checkUpdate(false);
 }catch(e){if(e.code!=='session_expired')alert(e.message)}};
window.cloudSignup=async()=>{const nm=$('#nm').value.trim(),raw=$('#em').value,em=L.normalizeEmail(raw);$('#em').value=em;const pw=$('#pw').value;
 if(!nm)return alert('اكتب اسمك');
 if(!L.isValidEmail(em))return alert('اكتب إيميل صحيح. اللي كتبته: '+(raw.trim()||'(فاضي)')+'\nمثال: name@gmail.com');
 if(!pw||pw.length<6)return alert('كلمة السر 6 حروف أو أرقام على الأقل');
 try{const r=await Cloud.signup(nm,em,pw);
  if(r.session){ // دخل على طول: البروفايل pending -> شاشة انتظار موافقة المدير
    await applyProfile(await Cloud.profile());authMsg='';render();restoreOutbox();await syncFromCloud();checkUpdate(false);}
  else{authMode='login';
    authMsg='الحساب اتعمل ✅ أكد إيميلك من الرسالة اللي وصلتك، وبعدين سجل دخول. هتفضل بانتظار موافقة المدير لحد ما يوافق.';
    render();}
 }catch(e){if(e.code!=='session_expired')alert(e.message)}};
// إعادة فحص الحالة (بعد موافقة/حظر المدير) + تسجيل آخر فتح وجهاز
window.recheckAccess=async()=>{try{
  if(Cloud.on&&Cloud.token()){await applyProfile(await Cloud.profile());restoreOutbox();await syncFromCloud()}
  else{const u=demoUsers().find(x=>x.id===state.profileId);if(u)state.accessStatus=u.status;save()}
  render()}catch(e){if(e.code!=='session_expired')alert(e.message)}};
window.logout=()=>{state.role=null;state.email='';state.accessStatus=null;state.profileId=null;
 localStorage.removeItem('sb_token');localStorage.removeItem('sb_refresh');save();render()};
function accessBlockedView(){const blocked=state.accessStatus==='blocked';
 return `<main><div class="card"><h1>${blocked?'الدخول محظور':'بانتظار موافقة المدير'}</h1>
 <p>${blocked?'المدير وقف دخولك على التطبيق. كلمه لو ده غلط.'
   :'حسابك اتسجل'+(state.name?' يا '+esc(state.name):'')+' والمدير شايف إنك فتحت التطبيق. أول ما يوافق هتقدر تدخل على طول. دوس «فحص الحالة تاني» بعد الموافقة.'}</p>
 <p><button onclick="recheckAccess()">فحص الحالة تاني</button>
 <button class="ghost" onclick="logout()">خروج</button></p>
 <p>الإصدار ${APP_CONFIG.version}</p></div></main>`}

function dash(){if(!ops())return stockView();
 const d=day(),a=L.analyze(state.products,d.stock),alerts=refreshAlerts();
 const sales=d.sales||{};
 let trend='';if(ops()){const keys=Object.keys(state.days).sort().slice(-7);
   trend=`<div class="card"><h2>آخر 7 أيام</h2><table><tr><th>اليوم</th><th>مبيعات</th><th>أصناف عجز</th>${mgr()?'<th>حضور</th>':''}</tr>
   ${keys.map(k=>{const dd=state.days[k];const aa=L.analyze(state.products,dd.stock||{});
     const att=Object.values(dd.attendance||{}).filter(x=>x.status==='حاضر').length;
     return`<tr><td>${k}</td><td>${dd.sales?.net||0}</td><td class="red">${aa.shortageItems}</td>${mgr()?`<td>${att}</td>`:''}</tr>`}).join('')}
   </table></div>`}
 return `${updateBannerHtml()}<div class="card"><h2>داشبورد متابعة الفرع</h2>
 <label>التاريخ</label><input type="date" value="${state.date}" onchange="changeDate(this.value)">
 <div class="grid">
 <div class="card">مبيعات اليوم<div class="big gold">${sales.net||0}</div></div>
 <div class="card">أصناف عجز<div class="big red">${a.shortageItems}</div></div>
 <div class="card">أصناف زيادة<div class="big blue">${a.surplusItems}</div></div>
 <div class="card">مظبوط<div class="big green">${a.okItems}</div></div>
 <div class="card">تنبيهات<div class="big">${alerts.length} ${alerts.length?'<span class="badge">!</span>':''}</div></div>
 ${mgr()?`<div class="card">طلبات دخول مستنية<div class="big gold">${(Cloud.on?(state.cloudUsers||[]):demoUsers()).filter(u=>u.status==='pending').length}</div></div>`:''}
 ${mgr()?`<div class="card">حاضر النهاردة<div class="big">${Object.values(d.attendance).filter(x=>x.status==='حاضر').length}/${state.employees.length}</div></div>`:''}
 </div>
 <p><button onclick="shareDailyReport()">📋 تقرير اليوم للواتساب</button>
 <button class="ghost" onclick="copyDailyReport()">نسخ التقرير</button></p></div>
 <div class="card"><h2>العجز والزيادة حسب الصنف (بالعدد بس)</h2><table>
 <tr><th>الصنف</th><th>عجز</th><th>زيادة</th><th>ويست</th></tr>
 ${L.CATEGORIES.map(c=>`<tr><td>${c}</td><td class="red">${a.byCat[c].shortageQty} (${a.byCat[c].shortageItems} صنف)</td>
 <td class="blue">${a.byCat[c].surplusQty}</td><td>${a.byCat[c].waste}</td></tr>`).join('')}</table></div>${trend}`;
}
function dailyReportText(){const d=day();
 return L.dailyReport({date:state.date,products:state.products,stock:d.stock,sales:d.sales,
   attendance:d.attendance,employeesTotal:state.employees.length,role:state.role})}
window.copyDailyReport=async()=>{const t=dailyReportText();
 try{await navigator.clipboard.writeText(t);alert('اتنسخ تقرير اليوم، الصقه في واتساب')}
 catch(e){prompt('انسخ التقرير:',t)}};
window.shareDailyReport=async()=>{const t=dailyReportText();
 if(navigator.share){try{await navigator.share({text:t});return}catch(e){if(e&&e.name==='AbortError')return}}
 location.href='https://wa.me/?text='+encodeURIComponent(t)};
function stockView(){
 const d=day();const list=state.products.filter(p=>p.active&&(state.cat==='الكل'||p.category===state.cat));
 return `${updateBannerHtml()}<div class="card"><h2>${ops()?'جرد اليوم':'الجرد والطلبية'} ${state.date}</h2>${ops()?'<p>الجرد اليومي بيترحل من جرد امبارح الفعلي ومقفول للتعديل على الكل. نواقص الطلبية هي اللي اتطلبت وماوصلتش وبتتخصم من العجز. المفروض والفرق والحالة بيتحسبوا لوحدهم.</p>':`<label>التاريخ</label><input type="date" value="${state.date}" onchange="changeDate(this.value)"><p>دخل الطلبية ونواقص الطلبية والجرد الفعلي بس. الجرد اليومي بيترحل من جرد امبارح الفعلي ومقفول.</p>`}
 <div class="chips">${['الكل',...L.CATEGORIES].map(c=>`<button class="${state.cat===c?'':'ghost'}" onclick="state.cat='${c}';save();render()">${c}</button>`).join('')}</div>
 <div style="overflow-x:auto"><table><tr><th>المنتج</th><th>الجرد اليومي</th><th>طلبية</th><th>نواقص طلبية</th><th>ويست</th><th>المباع</th>${ops()?'<th>المفروض</th>':''}<th>جرد فعلي</th>${ops()?'<th>الفرق</th><th>الحالة</th>':''}</tr>
 ${list.map(p=>{const r=d.stock[p.id]||{};const df=L.diff(r),st=L.status(r);
  const inp=f=>`<input type="number" inputmode="decimal" value="${r[f]??''}" onchange="setStock(${p.id},'${f}',this.value)">`;
  const locked=`<input type="number" value="${r.opening??''}" readonly disabled title="بيترحل من جرد امبارح الفعلي ومقفول للتعديل" aria-label="الجرد اليومي مقفول">`;
  return`<tr><td>${esc(p.name)}<br><small>${p.category} · ${p.unit}</small></td><td>${locked}</td><td>${inp('incoming')}</td>
  <td>${inp('orderShortage')}</td><td>${inp('waste')}</td><td>${inp('consumed')}</td>${ops()?`<td>${L.expected(r)}</td>`:''}<td>${inp('counted')}</td>
  ${ops()?`<td>${df??''}</td><td class="${st==='عجز'?'red':st==='زيادة'?'blue':'green'}">${st}</td>`:''}</tr>`}).join('')}
 </table></div></div>`;
}
window.setStock=(id,f,v)=>{if(f==='opening')return; // الجرد اليومي مقفول على الكل
 const d=day(),date=state.date;d.stock[id]=d.stock[id]||{};d.stock[id][f]=v;save();const row={...d.stock[id]};cloudPush('stock:'+date+':'+id,()=>Cloud.saveStock(date,id,row,state.profileId),{kind:'stock',date,id,row});
 const p=state.products.find(x=>x.id===id);const df=L.diff(d.stock[id]);
 if(ops()&&df!==null&&df<0)Notify.now('عجز: '+p.name,'العجز '+Math.abs(df)+' '+p.unit);
 render()};
function salesView(){if(!ops())return stockView();const s=day().sales;const f=(k,l)=>`<label>${l}</label><input type="number" value="${s[k]??''}" onchange="setSales('${k}',this.value)">`;
 return`<div class="card"><h2>مبيعات ${state.date}</h2>${f('net','Net sales')}${f('takeaway','Take away')}
 ${f('dinein','Dine in')}${f('delivery','Delivery')}${f('transactions','Total Transaction')}
 ${f('sushiPop','Sushi pop')}${f('sushiBurger','Sushi burger')}${f('appOrders','App orders')}</div>`}
window.setSales=(k,v)=>{const date=state.date;day().sales[k]=v;save();const sales={...day().sales};cloudPush('sales:'+date,()=>Cloud.saveSales(date,sales,state.profileId),{kind:'sales',date,sales})};
function attendanceView(){if(!mgr())return`<div class="card">الحضور والانصراف للمدير بس.</div>`;
 const d=day();
 return`<div class="card"><h2>حضور وانصراف ${state.date}</h2>
 ${state.employees.map((e,i)=>{const key=e.id??i;const a=d.attendance[key]||{};
  return`<div class="card"><b>${esc(e.name)}</b> ${esc(e.role||'')}
  <div class="grid"><select onchange="setAtt('${key}','status',this.value)">
  ${['','حاضر','غائب','إجازة','تأخير'].map(x=>`<option ${a.status===x?'selected':''}>${x}</option>`).join('')}</select>
  <input type="time" value="${a.in||''}" onchange="setAtt('${key}','in',this.value)">
  <input type="time" value="${a.out||''}" onchange="setAtt('${key}','out',this.value)"></div></div>`}).join('')||'<p>ضيف موظفين من الإعدادات.</p>'}
 </div>`}
window.setAtt=(key,f,v)=>{const d=day(),date=state.date;d.attendance[key]=d.attendance[key]||{};d.attendance[key][f]=v;save();render();const a={...d.attendance[key]};if(isCloudUser()&&/^\d+$/.test(key))cloudPush('att:'+date+':'+key,()=>Cloud.saveAttendance(date,+key,a),{kind:'att',date,id:+key,a})};
function alertsView(){if(!ops())return stockView();const a=refreshAlerts();
 return`<div class="card"><h2>مركز التنبيهات</h2>
 <p><button onclick="Notify.permission().then(()=>Notify.scheduleDaily(state.role)).then(()=>alert('اتظبطت التذكيرات اليومية'))">تفعيل التذكيرات اليومية</button></p>
 ${a.map(x=>`<div class="card alert"><b>${esc(x.title)}</b><br>${esc(x.body)}</div>`).join('')||'<p class="green">مفيش تنبيهات. اليوم متسجل.</p>'}
 </div>`}
function fmtSeen(t){if(!t)return'لسه مفتحش';try{return new Date(t).toLocaleString('ar-EG')}catch(e){return t}}
function accessView(){if(!mgr())return`<div class="card">إدارة الدخول للمدير بس.</div>`;
 const users=Cloud.on?(state.cloudUsers||[]):demoUsers();
 const events=state.accessEvents||[];
 const btn=(u,st,label)=>u.id===state.profileId?'':`<button class="ghost" onclick="setAccess('${u.id}','${st}')">${label}</button>`;
 const invite='حمّل تطبيق سيستم مظبوط من هنا: https://github.com/'+APP_CONFIG.githubRepo+
   '/releases/latest/download/app-debug.apk وبعدين افتحه ودوس «إنشاء حساب جديد» وسجل باسمك وإيميلك، وقولي عشان أوافق عليك.';
 return`<div class="card"><h2>إدارة الدخول — الناس</h2>
 <p>وافق على اللي يكمل، واحظر اللي مش عايزه يدخل، واحذف اللي مشي خالص. ومن خانة «الصلاحيات» تحت كل شخص تقدر تخليه مدير بكل الصلاحيات، أو مشرف فريق بأغلبية الصلاحيات، أو فريق للجرد والطلبية بس. المحظور واللي لسه مستني الموافقة مش هيشوفوا أي بيانات.</p>
 ${Cloud.on?'<p><button onclick="loadCloudUsers()">تحديث القائمة</button></p>':'<p class="gold">وضع تجريبي: دي محاكاة محلية.</p>'}
 <div class="card"><h3>إضافة شخص جديد</h3>
 <p>ابعت له رسالة الدعوة دي، يسجل من التطبيق، وهيظهر هنا «بانتظار الموافقة» توافق عليه بزرار واحد:</p>
 <p><button onclick="copyInvite()">نسخ رسالة الدعوة</button></p>
 <small id="inviteText">${esc(invite)}</small></div>
 ${users.map(u=>`<div class="card"><b>${esc(u.full_name||u.email||'مستخدم')}</b>
  <span class="badge" style="background:${u.status==='approved'?'#2e7d32':u.status==='blocked'?'#c0392b':'#8a6d1a'}">${L.accessLabel(u.status)}</span>
  <br><small>${esc(u.email||'')} · ${L.roleLabel(u.role)}<br>
  آخر فتح: ${fmtSeen(u.last_seen_at)}<br>الجهاز: ${esc(u.device_name||u.platform||'—')}${u.app_version?' · إصدار '+esc(u.app_version):''}</small>
  <p>${u.status!=='approved'?btn(u,'approved','موافقة / فك الحظر'):''}
  ${u.status!=='blocked'?btn(u,'blocked','حظر'):''}
  ${u.id===state.profileId?'<br><small>دي صلاحياتك انت — مينفعش تغيرها بنفسك.</small>':!L.canChangePermissions({email:state.email,role:state.role,status:state.accessStatus})?`<br><small>الصلاحيات: ${L.roleLabel(u.role)} — ${L.permissionsFor(u.role)}<br>تغيير الصلاحيات لكريم بس.</small>`:`<br><label>الصلاحيات</label>
  <select id="role-${u.id}" onchange="document.getElementById('perm-${u.id}').textContent=BranchLogic.permissionsFor(this.value)">
  ${L.ROLES.map(r=>`<option value="${r}"${u.role===r?' selected':''}>${L.roleLabel(r)}</option>`).join('')}</select>
  <br><small id="perm-${u.id}">${L.permissionsFor(u.role)}</small>
  <br><button onclick="saveRole('${u.id}')">حفظ الصلاحيات</button>`}
  ${u.id===state.profileId?'':`<button class="ghost" onclick="removeUser('${u.id}','${esc(u.full_name||u.email||'')}')">حذف الشخص</button>`}</p></div>`).join('')||'<p>مفيش مستخدمين لسه. دوس تحديث القائمة.</p>'}
 </div>
 <div class="card"><h2>مين فتح التطبيق</h2>
 ${Cloud.on?'<p><button onclick="loadAccessEvents()">تحديث السجل</button></p>':''}
 ${events.map(e=>`<p><b>${esc(e.email||'مستخدم')}</b> · ${fmtSeen(e.opened_at)}<br>
 <small>الحالة وقت الفتح: ${esc(e.status_at_open||'—')} · الجهاز: ${esc(e.device_name||e.platform||'—')}${e.app_version?' · إصدار '+esc(e.app_version):''}</small></p>`).join('')
  ||'<p>لسه مفيش سجل فتح. دوس «تحديث السجل».</p>'}
 </div>`}
window.copyInvite=async()=>{const t=document.getElementById('inviteText')?.textContent||'';
 try{await navigator.clipboard.writeText(t);alert('اتنسخت رسالة الدعوة، ابعتها واتساب للشخص الجديد')}
 catch(e){alert(t)}};
window.loadCloudUsers=async()=>{try{state.cloudUsers=await Cloud.listProfiles();
  state.accessEvents=await Cloud.listAccessEvents(50).catch(()=>state.accessEvents||[]);save();render()}
 catch(e){if(e.code!=='session_expired')alert(e.message)}};
window.loadAccessEvents=async()=>{try{state.accessEvents=await Cloud.listAccessEvents(50);save();render()}
 catch(e){if(e.code!=='session_expired')alert(e.message)}};
window.setAccess=async(id,status)=>{try{
  if(Cloud.on){await Cloud.setAccess(id,status);state.cloudUsers=await Cloud.listProfiles()}
  else{const u=demoUsers().find(x=>x.id===id);if(u)u.status=status}
  save();render()}catch(e){if(e.code!=='session_expired')alert(e.message)}};
window.saveRole=async(id)=>{const sel=document.getElementById('role-'+id);if(!sel)return;
 const users=Cloud.on?(state.cloudUsers||[]):demoUsers();
 const check=L.validateRoleChange({actor:{email:state.email,role:state.role,status:state.accessStatus},currentUserId:state.profileId,targetId:id,newRole:sel.value,users});
 if(!check.ok){alert(check.error);render();return}
 const target=users.find(u=>u.id===id);
 if(target&&target.role!==sel.value&&!confirm('تغير صلاحيات '+(target.full_name||target.email||'الشخص ده')+' من '+L.roleLabel(target.role)+' إلى '+L.roleLabel(sel.value)+'؟\n'+L.permissionsFor(sel.value))){render();return}
 await window.setRole(id,sel.value);
 if(target&&target.role!==sel.value)alert('اتحفظت الصلاحيات: بقى '+L.roleLabel(sel.value))};
window.setRole=async(id,role)=>{try{
  if(Cloud.on){await Cloud.setRole(id,role);state.cloudUsers=await Cloud.listProfiles()}
  else{const u=demoUsers().find(x=>x.id===id);if(u)u.role=role}
  save();render()}catch(e){if(e.code!=='session_expired')alert(e.message)}};
window.removeUser=async(id,name)=>{if(!confirm('تحذف '+(name||'الشخص ده')+' خالص؟ هيقف دخوله فورًا، ولو فتح تاني هيظهر طلب جديد مستني موافقتك.'))return;
 try{
  if(Cloud.on){await Cloud.removeUser(id);state.cloudUsers=await Cloud.listProfiles()}
  else{state.accessUsers=demoUsers().filter(x=>x.id!==id)}
  save();render();alert('اتحذف الشخص ووقف دخوله')}catch(e){if(e.code!=='session_expired')alert(e.message)}};
function settingsView(){if(!mgr())return`<div class="card">الإعدادات للمدير بس.</div>`;
 return`<div class="card"><h2>الموظفين</h2>
 ${state.employees.map((e,i)=>`<p>${esc(e.name)} <button class="ghost" onclick="delEmployee(${i})">حذف</button></p>`).join('')}
 <label>اسم موظف</label><input id="emp"><p><button onclick="addEmployee()">إضافة موظف</button></p></div>
 <div class="card"><h2>المنتجات (${state.products.length})</h2>
 <label>اسم منتج</label><input id="pn"><label>الصنف</label><select id="pc">${L.CATEGORIES.map(c=>`<option>${c}</option>`).join('')}</select>
 <label>الوحدة</label><input id="pu" value="جرام">
 <p><button onclick="addProduct()">إضافة منتج</button></p>
 ${state.products.map(p=>`<p>${esc(p.name)} · ${p.category} · ${p.unit}
 <button class="ghost" onclick="toggleProduct(${p.id})">${p.active?'إيقاف':'تفعيل'}</button></p>`).join('')}</div>
 <div class="card"><h2>التطبيق</h2><p>الإصدار ${APP_CONFIG.version}</p>
 <button onclick="checkUpdate(true)">فحص التحديثات</button></div>`}
window.addEmployee=async()=>{if(!emp.value)return;try{
   if(isCloudUser()){const e=await Cloud.addEmployee(emp.value);state.employees.push(e)}
   else state.employees.push({name:emp.value});
   save();render()}catch(e){if(e.code!=='session_expired')alert(e.message)}};
window.delEmployee=async i=>{const e=state.employees[i];try{
   if(isCloudUser()&&e.id)await Cloud.deleteEmployee(e.id);
   state.employees.splice(i,1);save();render()}catch(err){if(err.code!=='session_expired')alert(err.message)}};
window.addProduct=async()=>{if(!pn.value)return;const prod={name:pn.value,category:pc.value,unit:pu.value||'جرام'};
   try{if(isCloudUser()){const c=await Cloud.addProduct(prod);state.products.push({id:c.id,name:c.name,category:c.category,unit:c.unit,parLevel:0,active:true})}
   else state.products.push({id:Date.now(),...prod,parLevel:0,active:true});
   save();render()}catch(e){if(e.code!=='session_expired')alert(e.message)}};
window.toggleProduct=id=>{const p=state.products.find(x=>x.id===id);p.active=!p.active;save();render();
   const active=p.active;cloudPush('product:'+id,()=>Cloud.setProductActive(id,active),{kind:'product',id,active})};

function render(){
 if(!state.role)return loginView();
 if(!L.canAccess({status:state.accessStatus||'approved'})){$('#app').innerHTML=accessBlockedView();return}
 const alerts=refreshAlerts();
 if(!L.allowedTabs(state.role).includes(state.tab))state.tab=ops()?'dash':'stock';
 const tabs=mgr()?[['dash','الداشبورد'],['stock','الجرد'],['sales','المبيعات'],['att','الحضور'],['access','إدارة الدخول'],['alerts','التنبيهات'+(alerts.length?' ('+alerts.length+')':'')],['settings','الإعدادات']]
   :sup()?[['dash','الداشبورد'],['stock','الجرد'],['sales','المبيعات'],['alerts','التنبيهات'+(alerts.length?' ('+alerts.length+')':'')]]
   :[['stock','الجرد والطلبية']];
 const views={dash,stock:stockView,sales:salesView,att:attendanceView,access:accessView,alerts:alertsView,settings:settingsView};
 $('#app').innerHTML=`<header><h1>سيستم مظبوط</h1><small>${esc(state.name)} · ${L.roleLabel(state.role)} · ${state.date}</small>${saveStatusHtml()}
 <div class="header-actions">${themeButtonHtml()}${updateButtonHtml()}<button class="ghost" onclick="logout()">خروج</button></div></header>
 <main>${(views[state.tab]||dash)()}</main>
 <nav>${tabs.map(([k,l])=>`<button class="${state.tab===k?'on':''}" onclick="state.tab='${k}';save();render()">${l}</button>`).join('')}</nav>`;
}
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
render();checkUpdate(false);
if(Cloud.on&&Cloud.token()&&state.role){Cloud.profile().then(async p=>{await applyProfile(p);
  if(mgr()&&L.canAccess(p))state.cloudUsers=await Cloud.listProfiles().catch(()=>state.cloudUsers);state.accessEvents=await Cloud.listAccessEvents(50).catch(()=>state.accessEvents||[]);
  save();render();restoreOutbox();await syncFromCloud()}).catch(()=>{})}
