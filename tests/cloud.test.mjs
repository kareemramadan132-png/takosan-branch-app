// اختبارات عميل Supabase الحقيقي (www/supabase.js) بـ fetch/localStorage وهميين.
// مفيش أي نداء شبكة حقيقي ولا كتابة على Supabase الإنتاجي.
import test from 'node:test';import assert from 'node:assert';
import {readFileSync} from 'node:fs';import vm from 'node:vm';

const SRC=readFileSync(new URL('../www/supabase.js',import.meta.url),'utf8');

function resp(status,body){
 const text=typeof body==='string'?body:JSON.stringify(body??{});
 return {ok:status>=200&&status<300,status,
   json:async()=>JSON.parse(text||'{}'),text:async()=>text};
}
// handler(url, options, callNumber) -> resp أو يرمي (محاكاة أوفلاين)
function makeCloud(handler,seed={sb_token:'old-token',sb_refresh:'old-refresh'}){
 const store={...seed};const calls=[];
 const sandbox={console,
   localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v)},
     removeItem:k=>{delete store[k]}},
   navigator:{userAgent:'test',language:'ar',platform:'Web'},
   crypto:globalThis.crypto,
   APP_CONFIG:{supabaseUrl:'https://example.invalid',supabaseAnonKey:'anon-key',version:'1.0.4'},
   fetch:async(url,options={})=>{calls.push({url,options});
     return handler(url,options,calls.length)}};
 sandbox.window=sandbox;
 vm.createContext(sandbox);vm.runInContext(SRC,sandbox);
 return {Cloud:sandbox.Cloud,store,calls};
}
const isRefresh=u=>u.includes('grant_type=refresh_token');
const authOf=c=>c.options.headers.Authorization;

test('401 -> refresh with sb_refresh -> retry once with new token, tokens rotated',async()=>{
 const {Cloud,store,calls}=makeCloud(url=>{
   if(isRefresh(url))return resp(200,{access_token:'new-token',refresh_token:'new-refresh'});
   return calls.length===1?resp(401,{message:'JWT expired'}):resp(200,[{id:1}]);
 });
 const rows=await Cloud.loadProducts();
 assert.deepEqual(rows,[{id:1}]);
 assert.equal(calls.length,3); // أصلية + تجديد + إعادة
 assert.equal(JSON.parse(calls[1].options.body).refresh_token,'old-refresh');
 assert.equal(authOf(calls[0]),'Bearer old-token');
 assert.equal(authOf(calls[2]),'Bearer new-token');
 assert.equal(store.sb_token,'new-token');
 assert.equal(store.sb_refresh,'new-refresh');
});

test('concurrent 401s share a single refresh',async()=>{
 let refreshes=0;
 const {Cloud,calls}=makeCloud(url=>{
   if(isRefresh(url)){refreshes++;
     return resp(200,{access_token:'new-token',refresh_token:'new-refresh'});}
   const tok=calls[calls.length-1].options.headers.Authorization;
   return tok==='Bearer new-token'?resp(200,[]):resp(401,{message:'expired'});
 });
 await Promise.all([Cloud.loadProducts(),Cloud.loadEmployees(),Cloud.profile()]);
 assert.equal(refreshes,1);
});

test('refresh rejected (400) -> session cleared, Arabic message, callback, no retry',async()=>{
 let expired=0;
 const {Cloud,store,calls}=makeCloud(url=>{
   if(isRefresh(url))return resp(400,{error:'invalid_grant'});
   return resp(401,{message:'JWT expired'});
 });
 Cloud.onSessionExpired=()=>{expired++};
 await assert.rejects(()=>Cloud.loadProducts(),
   e=>e.code==='session_expired'&&/انتهت الجلسة/.test(e.message));
 assert.equal(expired,1);
 assert.equal(store.sb_token,undefined);
 assert.equal(store.sb_refresh,undefined);
 assert.equal(calls.length,2); // أصلية + تجديد بس، من غير إعادة للطلب
});

test('refresh network failure (offline) -> session kept, no logout',async()=>{
 let expired=0;
 const {Cloud,store}=makeCloud(url=>{
   if(isRefresh(url))throw new TypeError('Failed to fetch');
   return resp(401,{message:'JWT expired'});
 });
 Cloud.onSessionExpired=()=>{expired++};
 await assert.rejects(()=>Cloud.saveSales('2026-12-21',{net:100},'uid'),
   /Failed to fetch/);
 assert.equal(expired,0);
 assert.equal(store.sb_token,'old-token');
 assert.equal(store.sb_refresh,'old-refresh');
});

test('still 401 after refresh -> session expired, cleared once',async()=>{
 let expired=0;
 const {Cloud,store,calls}=makeCloud(url=>{
   if(isRefresh(url))return resp(200,{access_token:'new-token',refresh_token:'new-refresh'});
   return resp(401,{message:'nope'});
 });
 Cloud.onSessionExpired=()=>{expired++};
 await assert.rejects(()=>Cloud.loadStock('2026-12-21'),e=>e.code==='session_expired');
 assert.equal(expired,1);
 assert.equal(store.sb_token,undefined);
 assert.equal(calls.length,3); // أصلية + تجديد + إعادة واحدة بس
});

test('401 with no refresh token -> straight to session expired',async()=>{
 const {Cloud,store,calls}=makeCloud(()=>resp(401,{message:'expired'}),
   {sb_token:'old-token'});
 await assert.rejects(()=>Cloud.loadProducts(),e=>e.code==='session_expired');
 assert.equal(calls.length,1);
 assert.equal(store.sb_token,undefined);
});

test('login failure does not attempt refresh (auth path untouched)',async()=>{
 const {Cloud,calls}=makeCloud(()=>resp(400,{error:'invalid_grant'}));
 await assert.rejects(()=>Cloud.login('a@b.com','wrong'),/بيانات الدخول غلط/);
 assert.equal(calls.length,1);
 assert.ok(calls[0].url.includes('grant_type=password'));
});

test('non-401 errors pass through with status, no refresh',async()=>{
 const {Cloud,calls}=makeCloud(()=>resp(403,{message:'RLS denied'}));
 await assert.rejects(()=>Cloud.loadProducts(),
   e=>e.status===403&&/RLS denied/.test(e.message));
 assert.equal(calls.length,1);
});

test('write path (upsert) also refreshes and retries',async()=>{
 const {Cloud,calls}=makeCloud(url=>{
   if(isRefresh(url))return resp(200,{access_token:'new-token',refresh_token:'new-refresh'});
   return calls.length===1?resp(401,{}):resp(201,'');
 });
 assert.equal(await Cloud.saveStock('2026-12-21',5,{opening:1,counted:2},'uid'),true);
 assert.equal(calls.length,3);
 assert.equal(authOf(calls[2]),'Bearer new-token');
 assert.equal(JSON.parse(calls[2].options.body)[0].product_id,5);
});

test('saveStock sends order_shortage; falls back before migration',async()=>{
 let body;
 const ok=makeCloud((url,options)=>{body=JSON.parse(options.body);return resp(201,'')});
 await ok.Cloud.saveStock('2026-12-21',5,{incoming:10,orderShortage:2,counted:8},'uid');
 assert.equal(body[0].order_shortage,2);
 let calls=0;const bodies=[];
 const pre=makeCloud((url,options)=>{calls++;bodies.push(JSON.parse(options.body));
   return calls===1?resp(400,{code:'PGRST204',message:"Could not find the 'order_shortage' column"}):resp(201,'')});
 await pre.Cloud.saveStock('2026-12-21',5,{incoming:10,orderShortage:2,counted:8},'uid');
 assert.equal(calls,2);assert.equal('order_shortage' in bodies[1][0],false);
 assert.equal(bodies[1][0].counted,8);});
