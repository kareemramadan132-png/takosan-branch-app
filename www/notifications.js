// Local notifications: Capacitor plugin on Android, Web Notification fallback, in-app alerts always.
window.Notify={
 async permission(){
   try{const LN=window.Capacitor?.Plugins?.LocalNotifications;
     if(LN){const r=await LN.requestPermissions();return r.display==='granted'}
   }catch(e){}
   if('Notification' in window)return (await Notification.requestPermission())==='granted';
   return false;
 },
 async scheduleDaily(role){
   // تذكيرات يومية: فريق 22:00 إدخال أرقام، مدير 22:30 مراجعة + 09:00 أيام ناقصة
   const items=role==='manager'||role==='supervisor'
     ?[{id:101,h:22,m:30,t:'مراجعة الفرع',b:'راجع جرد ومبيعات وحضور النهاردة والعجز'},
       {id:102,h:9,m:0,t:'متابعة الفرع',b:'شوف لو فيه يوم ناقص تسجيل أو عجز محتاج طلبية'}]
     :[{id:201,h:22,m:0,t:'إدخال أرقام اليوم',b:'سجل الجرد والويست والمبيعات قبل القفل'},
       {id:202,h:12,m:0,t:'طلبية اليوم',b:'سجل الطلبية الواردة أول ما توصل'}];
   try{const LN=window.Capacitor?.Plugins?.LocalNotifications;
     if(LN){await LN.schedule({notifications:items.map(i=>{const d=new Date();d.setHours(i.h,i.m,0,0);
       if(d<new Date())d.setDate(d.getDate()+1);
       return{id:i.id,title:i.t,body:i.b,schedule:{at:d,every:'day',allowWhileIdle:true}}})});return true}
   }catch(e){}
   return false; // web: in-app alerts center covers it
 },
 async now(title,body){
   try{const LN=window.Capacitor?.Plugins?.LocalNotifications;
     if(LN){await LN.schedule({notifications:[{id:Date.now()%100000,title,body,schedule:{at:new Date(Date.now()+1000)}}]});return}
   }catch(e){}
   if('Notification' in window&&Notification.permission==='granted')new Notification(title,{body});
 }
};
