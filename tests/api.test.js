import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {createHandler} from '../server/handler.js'
function fixture(overrides={}){
 const records=new Map(),messages=[],requests=[]
 const db={
  collection:table=>({doc:(id='generated')=>{
   const key=table+'/'+id
   return {id,get:async()=>({exists:records.has(key),data:()=>records.get(key)}),
    create:value=>{assert.equal(records.has(key),false);records.set(key,value)},
    update:value=>records.set(key,{...records.get(key),...value})}
  }}),
  runTransaction:async fn=>fn({get:ref=>ref.get(),create:(ref,row)=>ref.create(row),update:(ref,row)=>ref.update(row)})
 }
 const env={RAZORPAY_KEY:'rzp_test_fixture',RAZORPAY_SECRET:'fixture'}
 const handler=createHandler({env,authenticate:async token=>{
  if(!token)throw Error()
  return {db,user:{...overrides.claims,uid:token,admin:token==='staff',email:'sample@example.test'}}
 },alerts:async (_,uid,message)=>messages.push({uid,message}),request:async (url,options)=>{
  requests.push({url,options})
  if(overrides.request)return overrides.request(url,options)
  return Response.json(options.method==='POST'?{...JSON.parse(options.body),id:'order_mock'}:
  {id:'pay_mock',order_id:'order_mock',amount:1190000,status:'captured',currency:'INR',...overrides.payment})
 }})
 async function call(token,action,data){
  const res={status(code){this.code=code;return this},json(body){return {code:this.code,body}}}
  return handler({method:'POST',headers:{authorization:'Bearer '+token},body:{action,data}},res)
 }
 return {call,records,messages,requests,env}
}
const cart={requestId:'12345678-0000-0000-0000-123456789abc',cart:{TW101:1},phone:'9876543210',street:'10 Lake Road',city:'Chennai',country:'India',postalCode:'600015',total:1}
test('API blocks missing identity, self approval, and pending wholesale payment',async()=>{
 const {call,requests}=fixture()
 const account={role:'dealer',name:'Bay'}
 assert.equal((await call('','register',account)).code,400)
 assert.equal((await call('d','register',{...account,role:'admin'})).code,400)
 assert.equal((await call('d','register',account)).code,200)
 const approval={table:'profiles',id:'d',status:'Approved'}
 assert.equal((await call('d','status',approval)).code,400)
 assert.equal((await call('d','checkout',cart)).code,400)
 assert.equal(requests.length,0)
 assert.equal((await call('staff','status',approval)).code,200)
 assert.equal((await call('d','checkout',cart)).body.amount,904400)
})
test('API binds payment to buyer, checks signature, and saves one captured order on replay',async()=>{
 const {call,records,messages}=fixture()
 await call('c','register',{name:'Meena',role:'customer'})
 assert.equal((await call('c','checkout',cart)).body.amount,1190000)
 const receipt={razorpay_order_id:'order_mock',razorpay_payment_id:'pay_mock',razorpay_signature:'0'.repeat(64)}
 assert.equal((await call('c','verify',receipt)).code,400)
 receipt.razorpay_signature=createHmac('sha256','fixture').update('order_mock|pay_mock').digest('hex')
 assert.equal((await call('other','verify',receipt)).code,400)
 assert.equal(records.has('orders/order_mock'),false)
 for(let i=0;i<2;i++)assert.equal((await call('c','verify',receipt)).body.id,'order_mock')
 assert.equal(records.get('orders/order_mock').total,11900)
 assert.equal(messages.length,1)
})

import {addresses,invalid,legacy} from './addresses.js'
for(const role of ['customer','dealer']){
 async function setup(){
  const f=fixture()
  await f.call(role,'register',{role,name:'Test'})
  if(role==='dealer')await f.call('staff','status',{table:'profiles',id:role,status:'Approved'})
  return f
 }
 test(role+' API validates each checkout address before gateway access',async()=>{
  for(const address of addresses){
   const {call,records}=await setup()
   assert.equal((await call(role,'checkout',{...cart,...address,address:'ignore me'})).code,200)
   const row=records.get('drafts/order_mock')
   for(const [key,value] of Object.entries(address))assert.equal(row[key],value)
   assert.equal(row.address,[address.street,address.city,address.postalCode,address.country].join(', '))
  }
  const {call,requests}=await setup()
  for(const extra of [...invalid,{country:'unknown'},{country:'Japan',postalCode:'75001'}])
   assert.equal((await call(role,'checkout',{...cart,...extra})).code,400)
  assert.equal(requests.length,0)
 })
 test(role+' API date boundary and calendar validity',async()=>{
  for(const [date,code] of [['1999-12-31',400],['',400],['2000-01-01',200],['2000-02-29',200],['2025-02-29',400],['2025-12-31',200],['2030-02-28',200]]){
   const {call,records}=await setup()
   assert.equal((await call(role,'service',{...cart,date,kind:'Repair'})).code,code,date)
   assert.equal(records.get('services/generated')?.date,code===200?date:undefined)
  }
 })
 test(role+' API preserves legacy profile and order without accepting unstructured new checkout',async()=>{
  const {call,records}=await setup()
  records.get('profiles/'+role).address=legacy
  records.set('orders/old',{address:legacy,uid:role})
  assert.equal((await call(role,'profile',{name:'Updated'})).code,200)
  assert.equal((await call(role,'checkout',{cart:cart.cart,phone:cart.phone,address:legacy})).code,400)
  assert.equal((await call(role,'checkout',cart)).code,200)
  assert.equal(records.get('profiles/'+role).address,legacy)
  assert.deepEqual(records.get('orders/old'),{address:legacy,uid:role})
 })
}
test('checkout retry returns one order and rejects repricing or replay with a different cart',async()=>{
 const {call,requests}=fixture()
 await call('c','register',{role:'customer',name:'Test'})
 const first=await call('c','checkout',cart)
 assert.equal(first.body.amount,1190000)
 assert.deepEqual(await call('c','checkout',cart),first)
 assert.equal((await call('c','checkout',{...cart,cart:{TW101:2}})).code,400)
 assert.equal(requests.length,1)
})
test('reject unsafe key and gateway creation errors without writing drafts',async()=>{
 for(const mode of ['live','network','amount']){
  const {call,requests,env,records}=fixture({request:async()=>mode==='network'?new Response(null,{status:503}):Response.json({id:'order_mock',amount:1,currency:'INR'})})
  if(mode==='live')env.RAZORPAY_KEY='rzp_live_blocked'
  await call('c','register',{role:'customer',name:'Test'})
  assert.equal((await call('c','checkout',cart)).code,400)
  assert.equal(requests.length,mode==='live'?0:1)
  assert.equal(records.has('drafts/order_mock'),false)
 }
})
test('mismatched order, payment ID, currency, amount or uncaptured payment cannot fulfill',async()=>{
 for(const payment of [{order_id:'order_other'},{id:'pay_else'},{amount:1},{currency:'USD'},{status:'authorized'}]){
  const {call,records,messages}=fixture({payment})
  await call('c','register',{role:'customer',name:'Test'})
  await call('c','checkout',cart)
  const sig=createHmac('sha256','fixture').update('order_mock|pay_mock').digest('hex')
  assert.equal((await call('c','verify',{razorpay_order_id:'order_mock',razorpay_payment_id:'pay_mock',razorpay_signature:sig})).code,400)
  assert.equal(records.has('orders/order_mock'),false)
  assert.equal(messages.length,0)
 }
})
test('verified account claims gate preferences and profile changes cannot promote users',async()=>{
 for(const verified of [true,false]){
  const {call,records}=fixture({claims:verified?{email_verified:true,phone_number:'+919876543210'}:{}})
  await call('c','register',{role:'customer',name:'Test'})
  await call('c','profile',{role:'admin',name:'Updated'})
  assert.equal(records.get('profiles/c').role,'customer')
  assert.equal((await call('c','preferences',{email:true,sms:true})).code,verified?200:400)
  assert.equal((await call('c','preferences',{email:false,sms:false})).code,200)
  assert.deepEqual(records.get('profiles/c').notifications,{email:false,sms:false})
 }
})
