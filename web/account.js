// Firebase Auth claims determine admin access. Self-registration is limited to buyers.
export async function checkLogin(user,role,profile,register){
 const admin=(await user.getIdTokenResult()).claims.admin===true
 if(admin||role==='admin'){
  if(!admin||role!=='admin')throw Error('Choose the matching account type')
  return
 }
 if(!['customer','dealer'].includes(role))throw Error('Invalid role')
 const saved=await profile(user.uid)
 if(!saved.exists()){
  await register({role,name:user.displayName||'Tidewell member'})
 }else if(saved.data().role!==role)throw Error('Choose the matching account type')
}
