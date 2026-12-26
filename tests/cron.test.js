import test from 'node:test'
import assert from 'node:assert/strict'
import {createCron} from '../api/instagram.js'
function fixture(overrides={}){
 const env={...Object.fromEntries('GEMINI_KEY GEMINI_MODEL HF_TOKEN HF_MODEL CLOUDINARY_CLOUD CLOUDINARY_KEY CLOUDINARY_SECRET IG_TOKEN'.split(' ').map(k=>[k,'fixture'])),GRAPH_VERSION:'v23.0',IG_USER_ID:'123',ALLOW_PUBLISH:'yes',VERCEL_ENV:'production',CRON_SECRET:'test-only-authorization'}
 const data={}
 const ref={
  async create(fields){if(data.date)throw Object.assign(Error(),{code:6});Object.assign(data,fields)},
  async update(fields){Object.assign(data,fields)}
 }
 const cron=createCron({env,clock:()=>new Date('2026-12-24T04:00Z'),services:()=>({db:{doc(path){assert.equal(path,'instagramRuns/2026-12-24');return ref}}}),run:async()=> '123',...overrides})
 const call=(authorization='Bearer test-only-authorization',method='GET')=>cron({method,headers:{authorization}},
  {setHeader(){},status(code){return {json:({status})=>[code,status]}}})
 return {env,data,call}
}
test('cron denies unauthenticated and disabled runs before claiming',async()=>{
 const {env,data,call}=fixture()
 assert.equal((await call(''))[0],401)
 assert.equal((await call(undefined,'POST'))[0],405)
 env.VERCEL_ENV='preview'
 assert.equal((await call())[1],'disabled')
 env.VERCEL_ENV='production'
 delete env.ALLOW_PUBLISH
 assert.equal((await call())[1],'disabled')
 delete env.CRON_SECRET
 assert.equal((await call())[0],401)
 assert.deepEqual(data,{})
})
test('concurrent cron calls claim only one Firestore document',async()=>{
 const {call,data}=fixture()
 assert.deepEqual((await Promise.all([call(),call()])).map(x=>x[1]).sort(),['published','reserved'])
 assert.equal(data.id,'123')
})
test('ambiguous publish remains reserved without exposing errors',async()=>{
 const {call,data}=fixture({run:async(j,e,r,p,record)=>{await record('publishing');throw Error('private')}})
 assert.deepEqual(await call(),[500,'failed'])
 assert.equal(data.status,'verify-with-instagram')
 assert.equal((await call())[1],'reserved')
 assert.ok(!JSON.stringify(data).includes('private'))
})
test('missing provider settings and early calls do not reserve a day',async()=>{
 const {env,call,data}=fixture()
 delete env.HF_TOKEN
 assert.equal((await call())[0],500)
 assert.deepEqual(data,{})
 assert.equal((await fixture({clock:()=>new Date('2026-12-24T02:00Z')}).call())[1],'early')
})
