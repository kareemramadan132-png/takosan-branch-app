// Minimal Supabase REST/Auth client (no SDK dependency). Active only when config filled.
window.Cloud={
 get on(){return !!(window.APP_CONFIG.supabaseUrl&&window.APP_CONFIG.supabaseAnonKey)},
 token(){return localStorage.getItem('sb_token')||''},
 async login(email,password){
   const r=await fetch(APP_CONFIG.supabaseUrl+'/auth/v1/token?grant_type=password',{method:'POST',
     headers:{apikey:APP_CONFIG.supabaseAnonKey,'Content-Type':'application/json'},
     body:JSON.stringify({email,password})});
   if(!r.ok)throw new Error('بيانات الدخول غلط');
   const d=await r.json();localStorage.setItem('sb_token',d.access_token);return d.user;
 },
 async role(){
   const r=await this.get('profiles?select=role,full_name');return r[0]||{role:'team'};
 },
 async get(path){
   const r=await fetch(APP_CONFIG.supabaseUrl+'/rest/v1/'+path,{headers:{
     apikey:APP_CONFIG.supabaseAnonKey,Authorization:'Bearer '+(this.token()||APP_CONFIG.supabaseAnonKey)}});
   if(!r.ok)throw new Error(await r.text());return r.json();
 },
 async upsert(table,rows,onConflict){
   const r=await fetch(APP_CONFIG.supabaseUrl+'/rest/v1/'+table+'?on_conflict='+onConflict,{method:'POST',
     headers:{apikey:APP_CONFIG.supabaseAnonKey,Authorization:'Bearer '+this.token(),
       'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},
     body:JSON.stringify(rows)});
   if(!r.ok)throw new Error(await r.text());return true;
 }
};
