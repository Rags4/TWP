import test from 'node:test'
import assert from 'node:assert/strict'
import {plan,publish} from '../scripts/campaign.js'
const env=Object.fromEntries('GEMINI_KEY GEMINI_MODEL HF_TOKEN HF_MODEL CLOUDINARY_CLOUD CLOUDINARY_KEY CLOUDINARY_SECRET GRAPH_VERSION IG_USER_ID IG_TOKEN ALLOW_PUBLISH'.split(' ').map(k=>[k,'yes']))
Object.assign(env,{GRAPH_VERSION:'v23.0',IG_USER_ID:'123'})
test('09:00 India time and rotation through all 55 products',()=>{
 const start=Date.parse('2026-12-24T03:30Z')
 assert.equal(plan(new Date(start-1)).due,false)
 assert.equal(plan(new Date(start)).due,true)
 assert.equal(new Set(Array.from({length:55},(_,i)=>plan(new Date(start+86400000*i)).product.id)).size,55)
})
test('no provider access without explicit switch',async()=>{
 let calls=0
 await assert.rejects(publish(plan(),{},()=>calls++),/disabled/)
 assert.equal(calls,0)
})
test('mock AI image and caption to hosted JPEG, wait and publish once',async()=>{
 const job=plan(),caption=job.product.name+' #water #home #parts'
 const replies=[{candidates:[{content:{parts:[{text:caption}]}}]},new Blob(['mock'],{type:'image/png'}),{secure_url:'https://res.cloudinary.com/example/upload/demo.png'},{id:'container'},{status_code:'IN_PROGRESS'},{status_code:'FINISHED'},{id:'post'}]
 const calls=[]
 const request=async (url,options)=>{
  calls.push({url,options})
  const value=replies.shift()
  return value instanceof Blob?new Response(value):Response.json(value)
 }
 assert.equal(await publish(job,env,request,async()=>{}),'post')
 assert.equal(calls.length,7)
 assert.equal(calls[3].options.body.get('caption'),caption)
 assert.match(calls[3].options.body.get('image_url'),/f_jpg/)
 assert.equal(calls[6].options.body.get('creation_id'),'container')
})

import {tick} from '../scripts/daily.js'
import {mkdir,mkdtemp,readFile,readdir} from 'node:fs/promises'
async function fixture(t){
 await mkdir('.local',{recursive:true})
 const dir=await mkdtemp('.local/test-ig-')
 const clock=()=>new Date('2026-12-24T03:30Z')
 const caption=plan(clock()).product.name+' #Tidewell #Water #Home'
 const calls=[]
 const request=async(url,options)=>{
  calls.push(url)
  assert.ok(options.signal)
  if(url.includes('generateContent'))return Response.json({candidates:[{content:{parts:[{text:caption}]}}]})
  if(url.includes('huggingface'))return new Response(new Blob(['fixture'],{type:'image/png'}))
  if(url.includes('cloudinary'))return Response.json({secure_url:'https://res.cloudinary.com/example/image/upload/a.png'})
  if(url.endsWith('/media'))return Response.json({id:'123'})
  if(url.includes('status_code'))return Response.json({status_code:'FINISHED'})
  if(url.endsWith('/media_publish'))return Response.json({id:'456'})
  throw Error('Unexpected URL')
 }
 return {dir,clock,calls,env:{...env,IG_TOKEN:'fixture-secret'},request,pause:async()=>{},
  read:async()=>JSON.parse(await readFile(dir+'/2026-12-24.json','utf8'))}
}
test('early and unconfigured workers leave the day available',async t=>{
 const f=await fixture(t)
 assert.equal(await tick({...f,clock:()=>new Date('2026-12-24T03:29Z')}),'waiting')
 await assert.rejects(tick({...f,env:{...env,HF_TOKEN:''}}),/HF_TOKEN/)
 assert.deepEqual(await readdir(f.dir),[])
 assert.equal(f.calls.length,0)
})
test('concurrent workers and restart publish once with a redacted journal',async t=>{
 const f=await fixture(t)
 assert.deepEqual((await Promise.all([tick(f),tick(f)])).sort(),['already attempted','published 456'])
 assert.equal(await tick(f),'already attempted')
 assert.equal(f.calls.length,6)
 const j=await f.read()
 assert.equal(j.id,'456')
 assert.equal(j.status,'published')
 assert.match(j.caption,/#Tidewell/)
 assert.ok(!JSON.stringify(j).includes(f.env.IG_TOKEN))
})
test('retry transient generation failure before publishing',async t=>{
 const f=await fixture(t)
 let first=true
 assert.equal(await tick({...f,request:async(...args)=>{
  if(first){first=false;return new Response('',{status:503})}
  return f.request(...args)
 }}),'published 456')
})
test('lost publish response is never retried',async t=>{
 const f=await fixture(t)
 let posts=0
 await assert.rejects(tick({...f,request:async(url,o)=>{
  if(url.endsWith('/media_publish')){posts++;throw Error('timeout')}
  return f.request(url,o)
 }}),/timeout/)
 assert.equal(await tick(f),'already attempted')
 assert.equal(posts,1)
 assert.equal((await f.read()).status,'verify-with-instagram')
})
test('reject repeated tags, fake image content type and failed container',async t=>{
 const f=await fixture(t)
 for(const [match,value,reason] of [
  ['generateContent',{candidates:[{content:{parts:[{text:plan(f.clock()).product.name+' #a #a #a'}]}}]},/caption/],
  ['huggingface',{error:true},/image/],['status_code',{status_code:'ERROR'},/Container/]
 ])await assert.rejects(publish(plan(f.clock()),env,(url,o)=>url.includes(match)?Response.json(value):f.request(url,o),f.pause),reason)
 assert.ok(!f.calls.some(url=>url.endsWith('/media_publish')))
})
test('a delayed container cannot publish on the next India date',async t=>{
 const f=await fixture(t)
 let now=f.clock()
 await assert.rejects(tick({...f,clock:()=>now,pause:async()=>{now=new Date('2026-12-24T18:30Z')}}),/Day changed/)
 assert.equal((await f.read()).status,'failed')
 assert.ok(!f.calls.some(url=>url.endsWith('/media_publish')))
})
