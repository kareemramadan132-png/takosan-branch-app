import test from 'node:test';import assert from 'node:assert';
import {createRequire} from 'module';const L=createRequire(import.meta.url)('../www/logic.js');
test('shortage quantity only',()=>{
 const r={opening:10,incoming:10,waste:1,consumed:5,counted:12};
 assert.equal(L.expected(r),14);assert.equal(L.diff(r),-2);assert.equal(L.status(r),'عجز');});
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
