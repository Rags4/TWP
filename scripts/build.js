import {copyFile,mkdir,writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {publicConfig} from './config.js'
const emulator=process.argv.includes('--emulator')
const config=publicConfig(process.env,emulator)
const dir=emulator?'.local/emulator-web':'dist'
await mkdir(dir,{recursive:true})
for(const name of ['index.html','style.css','app.js','core.js','art.js','store.js','payment.js','location.js','products.png','push.js','account.js','backend.js'])
 await copyFile('web/'+name,dir+'/'+name)
await writeFile(dir+'/config.js','export default '+JSON.stringify(config))
// Ionic has its own relative config.js. Only replace the app's build-time config.
await build({entryPoints:['web/native.js'],bundle:true,format:'esm',outfile:dir+'/native.js',minify:true,
 plugins:[{name:'tidewell-config',setup(builder){
  builder.onLoad({filter:/[\\/]web[\\/]config\.js$/},()=>({contents:'export default '+JSON.stringify(config),loader:'js'}))
 }}]})
await copyFile('node_modules/@ionic/core/css/core.css',dir+'/ionic.css')
await writeFile(dir+'/index.html',(await import('node:fs')).readFileSync('web/index.html','utf8').replace('<!-- native -->','<link rel="stylesheet" href="./ionic.css"><script type="module" src="./native.js"></script>'))
