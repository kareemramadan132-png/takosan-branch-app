// Shared logic (browser + tests)
(function(g){
 const CATEGORIES=['خضار','بروتين','صوصات','دراي','باكينج','بار'];
 const n=v=>{const x=parseFloat(v);return isNaN(x)?0:x};
 function expected(r){return n(r.opening)+n(r.incoming)-n(r.waste)-n(r.consumed)}
 function diff(r){return r.counted===''||r.counted==null?null:n(r.counted)-expected(r)}
 function status(r){const d=diff(r);return d===null?'':d<0?'عجز':d>0?'زيادة':'مظبوط'}
 function analyze(products,stock){
   const byCat={};let shortageItems=0,surplusItems=0,okItems=0,wasteTotal=0;
   for(const c of CATEGORIES)byCat[c]={shortageItems:0,surplusItems:0,shortageQty:0,surplusQty:0,waste:0};
   for(const p of products){const r=stock[p.id]||{};const d=diff(r);wasteTotal+=n(r.waste);byCat[p.category].waste+=n(r.waste);
     if(d===null)continue; if(d<0){shortageItems++;byCat[p.category].shortageItems++;byCat[p.category].shortageQty+=Math.abs(d)}
     else if(d>0){surplusItems++;byCat[p.category].surplusItems++;byCat[p.category].surplusQty+=d}
     else okItems++;}
   return {shortageItems,surplusItems,okItems,wasteTotal,byCat};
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
 function canAccess(profile){return !!profile&&profile.status==='approved'}
 function accessLabel(status){return {pending:'بانتظار موافقة المدير',approved:'مسموح',blocked:'محظور'}[status]||'بانتظار موافقة المدير'}
 const api={CATEGORIES,expected,diff,status,analyze,missingChecks,shortageAlerts,compareVersion,canAccess,accessLabel,normalizeEmail,isValidEmail};
 if(typeof module!=='undefined')module.exports=api; g.BranchLogic=api;
})(typeof window!=='undefined'?window:globalThis);
