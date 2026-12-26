import {timingSafeEqual} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {adminServices} from '../server/admin.js'
import {plan,publish,validate} from '../scripts/campaign.js'

export function createCron({env=process.env,services=adminServices,clock=()=>new Date(),run=publish}={}){
 return async (req,res)=>{
  res.setHeader('Cache-Control','private, no-store')
  const reply=(code,status)=>res.status(code).json({status})
  if(req.method!=='GET')return reply(405,'method')
  const secret=env.CRON_SECRET
  const token=Buffer.from(String(req.headers.authorization||''))
  const expected=Buffer.from('Bearer '+secret)
  if(!secret||secret.length<16||token.length!==expected.length||!timingSafeEqual(token,expected))
   return reply(401,'unauthorized')
  if(env.ALLOW_PUBLISH!=='yes'||env.VERCEL_ENV!=='production')return reply(200,'disabled')
  const job=plan(clock())
  if(!job.due)return reply(200,'early')
  let ref,claimed=false,stage='caption'
  const deadline=Date.now()+265000
  const budget=()=>{
   const left=deadline-Date.now()
   if(left<1000)throw Error('Deadline')
   return left
  }
  const request=(url,options)=>fetch(url,{...options,signal:AbortSignal.any([options.signal,AbortSignal.timeout(budget())])})
  const pause=ms=>{
   if(ms+5000>budget())throw Error('Deadline')
   return wait(ms)
  }
  try{
   validate(env)
   ref=services(env).db.doc('instagramRuns/'+job.date)
   try{
    await ref.create({date:job.date,sku:job.product.id,status:stage,startedAt:clock()})
    claimed=true
   }catch(e){
    if(e.code===6||e.code==='already-exists')return reply(200,'reserved')
    throw e
   }
   const record=async(status,fields={})=>{
    if(status==='publishing'&&(budget()<20000||plan(clock()).date!==job.date))throw Error('Unsafe publish window')
    await ref.update({...fields,status,updatedAt:clock()})
    stage=status
   }
   const id=await run(job,env,request,pause,record)
   await record('published',{id})
   return reply(200,'published')
  }catch{
   if(claimed)await ref.update({status:stage==='publishing'?'verify-with-instagram':'failed',stage,updatedAt:clock()}).catch(()=>{})
   return reply(500,'failed')
  }
 }
}
export default createCron()
