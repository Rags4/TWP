export const groups = ['Purifiers','Dispensers','Pumps','Filters','Spares']
const ranges = [
 ['Cove RO + UV','L',8,11900],
 ['Harbor hot & cold','L',12,8400],
 ['Drift booster','GPD',50,1850],
 ['Reef sediment','µm',1,320],
 ['Brook tap','mm',6,220]
]
export const products = Array.from({length:55},(_,i)=>{
 const family=i%5, variant=Math.floor(i/5)
 const [name,unit,start,base]=ranges[family]
 const size=start+variant*[1,2,25,1,1][family]
 const retail=base+variant*[850,600,190,35,25][family]
 return {id:'TW'+(101+i),name:name+' '+size+' '+unit,group:groups[family],family,variant,
   retail,wholesale:Math.floor(retail*.76)}
})
export const item = id=>products.find(p=>p.id===id)
export const money = n=>'₹'+n.toLocaleString('en-IN')
export const stages={orders:['Received','Packed','Shipped','Delivered'],services:['Requested','Scheduled','Resolved']}
export const kinds=['Installation','Filter replacement','Repair','Annual maintenance']
export function requireThat(ok,message='Invalid request'){if(!ok)throw new Error(message)}
export function field(v,min=2,max=180){
 requireThat(typeof v==='string' && v.trim().length>=min && v.trim().length<=max,'Check the length of your entries')
 return v.trim()
}
export const serviceMinDate='2000-01-01'
export const postalFormats={
 India:/^[1-9]\d{5}$/,
 France:/^\d{5}$/,
 Egypt:/^\d{5}$/,
 Japan:/^\d{3}-?\d{4}$/,
 'United Kingdom':/^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/,
 'United States':/^\d{5}(-\d{4})?$/
}
export function deliveryAddress(data){
 const clean=v=>typeof v==='string'?v.trim():''
 const street=clean(data.street),city=clean(data.city),country=clean(data.country)
 const postalCode=clean(data.postalCode).toUpperCase()
 requireThat(street.length>=3&&street.length<=180&&/\p{L}/u.test(street)&&!/\p{Cc}/u.test(street),'Enter a street with at least 3 characters including a letter')
 requireThat(city.length<=80&&/^\p{L}[\p{L}\p{M} .\u2019'-]*\p{L}\p{M}*$/u.test(city),'Enter a city using letters, spaces, apostrophes, periods or hyphens')
 requireThat(Object.hasOwn(postalFormats,country),'Select a country')
 requireThat(postalFormats[country].test(postalCode)&&!/^0+(-0+)?$/.test(postalCode),'Check the PIN / postal code for '+country)
 return {street,city,country,postalCode,address:[street,city,postalCode,country].join(', ')}
}
export function contact(data){
 const phone=field(data.phone,10,10)
 requireThat(/^[6-9]\d{9}$/.test(phone),'Enter a 10-digit Indian mobile number')
 const pin=data.pin??null
 if(pin!==null)requireThat(Array.isArray(pin)&&pin.length===2&&pin.every((v,i)=>Number.isFinite(v)&&Math.abs(v)<=[90,180][i]),'Invalid location')
 return {phone,...deliveryAddress(data),pin}
}
export function buyer(profile){
 requireThat(profile && (profile.role==='customer'||(profile.role==='dealer'&&profile.status==='Approved')),'Account unavailable or awaiting approval')
 return profile.role==='dealer'
}
export function quote(profile,cart){
 const dealer=buyer(profile)
 requireThat(cart && Object.getPrototypeOf(cart)===Object.prototype && Object.keys(cart).length,'Cart is empty')
 const lines=Object.entries(cart).map(([id,qty])=>{
   const p=item(id)
   requireThat(p && Number.isInteger(qty)&&qty>=1&&qty<=(dealer?500:10),'Check the item or quantity')
   return {id,qty,price:dealer?p.wholesale:p.retail}
 })
 return {lines,total:lines.reduce((sum,l)=>sum+l.price*l.qty,0)}
}
export function order(profile,data){
 return {...quote(profile,data.cart),...contact(data),role:profile.role,name:profile.name,status:stages.orders[0]}
}
export function service(profile,data){
 buyer(profile)
 requireThat(kinds.includes(data.kind),'Choose a service')
 requireThat(typeof data.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(data.date)&&Number.isFinite(Date.parse(data.date))&&new Date(data.date).toISOString().slice(0,10)===data.date&&data.date>=serviceMinDate,'Choose a valid date from '+serviceMinDate+' onward')
 return {...contact(data),kind:data.kind,date:data.date,note:field(data.note||'',0,400),name:profile.name,status:stages.services[0]}
}
export function transition(collection,record,status){
 if(collection==='profiles'){
  requireThat(record.role==='dealer'&&['Approved','Rejected'].includes(status)&&status!==record.status)
 }else{
  const path=stages[collection]
  requireThat(Array.isArray(path)&&path.includes(record.status)&&path[path.indexOf(record.status)+1]===status&&!!status,'Status has changed')
 }
 return {status}
}
