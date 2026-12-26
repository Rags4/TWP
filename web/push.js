// Bind callbacks to the account that requested permission, including after app restart.
export function pushClient(plugin,current,action,storage,show){
 const key=uid=>'tidewell.push.'+uid
 let handles=[]
 async function detach(){
  await Promise.allSettled(handles.splice(0).map(handle=>handle.remove()))
 }
 async function enable(resume=false){
  const uid=current()
  if(!uid||resume&&!storage.getItem(key(uid)))return
  const permission=await (resume?plugin.checkPermissions():plugin.requestPermissions())
  if(permission.receive!=='granted')throw Error('Push permission unavailable')
  await detach()
  let resolve,reject
  const ready=new Promise((ok,no)=>{resolve=ok;reject=no})
  handles.push(await plugin.addListener('registration',async ({value})=>{
   if(current()!==uid)return
   try{
    await action('token',{token:value})
    storage.setItem(key(uid),value)
    resolve()
   }catch(e){reject(e)}
  }))
  handles.push(await plugin.addListener('registrationError',()=>reject(Error('Push registration failed'))))
  handles.push(await plugin.addListener('pushNotificationReceived',n=>{
   if(current()===uid)show(n.body)
  }))
  const timer=setTimeout(()=>reject(Error('Push registration timed out')),15000)
  try{
   if(current()!==uid)throw Error('Account changed')
   plugin.register().catch(reject)
   await ready
  }finally{clearTimeout(timer)}
 }
 async function disable(){
  const uid=current(),token=storage.getItem(key(uid))
  await detach()
  if(!token)return
  try{await action('unregister',{token})}
  finally{
   await plugin.unregister()
   storage.removeItem(key(uid))
  }
 }
 return {enable,disable}
}
