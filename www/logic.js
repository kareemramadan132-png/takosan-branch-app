// Shared logic (browser + tests)
(function(g){
 const CATEGORIES=['خضار','بروتين','صوصات','دراي','باكينج','بار'];
 const n=v=>{const x=parseFloat(v);return isNaN(x)?0:x};
 // نواقص الطلبية = كمية اتطلبت وماوصلتش، فمش مطلوب تتبقى في الجرد.
 // المفروض = الجرد اليومي + الطلبية - نواقص الطلبية - الويست - المباع.
 // وبالتالي العجز الصافي = العجز قبل النواقص - نواقص الطلبية.
 function orderShortage(r){return Math.max(0,n((r||{}).orderShortage))}
 function expected(r){return n(r.opening)+n(r.incoming)-orderShortage(r)-n(r.waste)-n(r.consumed)}
 function diff(r){return r.counted===''||r.counted==null?null:n(r.counted)-expected(r)}
 function status(r){const d=diff(r);return d===null?'':d<0?'عجز':d>0?'زيادة':'مظبوط'}
 function analyze(products,stock){
   const byCat={};let shortageItems=0,surplusItems=0,okItems=0,wasteTotal=0,orderShortageTotal=0;
   for(const c of CATEGORIES)byCat[c]={shortageItems:0,surplusItems:0,shortageQty:0,surplusQty:0,waste:0,orderShortage:0};
   for(const p of products){const r=stock[p.id]||{};const d=diff(r);wasteTotal+=n(r.waste);byCat[p.category].waste+=n(r.waste);orderShortageTotal+=orderShortage(r);byCat[p.category].orderShortage+=orderShortage(r);
     if(d===null)continue; if(d<0){shortageItems++;byCat[p.category].shortageItems++;byCat[p.category].shortageQty+=Math.abs(d)}
     else if(d>0){surplusItems++;byCat[p.category].surplusItems++;byCat[p.category].surplusQty+=d}
     else okItems++;}
   return {shortageItems,surplusItems,okItems,wasteTotal,orderShortageTotal,byCat};
 }
 function missingChecks(day,role){
   const alerts=[];
   const counted=Object.values(day.stock||{}).some(r=>r.counted!==''&&r.counted!=null);
   if(!counted)alerts.push({type:'missing_stock',audience:'both',title:'جرد اليوم لسه متسجلش',body:'ادخل الجرد الفعلي لمنتجات اليوم'});
   if(!day.sales||!n(day.sales.net))alerts.push({type:'missing_sales',audience:'both',title:'مبيعات اليوم لسه متسجلتش',body:'سجل مبيعات اليوم قبل القفل'});
   if(role==='manager'&&!Object.keys(day.attendance||{}).length)alerts.push({type:'missing_attendance',audience:'manager',title:'حضور اليوم لسه متسجلش',body:'سجل حضور وانصراف الفريق'});
   return alerts;
 }
 function shortageAlerts(products,stock){
   return products.filter(p=>{const d=diff(stock[p.id]||{});return d!==null&&d<0})
     .map(p=>({type:'shortage',audience:'manager',title:'عجز: '+p.name,body:'العجز '+Math.abs(diff(stock[p.id]))+' '+p.unit+' ('+p.category+')'}));
 }
 function compareVersion(a,b){const pa=String(a).split('.').map(Number),pb=String(b).split('.').map(Number);
   for(let i=0;i<3;i++){if((pa[i]||0)<(pb[i]||0))return -1;if((pa[i]||0)>(pb[i]||0))return 1}return 0}
 function normalizeEmail(v){
   // Strip zero-width/RTL marks, Arabic-Indic spaces etc. keyboards may inject, all whitespace, lowercase.
   return String(v??'')
     .normalize('NFKC')
     .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD]/g,'')
     .replace(/\s+/g,'')
     .toLowerCase();
 }
 function isValidEmail(v){return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(v))}
 // تاريخ العمل بتوقيت القاهرة (مش UTC): حوالين نص الليل UTC بيبقى لسه امبارح عندنا.
 const cairoFmt=(typeof Intl!=='undefined'&&Intl.DateTimeFormat)
   ?new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}):null;
 function cairoDateKey(now){
   const d=now instanceof Date?now:new Date(now==null?Date.now():now);
   if(cairoFmt){const p={};for(const x of cairoFmt.formatToParts(d))p[x.type]=x.value;
     return p.year+'-'+p.month+'-'+p.day;}
   return d.toISOString().slice(0,10); // fallback لو Intl مش متاح
 }
 function cairoToday(now){return cairoDateKey(now)}
 // حساب أيام على مفتاح تاريخ YYYY-MM-DD من غير ما المنطقة الزمنية تلعب فيه.
 function addDaysKey(key,n){
   const[a,b,c]=String(key).split('-').map(Number);
   const d=new Date(Date.UTC(a,b-1,c));d.setUTCDate(d.getUTCDate()+n);
   return d.toISOString().slice(0,10);
 }
 // دمج صفوف السحابة في المحلي من غير الكتابة فوق تعديلات لسه ما اتبعتتش (pending).
 function applyCloudStock(stock,rows,pendingIds){
   const skip=pendingIds instanceof Set?pendingIds:new Set(pendingIds||[]);
   for(const r of rows||[]){if(skip.has(r.product_id)||skip.has(String(r.product_id)))continue;
     const old=stock[r.product_id]||{};stock[r.product_id]={opening:r.opening,incoming:r.incoming,orderShortage:r.order_shortage??r.orderShortage??old.orderShortage??'',waste:r.waste,consumed:r.consumed,counted:r.counted??''};}
   return stock;
 }
 // الجرد اليومي (opening) بيترحل تلقائيًا من الجرد الفعلي (counted) لقفل
 // اليوم اللي قبله، ومقفول للتعديل على الكل. prev ممكن خريطة محلية أو صفوف سحابة.
 // لو جرد امبارح الفعلي مش متسجل لمنتج، منخترعش رقم ونسيب الحالي زي ما هو.
 function carryOpening(stock,prev){
   const entries=Array.isArray(prev)?prev.map(r=>[r.product_id,r]):Object.entries(prev||{});
   for(const[id,r]of entries){if(!r||r.counted===''||r.counted==null)continue;
     stock[id]={...(stock[id]||{}),opening:r.counted};}
   return stock;
 }
 function applyCloudAttendance(att,rows,pendingIds){
   const skip=pendingIds instanceof Set?pendingIds:new Set(pendingIds||[]);
   for(const a of rows||[]){if(skip.has(a.employee_id)||skip.has(String(a.employee_id)))continue;
     att[a.employee_id]={status:a.status||'',in:(a.check_in||'').slice(0,5),out:(a.check_out||'').slice(0,5)};}
   return att;
 }
 // طابور حفظ سحابي: كل مفتاح (كيان) له حفظه المستقل، فتعديل سريع على كيان
 // ما يلغييش حفظ كيان تاني. نفس الكيان: آخر قيمة بس هي اللي تتبعت (coalesce).
 // فشل شبكة: إعادة محاولة بـ backoff، ولو خلصت المحاولات التعديل يفضل pending
 // (فالمزامنة ما تكتبش فوقه) لحد ما retryFailed تنجح. انتهاء جلسة: من غير إعادة.
 function createSaveQueue(opts){
   opts=opts||{};
   const delay=opts.delay==null?400:opts.delay;
   const retryDelays=opts.retryDelays||[1000,3000,8000];
   const onStatus=opts.onStatus||(()=>{});
   const entries=new Map(); // key -> {task,timer,running,dirty,failed,attempts,retrying}
   let lastStatus='';
   function status(){
     let busy=false,problem=false;
     for(const e of entries.values()){busy=true;if(e.failed||e.retrying)problem=true;}
     return problem?'error':busy?'saving':'saved';
   }
   function emit(){const s=status();
     if(s!==lastStatus){if(!(lastStatus===''&&s==='saved'))onStatus(s);lastStatus=s;}}
   function schedule(key,e,ms){clearTimeout(e.timer);e.timer=setTimeout(()=>run(key,e),ms);}
   async function run(key,e){
     if(e.running)return;e.running=true;e.retrying=false;emit();
     try{await e.task();}
     catch(err){
       e.running=false;
       if(e.dirty){e.task=e.dirty;e.dirty=null;e.attempts=0;schedule(key,e,delay);emit();return;}
       if(err&&(err.code==='session_expired'||err.status===401)){e.failed=true;emit();return;}
       e.attempts++;
       if(e.attempts<=retryDelays.length){e.retrying=true;schedule(key,e,retryDelays[e.attempts-1]);}
       else e.failed=true;
       emit();return;
     }
     e.running=false;
     if(e.dirty){e.task=e.dirty;e.dirty=null;e.attempts=0;run(key,e);return;}
     entries.delete(key);emit();
   }
   return {
     push(key,task){
       let e=entries.get(key);
       if(!e){e={task,timer:null,running:false,dirty:null,failed:false,attempts:0,retrying:false};
         entries.set(key,e);schedule(key,e,delay);}
       else if(e.running){e.dirty=task;}
       else{e.task=task;e.failed=false;e.retrying=false;e.attempts=0;schedule(key,e,delay);}
       emit();
     },
     hasPending(key){return entries.has(key)},
     pendingKeys(){return [...entries.keys()]},
     status,
     retryFailed(){for(const[key,e]of entries)if(e.failed&&!e.running){
       e.failed=false;e.attempts=0;schedule(key,e,0);}emit();}
   };
 }
 // صندوق صادر محفوظ: تعديلات لسه ما وصلتش السحابة بتفضل متسجلة على الجهاز،
 // فلو التطبيق اتقفل وهي واقفة، ترجع تتبعت بعد الفتح/الدخول والمزامنة ما
 // تكتبش فوقها. الحذف بيحصل بس لو المحفوظ هو نفس اللي اتبعت ونجح.
 function createOutbox(storage,storageKey){
   let map={};
   try{map=JSON.parse(storage.getItem(storageKey)||'{}')||{}}catch(e){map={}}
   const persist=()=>{try{storage.setItem(storageKey,JSON.stringify(map))}catch(e){}};
   return {
     set(key,payload){map[key]=payload;persist()},
     removeIf(key,payload){
       if(JSON.stringify(map[key])===JSON.stringify(payload)){delete map[key];persist();return true}
       return false;},
     has(key){return key in map},
     all(){return Object.assign({},map)}
   };
 }
 // تقرير يومي جاهز للواتساب: مبيعات + عجز/زيادة/ويست بالعدد والكمية بس
 // (من غير فلوس للعجز). عدد الحضور للمدير بس.
 function fmtNum(v){const x=n(v);return Number.isInteger(x)?String(x):String(Math.round(x*100)/100)}
 function dailyReport(opts){
   const{date,products,stock,sales,attendance,employeesTotal,role}=opts||{};
   const s=sales||{},a=analyze(products||[],stock||{});
   const lines=['سيستم مظبوط - تقرير يوم '+date,'*_**_**_**_*',
     'Net sales: '+fmtNum(s.net),'Take away: '+fmtNum(s.takeaway),
     'Dine in: '+fmtNum(s.dinein),'Delivery: '+fmtNum(s.delivery),
     'Total Transaction: '+fmtNum(s.transactions),'*_**_**_**_*',
     'Sushi pop: '+fmtNum(s.sushiPop),'Sushi burger: '+fmtNum(s.sushiBurger),
     '*_**_**_**_*','App orders: '+fmtNum(s.appOrders),'*_**_**_**_*'];
   const items=kind=>(products||[]).filter(p=>{const d=diff((stock||{})[p.id]||{});
     return kind==='shortage'?d!==null&&d<0:kind==='surplus'?d!==null&&d>0:kind==='orderShortage'?orderShortage((stock||{})[p.id]||{})>0:n(((stock||{})[p.id]||{}).waste)>0})
     .map(p=>{const r=(stock||{})[p.id]||{};const q=kind==='waste'?n(r.waste):kind==='orderShortage'?orderShortage(r):Math.abs(diff(r));
       return '- '+p.name+': '+fmtNum(q)+' '+p.unit});
   const section=(title,list)=>{lines.push(title+' ('+list.length+' صنف)');
     lines.push(...(list.length?list:['- مفيش']))};
   section('نواقص الطلبية (اتخصمت من العجز)',items('orderShortage'));
   section('العجز بعد خصم نواقص الطلبية',items('shortage'));
   section('الزيادة',items('surplus'));
   section('الويست',items('waste'));
   lines.push('*_**_**_**_*',
     'ملخص: عجز '+a.shortageItems+' صنف · زيادة '+a.surplusItems+' صنف · مظبوط '+a.okItems+' صنف');
   if(role==='manager'){
     const att=Object.values(attendance||{});
     lines.push('الحضور: '+att.filter(x=>x.status==='حاضر').length+'/'+(employeesTotal||0)+
       ' · غائب '+att.filter(x=>x.status==='غائب').length+
       ' · إجازة '+att.filter(x=>x.status==='إجازة').length+
       ' · تأخير '+att.filter(x=>x.status==='تأخير').length);}
   return lines.join('\n');
 }
 function allowedTabs(role){return role==='manager'?['dash','stock','sales','att','access','alerts','settings']:role==='supervisor'?['dash','stock','sales','alerts']:['stock']}
 function roleLabel(role){return {manager:'مدير',supervisor:'مشرف فريق',team:'فريق'}[role]||'فريق'}
 const ROLES=['manager','supervisor','team'];
 const OWNER_EMAIL='kareemramadan132@gmail.com';
 function canChangePermissions(actor){return !!actor&&actor.role==='manager'&&actor.status==='approved'&&String(actor.email||'').trim().toLowerCase()===OWNER_EMAIL}
 function permissionsFor(role){return {
  manager:'كل الصلاحيات: الداشبورد والجرد والمبيعات والحضور وإدارة الدخول والتنبيهات والإعدادات',
  supervisor:'أغلبية الصلاحيات: الداشبورد والجرد الكامل والمبيعات والتنبيهات — من غير حضور ولا إدارة دخول ولا إعدادات',
  team:'الجرد والطلبية بس: إدخال أرقام من غير داشبورد ولا عجز وزيادة ولا مبيعات ولا حضور'}[role]||''}
 function validateRoleChange(opts){const{actor,currentUserId,targetId,newRole,users}=opts||{};
  if(actor&&!canChangePermissions(actor))return{ok:false,error:'تغيير الصلاحيات لكريم بس'};
  if(!ROLES.includes(newRole))return{ok:false,error:'صلاحية غير معروفة'};
  if(targetId===currentUserId)return{ok:false,error:'مينفعش تغير صلاحياتك انت'};
  const target=(users||[]).find(u=>u.id===targetId);
  if(target&&target.role==='manager'&&target.status==='approved'&&newRole!=='manager'){
   const managers=(users||[]).filter(u=>u.role==='manager'&&u.status==='approved');
   if(managers.length<=1)return{ok:false,error:'لازم يفضل مدير واحد على الأقل'}}
  return{ok:true}}
 function canAccess(profile){return !!profile&&profile.status==='approved'}
 function accessLabel(status){return {pending:'بانتظار موافقة المدير',approved:'مسموح',blocked:'محظور'}[status]||'بانتظار موافقة المدير'}
 const api={CATEGORIES,orderShortage,expected,diff,status,analyze,missingChecks,shortageAlerts,compareVersion,allowedTabs,roleLabel,ROLES,OWNER_EMAIL,canChangePermissions,permissionsFor,validateRoleChange,canAccess,accessLabel,normalizeEmail,isValidEmail,cairoDateKey,cairoToday,addDaysKey,applyCloudStock,carryOpening,applyCloudAttendance,createSaveQueue,createOutbox,dailyReport};
 if(typeof module!=='undefined')module.exports=api; g.BranchLogic=api;
})(typeof window!=='undefined'?window:globalThis);
