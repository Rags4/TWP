import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
const types={'.png':'image/png','.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'}
export function startServer(port=4173,bundled=false){
 const root=bundled?'../android/app/src/main/assets/public':'../web'
 const server=createServer(async(req,res)=>{
 let file=req.url.split('?')[0]
 if(['/','/admin'].includes(file)) file='/index.html'
 try{
  if(!/^\/[\w.-]+$/.test(file)||!types[extname(file)])throw Error()
  const data=await readFile(new URL(root+file,import.meta.url))
  res.writeHead(200,{'Content-Type':types[extname(file)],'Cache-Control':'no-store'}).end(data)
 }catch{res.writeHead(404).end()}
 })
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{
   server.close()
   reject(Error('Local server startup timed out'))
  },5000)
  server.once('error',error=>{
   clearTimeout(timer)
   reject(error)
  })
  server.listen(port,'127.0.0.1',()=>{
   clearTimeout(timer)
   resolve(server)
  })
 })
}
if(import.meta.main){
 const server=await startServer(process.argv.includes('--isolated')?0:4173)
 console.log('http://127.0.0.1:'+server.address().port)
}
