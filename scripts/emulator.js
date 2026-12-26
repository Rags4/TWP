// Deliberately separate from api/store.js. No gateway, service account or notification provider.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {getAuth} from 'firebase-admin/auth'
import {createHandler} from '../server/handler.js'
import {publicConfig} from './config.js'
const config=publicConfig(process.env,true)
const root=new URL('../.local/emulator-web/',import.meta.url)
if(await readFile(new URL('config.js',root),'utf8')!=='export default '+JSON.stringify(config))throw Error('Run the emulator build first')
process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099'
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080'
const app=initializeApp({projectId:config.projectId})
const handle=createHandler({
 env:{},alerts:async()=>{},request:async()=>{throw Error('Gateway disabled')},
 authenticate:async token=>({user:await getAuth(app).verifyIdToken(token,true),db:getFirestore(app)})
})
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png'}
const server=createServer(async(req,res)=>{
 try{
  const host='127.0.0.1:'+server.address().port
  if(req.headers.host!==host)throw Error()
  if(req.url==='/api/store'){
   if(req.method!=='POST'||req.headers.origin!=='http://'+host)throw Error()
   let body=''
   req.setEncoding('utf8')
   for await(const part of req){body+=part;if(body.length>65536)throw Error()}
   req.body=JSON.parse(body)
   res.status=code=>{res.statusCode=code;return res}
   res.json=obj=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(obj))}
   return await handle(req,res)
  }
  const file=['/','/admin'].includes(req.url)?'index.html':req.url.slice(1)
  if(!/^[\w.-]+$/.test(file)||!types[extname(file)])throw Error()
  const bytes=await readFile(new URL(file,root))
  res.writeHead(200,{'Content-Type':types[extname(file)],'Cache-Control':'no-store'}).end(bytes)
 }catch{res.writeHead(400).end()}
})
server.listen(0,'127.0.0.1',()=>console.log('Emulator UI http://127.0.0.1:'+server.address().port))
