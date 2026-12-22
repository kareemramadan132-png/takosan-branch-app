import test from 'node:test';import assert from 'node:assert';
import {createRequire} from 'module';const L=createRequire(import.meta.url)('../www/logic.js');
test('shortage quantity only',()=>{
 const r={opening:10,incoming:10,waste:1,consumed:5,counted:12};
 assert.equal(L.expected(r),14);assert.equal(L.diff(r),-2);assert.equal(L.status(r),'عجز');});
test('order shortage (نواقص طلبية) is subtracted from total shortage',()=>{
 // من غير نواقص: المفروض 14 والفعلي 12 = عجز 2
 const base={opening:10,incoming:10,waste:1,consumed:5,counted:12};
 assert.equal(L.diff(base),-2);
 // نواقص طلبية 2 (اتطلبت وماوصلتش): المفروض 12 = الفعلي، العجز صفر
 const r={...base,orderShortage:2};
 assert.equal(L.expected(r),12);assert.equal(L.diff(r),0);assert.equal(L.status(r),'مظبوط');
 // نواقص 1 بس: العجز الصافي 1 بدل 2
 assert.equal(L.diff({...base,orderShortage:1}),-1);
 // قيمة سالبة/فاضية بتتعامل كصفر
 assert.equal(L.orderShortage({orderShortage:-3}),0);assert.equal(L.orderShortage({}),0);
 const a=L.analyze([{id:1,category:'خضار'}],{1:r});
 assert.equal(a.shortageItems,0);assert.equal(a.orderShortageTotal,2);
 assert.equal(a.byCat['خضار'].orderShortage,2);});
test('analyze by category',()=>{
 const a=L.analyze([{id:1,category:'خضار'}],{1:{opening:0,incoming:0,waste:0,consumed:0,counted:-3}});
 assert.equal(a.shortageItems,1);assert.equal(a.byCat['خضار'].shortageQty,3);});
test('missing day alerts: attendance manager only',()=>{
 const team=L.missingChecks({stock:{},sales:{},attendance:{}},'team');
 const mgr=L.missingChecks({stock:{},sales:{},attendance:{}},'manager');
 assert.equal(team.some(x=>x.type==='missing_attendance'),false);
 assert.equal(mgr.some(x=>x.type==='missing_attendance'),true);});
test('version compare',()=>{assert.equal(L.compareVersion('1.0.0','1.1.0'),-1);assert.equal(L.compareVersion('2.0.0','1.9.9'),1)});
test('access control: only approved can use app',()=>{
 assert.equal(L.canAccess({status:'approved'}),true);
 assert.equal(L.canAccess({status:'pending'}),false);
 assert.equal(L.canAccess({status:'blocked'}),false);
 assert.equal(L.canAccess(null),false);
 assert.equal(L.accessLabel('blocked'),'محظور');});
test('email normalize strips RTL/zero-width/spaces and lowercases',()=>{
 assert.equal(L.normalizeEmail(' \u200FKareemRamadan132@Gmail.com\u200B '),'kareemramadan132@gmail.com');
 assert.equal(L.normalizeEmail('kareem ramadan132 @ gmail . com'),'kareemramadan132@gmail.com');
 assert.equal(L.isValidEmail('\u202Akareemramadan132@gmail.com\u202C'),true);
 assert.equal(L.isValidEmail('kareem@gmail'),false);});

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=2000){const t=Date.now();while(!fn()){if(Date.now()-t>ms)throw new Error('timeout');await sleep(2)}}

test('cairo date around midnight (winter UTC+2, summer UTC+3)',()=>{
 // شتا: 21:59 UTC = 23:59 القاهرة لسه نفس اليوم، 22:00 UTC = نص الليل يوم جديد
 assert.equal(L.cairoDateKey(new Date('2026-12-20T21:59:00Z')),'2026-12-20');
 assert.equal(L.cairoDateKey(new Date('2026-12-20T22:00:00Z')),'2026-12-21');
 assert.equal(L.cairoDateKey(new Date('2026-12-20T23:30:00Z')),'2026-12-21'); // UTC كان هيقول 20
 // صيف (توقيت صيفي UTC+3)
 assert.equal(L.cairoDateKey(new Date('2026-07-01T20:59:00Z')),'2026-07-01');
 assert.equal(L.cairoDateKey(new Date('2026-07-01T21:00:00Z')),'2026-07-02');
});
test('addDaysKey across month/year/leap boundaries',()=>{
 assert.equal(L.addDaysKey('2026-12-21',-7),'2026-12-14');
 assert.equal(L.addDaysKey('2027-01-01',-1),'2026-12-31');
 assert.equal(L.addDaysKey('2028-03-01',-1),'2028-02-29');
 assert.equal(L.addDaysKey('2026-02-28',1),'2026-03-01');
});
test('save queue: rapid pushes for different entities are all sent, none lost',async()=>{
 const sent=[];const q=L.createSaveQueue({delay:5,retryDelays:[5]});
 q.push('stock:2026-12-21:1',async()=>{sent.push('stock1')});
 q.push('stock:2026-12-21:2',async()=>{sent.push('stock2')});
 q.push('sales:2026-12-21',async()=>{sent.push('sales')});
 q.push('att:2026-12-21:7',async()=>{sent.push('att')});
 q.push('product:3',async()=>{sent.push('product')});
 await until(()=>q.status()==='saved'&&sent.length===5);
 assert.deepEqual([...sent].sort(),['att','product','sales','stock1','stock2']);
});
test('save queue: same entity coalesces to latest value only',async()=>{
 const sent=[];const q=L.createSaveQueue({delay:10,retryDelays:[5]});
 q.push('sales:d',async()=>{sent.push(1)});
 q.push('sales:d',async()=>{sent.push(2)});
 q.push('sales:d',async()=>{sent.push(3)});
 await until(()=>q.status()==='saved');
 assert.deepEqual(sent,[3]);
});
test('save queue: edit while a save is running is sent after it',async()=>{
 const sent=[];const q=L.createSaveQueue({delay:1,retryDelays:[5]});
 q.push('stock:d:1',async()=>{await sleep(20);sent.push('old')});
 await sleep(5); // الحفظ الأول شغال
 q.push('stock:d:1',async()=>{sent.push('new')});
 await until(()=>q.status()==='saved');
 assert.deepEqual(sent,['old','new']);
});
test('save queue: network failure retries with backoff then succeeds',async()=>{
 let tries=0;const states=[];
 const q=L.createSaveQueue({delay:1,retryDelays:[5,5],onStatus:s=>states.push(s)});
 q.push('sales:d',async()=>{tries++;if(tries<3)throw new Error('offline')});
 await until(()=>q.status()==='saved');
 assert.equal(tries,3);
 assert.ok(states.includes('error'));assert.equal(states[states.length-1],'saved');
});
test('save queue: exhausted retries stay pending until retryFailed succeeds',async()=>{
 let fail=true,tries=0;
 const q=L.createSaveQueue({delay:1,retryDelays:[5]});
 q.push('stock:d:9',async()=>{tries++;if(fail)throw new Error('offline')});
 await until(()=>q.status()==='error'&&tries===2);
 await sleep(20);
 assert.equal(q.hasPending('stock:d:9'),true); // المزامنة ما تكتبش فوقه
 fail=false;q.retryFailed();
 await until(()=>q.status()==='saved');
 assert.equal(q.hasPending('stock:d:9'),false);
});
test('save queue: session_expired is not retried',async()=>{
 let tries=0;const q=L.createSaveQueue({delay:1,retryDelays:[5,5,5]});
 const e=new Error('انتهت الجلسة');e.code='session_expired';
 q.push('sales:d',async()=>{tries++;throw e});
 await until(()=>q.status()==='error');
 await sleep(30);assert.equal(tries,1);
 assert.equal(q.hasPending('sales:d'),true);
});
test('cloud merge does not overwrite pending local edits',()=>{
 const stock={1:{opening:0,incoming:0,waste:0,consumed:0,counted:99},2:{opening:0,incoming:0,waste:0,consumed:0,counted:1}};
 L.applyCloudStock(stock,[{product_id:1,opening:5,incoming:5,waste:0,consumed:0,counted:10},
   {product_id:2,opening:5,incoming:5,waste:0,consumed:0,counted:10}],new Set(['1']));
 assert.equal(stock[1].counted,99); // pending: المحلي يكسب
 assert.equal(stock[2].counted,10); // مش pending: السحابة تكسب
 const att={7:{status:'حاضر',in:'09:00',out:''}};
 L.applyCloudAttendance(att,[{employee_id:7,status:'غائب',check_in:null,check_out:null}],new Set(['7']));
 assert.equal(att[7].status,'حاضر');
});
test('outbox persists unsent payloads and only clears the exact one sent',()=>{
 const store={};const storage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v}};
 const o1=L.createOutbox(storage,'branchOutbox');
 o1.set('sales:2026-12-21',{kind:'sales',date:'2026-12-21',sales:{net:100}});
 o1.set('stock:2026-12-21:1',{kind:'stock',date:'2026-12-21',id:1,row:{counted:5}});
 const o2=L.createOutbox(storage,'branchOutbox'); // محاكاة إعادة فتح التطبيق
 assert.deepEqual(Object.keys(o2.all()).sort(),['sales:2026-12-21','stock:2026-12-21:1']);
 // قيمة أحدث اتحفظت أثناء الإرسال: نجاح القديمة ما يمسحش الجديدة
 o2.set('sales:2026-12-21',{kind:'sales',date:'2026-12-21',sales:{net:200}});
 assert.equal(o2.removeIf('sales:2026-12-21',{kind:'sales',date:'2026-12-21',sales:{net:100}}),false);
 assert.equal(o2.has('sales:2026-12-21'),true);
 assert.equal(o2.removeIf('sales:2026-12-21',{kind:'sales',date:'2026-12-21',sales:{net:200}}),true);
 assert.equal(o2.has('sales:2026-12-21'),false);
});
test('daily whatsapp report: sales, quantity-only shortage/surplus/waste, attendance manager only',()=>{
 const products=[{id:1,name:'طماطم',category:'خضار',unit:'كيلو'},{id:2,name:'فراخ',category:'بروتين',unit:'كيلو'}];
 const stock={1:{opening:10,incoming:0,waste:2,consumed:3,counted:3},2:{opening:5,incoming:5,waste:0,consumed:4,counted:8}};
 const base={date:'2026-12-21',products,stock,sales:{net:1000,takeaway:600,dinein:0,delivery:400,transactions:20,sushiPop:3,sushiBurger:1,appOrders:5},
   attendance:{1:{status:'حاضر'},2:{status:'غائب'}},employeesTotal:2};
 const mgr=L.dailyReport({...base,role:'manager'});
 assert.ok(mgr.includes('Net sales: 1000'));assert.ok(mgr.includes('App orders: 5'));
 assert.ok(mgr.includes('- طماطم: 2 كيلو')); // عجز 2 وويست 2 بالكمية
 assert.ok(mgr.includes('- فراخ: 2 كيلو')); // زيادة 2
 assert.ok(mgr.includes('الحضور: 1/2'));
 const team=L.dailyReport({...base,role:'team'});
 assert.equal(team.includes('الحضور'),false);
});
test('team stock only; supervisor majority without attendance/access/settings; manager full',()=>{
 assert.deepEqual(L.allowedTabs('team'),['stock']);
 assert.deepEqual(L.allowedTabs('supervisor'),['dash','stock','sales','alerts']);
 assert.deepEqual(L.allowedTabs('manager'),['dash','stock','sales','att','access','alerts','settings']);
 assert.equal(L.roleLabel('supervisor'),'مشرف فريق');
});

test('opening carries from previous day counted and overrides manual value',()=>{
 const stock={1:{opening:999,incoming:2},2:{opening:7}};
 L.carryOpening(stock,{1:{counted:12},2:{counted:''},3:{counted:4}});
 assert.equal(stock[1].opening,12);assert.equal(stock[1].incoming,2);
 assert.equal(stock[2].opening,7); // امبارح مش متجرد: منخترعش رقم
 assert.equal(stock[3].opening,4);
 const cloud={1:{opening:1}};
 L.carryOpening(cloud,[{product_id:1,counted:0},{product_id:2,counted:null}]);
 assert.equal(cloud[1].opening,0);assert.equal(cloud[2],undefined);
});

test('permissions field: only Kareem manager can change roles',()=>{
 const kareem={email:'kareemramadan132@gmail.com',role:'manager',status:'approved'};
 const tarek={email:'tarek@example.com',role:'manager',status:'approved'};
 assert.equal(L.canChangePermissions(kareem),true);
 assert.equal(L.canChangePermissions(tarek),false);
 assert.equal(L.canChangePermissions({...kareem,role:'supervisor'}),false);
 const users=[{id:'k',role:'manager',status:'approved'},{id:'t',role:'manager',status:'approved'},{id:'x',role:'team',status:'approved'}];
 assert.equal(L.validateRoleChange({actor:kareem,currentUserId:'k',targetId:'x',newRole:'supervisor',users}).ok,true);
 assert.equal(L.validateRoleChange({actor:tarek,currentUserId:'t',targetId:'x',newRole:'supervisor',users}).ok,false);
 assert.equal(L.validateRoleChange({actor:kareem,currentUserId:'k',targetId:'k',newRole:'team',users}).ok,false);
 assert.match(L.permissionsFor('manager'),/كل الصلاحيات/);
 assert.match(L.permissionsFor('team'),/الجرد والطلبية بس/);
});
