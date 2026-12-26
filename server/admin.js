import {initializeApp,cert,getApps} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {getFirestore} from 'firebase-admin/firestore'
export function adminServices(env=process.env){
 if(env.FIREBASE_AUTH_EMULATOR_HOST||env.FIRESTORE_EMULATOR_HOST)throw Error('Use the dedicated emulator server')
 const projectId='tidewell-63a99'
 const key=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT||'null')
 if(!key||key.project_id!==projectId||key.type!=='service_account')throw Error('Expected Tidewell server credentials')
 const app=getApps().find(a=>a.name==='[DEFAULT]')||initializeApp({projectId,credential:cert(key)})
 if(app.options.projectId!==projectId)throw Error('Wrong Firebase project')
 return {auth:getAuth(app),db:getFirestore(app)}
}
