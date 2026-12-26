import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {initializeTestEnvironment} from '@firebase/rules-unit-testing'
import {doc,onSnapshot,collection} from 'firebase/firestore'
import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {createHandler} from '../server/handler.js'
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080'
function waitFor(ref,predicate){
 return new Promise((ok,no)=>{
  const timer=setTimeout(()=>{stop();no(Error('Snapshot timeout'))},12000)
  const stop=onSnapshot(ref,snap=>{
   if(predicate(snap)){clearTimeout(timer);stop();ok(snap)}
  },error=>{clearTimeout(timer);stop();no(error)})
 })
}
test('COD sync from both roles to admin and back via Firestore emulator',async()=>{
 const projectId='demo-tidewell'
 const env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8080,rules:await readFile('firestore.rules','utf8')}})
 const app=initializeApp({projectId})
 try{
  await env.clearFirestore()
  const db=getFirestore(app)
  const staff=env.authenticatedContext('staff',{admin:true}).firestore()
  const handle=createHandler({env:{},authenticate:async uid=>({db,user:{uid,email:uid+'@example.test',admin:uid==='staff'}}),alerts:async()=>{},request:assert.fail})
  async function call(uid,action,data){
   return handle({method:'POST',headers:{authorization:'Bearer '+uid},body:{action,data}},
   {status(code){this.code=code;return this},json(body){return {code:this.code,...body}}})
  }
  for(const role of ['customer','dealer']){
   const self=env.authenticatedContext(role).firestore()
   const payload={requestId:crypto.randomUUID(),name:'Test',cart:{TW101:2},street:'1 Oak',city:'Goa',country:'India',postalCode:'403001',phone:'9876543210',total:1,uid:'staff',paid:true}
   assert.equal((await call(role,'register',{name:'Test',role})).code,200)
   if(role==='dealer'){
    assert.equal((await call(role,'cod',payload)).code,400)
    assert.equal((await call('staff','status',{table:'profiles',id:role,status:'Approved'})).code,200)
   }
   const pending=waitFor(collection(staff,'orders'),snap=>snap.docs.some(d=>d.data().uid===role))
   const result=await call(role,'cod',payload)
   assert.equal(result.code,200)
   const rows=(await pending).docs.filter(d=>d.data().uid===role)
   assert.equal(rows.length,1)
   assert.equal(rows[0].id,result.id)
   assert.equal(rows[0].data().total,role==='dealer'?18088:23800)
   assert.equal(rows[0].data().paid,false)
   assert.deepEqual(await call(role,'cod',payload),result)
   assert.equal((await call(role,'cod',{...payload,city:'Paris'})).code,400)
   const change={table:'orders',id:result.id,status:'Packed'}
   assert.equal((await call(role,'status',change)).code,400)
   const update=waitFor(doc(self,'orders',result.id),snap=>snap.data()?.status==='Packed')
   assert.equal((await call('staff','status',change)).code,200)
   assert.equal((await update).id,result.id)
  }
 }finally{await env.cleanup();await deleteApp(app)}
})
