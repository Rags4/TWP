import {backendOrigin} from './backend.js'
import {checkLogin} from './account.js'
import {pushClient} from './push.js'
import {defineCustomElement as app} from '@ionic/core/components/ion-app.js'
import {defineCustomElement as content} from '@ionic/core/components/ion-content.js'
import {defineCustomElement as progress} from '@ionic/core/components/ion-progress-bar.js'
import {initialize} from '@ionic/core/components'
import {Capacitor} from '@capacitor/core'
import {PushNotifications} from '@capacitor/push-notifications'
import {initializeApp} from 'firebase/app'
import {connectAuthEmulator,getAuth,sendEmailVerification,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut,onAuthStateChanged} from 'firebase/auth'
import {connectFirestoreEmulator,getDocFromServer,getDoc,getFirestore,doc,collection,query,where,onSnapshot} from 'firebase/firestore'
import config from './config.js'
initialize()
app()
content()
progress()
if(config){
 const firebase=initializeApp(config), auth=getAuth(firebase), db=getFirestore(firebase)
 if(config.emulator){
  if(location.hostname!=='127.0.0.1'||config.projectId!=='demo-tidewell')throw Error('Local emulator only')
  connectAuthEmulator(auth,'http://127.0.0.1:9099')
  connectFirestoreEmulator(db,'127.0.0.1',8080)
 }
 async function action(action,data={}){
  const account=auth.currentUser
  const origin=(config.endpoint||!native)?config.endpoint:
   backendOrigin((await getDocFromServer(doc(db,'appConfig','backend'))).data()?.origin)
  const token=await account.getIdToken(action==='preferences')
  if(account!==auth.currentUser)throw Error('Account changed')
  const response=await fetch(origin+'/api/store',{redirect:'error',signal:AbortSignal.timeout(25000),method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,data})})
  const result=await response.json()
  if(!response.ok)throw Error(result.error||'Server unavailable')
  return result
 }
 let creating=false,unsubscribe=[]
 const native=Capacitor.getPlatform()==='android'
 const push=pushClient(PushNotifications,()=>auth.currentUser?.uid,action,localStorage,text=>alert(text))
 window.cloud={
  action,
  async preferences(data){
   await auth.currentUser.reload()
   const claims=(await auth.currentUser.getIdTokenResult(true)).claims
   if(data.email&&!claims.email_verified)throw Error('Verify your email first')
   if(data.sms&&!claims.phone_number)throw Error('A linked Firebase phone number is required')
   await action('preferences',data)
  },
  verifyEmail:()=>sendEmailVerification(auth.currentUser),
  async login({email,password,name,role},register){
   if(!register){
    creating=true
    try{
     const {user}=await signInWithEmailAndPassword(auth,email,password)
     await checkLogin(user,role,uid=>getDoc(doc(db,'profiles',uid)),data=>action('register',data))
     location.reload()
    }catch(error){await signOut(auth);throw error}
    finally{creating=false}
   }
   creating=true
   try{
    await createUserWithEmailAndPassword(auth,email,password)
    await action('register',{role,name})
    location.reload()
   }catch(error){await signOut(auth);throw error}
   finally{creating=false}
  },
  async logout(){
   try{if(native)await push.disable()}
   finally{
    const key='tidewell.payment.'+auth.currentUser?.uid
    if(!JSON.parse(sessionStorage.getItem(key)||'null')?.receipt)sessionStorage.removeItem(key)
    await signOut(auth)
   }
  },
  disablePush:()=>push.disable(),
  watch(render,fail){
   onAuthStateChanged(auth,async user=>{
    unsubscribe.forEach(stop=>stop())
    unsubscribe=[]
    if(creating)return
    if(!user)return render(null)
    try{
     const admin=(await user.getIdTokenResult()).claims.admin===true
     if(auth.currentUser!==user)return
     if(native)push.enable(true).catch(fail)
     const state={uid:user.uid,profiles:{},orders:{},services:{}}
     if(admin)state.profiles[user.uid]={role:'admin',name:'Operations'}
     const update=()=>{if(auth.currentUser===user&&state.profiles[user.uid])render(state)}
     for(const table of ['profiles','orders','services']){
      if(!admin&&table==='profiles'){
       unsubscribe.push(onSnapshot(doc(db,table,user.uid),snap=>{
        if(!snap.exists())return fail(Error('Profile missing. Contact support.'))
        state.profiles[user.uid]=snap.data()
        update()
       },fail))
      }else{
       const ref=collection(db,table)
       unsubscribe.push(onSnapshot(admin?ref:query(ref,where('uid','==',user.uid)),snap=>{
        if(!admin)state[table]={}
        else state[table]=table==='profiles'?{[user.uid]:{role:'admin',name:'Operations'}}:{}
        for(const row of snap.docs)if(table!=='profiles'||row.id!==user.uid)state[table][row.id]=row.data()
        update()
       },fail))
      }
     }
    }catch(error){fail(error)}
   })
  },
  async push(){
   if(!native)throw Error('Use the Android app for push alerts')
   return push.enable()
  }
 }
}
