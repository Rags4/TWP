import {products,requireThat} from '../web/core.js'
import {createHash} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
export function plan(now=new Date()){
 const ist=new Date(now.getTime()+19800000)
 const date=ist.toISOString().slice(0,10)
 const product=products[Math.floor(Date.parse(date)/86400000)%products.length]
 return {date,due:ist.getUTCHours()>=9,product,
  image:'Square photorealistic studio product photograph of a '+product.group+' product, '+product.name+
  '. '+['Wall mounted white RO water purifier with tap','Floor standing two tap water dispenser','Small electric reverse osmosis booster pump','Two white pleated water filter cartridges','Chrome gooseneck drinking water faucet'][product.family]+'. Pale aqua background, soft natural shadows. No text or people.',
  copy:'Write only a short Instagram caption in English for Tidewell '+product.name+', ₹'+product.retail+'. Include the exact product name and 3 relevant hashtags. No health claims or discounts.'}
}
export function validate(env){
 requireThat(env.ALLOW_PUBLISH==='yes','Publishing disabled')
 for(const k of ['GEMINI_KEY','GEMINI_MODEL','HF_TOKEN','HF_MODEL','CLOUDINARY_CLOUD','CLOUDINARY_KEY','CLOUDINARY_SECRET','GRAPH_VERSION','IG_USER_ID','IG_TOKEN'])requireThat(env[k],'Missing '+k)
 requireThat(/^v\d+\.\d+$/.test(env.GRAPH_VERSION)&&/^\d+$/.test(env.IG_USER_ID),'Check Graph version and Instagram ID')
}
export async function publish(job,env,request=fetch,pause=wait,record=async()=>{}){
 validate(env)
 async function call(url,options,final=false){
  for(let attempt=0;;attempt++){
   let response
   try{
    response=await request(url,{...options,redirect:'error',signal:AbortSignal.timeout(120000)})
   }catch(error){
    if(final||attempt>=2)throw error
   }
   if(response?.ok)return response
   if(response&&(final||attempt>=2||!(response.status===429||response.status>=500)))
    throw Error('Provider returned '+response.status)
   await pause(30000*(attempt+1))
  }
 }
 const post=async(url,body,headers={},final=false)=>{
  const r=await call(url,{method:'POST',headers,body},final)
  requireThat(r.ok,'Provider returned '+r.status)
  return r
 }
 const copy=await (await post('https://generativelanguage.googleapis.com/v1beta/models/'+env.GEMINI_MODEL+':generateContent',
  JSON.stringify({contents:[{parts:[{text:job.copy}]}]}),{'Content-Type':'application/json','x-goog-api-key':env.GEMINI_KEY})).json()
 const caption=copy.candidates?.[0]?.content?.parts?.[0]?.text?.trim()||''
 requireThat(caption.includes(job.product.name)&&caption.length<=2200&&new Set(caption.toLowerCase().match(/#[\p{L}\d_]+/gu)).size===3&&!/https?:|www\.|@|discount|\bcures?\b/i.test(caption),'Check generated caption')
 await record('image',{caption})
 const file=await (await post('https://router.huggingface.co/hf-inference/models/'+env.HF_MODEL,
  JSON.stringify({inputs:job.image,parameters:{width:1024,height:1024}}),
  {'Content-Type':'application/json',Authorization:'Bearer '+env.HF_TOKEN})).blob()
 requireThat(['image/png','image/jpeg','image/webp'].includes(file.type)&&file.size>0&&file.size<=10000000,'No image generated')
 await record('upload')
 const form=new FormData(),stamp=String(Math.floor(Date.now()/1000))
 form.set('file',file,'product.png')
 form.set('timestamp',stamp)
 form.set('api_key',env.CLOUDINARY_KEY)
 form.set('signature',createHash('sha256').update('timestamp='+stamp+env.CLOUDINARY_SECRET).digest('hex'))
 const asset=await (await post('https://api.cloudinary.com/v1_1/'+env.CLOUDINARY_CLOUD+'/image/upload',form)).json()
 requireThat(asset.secure_url?.startsWith('https://res.cloudinary.com/'),'Unexpected image URL')
 const image_url=asset.secure_url.replace('/upload/','/upload/c_fill,w_1080,h_1080,f_jpg,q_auto/')
 await record('container',{image_url})
 const graph='https://graph.facebook.com/'+env.GRAPH_VERSION+'/'
 const auth={Authorization:'Bearer '+env.IG_TOKEN}
 const send=async(path,data)=>(await post(graph+env.IG_USER_ID+path,new URLSearchParams(data),auth,path==='/media_publish')).json()
 const {id}=await send('/media',{image_url,caption})
 requireThat(id,'Missing media container')
 await record('processing',{container:id})
 for(let n=0;n<5;n++){
  await pause(60000)
  const res=await call(graph+id+'?fields=status_code',{headers:auth})
  requireThat(res.ok,'Container check failed')
  const {status_code}=await res.json()
  if(status_code==='FINISHED'){
   await record('publishing')
   const result=await send('/media_publish',{creation_id:id})
   requireThat(result.id,'Unknown publishing result')
   return result.id
  }
  requireThat(status_code==='IN_PROGRESS','Container unavailable')
 }
 throw Error('Container timed out')
}
