import test from 'node:test'
import assert from 'node:assert/strict'
import {products,groups,quote,order,service,transition} from '../web/core.js'
const user={role:'customer',name:'A'},dealer={role:'dealer',status:'Approved'}
const data={cart:{TW101:1},phone:'9876543210',street:'10 Lake Road',city:'Chennai',country:'India',postalCode:'600015',date:'2020-01-02',kind:'Repair'}
test('55 distinct SKUs and names across five families',()=>{
 for(const key of ['id','name'])assert.equal(new Set(products.map(p=>p[key])).size,55)
 for(const group of groups)assert.equal(products.filter(p=>p.group===group).length,11)
 for(const p of products)assert.ok(p.wholesale>0&&p.wholesale<p.retail)
})
test('totals ignore supplied prices, status and role',()=>{
 const r=order(user,{...data,total:1,role:'dealer',status:'Delivered'})
 assert.deepEqual([r.total,r.role,r.status],[11900,'customer','Received'])
 assert.equal(quote(dealer,{TW101:20,TW102:2}).total,193648)
})
test('reject forged quantities, IDs and stale dealer permissions',()=>{
 for(const v of [0,-1,1.2,11,'2',null,Infinity])assert.throws(()=>quote(user,{TW101:v}))
 for(const bag of [{},{fake:1},{TW101:501},[]])assert.throws(()=>quote(dealer,bag))
 for(const status of ['Rejected','Pending'])assert.throws(()=>quote({...dealer,status},data.cart))
})
test('validate address, date and request type',()=>{
 assert.equal(service(user,data).status,'Requested')
 for(const extra of [{street:'   '},{phone:'abcdefghij'},{date:'1999-12-31'},{date:'2030-02-30'},{kind:'unknown'},{pin:[92,99]}])assert.throws(()=>service(user,{...data,...extra}))
})
test('only allowed transitions',()=>{
 assert.equal(transition('orders',{status:'Received'},'Packed').status,'Packed')
 assert.throws(()=>transition('orders',{status:'Received'},'Delivered'))
 assert.throws(()=>transition('services',{status:'Resolved'},'Scheduled'))
 assert.throws(()=>transition('profiles',user,'Approved'))
})
