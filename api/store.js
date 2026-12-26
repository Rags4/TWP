import {adminServices} from '../server/admin.js'
import {getAuth} from 'firebase-admin/auth'

import {getMessaging} from 'firebase-admin/messaging'
import {createHandler} from '../server/handler.js'
import {notifier} from '../server/alerts.js'
const env=process.env
const alerts=notifier({env,lookup:uid=>getAuth().getUser(uid),push:data=>getMessaging().send(data)})
export default createHandler({env,alerts,async authenticate(token){
 const {auth,db}=adminServices(env)
 const user=await auth.verifyIdToken(token,true)
 return {db,user}
}})
