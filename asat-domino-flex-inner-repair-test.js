function geometryEngine(chain,W,H,prior){
const D=[[1,0],[0,1],[-1,0],[0,-1]],initial=65;
const bounds=a=>[Math.min(...a.map(z=>z.x)),Math.min(...a.map(z=>z.y)),Math.max(...a.map(z=>z.x+z.w)),Math.max(...a.map(z=>z.y+z.h))];
const fit=a=>{let b=bounds(a);return Math.min(initial,(W-12)/(b[2]-b[0]),(H-12)/(b[3]-b[1]))};
function seed(t){let dbl=t[0]===t[1];return {t,x:0,y:0,w:dbl?1:2,h:dbl?2:1,rev:false,ld:2,rd:0}}
function extend(a,t,left){let e=a[left?0:a.length-1],dir=left?e.ld:e.rd,[vx,vy]=D[dir],px=e.x+e.w/2+vx*(vx?e.w:e.h)/2,py=e.y+e.h/2+vy*(vx?e.w:e.h)/2,dbl=t[0]===t[1],out=[];for(let d of [dir,(dir+1)%4,(dir+3)%4]){let bend=d!==dir;if(bend&&(dbl||e.t[0]===e.t[1]))continue;let [dx,dy]=D[d],len=dbl?1:2,w=dx?(dbl?1:2):(dbl?2:1),h=dx?(dbl?2:1):(dbl?1:2),off=bend?.5:0,x=px-vx*off+dx*(off+len/2)-w/2,y=py-vy*off+dy*(off+len/2)-h/2,z={t,x,y,w,h,rev:!dbl&&(left?(dx>0||dy>0):(dx<0||dy<0)),ld:left?d:(d+2)%4,rd:left?(d+2)%4:d};if(a.some(q=>{let ox=Math.min(q.x+q.w,x+w)-Math.max(q.x,x),oy=Math.min(q.y+q.h,y+h)-Math.max(q.y,y);return ox>.001&&oy>.001||q!==e&&ox>-.15&&oy>-.15}))continue;out.push(left?[z,...a]:[...a,z]);}return out}
function room(a,left){let n=0;for(let t of [[0,1],[0,0]]){let opts=extend(a,t,left);if(opts.length)n+=1;if(opts.some(b=>extend(b,[0,1],left).length))n+=1;}return n}
function score(a){let b=bounds(a),u=fit(a),r=room(a,true)+room(a,false),turns=a.slice(1).filter((z,i)=>z.rd!==a[i].rd).length;return u/initial*1000+r*14-turns*2-(b[2]-b[0])*(b[3]-b[1])*.08}
function repair(old,left,t){
let best=null,bestScore=-Infinity;
for(let i=1;i<old.length-1;i++)for(let n=1;n<=3&&i+n<old.length;n++){
let tail=old.slice(i+n),opts=[old.slice(0,i)];
for(let k=i;k<=i+n;k++)opts=opts.flatMap(q=>extend(q,old[k].t,false));
for(let q of opts){let z=q[q.length-1],f=tail[0];if(z.rd!==f.rd||z.rev!==f.rev||z.w!==f.w||z.h!==f.h)continue;
let dx=z.x-f.x,dy=z.y-f.y,rest=tail.slice(1).map(v=>({...v,x:v.x+dx,y:v.y+dy}));
if(rest.some(v=>q.some((p,j)=>{let x=Math.min(v.x+v.w,p.x+p.w)-Math.max(v.x,p.x),y=Math.min(v.y+v.h,p.y+p.h)-Math.max(v.y,p.y);return x>1e-6&&y>1e-6||!(v.t===rest[0].t&&j===q.length-1)&&x>-.15&&y>-.15})))continue;
let all=q.concat(rest);for(let a of extend(all,t,left)){if(fit(a)<50.05||room(a,true)<1||room(a,false)<1)continue;let sc=score(a)-n*3-Math.hypot(dx,dy)*2;if(sc>bestScore){best=a;bestScore=sc}}
}}
return best}
let a=null,cap=prior?Math.min(initial,prior.u):initial;
if(prior&&prior.items.every(z=>Number.isInteger(z.ld)&&Number.isInteger(z.rd))){let old=prior.items,offset=chain.indexOf(old[0].t);if(offset>=0&&chain.length===old.length+1&&old.every((z,i)=>chain[i+offset]===z.t)){let left=offset===1;for(let n=0;n<=Math.min(3,old.length-1);n++){let core=left?old.slice(n):old.slice(0,old.length-n),seq=left?chain.slice(0,n+1).reverse():chain.slice(chain.length-n-1),opts=[core];for(let t of seq)opts=opts.flatMap(q=>extend(q,t,left));let good=opts.filter(q=>fit(q)>=50.05&&room(q,left)>=1&&room(q,!left)>=1);if(good.length){good.sort((x,y)=>score(y)-score(x));a=good[0];break}}if(!a)a=repair(old,left,chain[left?0:chain.length-1]);if(!a)return null;}}
if(!a){if(chain.length===1)a=[seed(chain[0])];else return null;}
if(!a||a.length!==chain.length)return null;
let u=Math.min(initial,fit(a)),b=bounds(a),sx=((W-12)/u-b[2]+b[0])/2-b[0],sy=((H-12)/u-b[3]+b[1])/2-b[1];return {u,items:a.map((z,i)=>({...z,i,x:z.x+sx,y:z.y+sy}))}}

