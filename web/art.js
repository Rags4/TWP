// Original, scalable product drawings. The family determines the hardware silhouette.
export function imageCell(p){
 return p.family===0&&p.variant>=6?5:p.family
}
export function art(p){
 const cell=imageCell(p)
 return '<span class="photo" role="img" aria-label="'+p.name+'" style="--x:'+(cell%3*50)+'%;--y:'+Math.floor(cell/3)*100+'%">'+drawing(p)+'</span>'
}
function drawing(p){
 const id='a'+p.id+Math.random().toString(36).slice(2)
 const accent=['#026f80','#285282','#41575f','#018d80','#965d39','#515582'][p.variant%6]
 const metal='url(#'+id+'m)',white='url(#'+id+'w)',dark='url(#'+id+'d)'
 const box=(x,y,w,h,r,f)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`
 const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
 const tap=(x,y)=>box(x,y,12,19,3,metal)+box(x-3,y,18,5,2,accent)
 const bodies=[
 box(65,20,121,160,22,dark)+box(53,19,121,161,22,white)+box(62,29,103,67,15,dark)+box(68,36,91,52,11,accent)+
 '<circle cx="113" cy="61" r="17" stroke="#9df7ee" stroke-width="2" fill="#103946"/><text x="113" y="65" text-anchor="middle" font-size="10" fill="white">RO</text>'+
 box(75,104,77,64,10,dark)+box(81,108,65,52,7,metal)+tap(107,106)+box(72,160,84,7,3,dark),
 box(84,7,72,71,24,'#77b6ce')+box(90,11,11,52,6,'#b1dff2')+repeat(3,i=>box(82,24+i*13,76,4,2,'#609bba'))+
 box(72,65,96,123,8,dark)+box(69,65,89,123,8,white)+box(72,68,83,15,4,accent)+box(78,88,71,48,4,dark)+tap(91,88)+tap(124,88)+box(76,133,76,5,2,metal)+box(75,143,77,2,1,metal),
 '<g transform="rotate(-16 120 100)">'+box(67,131,111,12,4,dark)+box(45,62,145,76,27,dark)+box(46,64,92,72,20,metal)+box(65,67,51,66,4,accent)+box(132,57,51,84,15,dark)+box(146,43,22,19,3,metal)+box(154,41,32,10,2,dark)+box(178,87,26,20,5,metal)+repeat(4,i=>box(136+i*6,71,3,56,1,'#516376'))+'</g>',
 repeat(2,i=>'<g transform="translate('+(56+i*66)+' '+(22+i*10)+')">'+box(0,0,57,145,9,white)+repeat(14,j=>box(3+j*3.8,11,1,123,0,'#c1cccf'))+box(0,0,57,12,4,accent)+box(0,132,57,13,4,accent)+'</g>'),
 '<path d="M146 174V66C146 12 62 19 62 71V85" fill="none" stroke="'+metal+'" stroke-width="15"/>'+box(51,77,22,19,4,dark)+box(127,108,38,61,6,metal)+box(117,163,58,11,4,dark)+box(155,117,39,12,5,metal)+box(184,71,9,61,4,accent)
 ]
 const gradient=(key,colors)=>'<linearGradient id="'+id+key+'">'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('')+'</linearGradient>'
 return `<svg viewBox="0 0 240 210" aria-label="${p.name}" role="img"><defs>
 ${gradient('m',['#465664','#d3dde2','#fff','#8495a2','#4c5862'])}
 ${gradient('w',['#c2ced2','#fff','#f7fbfd','#c3d1d6'])}
 ${gradient('d',['#111e27','#344653','#14252d'])}
 <radialGradient id="${id}s"><stop stop-opacity=".25"/><stop offset="1" stop-opacity="0"/></radialGradient></defs>
 <ellipse cx="120" cy="183" rx="96" ry="12" fill="url(#${id}s)"/>${bodies[p.family]}</svg>`
}
