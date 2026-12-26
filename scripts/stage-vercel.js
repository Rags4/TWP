import {mkdir,copyFile,writeFile,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
const target=resolve('.local/tidewell-63a99')
const config=await readFile('dist/config.js','utf8')
const publicSettings=JSON.parse(config.replace(/^export default /,''))
if(publicSettings?.projectId!=='tidewell-63a99'||publicSettings.endpoint||publicSettings.emulator)throw Error('Build the Tidewell Firebase client with same-origin API first')
await mkdir(target)
for(const dir of ['public','api','web','server','scripts'])await mkdir(target+'/'+dir)
for(const name of ['index.html','style.css','config.js','app.js','core.js','art.js','store.js','payment.js','location.js','products.png','push.js','account.js','backend.js','ionic.css','native.js']){
 await copyFile('dist/'+name,target+'/public/'+name)
}
for(const file of ['api/instagram.js','scripts/campaign.js','api/store.js','server/admin.js','server/handler.js','server/alerts.js','web/core.js'])
 await copyFile(file,target+'/'+file)
await writeFile(target+'/package.json',JSON.stringify({name:'tidewell-63a99',private:true,type:'module',dependencies:{'firebase-admin':'13.0.0'}},null,2))
const {functions,crons}=JSON.parse(await readFile('vercel.json','utf8'))
await writeFile(target+'/vercel.json',JSON.stringify({functions,crons,outputDirectory:'public',rewrites:[{source:'/admin',destination:'/index.html'}]},null,2))
console.log('Deployment files staged in',target)
