export function publicConfig(env,emulator=false){
 if(emulator){
  if(env.VERCEL||env.PUBLIC_FIREBASE||env.PUBLIC_API_ORIGIN)throw Error('Emulator requires a dedicated local build')
  return {projectId:'demo-tidewell',appId:'demo-tidewell',apiKey:'demo-only',endpoint:'',emulator:true}
 }
 if(!env.PUBLIC_FIREBASE){
  if(env.VERCEL||env.PUBLIC_API_ORIGIN)throw Error('Missing public Firebase configuration')
  return null
 }
 const config=JSON.parse(env.PUBLIC_FIREBASE)
 const allowed=['apiKey','authDomain','projectId','appId','messagingSenderId','storageBucket','measurementId']
 for(const [key,value] of Object.entries(config)){
  if(!allowed.includes(key)||typeof value!=='string'||value.includes('PRIVATE KEY'))throw Error('Unexpected public Firebase field')
 }
 if(!config.apiKey||!config.projectId||!config.appId)throw Error('Incomplete Firebase configuration')
 const endpoint=env.PUBLIC_API_ORIGIN||''
 if(endpoint&&(!endpoint.startsWith('https://')||new URL(endpoint).origin!==endpoint))throw Error('Expected HTTPS API origin')
 return {...config,endpoint}
}
