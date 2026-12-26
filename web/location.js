const clamp=(x,min,max)=>Math.min(max,Math.max(min,x))
export function viewport([lat,lon],zoom){
 const n=2**zoom
 const x=Math.floor((lon+180)/360*n)
 const y=clamp(Math.floor((1-Math.asinh(Math.tan(clamp(lat,-85.05112878,85.05112878)*Math.PI/180))/Math.PI)/2*n),1,n-2)
 const tiles=Array.from({length:9},(_,i)=>[zoom,(x+i%3-1+n)%n,y+Math.floor(i/3)-1])
 function point(u,v){
  const longitude=(((x-1+3*clamp(u,0,1))/n*360)%360+360)%360-180
  const latitude=Math.atan(Math.sinh(Math.PI*(1-2*(y-1+3*clamp(v,0,1))/n)))*180/Math.PI
  return [latitude,longitude].map(a=>Number(a.toFixed(6)))
 }
 return {tiles,point}
}
export function locate(gps,ok,fail){
 if(!gps)return fail('Location is unavailable. Enter your address manually.')
 gps.getCurrentPosition(({coords})=>ok(coords.latitude,coords.longitude),
  ()=>fail('Location unavailable. Enter your address manually.'),{timeout:10000,maximumAge:60000})
}
