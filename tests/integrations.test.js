import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {deviceChange,notifier} from '../server/alerts.js'
import {pushClient} from '../web/push.js'
import {paymentFlow} from '../web/payment.js'
import {viewport,locate} from '../web/location.js'
import {products} from '../web/core.js'
import {art,imageCell} from '../web/art.js'

function memory(){
 const values=new Map()
 return {getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)}
}
function notifications(){
 const rows=new Map(),calls=[],warnings=[]
 const db={
  collection:table=>({doc:id=>({key:table+'/'+id,get:async()=>({data:()=>rows.get(table+'/'+id)})})}),
  runTransaction:fn=>fn({get:r=>r.get(),set:(r,v)=>rows.set(r.key,v),delete:r=>rows.delete(r.key)})
 }
 const env={ENABLE_NOTIFICATIONS:'yes',EMAILJS_PRIVATE:'fixture',EMAILJS_PUBLIC:'test',EMAILJS_SERVICE:'service',EMAILJS_TEMPLATE:'template',TEXTBEE_DEVICE:'device',TEXTBEE_KEY:'test'}
 const user={emailVerified:true,email:'user@example.test',phoneNumber:'+919876543210'}
 const deps={env,lookup:async()=>user,push:async data=>calls.push(data),warn:m=>warnings.push(m),
 request:async (url,opts)=>{calls.push({url,body:JSON.parse(opts.body)});return {ok:true}}}
 const send=()=>notifier(deps)(db,'a','Packed')
 return {rows,db,calls,warnings,deps,user,send}
}
const token='mock-device-identifier'
test('notifications require enablement, explicit opt-in and verified destinations',async()=>{
 const {db,calls,deps,user,send,rows}=notifications()
 await send()
 assert.equal(calls.length,0)
 rows.set('profiles/a',{notifications:{email:true,sms:true}})
 user.emailVerified=false;user.phoneNumber=null
 await send()
 assert.equal(calls.length,0)
 await deviceChange(db,'a',token)
 deps.env.ENABLE_NOTIFICATIONS='no'
 assert.deepEqual(await send(),[])
 assert.equal(calls.length,0)
})
test('FCM, EmailJS and TextBee requests use account destinations and redact push content',async()=>{
 const {db,calls,send,rows,user}=notifications()
 rows.set('profiles/a',{notifications:{email:true,sms:true},phone:'untrusted'})
 await deviceChange(db,'a',token)
 assert.deepEqual((await send()).map(x=>x.status),['accepted','accepted','accepted'])
 assert.equal(calls.find(c=>c.token).token,token)
 assert.doesNotMatch(calls.find(c=>c.token).notification.body,/Packed/)
 assert.deepEqual(calls.find(c=>c.url?.includes('emailjs')).body.template_params,{to_email:user.email,message:'Packed'})
 assert.deepEqual(calls.find(c=>c.url?.includes('textbee')).body.recipients,[user.phoneNumber])
})
test('device reassignment, logout, stale tokens and provider failures are isolated',async()=>{
 const {db,calls,send,rows,deps,warnings}=notifications()
 await deviceChange(db,'a',token)
 await deviceChange(db,'b',token)
 await send()
 assert.equal(calls.length,0)
 await deviceChange(db,'a',token,true)
 assert.ok(rows.has('devices/b'))
 await deviceChange(db,'a',token+'2')
 rows.set('profiles/a',{notifications:{email:true,sms:true}})
 deps.push=async()=>{throw {code:'messaging/registration-token-not-registered'}}
 deps.request=async url=>({ok:url.includes('textbee')})
 assert.deepEqual((await send()).map(x=>x.status),['failed','failed','accepted'])
 assert.equal(rows.has('devices/a'),false)
 assert.equal(warnings.length,2)
})
test('native push mock handles denied permissions, token refresh, listener cleanup and logout',async()=>{
 const handlers=new Map(),log=[]
 const plugin={checkPermissions:async()=>({receive:'granted'}),requestPermissions:async()=>({receive:'denied'}),
 addListener:async(k,f)=>{handlers.set(k,f);return {remove:()=>handlers.delete(k)}},
 register:async()=>handlers.get('registration')({value:token}),unregister:async()=>log.push('off')}
 const push=pushClient(plugin,()=> 'a',async (action,{token})=>log.push([action,token]),memory(),()=>{})
 await assert.rejects(push.enable(),/permission/)
 plugin.requestPermissions=plugin.checkPermissions
 await push.enable();await push.enable(true)
 assert.equal(handlers.size,3)
 await handlers.get('registration')({value:token+'2'})
 await push.disable()
 assert.deepEqual(log.slice(-2),[['unregister',token+'2'],'off'])
 assert.equal(handlers.size,0)
})
test('a lost verification response retries the same receipt without opening Checkout twice',async()=>{
 let opens=0,verified=0
 const pay=paymentFlow(async action=>{
  if(action==='checkout')return {key:'rzp_test_mock',order_id:'order_mock',currency:'INR'}
  if(++verified===1)throw Error('network')
  return {id:'order_mock'}
 },memory(),async()=>{opens++;return {razorpay_order_id:'order_mock'}})
 await assert.rejects(pay('a',{cart:{TW101:1}}),/pending/)
 await assert.rejects(pay('b',null),/No pending/)
 assert.equal((await pay('a',null)).id,'order_mock')
 assert.equal(opens,1)
})
test('checkout rejects non-test keys and mismatched gateway order',async()=>{
 for(const key of ['rzp_live_blocked','rzp_test_mock']){
  const pay=paymentFlow(async()=>({key,order_id:'order_mock',currency:'INR'}),memory(),async()=>({razorpay_order_id:'other'}))
  await assert.rejects(pay('a',{}),/gateway/)
 }
})
test('map tile coordinates wrap and clamp, GPS mock handles denial and success',()=>{
 for(const center of [[13.022,80.22],[90,180],[-90,-180]]){
  const {tiles,point}=viewport(center,15)
  assert.equal(tiles.length,9)
  assert.ok(tiles.every(([z,x,y])=>[x,y].every(i=>i>=0&&i<2**z)))
  const [lat,lon]=point(.5,.5)
  assert.ok(Math.abs(lat)<=90&&Math.abs(lon)<=180)
  if(center[0]===13.022)assert.ok(Math.abs(lat-center[0])<.01&&Math.abs(lon-center[1])<.01)
 }
 locate({getCurrentPosition:(ok,fail)=>fail()},assert.fail,m=>assert.match(m,/unavailable/))
 locate({getCurrentPosition:ok=>ok({coords:{latitude:1,longitude:2}})},(...coords)=>assert.deepEqual(coords,[1,2]),assert.fail)
})
test('all 55 SKUs select their product family in a 3 by 2 PNG',async()=>{
 const sheet=await readFile('web/products.png')
 assert.equal(sheet.readUInt32BE(16),1536)
 assert.equal(sheet.readUInt32BE(20),1024)
 for(const p of products){
  assert.ok(imageCell(p)===p.family||p.family===0&&imageCell(p)===5)
  assert.ok(art(p).includes(p.name))
 }
})

import {publicConfig} from '../scripts/config.js'
import {checkLogin} from '../web/account.js'
test('only Firebase admin claims authorize staff login, profile repair never creates admin',async()=>{
 const account=admin=>({uid:'user',getIdTokenResult:async()=>({claims:{admin}})})
 const profile=async()=>({exists:()=>true,data:()=>({role:'dealer'})})
 await checkLogin(account(true),'admin',assert.fail,assert.fail)
 await checkLogin(account(false),'dealer',profile,assert.fail)
 await assert.rejects(checkLogin(account(false),'admin',assert.fail,assert.fail),/matching/)
 await assert.rejects(checkLogin(account(false),'customer',profile,assert.fail),/matching/)
 await assert.rejects(checkLogin(account(true),'dealer',profile,assert.fail),/matching/)
 let registered
 await checkLogin(account(false),'customer',async()=>({exists:()=>false}),row=>{registered=row})
 assert.deepEqual(registered,{role:'customer',name:'Tidewell member'})
})
test('public build allowlist, private credentials and emulator separation',()=>{
 const config={apiKey:'fixture',appId:'demo',projectId:'demo'}
 const env={PUBLIC_FIREBASE:JSON.stringify(config),FIREBASE_SERVICE_ACCOUNT:'never ship'}
 assert.deepEqual(publicConfig(env),{...config,endpoint:''})
 assert.throws(()=>publicConfig({PUBLIC_FIREBASE:JSON.stringify({...config,private_key:'fixture'})}))
 assert.throws(()=>publicConfig({...env,PUBLIC_API_ORIGIN:'http://insecure.test'}))
 assert.throws(()=>publicConfig({VERCEL:'1'}))
 assert.throws(()=>publicConfig(env,true))
 assert.throws(()=>publicConfig({VERCEL:'1'},true))
 assert.equal(publicConfig({},true).projectId,'demo-tidewell')
 assert.equal(publicConfig({}),null)
})
