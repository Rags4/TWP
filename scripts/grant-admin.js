import {adminServices} from '../server/admin.js'
const [uid,confirm]=process.argv.slice(2)
if(!/^[a-zA-Z0-9_-]{1,128}$/.test(uid||'')||confirm!=='--confirm-tidewell-admin')throw Error('Expected an explicitly confirmed Tidewell UID')
const {auth}=adminServices()
const target=await auth.getUser(uid)
if(target.disabled||!target.email)throw Error('Expected an enabled account with email')
if(target.customClaims?.admin!==true)await auth.setCustomUserClaims(uid,{...target.customClaims,admin:true})
if((await auth.getUser(uid)).customClaims?.admin!==true)throw Error('Claim verification failed')
console.log('Admin claim verified. Sign out and sign in again.')
