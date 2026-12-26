import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing'
import {getDoc,setDoc,doc,getDocs,collection,query,where} from 'firebase/firestore'
test('Firestore ownership, admin reads, private data and server-only writes',async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-tidewell',firestore:{
  host:'127.0.0.1',port:8080,rules:await readFile('firestore.rules','utf8')
 }})
 try{
  const owner=env.authenticatedContext('owner').firestore()
  const other=env.authenticatedContext('other').firestore()
  const staff=env.authenticatedContext('staff',{admin:true}).firestore()
  const guest=env.unauthenticatedContext().firestore()
  await env.withSecurityRulesDisabled(async context=>{
   const db=context.firestore()
   await setDoc(doc(db,'appConfig/backend'),{origin:'https://example.vercel.app'})
   for(const table of ['profiles','orders','services','devices','drafts','pushOwners','checkoutAttempts'])
    await setDoc(doc(db,table,'owner'),{uid:'owner'})
  })
  await assertFails(getDoc(doc(guest,'appConfig/backend')))
  for(const db of [owner,other,staff]){
   await assertSucceeds(getDoc(doc(db,'appConfig/backend')))
   await assertFails(getDoc(doc(db,'appConfig/other')))
   await assertFails(getDocs(collection(db,'appConfig')))
   await assertFails(setDoc(doc(db,'appConfig/backend'),{origin:'https://other.vercel.app'}))
  }
  for(const table of ['profiles','orders','services']){
   await assertSucceeds(getDoc(doc(owner,table,'owner')))
   for(const db of [guest,other])await assertFails(getDoc(doc(db,table,'owner')))
   await assertFails(getDocs(collection(owner,table)))
   await assertSucceeds(getDocs(collection(staff,table)))
   for(const db of [owner,staff])await assertFails(setDoc(doc(db,table,'owner'),{role:'admin'}))
   if(table!=='profiles')await assertSucceeds(getDocs(query(collection(owner,table),where('uid','==','owner'))))
  }
  for(const table of ['devices','drafts','pushOwners','checkoutAttempts'])
   for(const db of [owner,staff])await assertFails(getDoc(doc(db,table,'owner')))
 }finally{await env.cleanup()}
})
