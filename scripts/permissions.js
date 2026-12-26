import {readFile,writeFile} from 'node:fs/promises'
const file='android/app/src/main/AndroidManifest.xml'
let xml=await readFile(file,'utf8')
for(const name of ['ACCESS_COARSE_LOCATION','ACCESS_FINE_LOCATION','POST_NOTIFICATIONS']){
 if(!xml.includes('android.permission.'+name+'"'))xml=xml.replace('</manifest>','    <uses-permission android:name="android.permission.'+name+'" />\n</manifest>')
}
await writeFile(file,xml)
