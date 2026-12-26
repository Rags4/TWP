import test from 'node:test'
import assert from 'node:assert/strict'
import {startServer} from '../scripts/serve.js'

test('occupied port fails promptly and isolated servers coexist', {timeout:4000},async t=>{
 const first=await startServer(0)
 t.after(()=>first.close())
 await assert.rejects(startServer(first.address().port),{code:'EADDRINUSE'})
 const second=await startServer(0)
 t.after(()=>second.close())
 assert.notEqual(first.address().port,second.address().port)
 assert.equal(first.listening,true)
})
