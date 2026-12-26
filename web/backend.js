export function backendOrigin(origin){
 if(typeof origin!=='string'||!/^https:\/\/[a-z0-9][a-z0-9-]*\.vercel\.app$/.test(origin))
  throw Error('The Tidewell backend has not been connected yet.')
 return origin
}
export async function codCheckout(action,storage,uid,data){
 const key='tidewell.cod.'+uid
 const body=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data))))).join('.')
 let attempt=JSON.parse(storage.getItem(key)||'null')
 if(attempt?.body!==body){
  attempt={body,requestId:crypto.randomUUID()}
  storage.setItem(key,JSON.stringify(attempt))
 }
 const result=await action('cod',{...data,requestId:attempt.requestId})
 storage.removeItem(key)
 return result
}
