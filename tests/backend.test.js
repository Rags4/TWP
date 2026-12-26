import test from 'node:test'
import assert from 'node:assert/strict'
import {backendOrigin,codCheckout} from '../web/backend.js'
import {adminServices} from '../server/admin.js'
test('Android discovery rejects missing, insecure and unrelated destinations',()=>{
 assert.equal(backendOrigin('https://example.vercel.app'),'https://example.vercel.app')
 for(const value of [undefined,'http://foo.vercel.app','https://foo.vercel.app/path','https://foo.vercel.app.evil.test','https://user@foo.vercel.app'])assert.throws(()=>backendOrigin(value))
})
test('Admin SDK rejects missing or wrong credentials before any connection',()=>{
 for(const env of [{},{FIREBASE_AUTH_EMULATOR_HOST:'localhost'},{FIREBASE_SERVICE_ACCOUNT:'{"project_id":"wrong"}'}])assert.throws(()=>adminServices(env))
})
test('lost COD response reuses request ID and successful checkout clears it',async()=>{
 const store=new Map(),ids=[]
 const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
 const action=async (name,payload)=>{ids.push(payload.requestId);if(ids.length===1)throw Error('offline');return {id:'order'}}
 await assert.rejects(codCheckout(action,storage,'a',{street:'test'}))
 await codCheckout(action,storage,'a',{street:'test'})
 assert.equal(ids[0],ids[1]);assert.equal(store.size,0)
})
