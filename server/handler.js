import {deviceChange} from './alerts.js'
import {createHash,createHmac,timingSafeEqual} from 'node:crypto'
import {order,service,transition,requireThat,field,buyer} from '../web/core.js'
export function createHandler({env,authenticate,alerts,request=fetch}){
async function razor(path,body){
 requireThat(env.RAZORPAY_KEY?.startsWith('rzp_test_')&&env.RAZORPAY_SECRET,'Test gateway unavailable')
 const response=await request('https://api.razorpay.com/v1/'+path,{
  signal:AbortSignal.timeout(8000),method:body?'POST':'GET',headers:{Authorization:'Basic '+Buffer.from(env.RAZORPAY_KEY+':'+env.RAZORPAY_SECRET).toString('base64'),'Content-Type':'application/json'},
  body:body?JSON.stringify(body):undefined
 })
 requireThat(response.ok,'Gateway request unsuccessful')
 return response.json()
}
return async function handler(req,res){
 const origin=req.headers.origin
 if(origin && (origin==='https://localhost'||origin===env.WEB_ORIGIN)){
  if(origin)res.setHeader('Access-Control-Allow-Origin',origin)
  res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type')
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS')
 }
 if(req.method==='OPTIONS')return res.status(204).end()
 if(req.method!=='POST')return res.status(405).json({error:'POST required'})
 try{
  const match=/^Bearer ([^\s]+)$/.exec(req.headers.authorization||'')
  requireThat(match)
  const {db,user}=await authenticate(match[1])
  const uid=user.uid,profile=db.collection('profiles').doc(uid)
  const {action,data}=req.body
  let notice,result={}
  if(action==='register'){
   requireThat(['customer','dealer'].includes(data.role)&&!user.admin)
   await profile.create({name:field(data.name,2,60),email:user.email,role:data.role,status:data.role==='dealer'?'Pending':'Active',created:Date.now()})
  }else if(action==='profile'){
   await profile.update({name:field(data.name,2,60)})
  }else if(action==='preferences'){
   requireThat(typeof data.email==='boolean'&&typeof data.sms==='boolean')
   requireThat(!data.email||user.email_verified===true)
   requireThat(!data.sms||!!user.phone_number)
   await profile.update({notifications:{email:data.email,sms:data.sms}})
  }else if(action==='token'||action==='unregister'){
   await deviceChange(db,uid,data.token,action==='unregister')
  }else if(action==='status'){
   const {table,id,status}=data
   requireThat(user.admin===true&&['profiles','orders','services'].includes(table)&&/^[\w-]+$/.test(id))
   const ref=db.collection(table).doc(id)
   await db.runTransaction(async tx=>{
    const row=(await tx.get(ref)).data()
    tx.update(ref,transition(table,row,status))
    notice=[table==='profiles'?id:row.uid,table+' · '+status]
   })
  }else if(action==='service'){
   const ref=db.collection('services').doc()
   await db.runTransaction(async tx=>{
    const booking=service((await tx.get(profile)).data(),data)
    tx.create(ref,{...booking,uid,created:Date.now()})
   })
   result={id:ref.id};notice=[uid,'Service requested for '+data.date]
  }else if(action==='cod'){
   requireThat(typeof data.requestId==='string'&&/^[a-f0-9-]{36}$/.test(data.requestId))
   const id='cod_'+createHash('sha256').update(uid+'|'+data.requestId).digest('hex').slice(0,32)
   const target=db.collection('orders').doc(id)
   const created=await db.runTransaction(async tx=>{
    const draft=order((await tx.get(profile)).data(),data)
    const fingerprint=createHash('sha256').update(JSON.stringify(draft)).digest('hex')
    const prior=(await tx.get(target)).data()
    if(prior){
     requireThat(prior.uid===uid&&prior.fingerprint===fingerprint)
     return false
    }
    tx.create(target,{...draft,uid,created:Date.now(),fingerprint,payment:'Cash on delivery',paid:false})
    return true
   })
   result={id}
   if(created)notice=[uid,'Cash on delivery order '+id+' confirmed']
  }else if(action==='checkout'){
   const draft=order((await profile.get()).data(),data)
   requireThat(env.RAZORPAY_KEY?.startsWith('rzp_test_')&&env.RAZORPAY_SECRET)
   requireThat(typeof data.requestId==='string'&&/^[a-f0-9-]{36}$/.test(data.requestId))
   const attempt=db.collection('checkoutAttempts').doc(uid+'_'+data.requestId)
   const fingerprint=createHash('sha256').update(JSON.stringify(draft)).digest('hex')
   const amount=draft.total*100
   const cached=await db.runTransaction(async tx=>{
    const prior=(await tx.get(attempt)).data()
    if(prior){
     requireThat(prior.fingerprint===fingerprint&&prior.orderId)
     requireThat(!(await tx.get(db.collection('orders').doc(prior.orderId))).exists)
     return prior.orderId
    }
    tx.create(attempt,{uid,fingerprint,created:Date.now()})
    return null
   })
   let orderId=cached
   if(!orderId){
    const payment=await razor('orders',{amount,currency:'INR',receipt:data.requestId})
    requireThat(/^order_\w+$/.test(payment.id)&&payment.amount===amount&&payment.currency==='INR')
    orderId=payment.id
    await db.runTransaction(async tx=>{
     tx.create(db.collection('drafts').doc(orderId),{...draft,uid,created:Date.now()})
     tx.update(attempt,{orderId})
    })
   }
   result={key:env.RAZORPAY_KEY,amount,currency:'INR',order_id:orderId}
  }else if(action==='verify'){
   requireThat(env.RAZORPAY_KEY?.startsWith('rzp_test_')&&env.RAZORPAY_SECRET)
   const {razorpay_order_id:id,razorpay_payment_id:pid,razorpay_signature:sig}=data
   requireThat([id,pid,sig].every(v=>typeof v==='string'))
   requireThat(/^order_\w+$/.test(id)&&/^pay_\w+$/.test(pid)&&/^[a-f0-9]{64}$/.test(sig))
   const ref=db.collection('drafts').doc(id),target=db.collection('orders').doc(id)
   const draft=(await ref.get()).data()
   requireThat(draft?.uid===uid)
   const expected=createHmac('sha256',env.RAZORPAY_SECRET).update(id+'|'+pid).digest()
   requireThat(timingSafeEqual(expected,Buffer.from(sig,'hex')))
   const existing=(await target.get()).data()
   if(existing){
    requireThat(existing.uid===uid&&existing.paymentId===pid)
    return res.status(200).json({id})
   }
   const payment=await razor('payments/'+pid)
   requireThat(payment.id===pid&&payment.order_id===id&&payment.status==='captured'&&payment.amount===draft.total*100&&payment.currency==='INR','Payment not captured')
   const added=await db.runTransaction(async tx=>{
    const previous=(await tx.get(target)).data()
    if(previous){
     requireThat(previous.uid===uid&&previous.paymentId===pid)
     return false
    }
    const current=(await tx.get(profile)).data()
    buyer(current)
    requireThat(current.role===draft.role)
    tx.create(target,{...draft,created:Date.now(),payment:'Razorpay test',paymentId:pid})
    return true
   })
   result={id}
   if(added)notice=[uid,'Order '+id+' confirmed']
  }else throw Error('Unsupported operation')
  if(notice)await alerts(db,...notice).catch(()=>console.warn('Notification unavailable'))
  return res.status(200).json(result)
 }catch(error){
  return res.status(400).json({error:error.message==='Payment not captured'?error.message:'Request unsuccessful. Check access, details and configuration.'})
 }
}
}

