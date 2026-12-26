import config from './config.js'
import {viewport,locate} from './location.js'
import {needsVerification} from './payment.js'
import {products,groups,item,money,quote,kinds,stages,serviceMinDate,postalFormats,contact,service,field} from './core.js'
import {store,offline,checkout} from './store.js'
import {art} from './art.js'
const $=s=>document.querySelector(s),root=$('#root'),modal=$('dialog')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
let state,me,page='Shop',category='All',search='',register=false,role=location.pathname==='/admin'?'admin':'customer',busy=false,timer,pin
const logo='<strong class="logo"><svg viewBox="0 0 32 36"><path fill="#00aa99" d="M16 1C13 8 2 15 2 22a14 14 0 0028 0C30 15 19 8 16 1"/><path fill="none" stroke="white" stroke-width="3" d="M8 21q6 10 16-1"/></svg>Tidewell</strong>'
function toast(text){
 const n=$('aside');n.textContent=text;n.hidden=false
 clearTimeout(timer);timer=setTimeout(()=>n.hidden=true,4500)
}
function btn(label,action,value='',cls=''){
 return `<button type="button" class="${cls}" data-do="${action}" data-v="${esc(value)}">${label}</button>`
}
const input=(name,label,attrs='',value='')=>`<label>${label}<input name="${name}" required ${attrs} value="${esc(value)}"></label>`
function form(action,body,title){return '<form data-action="'+action+'">'+body+'<button class="primary">'+title+'</button></form>'}
const theme=()=>document.body.classList.toggle('night',localStorage.theme==='night')
theme()
function banner(){
 return '<header>'+logo+'<small>'+(offline?'Local demo':config.emulator?'Firebase emulators':'Test store')+'</small>'+btn(document.body.classList.contains('night')?'Light':'Dark','theme')+(me?btn('Sign out','exit'):'')+'</header>'
}
function login(){
 const roles=['customer','dealer','admin']
 return banner()+'<main class="welcome"><section class="hero"><div><h1>Water care,<br>made simple.</h1><p>Purifiers, parts and doorstep service.</p></div>'+art(products[0])+'</section><section class="panel"><h2>Welcome to Tidewell</h2><div class="tabs">'+roles.map(r=>btn(r[0].toUpperCase()+r.slice(1),'role',r,role===r?'active':'')).join('')+'</div>'+
 (offline?'<p>Explore with a sample account. Changes stay in this browser.</p>'+btn('Continue as '+role,'login','','primary'):
 form('login',(register?input('name','Full name or business','minlength="2" maxlength="60"'):'')+input('email','Email','type="email"')+input('password','Password','type="password" minlength="6"'),register?'Register':'Sign in')+(role!=='admin'?btn(register?'Back to sign in':'Create account','register'):''))
 +'</section></main>'
}
const cartKey=()=> 'bag.'+(offline?'demo.':'live.')+state.uid
const cart=()=>JSON.parse(localStorage.getItem(cartKey())||'{}')
function save(bag){localStorage.setItem(cartKey(),JSON.stringify(bag));render()}
const dealer=()=>me.role==='dealer'
const price=p=>money(dealer()?p.wholesale:p.retail)
function catalog(){
 const list=products.filter(p=>(category==='All'||p.group===category)&&(p.name+' '+p.group+' '+p.id).toLowerCase().includes(search.toLowerCase()))
 return '<div class="row"><h2>'+category+' products</h2><small>'+list.length+' items</small></div><div class="grid">'+list.map(p=>
 '<article><button class="picture" data-do="detail" data-v="'+p.id+'">'+art(p)+'</button><small>'+p.group+'</small><h3>'+p.name+'</h3><div class="row"><b>'+price(p)+'</b>'+btn('Add','add',p.id,'add')+'</div></article>').join('')+'</div>'+(list.length?'':'<p>No matches. Try a different product or category.</p>')
}
function shop(){
 return '<section class="hero"><div><small>'+(dealer()?'Wholesale catalog':'Home purification')+'</small><h1>Meet Cove.</h1><p>RO + UV filtration · 8 L</p>'+btn('View purifier','detail',products[0].id)+'</div>'+art(products[0])+'</section><input aria-label="Search products" placeholder="Search products or parts" id="search" value="'+esc(search)+'"><div class="tabs">'+['All',...groups].map(c=>btn(c,'category',c,c===category?'active':'')).join('')+'</div><section id="catalog">'+catalog()+'</section>'
}
function details(id){
 const p=item(id)
 modal.innerHTML=btn('Close','close')+'<button class="picture" data-do="zoom" aria-label="Toggle zoom">'+art(p)+'</button><small>'+p.id+' · '+p.group+'</small><h2>'+p.name+'</h2><p>'+['Dual-stage home purification with a built-in storage tank.','Floor-standing dispenser with two temperature taps.','Inline pressure booster for reverse osmosis systems.','Pair of replacement pleated sediment cartridges.','Countertop drinking water faucet with lever control.'][p.family]+'</p>'+btn('Add to cart · '+price(p),'add',id,'primary')
 modal.showModal()
}
function savedAddresses(){
 const values=[me.address,me.savedAddress,...(Array.isArray(me.addresses)?me.addresses:[]),...(Array.isArray(me.savedAddresses)?me.savedAddresses:[])]
 const lines=[...new Set(values.map(v=>typeof v==='string'?v:v?.address).filter(v=>typeof v==='string'&&v.trim()))]
 return lines.length?'<section><b>Saved address details</b>'+lines.map(v=>'<p style="white-space:pre-wrap">'+esc(v)+'</p>').join('')+'</section>':''
}
const delivery=()=>savedAddresses()+'<p>Enter each field separately. Postal format checks do not confirm delivery or service coverage.</p>'+input('phone','Mobile number','type="tel" pattern="[6-9][0-9]{9}" maxlength="10"')+
 input('street','Street','autocomplete="address-line1" minlength="3" maxlength="180"')+
 input('city','City','autocomplete="address-level2" maxlength="80"')+
 '<label>Country<select required name="country" autocomplete="country-name"><option value="">Select country</option>'+Object.keys(postalFormats).map(c=>'<option>'+c+'</option>').join('')+'</select></label>'+
 input('postalCode','PIN / postal code','autocomplete="postal-code" maxlength="10"')+btn('Use GPS','gps')+btn('Pick on map','map')+'<p id="coords">'+(pin?.join(', ')||'Optional location pin')+'</p><div id="map"></div>'
function bag(){
 if(!offline&&needsVerification(state.uid))return '<h2>Payment pending</h2><p>Verify the previous transaction before another checkout.</p>'+btn('Retry verification','retry','','primary')
 if(!Object.keys(cart()).length)return '<h2>Your cart is empty</h2>'+btn('Browse products','page','Shop')
 const {lines,total}=quote(me,cart())
 return '<h2>Your cart</h2>'+lines.map(l=>'<section class="line">'+art(item(l.id))+'<div><b>'+item(l.id).name+'</b><p>'+money(l.price)+' each</p>'+btn('Remove','remove',l.id)+'</div><input aria-label="Quantity '+l.id+'" type="number" min="1" max="'+(dealer()?500:10)+'" data-qty="'+l.id+'" value="'+l.qty+'"></section>').join('')+'<h2>Total '+money(total)+'</h2>'+form('checkout',delivery()+(offline?'':'<label>Payment method<select name="method"><option value="cod">Cash on delivery</option>'+(config.emulator?'':'<option value="test">Razorpay · Test</option>')+'</select></label>'),offline?'Simulate payment':'Place order')
}
function history(table){
 const admin=me.role==='admin'
 const rows=Object.entries(state[table]).filter(([,r])=>table==='profiles'?r.role==='dealer':admin||r.uid===state.uid).sort((a,b)=>b[1].created-a[1].created)
 return rows.map(([id,r])=>{
  const options=table==='profiles'?['Approved','Rejected'].filter(s=>s!==r.status):stages[table].slice(stages[table].indexOf(r.status)+1,stages[table].indexOf(r.status)+2)
  return '<section class="record"><div class="row"><b>'+esc(r.name)+'</b><mark>'+esc(r.status)+'</mark></div><small>'+esc(id)+'</small>'+
  (table==='profiles'?'<p>'+esc(r.email)+'</p>':'<p>'+new Date(r.created).toLocaleString('en-IN')+'</p>'+(table==='orders'?r.lines.map(l=>'<p>'+l.qty+' × '+item(l.id).name+' · '+money(l.qty*l.price)+'</p>').join('')+'<b>'+money(r.total)+' · '+esc(r.payment)+'</b>':'<b>'+esc(r.kind)+' · '+esc(r.date)+'</b><p>'+esc(r.note)+'</p>')+'<p>'+esc(r.phone)+' · '+esc(r.address)+'</p>'+(r.pin?'<small>Pin '+esc(r.pin.join(', '))+'</small>':''))+
  (admin?options.map(s=>btn('Set '+s,'status',JSON.stringify({table,id,status:s}))).join(''):'')+'</section>'
 }).join('')||'<p>Nothing here yet.</p>'
}
function channels(){
 const options=[['email','Email updates to verified email'],['sms','SMS to linked account phone']]
 return form('preferences',options.map(([key,label])=>'<label class="check"><input type="checkbox" name="'+key+'" '+(me.notifications?.[key]?'checked':'')+'>'+label+'</label>').join(''),'Save alert settings')+
 btn('Verify email','verifyEmail')+btn('Enable Android alerts','push')+btn('Disable Android alerts','disablePush')
}
function render(next=state){
 if(state?.uid!==next?.uid){
  pin=null
  modal.close()
  root.replaceChildren()
 }
 state=next;me=state?.profiles[state.uid]
 if(!me){modal.close();root.innerHTML=login();return}
 const admin=me.role==='admin'
 if(dealer()&&me.status!=='Approved'){
  modal.close();root.innerHTML=banner()+'<main><h2>Dealer application · '+esc(me.status)+'</h2><p>Wholesale access requires approval from the service desk.</p></main>';return
 }
 const pages=admin?['Orders','Dealers','Service']:['Shop','Cart','Orders','Service','Profile']
 if(!pages.includes(page))page=pages[0]
 const views={
  Shop:shop,Cart:bag,Orders:()=>'<h2>Orders</h2>'+history('orders'),Dealers:()=>'<h2>Dealer applications</h2>'+history('profiles'),
  Service:()=>'<h2>Service desk</h2>'+(!admin?form('service','<label>Visit type<select name="kind">'+kinds.map(k=>'<option>'+k+'</option>').join('')+'</select></label>'+input('date','Preferred date','type="date" min="'+serviceMinDate+'"')+delivery()+'<label>Notes<textarea name="note" maxlength="400"></textarea></label>','Request visit')+'<h2>Your visits</h2>':'')+history('services'),
  Profile:()=>'<h2>Your profile</h2><p>'+esc(me.email)+' · '+me.role+'</p>'+savedAddresses()+form('profile',input('name','Name','maxlength="60"',me.name),'Save profile')+(!offline?channels():'<p>Push alerts require Firebase.</p>')
 }
 const previous=root.querySelector('form')
 const saved=previous&&previous.dataset.action===({Cart:'checkout',Service:'service',Profile:'profile'})[page]?new FormData(previous):null
 root.innerHTML=banner()+'<main>'+views[page]()+'</main><nav>'+pages.map(p=>btn(p+(p==='Cart'?' '+Object.values(cart()).reduce((a,b)=>a+b,0):''),'page',p,page===p?'active':'')).join('')+'</nav>'
 if(saved)for(const [k,v] of saved)if($('form')?.elements[k])$('form').elements[k].value=v
}
function setPin(lat,lon){
 pin=[lat,lon].map(x=>Number(x.toFixed(6)))
 if($('#coords'))$('#coords').textContent=pin.join(', ')
}
function map(center=pin||[13.022,80.22],zoom=15){
 const {tiles,point}=viewport(center,zoom)
 const target=$('#map')
 const grid=tiles.map(t=>offline||config.emulator?'<span></span>':'<img alt="" src="https://tile.openstreetmap.org/'+t.join('/')+'.png">').join('')
 target.innerHTML='<p>'+(offline||config.emulator?'Offline coordinate grid · no street imagery':'Tap the map to set a pin')+'</p><div class="tiles">'+grid+'</div>'+
 (offline||config.emulator?'':'<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>')+
 '<div>'+['West','North','South','East','Zoom in','Zoom out','Clear pin'].map(label=>'<button type="button">'+label+'</button>').join('')+'</div>'
 const tilesEl=target.querySelector('.tiles')
 const marker=document.createElement('i')
 function showMarker(u,v){
  marker.style.left=u*100+'%'
  marker.style.top=v*100+'%'
  tilesEl.append(marker)
 }
 if(pin){
  const [z,x,y]=tiles[0],n=2**z
  const u=(((pin[1]+180)/360*n-x+n)%n)/3
  const v=((1-Math.asinh(Math.tan(pin[0]*Math.PI/180))/Math.PI)/2*n-y)/3
  if(u<=1&&v>=0&&v<=1)showMarker(u,v)
 }
 tilesEl.onclick=e=>{
  const b=tilesEl.getBoundingClientRect()
  const u=(e.clientX-b.left)/b.width,v=(e.clientY-b.top)/b.height
  setPin(...point(u,v))
  showMarker(u,v)
 }
 for(const img of tilesEl.querySelectorAll('img'))img.onerror=()=>{
  target.querySelector('p').textContent='Tiles unavailable. Use GPS or enter your address manually.'
 }
 const directions=[[0,.5],[.5,0],[.5,1],[1,.5]]
 target.querySelectorAll('button').forEach((button,i)=>button.onclick=()=>{
  if(i===6){pin=null;marker.remove();$('#coords').textContent='Optional location pin';return}
  if(i<4)map(point(...directions[i]),zoom)
  else map(point(.5,.5),Math.min(19,Math.max(2,zoom+(i===4?1:-1))))
 })
}
async function run(fn){
 if(busy)return
 busy=true;document.body.setAttribute('aria-busy','true')
 try{await fn()}catch(e){toast(e.message||'Unable to complete request')}finally{busy=false;document.body.removeAttribute('aria-busy')}
}
document.onclick=e=>{
 const button=e.target.closest('[data-do]')
 if(!button)return
 const {do:task,v}=button.dataset
 run(async()=>{
  switch(task){
   case 'theme':localStorage.theme=document.body.classList.contains('night')?'light':'night';theme();render();break
   case 'role':role=v;register=false;render();break
   case 'register':register=!register;render();break
   case 'login':await store.login({role});break
   case 'exit':page='Shop';pin=null;search='';category='All';await store.logout();break
   case 'page':page=v;pin=null;render();$('ion-content').scrollToTop?.();window.scrollTo(0,0);break
   case 'category':category=v;render();break
   case 'detail':details(v);break
   case 'zoom':button.classList.toggle('zoom');break
   case 'close':modal.close();break
   case 'add':{
    const bag=cart();bag[v]=(bag[v]||0)+1;quote(me,bag);save(bag);modal.close();toast('Added to cart');break
   }
   case 'remove':{const bag=cart();delete bag[v];save(bag);break}
   case 'gps':{
    const coords=$('#coords')
    locate(navigator.geolocation,(lat,lon)=>{
     if(coords!==$('#coords'))return
     setPin(lat,lon)
     if($('.tiles'))map()
    },toast)
    break
   }
   case 'disablePush':await store.disablePush();toast('Android alerts disabled');break
   case 'retry':{
    const {id}=await checkout(null,state.uid)
    page='Orders';pin=null;save({});toast('Order confirmed · '+id);break
   }
   case 'map':map();break
   case 'status':await store.action('status',JSON.parse(v));break
   case 'verifyEmail':await store.verifyEmail();toast('Check your inbox for a verification link');break
   case 'push':await store.push();toast('Alerts enabled');break
  }
 })
}
document.oninput=e=>{if(e.target.id==='search'){search=e.target.value;$('#catalog').innerHTML=catalog()}}
document.onchange=e=>{
 if(e.target.dataset.qty)run(()=>{
  const bag=cart();bag[e.target.dataset.qty]=Number(e.target.value)
  try{quote(me,bag);save(bag)}catch(err){render();throw err}
 })
}
document.onsubmit=e=>{
 e.preventDefault()
 const data=Object.fromEntries(new FormData(e.target)),action=e.target.dataset.action
 run(async()=>{
  if(action==='login'){
   if(register)field(data.name,2,60)
   await store.login({...data,role},register)
  }else if(action==='preferences'){
   await store.preferences({email:data.email==='on',sms:data.sms==='on'})
   toast('Alert settings saved')
  }else if(action==='checkout'){
   if(config?.emulator&&data.method!=='cod')throw Error('Use cash on delivery for emulator tests')
   contact({...data,pin})
   let result
   try{result=await checkout({...data,pin,cart:cart()},state.uid)}
   catch(error){if(!offline&&needsVerification(state.uid))render();throw error}
   const {id}=result
   page='Orders';pin=null;save({});toast('Order confirmed · '+id)
  }else{
   if(action==='service')service(me,{...data,pin})
   await store.action(action,{...data,pin})
   $('form')?.reset();pin=null;render();toast(action==='service'?'Visit requested':'Profile saved')
  }
 })
}
if(store)store.watch(render,e=>{toast(e.message);if(!me)root.innerHTML=login()+btn('Sign out','exit')})
else root.textContent='Cloud module unavailable. Check the build.'

