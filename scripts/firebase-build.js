import {readFile,writeFile} from 'node:fs/promises'
import {publicConfig} from './config.js'
const source=(await readFile('.local/firebase-web.json','utf8')).trim()
const obj=source.startsWith('{')?source:source.match(/const\s+firebaseConfig\s*=\s*(\{[^{}]*\})/)?.[1]
if(!obj)throw Error('Expected Firebase Web configuration')
const json=obj.replace(/([{,]\s*)(\w+)\s*:/g,'$1"$2":').replace(/,\s*}/,'}')
const config=publicConfig({PUBLIC_FIREBASE:json})
const android=JSON.parse(await readFile('android/app/google-services.json','utf8'))
if(config.projectId!=='tidewell-63a99'||config.projectId!==android.project_info.project_id||
 config.messagingSenderId!==android.project_info.project_number||!config.appId.startsWith('1:'+config.messagingSenderId+':web:')||
 !android.client.some(c=>c.client_info.android_client_info.package_name==='in.tidewell.store'))
 throw Error('Firebase project, sender or Android package mismatch')
process.env.PUBLIC_FIREBASE=JSON.stringify(JSON.parse(json))
await writeFile('.local/firebase-web.public.json',process.env.PUBLIC_FIREBASE)
console.log('Validated Firebase web and Android project',config.projectId)
await import('./build.js')
