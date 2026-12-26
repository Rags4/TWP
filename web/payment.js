export function paymentFlow(action,storage,open){
 return async function pay(uid,data){
  const key='tidewell.payment.'+uid
  let pending=JSON.parse(storage.getItem(key)||'null')
  if(!pending?.receipt){
   if(!data)throw Error('No pending payment')
   // A stable comparison key keeps addresses and GPS coordinates out of browser storage.
   const bytes=new TextEncoder().encode(JSON.stringify(data))
   const body=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('.')
   if(!pending||pending.body!==body){
    pending={body,requestId:crypto.randomUUID()}
    storage.setItem(key,JSON.stringify(pending))
   }
   const draft=await action('checkout',{...data,requestId:pending.requestId})
   if(!draft.key?.startsWith('rzp_test_')||draft.currency!=='INR'||!draft.order_id)throw Error('Test gateway unavailable')
   const receipt=await open(draft)
   if(receipt.razorpay_order_id!==draft.order_id)throw Error('Unexpected gateway order')
   pending={receipt}
   storage.setItem(key,JSON.stringify(pending))
  }
  try{
   const result=await action('verify',pending.receipt)
   storage.removeItem(key)
   return result
  }catch{
   throw Error('Payment verification pending. Retry verification before paying again.')
  }
 }
}
export function needsVerification(uid){
 return !!JSON.parse(sessionStorage.getItem('tidewell.payment.'+uid)||'null')?.receipt
}
