import {addresses,invalid,legacy} from './addresses.js'
import {writeFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {resolve} from 'node:path'
import {startServer} from '../scripts/serve.js'
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
const bundled=process.argv.includes('--bundle')
const server=await startServer(0,bundled)
const base='http://127.0.0.1:'+server.address().port+'/'
console.log('Isolated demo',base)
const chrome=spawn(process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',[
 '--headless','--no-first-run','--no-default-browser-check','--disable-background-networking',
 '--user-data-dir='+resolve('.local/test-'+Date.now()),'--remote-debugging-pipe','about:blank'
],{stdio:['ignore','ignore','ignore','pipe','pipe']})
let seq=0,buf=''
const pending=new Map()
chrome.stdio[4].setEncoding('utf8').on('data',chunk=>{
 buf+=chunk
 const lines=buf.split('\0')
 buf=lines.pop()
 for(const line of lines){
  const msg=JSON.parse(line)
  pending.get(msg.id)?.(msg)
  pending.delete(msg.id)
 }
})
async function call(method,params={},sessionId){
 const id=++seq
 const result=new Promise((ok,no)=>{
  const timer=setTimeout(()=>no(Error('Timeout '+method)),20000)
  pending.set(id,msg=>{clearTimeout(timer);msg.error?no(Error(msg.error.message)):ok(msg.result)})
 })
 chrome.stdio[3].write(JSON.stringify({method,params,id,sessionId})+'\0')
 return result
}
async function tab(path,width){
 const {targetId}=await call('Target.createTarget',{url:'about:blank'})
 const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true})
 const send=(method,params)=>call(method,params,sessionId)
 await send('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true})
 await send('Page.navigate',{url:base+path})
 async function js(expression){
  const r=await send('Runtime.evaluate',{expression,returnByValue:true})
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description+' '+expression)
  return r.result.value
 }
 async function sees(label){
  if(bundled)await send('Page.bringToFront')
  for(let i=0;i<(bundled?300:60);i++){
   if(await js('document.body?.innerText.includes('+JSON.stringify(label)+')'))return
   await sleep(50)
  }
  throw Error('Missing '+label+' on '+await js('document.body.innerText.slice(0,300)'))
 }
 async function click(label){
  await sees(label)
  await js('[...document.querySelectorAll("button")].find(b=>b.innerText.trim()==='+JSON.stringify(label)+').click()')
  await sleep(45)
 }
 async function fill(address=addresses[0]){
  const fields={phone:'9876543210',...address}
  await js('for(const [key,value] of Object.entries('+JSON.stringify(fields)+'))document.querySelector("form").elements[key].value=value')
 }
 await sees('Welcome to Tidewell')
 return {js,click,sees,fill,shot:async name=>{await send('Page.bringToFront');await writeFile('.local/'+name+'.png',Buffer.from((await send('Page.captureScreenshot')).data,'base64'))}}
}
async function regression(tab,role){
 const {click,js,fill,sees}=tab
 const read=()=>js('JSON.parse(localStorage.getItem("tidewell.v1"))')
 const old={uid:role,address:legacy,created:1,lines:[],payment:'Simulated',total:100,status:'Received',name:'Previous'}
 const key='legacy'+role
 const state=await read()
 state.profiles[role].address=legacy
 state.orders[key]=old
 await js('localStorage.setItem("tidewell.v1",'+JSON.stringify(JSON.stringify(state))+');location.reload()')
 await sees('Meet Cove.')
 await click('Orders')
 assert.ok(await js('document.querySelector("main").textContent.includes('+JSON.stringify(legacy)+')'))
 await click('Profile')
 assert.ok(await js('document.querySelector("main").textContent.includes('+JSON.stringify(legacy)+')'))
 await js('document.querySelector("[name=name]").value="Updated"')
 await click('Save profile')
 assert.equal((await read()).profiles[role].name,'Updated')
 for(const [index,address] of addresses.entries()){
  await click('Shop');await click('Add');await click('Cart 1')
  assert.ok(await js('document.querySelector("form").textContent.includes('+JSON.stringify(legacy)+')'))
  assert.ok(await js('["street","city","postalCode","country"].every(k=>!document.querySelector("form").elements[k].value)'))
  const count=Object.keys((await read()).orders).length
  if(!index)for(const bad of invalid){
   await fill({...address,...bad})
   await click('Simulate payment')
   assert.equal(Object.keys((await read()).orders).length,count)
  }
  await fill(address);await click('Simulate payment')
  const orders=Object.values((await read()).orders)
  assert.equal(orders.length,count+1)
  const row=orders.at(-1)
  assert.equal(row.uid,role)
  for(const [k,v] of Object.entries(address))assert.equal(row[k],v)
  await sees(row.address)
 }
 const after=await read()
 assert.deepEqual(after.orders[key],old)
 assert.equal(after.profiles[role].address,legacy)
 console.log('PASS',role,addresses.length,'addresses,',invalid.length,'invalid attempts and legacy compatibility')
 await click('Service')
 assert.equal(await js('document.querySelector("[name=date]").min'),'2000-01-01')
 for(const [date,valid] of [['1999-12-31',false],['2000-01-01',true],['2024-02-29',true],['2025-02-29',false]]){
  await fill({...addresses[0],date})
  assert.equal(await js('document.querySelector("[name=date]").checkValidity()'),valid)
  const count=Object.keys((await read()).services).length
  await click('Request visit')
  const bookings=Object.values((await read()).services)
  assert.equal(bookings.length,count+Number(valid))
  if(valid)assert.equal(bookings.at(-1).date,date)
 }
 console.log('PASS',role,'service date minimum and leap dates')
}
try{
 const c=await tab('',390),a=await tab('admin',1100),d=await tab('',360)
 await c.click('Continue as customer')
 assert.equal(await c.js('document.querySelectorAll("article").length'),55)
 assert.equal(await c.js('document.documentElement.scrollWidth'),390)
 assert.equal(await c.js('document.querySelectorAll("article .photo").length'),55)
 assert.ok(await c.js('getComputedStyle(document.querySelector(".photo"),"::after").backgroundImage.includes("products.png")'))
 await c.js('window.sheet=new Image();sheet.src="./products.png"')
 for(let i=0;i<50&&!await c.js('sheet.complete');i++)await sleep(50)
 assert.equal(await c.js('sheet.naturalWidth'),1536)
 if(bundled)assert.equal(await c.js('!!customElements.get("ion-content")'),true)
 await c.shot(bundled?'bundle-mobile':'mobile')
 await c.click('View purifier')
 await c.js('document.querySelector("dialog .picture").click()')
 assert.ok(await c.js('!!document.querySelector(".zoom")'))
 await c.click('Add to cart · ₹11,900')
 await c.click('Cart 1');await c.fill()
 await c.click('Pick on map');await c.sees('Offline coordinate grid')
 assert.equal(await c.js('document.querySelectorAll(".tiles img").length'),0)
 await c.click('Zoom in');await c.click('East')
 await c.js('window.place=()=>{const el=document.querySelector(".tiles"),r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent("click",{clientX:r.left+r.width/2,clientY:r.top+r.height/2}))};place()')
 assert.ok(await c.js('document.querySelector(".tiles i")!==null'))
 await c.click('Clear pin')
 await c.sees('Optional location pin')
 await c.js('place()')
 const coords=await c.js('document.querySelector("#coords").textContent')
 await c.click('Simulate payment')
 await c.sees('Pin '+coords)
 console.log('PASS product sheet and offline map pin through checkout')
 await c.sees('Simulated')
 await a.click('Continue as admin');await a.sees('₹11,900')
 await a.shot('admin')
 await a.click('Set Packed');await c.sees('Packed')
 console.log('PASS customer checkout, zoom, admin sync and status')
 await c.click('Service');await c.fill()
 await c.js('let date=document.querySelector("[name=date]");date.value=date.min')
 await c.click('Request visit');await a.click('Service');await a.click('Set Scheduled');await c.sees('Scheduled')
 await c.click('Profile');await c.js('document.querySelector("[name=name]").value="Meena"')
 await c.click('Save profile');await c.click('Dark');await c.js('location.reload()');await c.sees('Meet Cove.')
 await c.click('Profile');assert.equal(await c.js('document.querySelector("[name=name]").value'),'Meena')
 console.log('PASS service, persistent profile')
 await d.click('Dealer');await d.click('Continue as dealer');await d.sees('Pending')
 await a.click('Dealers');await a.click('Set Approved');await d.sees('₹9,044')
 await d.click('Add');await d.click('Cart 1')
 await d.js('let q=document.querySelector("[data-qty]");q.value=20;q.dispatchEvent(new Event("change",{bubbles:true}))')
 await d.sees('₹1,80,880');await d.fill();await d.click('Simulate payment');await d.sees('Simulated')
 await a.click('Orders');await a.sees('₹1,80,880')
 await regression(c,'customer')
 await regression(d,'dealer')
 await d.click('Shop');await d.click('Add');await d.click('Cart 1')
 await a.click('Dealers');await a.click('Set Rejected');await d.sees('Rejected')
 assert.equal(await d.js('document.querySelector("form")'),null)
 console.log('PASS dealer approval, wholesale bulk order and access removal')
}finally{
 server.close()
 server.closeAllConnections()
 await call('Browser.close').catch(()=>chrome.kill())
}

