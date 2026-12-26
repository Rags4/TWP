import {createHash} from 'node:crypto'
import {field} from '../web/core.js'
const tokenKey=token=>createHash('sha256').update(token).digest('hex')

// One active installation per user. A new account on a shared device takes ownership.
export async function deviceChange(db,uid,raw,remove=false){
 const token=field(raw,16,4096)
 const device=db.collection('devices').doc(uid)
 const owner=db.collection('pushOwners').doc(tokenKey(token))
 await db.runTransaction(async tx=>{
  const current=(await tx.get(device)).data()
  const bound=(await tx.get(owner)).data()
  if(remove){
   if(current?.token===token)tx.delete(device)
   if(bound?.uid===uid)tx.delete(owner)
   return
  }
  if(current?.token&&current.token!==token){
   const prior=db.collection('pushOwners').doc(tokenKey(current.token))
   if((await tx.get(prior)).data()?.uid===uid)tx.delete(prior)
  }
  tx.set(device,{token,updated:Date.now()})
  tx.set(owner,{uid})
 })
}

export function notifier({env,lookup,push,request=fetch,warn=console.warn}){
 return async function alerts(db,uid,message){
  if(env.ENABLE_NOTIFICATIONS!=='yes')return []
  const jobs=[]
  function run(channel,work){
   jobs.push(Promise.resolve().then(work).then(sent=>({channel,status:sent?'accepted':'skipped'}),()=>{
    warn(channel+' notification failed')
    return {channel,status:'failed'}
   }))
  }
  async function post(url,body,headers={}){
   const response=await request(url,{method:'POST',signal:AbortSignal.timeout(6000),
    headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
   if(!response.ok)throw Error('Provider rejected request')
   return true
  }
  run('FCM',async()=>{
   const device=(await db.collection('devices').doc(uid).get()).data()
   if(!device?.token)return false
   const owner=(await db.collection('pushOwners').doc(tokenKey(device.token)).get()).data()
   if(owner?.uid!==uid)return false
   try{
    await push({token:device.token,notification:{title:'Tidewell',body:'There is an update to your account. Open Tidewell for details.'}})
    return true
   }catch(error){
    if(['messaging/registration-token-not-registered','messaging/invalid-registration-token'].includes(error.code))
     await deviceChange(db,uid,device.token,true)
    throw error
   }
  })
  const recipient=async()=>{
   const prefs=(await db.collection('profiles').doc(uid).get()).data()?.notifications
   if(!prefs?.email&&!prefs?.sms)return {}
   const user=await lookup(uid)
   return user.disabled?{}:{user,prefs}
  }
  const contact=recipient()
  run('EmailJS',async()=>{
   const {user,prefs}=await contact
   if(!prefs?.email||!user.emailVerified||!user.email)return false
   if(!env.EMAILJS_PRIVATE||!env.EMAILJS_PUBLIC||!env.EMAILJS_SERVICE||!env.EMAILJS_TEMPLATE)throw Error()
   return post('https://api.emailjs.com/api/v1.0/email/send',{
    service_id:env.EMAILJS_SERVICE,template_id:env.EMAILJS_TEMPLATE,user_id:env.EMAILJS_PUBLIC,
    accessToken:env.EMAILJS_PRIVATE,template_params:{to_email:user.email,message}
   })
  })
  run('TextBee',async()=>{
   const {user,prefs}=await contact
   if(!prefs?.sms||!user.phoneNumber)return false
   if(!env.TEXTBEE_KEY||!env.TEXTBEE_DEVICE)throw Error()
   return post('https://api.textbee.dev/api/v1/gateway/devices/'+encodeURIComponent(env.TEXTBEE_DEVICE)+'/send-sms',
    {recipients:[user.phoneNumber],message},{'x-api-key':env.TEXTBEE_KEY})
  })
  return Promise.all(jobs)
 }
}
