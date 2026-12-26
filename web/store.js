import {order,service,field,transition,requireThat} from './core.js'
import {codCheckout} from './backend.js'
import {paymentFlow} from './payment.js'
import config from './config.js'
const key='tidewell.v1'
function read(){
 return JSON.parse(localStorage.getItem(key))||{profiles:{
 customer:{name:'Anika',role:'customer',email:'anika@example.test'},
 dealer:{name:'Bay Water Works',role:'dealer',status:'Pending',email:'bay@example.test'},
 admin:{name:'Operations',role:'admin'}
 },orders:{},services:{}}
}
const uid=()=>sessionStorage.getItem('role')
let notify
function refresh(){notify(uid()?{...read(),uid:uid()}:null)}
const demo={
 watch(render){notify=render;window.addEventListener('storage',e=>{if(e.key===key)refresh()});refresh()},
 login({role}){sessionStorage.setItem('role',role);refresh()},
 logout(){sessionStorage.removeItem('role');refresh()},
 async action(action,data){
  const state=read(),user=uid(),profile=state.profiles[user]
  const id=crypto.randomUUID().slice(0,12),meta={uid:user,created:Date.now()}
  if(action==='checkout')state.orders[id]={...order(profile,data),...meta,payment:'Simulated'}
  else if(action==='service')state.services[id]={...service(profile,data),...meta}
  else if(action==='profile')profile.name=field(data.name,2,60)
  else if(action==='status'){
    requireThat(profile.role==='admin')
    const record=state[data.table][data.id]
    Object.assign(record,transition(data.table,record,data.status))
  }else throw Error('Requires a configured Android build')
  localStorage.setItem(key,JSON.stringify(state))
  refresh()
  return {id}
 }
}
export const offline=!config
export const store=offline?demo:window.cloud
export async function checkout(data,uid){
 if(offline)return store.action('checkout',data)
 if(data?.method==='cod')return codCheckout(store.action,sessionStorage,uid,data)
 return paymentFlow(store.action,sessionStorage,openGateway)(uid,data)
}
async function openGateway(draft){
 if(!window.Razorpay)await new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  script.src='https://checkout.razorpay.com/v1/checkout.js'
  script.onload=resolve
  script.onerror=()=>reject(Error('Cannot load Razorpay'))
  document.head.append(script)
 })
 return new Promise((resolve,reject)=>{
  const widget=new window.Razorpay({...draft,name:'Tidewell',handler:resolve,modal:{ondismiss:()=>reject(Error('Payment cancelled'))}})
  widget.on('payment.failed',()=>{widget.close();reject(Error('Payment failed'))})
  widget.open()
 })

}
