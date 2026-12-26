import {mkdir,writeFile,rename} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {resolve,join} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import {plan,publish,validate} from './campaign.js'

const directory=fileURLToPath(new URL('../.local/daily/',import.meta.url))
export async function tick({clock=()=>new Date(),env=process.env,dir=directory,request,pause}={}){
 const job=plan(clock())
 if(!job.due)return 'waiting'
 validate(env)
 await mkdir(dir,{recursive:true})
 const path=join(dir,job.date+'.json')
 const journal={date:job.date,sku:job.product.id,name:job.product.name,status:'started',events:[]}
 try{await writeFile(path,JSON.stringify(journal),{flag:'wx'})}
 catch(e){if(e.code==='EEXIST')return 'already attempted';throw e}
 async function record(status,fields={}){
  if(status==='publishing'&&plan(clock()).date!==job.date)throw Error('Day changed')
  Object.assign(journal,fields,{status})
  journal.events.push({status,at:clock().toISOString()})
  await writeFile(path+'.tmp',JSON.stringify(journal,null,2))
  await rename(path+'.tmp',path)
 }
 try{
  await record('caption')
  const id=await publish(job,env,request,pause,record)
  await record('published',{id})
  return 'published '+id
 }catch(e){
  const stage=journal.status
  await record(['publishing','published'].includes(stage)?'verify-with-instagram':'failed',{stage})
  throw e
 }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2)
 if(args.some(x=>!['--publish','--watch','--check'].includes(x))||
    (args.includes('--check')&&args.length!==1))throw Error('Check daily arguments')
 if(args.includes('--check')){
  validate({...process.env,ALLOW_PUBLISH:'yes'})
  console.log('Local configuration present. No network checks or posts.')
 }else if(!args.includes('--publish')){
  const {date,due,product,image,copy}=plan()
  console.log('Preview only',{date,due,sku:product.id,image,copy})
 }else{
  validate(process.env)
  const loop=args.includes('--watch')
  let previous
  do{
   try{
    const status=await tick()
    if(status!==previous)console.log(new Date().toISOString(),status)
    previous=status
   }catch{
    console.error('Daily run failed. Inspect the local journal and Instagram before recovery.')
    if(!loop)process.exitCode=1
   }
   if(loop)await sleep(60000)
  }while(loop)
 }
}
