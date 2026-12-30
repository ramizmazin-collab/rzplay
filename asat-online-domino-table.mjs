import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js';
import {getDatabase,ref,onValue,get,set,runTransaction} from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-database.js';
import {deal,move,automatic,nextRound,packageMatch,legalSides,normalize} from './asat-domino-engine.mjs?v=8';
import {openProfile,profile,face,saveMatch} from './asat-profile-v9.mjs?v=10';
let recording=false,recorded=false,forfeits={},closing=false,finishedSince=0,allowExit=false;
const config={apiKey:"AIzaSyCXTk_z7tt7r0JnhejlifKlX8jyIanynKA",authDomain:"rzplay.firebaseapp.com",databaseURL:"https://rzplay-default-rtdb.firebaseio.com",projectId:"rzplay",storageBucket:"rzplay.firebasestorage.app",messagingSenderId:"695331191650",appId:"1:695331191650:web:a8e4686364a0a1f97fca3b"};
const app=initializeApp(config),auth=getAuth(app),db=getDatabase(app);
const $=id=>document.getElementById(id),code=new URLSearchParams(location.search).get('room')?.toUpperCase()||'', valid=/^[A-HJ-NP-Z2-9]{10}$/.test(code);
const path='asatMatchV1/'+code,roomRef=ref(db,'asatLobbyV1/'+(valid?code:'INVALID')),matchRef=ref(db,path),now=()=>Date.now()+offset;
let uid='',room=null,host=false,pub=null,priv=null,offset=0,selected='',pending=false,processing=false,hostFull=null,unsubs=[],lastRevision=-1,closed=false;
const arr=x=>Array.isArray(x)?x.filter(v=>v!=null):Object.values(x||{}),playerName=u=>pub?.players?.[u]||'لاعب';
function say(t,err=false){$('status').textContent=t;$('status').classList.toggle('error',err)}
function noMove(s){return s?.phase==='playing'&&!(s.stock||[]).length&&!(s.hands?.[s.turn]||[]).some(t=>legalSides(s,t).length)}
function wait(t){$('waiting').hidden=false;$('game').hidden=true;$('waitingText').textContent=t}
function detach(){unsubs.forEach(f=>f());unsubs=[];pub=null;priv=null;hostFull=null;}
function seatList(r){return Object.entries(r?.slots||{}).sort(([a],[b])=>+a-+b).map(([,p])=>p)}
function isMember(r){return seatList(r).some(p=>p.uid===uid)}
function isReady(r){let s=seatList(r);return s.length===r.capacity&&s.every(p=>p.ready)}
function projected(s){return packageMatch(s,hostFull?.public?.players||Object.fromEntries(seatList(room).map(p=>[p.uid,p.name])),room.owner)}
function cryptRandom(){let a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]/4294967296}
function errText(e){return e?.code==='PERMISSION_DENIED'?'ما عندك صلاحية لهذه الحركة، أو انتهت صلاحية الغرفة.':e?.message||'حدث خطأ أثناء الاتصال.'}
const lobbyUrl='asat-online-lobby.html?game=domino&v=12';
if(valid){$('back').href=lobbyUrl;$('roomCode').textContent='الغرفة '+code}
onValue(ref(db,'.info/connected'),s=>$('connected').textContent=s.val()?'متصل':'غير متصل');
onValue(ref(db,'.info/serverTimeOffset'),s=>offset=Number(s.val())||0);

let drawSoundRevision=-1,audioCtx=null,needDrawNow=false;let previousChain=[],chain=[],flight=null,lastYou=null,lastBot=null,anchorKey='',soundOn=true,handOrder=[],flipped=new Set(),roundSeen=0,dragActive=false,renderQueued=false;
const canonical=t=>t.split('-').sort().join('-');
const audioClick=new Audio('ASAT-domino-click.mp3');
function clickSound(){if(soundOn){audioClick.currentTime=0;audioClick.play().catch(()=>{})}}
function drawCue(){if(!soundOn||!needDrawNow||!pub||drawSoundRevision===pub.rev||!audioCtx||audioCtx.state!=='running')return;drawSoundRevision=pub.rev;const t=audioCtx.currentTime;for(let j=0;j<2;j++){const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type='sine';o.frequency.setValueAtTime(690,t+j*.23);g.gain.setValueAtTime(0,t+j*.23);g.gain.linearRampToValueAtTime(.13,t+j*.23+.018);g.gain.exponentialRampToValueAtTime(.001,t+j*.23+.16);o.connect(g);g.connect(audioCtx.destination);o.start(t+j*.23);o.stop(t+j*.23+.17)}}
async function unlockAudio(){try{if(!audioCtx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audioCtx=new AC()}if(audioCtx.state==='suspended')await audioCtx.resume();drawCue()}catch{}}
// Initialize audio on entry in Android; ordinary browsers may still need a gesture.
if(soundOn)void unlockAudio();
window.addEventListener('pointerdown',unlockAudio,{passive:true});window.addEventListener('keydown',unlockAudio);
$('sound').onclick=()=>{soundOn=!soundOn;$('sound').textContent=soundOn?'الصوت ✓':'الصوت ✕';if(soundOn){unlockAudio();clickSound()}};
const dots=[[],[[50,50]],[[25,25],[75,75]],[[25,25],[50,50],[75,75]],[[25,25],[75,25],[25,75],[75,75]],[[25,25],[75,25],[50,50],[25,75],[75,75]],[[25,20],[75,20],[25,50],[75,50],[25,80],[75,80]]];function tile(t,fn,cls='',back=false){let el=document.createElement('button');el.className='tile '+cls+(back?' back':'');el.disabled=!fn;el.setAttribute('aria-label',back?'قطعة مقلوبة':t.join(' - '));if(fn)el.onclick=fn;if(!back)for(let n of t){let h=document.createElement('span');h.className='half';for(let [x,y] of dots[n]){let p=document.createElement('i');p.className='pip';p.style.left=x+'%';p.style.top=y+'%';h.append(p)}el.append(h)}return el}
let anchor32=null;let layoutCache36=null;let previousScale=0;function findLayout(chain,W,H,minScale=3,maxScale=52, reserveMode=2){
let best=null;
for(let u=maxScale;u>=minScale&&!best;u-=1){
let C=(W-12)/u,R=(H-12)/u;if(C<2||R<3)continue;
let items=[],ok=false;
let midpoint=chain.reduce((n,t)=>n+(t[0]===t[1]?1:2),0)/2,walked=0,anchor=0;for(let i=0;i<chain.length;i++){let size=chain[i][0]===chain[i][1]?1:2;if(walked+size>=midpoint){anchor=i;break}walked+=size}let t0=chain[anchor],l0=t0[0]===t0[1]?1:2;
for(let reserve37 of [reserveMode]){if(ok)break;for(let shift of [0,-1,1,-2,2]){if(ok)break;for(let shiftX of [0,-.5,.5,-1,1,-2,2]){let cx=C/2+shiftX,cy=R/2+shift,trial=[],budget=reserveMode===2?350:1200,leftEnd37=null;
function add(i,px,py,d,left){let t=chain[i],dbl=t[0]===t[1],dx=[1,0,-1,0][d],dy=[0,1,0,-1][d],len=dbl?1:2,w=dx?(dbl?1:2):(dbl?2:1),h=dx?(dbl?2:1):(dbl?1:2),x=px+dx*len/2-w/2,y=py+dy*len/2-h/2;if(x<0||y<0||x+w>C||y+h>R||trial.some(z=>Math.min(z.x+z.w,x+w)-Math.max(z.x,x)>.001&&Math.min(z.y+z.h,y+h)-Math.max(z.y,y)>.001))return null;return {t,x,y,w,h,rev:!dbl&&(left?(dx>0||dy>0):(dx<0||dy<0)),i}}
let base=add(anchor,cx-l0/2,cy,0,false);if(!base)continue;trial.push(base);
function outward40(end){let dx=[1,0,-1,0][end.dir],dy=[0,1,0,-1][end.dir];return !trial.some(z=>z.i!==end.index&&(dx?end.py>z.y-.15&&end.py<z.y+z.h+.15&&(dx>0?z.x>=end.px-.001:z.x+z.w<=end.px+.001):end.px>z.x-.15&&end.px<z.x+z.w+.15&&(dy>0?z.y>=end.py-.001:z.y+z.h<=end.py+.001)))}function room37(end){let {px,py,dir,index}=end,prev=trial.find(z=>z.i===index),dx=[1,0,-1,0],dy=[0,1,0,-1];return [dir,(dir+1)%4,(dir+3)%4].some(d=>{let bend=d!==dir;if(bend)return false;let off=bend?.5:0,sx=px-dx[dir]*off+dx[d]*off,sy=py-dy[dir]*off+dy[d]*off;return [false,true].every(dbl=>{let len=dbl?1:2,w=dx[d]?(dbl?1:2):(dbl?2:1),h=dx[d]?(dbl?2:1):(dbl?1:2),x=sx+dx[d]*len/2-w/2,y=sy+dy[d]*len/2-h/2;if(x<0||y<0||x+w>C||y+h>R)return false;return !trial.some(q=>{let ox=Math.min(q.x+q.w,x+w)-Math.max(q.x,x),oy=Math.min(q.y+q.h,y+h)-Math.max(q.y,y);return ox>.001&&oy>.001||q!==prev&&ox>-.18&&oy>-.18})})})}function walk(i,px,py,dir,left,run){if(left?i<0:i>=chain.length){if(left){leftEnd37={px,py,dir,index:0};return walk(anchor+1,cx+l0/2,cy,0,false,1)}return reserve37===0||((reserve37===1||room37(leftEnd37)&&room37({px,py,dir,index:chain.length-1}))&&outward40(leftEnd37)&&outward40({px,py,dir,index:chain.length-1}))}if(--budget<0)return false;let dirs=[dir,(dir+1)%4,(dir+3)%4];for(let d of dirs){let dx=[1,0,-1,0],dy=[0,1,0,-1],bend=d!==dir,off=bend?.5:0;let prev=trial.find(z=>z.i===i+(left?1:-1));if(reserveMode===2&&bend&&(chain[i][0]===chain[i][1]||prev&&prev.t[0]===prev.t[1]))continue;let sx=px-dx[dir]*off+dx[d]*off,sy=py-dy[dir]*off+dy[d]*off;let z=add(i,sx,sy,d,left);if(!z)continue;function touches(a,b){let ox=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),oy=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);return (Math.abs(ox)<.001&&oy>.49)||(Math.abs(oy)<.001&&ox>.49)}if(prev&&!touches(prev,z))continue;if(trial.some(q=>q!==prev&&(touches(q,z)||(reserveMode===2&&Math.min(q.x+q.w,z.x+z.w)-Math.max(q.x,z.x)>-.18&&Math.min(q.y+q.h,z.y+z.h)-Math.max(q.y,z.y)>-.18))))continue;let len=chain[i][0]===chain[i][1]?1:2;trial.push(z);if(walk(i+(left?-1:1),sx+dx[d]*len,sy+dy[d]*len,d,left,d===dir?run+1:1))return true;trial.pop()}return false}
if(walk(anchor-1,cx-l0/2,cy,2,true,1)){items=trial.sort((a,b)=>a.i-b.i);ok=true;break}}}}
if(ok&&items.every(z=>z.x>=0&&z.y>=0&&z.x+z.w<=C&&z.y+z.h<=R)){best={u,items};break}}

return best;
}

function straight(chain,W,H,maxScale){
 let length=chain.reduce((n,t)=>n+(t[0]===t[1]?1:2),0),u=Math.min(maxScale,(W-12)/(length+4),(H-12)/2);
 if(!(u>0))return null;
 let x=0;const items=chain.map((t,i)=>{let dbl=t[0]===t[1],w=dbl?1:2,h=dbl?2:1,z={t,i,x,y:1-h/2,w,h,rev:false};x+=w;return z});
 return {u,items,fallback:true};
}
function asatOutwardLayout(chain,W,H,maxScale=44){
 if(!chain.length||W<16||H<16)return null;
 const cap=Math.min(maxScale,Math.floor((W-12)/2),Math.floor((H-12)/2));
 // Preserve a horizontal opening on portrait devices; bend outward before reducing size.
 for(let u=cap;u>=12;u-=2){
   let a=findLayout(chain,W,H,u,u,2)||findLayout(chain,W,H,u,u,1);
   if(a)return {...a,swap:false};
 }
 // Never prefer a long thin straight line over an outward bent solution.
 let b=findLayout(chain,H,W,10,cap,1);
 if(b)return {...b,swap:true};
 let a=findLayout(chain,W,H,8,cap,0);
 if(a)return {...a,swap:false};
 let c=straight(chain,W,H,cap);return c?{...c,swap:false}:null;
}
let previousSwap=false;
function layout(e,target){
let board=$('board'),W=board.clientWidth,H=board.clientHeight;if(!chain.length||W<10||H<10)return;
let key36=chain.map(t=>t.join(',')).join(';')+'|'+W+'|'+H;
let best=layoutCache36?.key===key36?layoutCache36.best:null;
if(!best){
 best=asatOutwardLayout(chain,W,H,52);
 if(!best)return;layoutCache36={key:key36,best};
}
let {u,items,swap}=best;previousSwap=swap;board.dataset.tileSize=u;
items=items.map(z=>swap?{...z,x:z.y,y:z.x,w:z.h,h:z.w}:z);
let minX=Math.min(...items.map(z=>z.x)),maxX=Math.max(...items.map(z=>z.x+z.w)),minY=Math.min(...items.map(z=>z.y)),maxY=Math.max(...items.map(z=>z.y+z.h)),ox=(W-(maxX-minX)*u)/2-minX*u,oy=(H-(maxY-minY)*u)/2-minY*u;
previousScale=u;
items.forEach((z,i)=>{
 let x=ox+z.x*u,y=oy+z.y*u,w=z.w*u,h=z.h*u,el=tile(z.rev?[z.t[1],z.t[0]]:z.t,null,w>h?'horizontal':'');
 el.style.cssText='position:absolute;left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px';
 if(lastYou&&z.i===chain.indexOf(lastYou))el.classList.add('lastyou');if(lastBot&&z.i===chain.indexOf(lastBot))el.classList.add('lastbot');board.append(el);
 if(flight&&z.i===flight.index){
 const f=flight;flight=null;
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){clickSound()}
 else {let rect=el.getBoundingClientRect(),clone=el.cloneNode(true);clone.classList.add('flightTile');clone.style.cssText='position:fixed;pointer-events:none;z-index:100003;left:'+rect.left+'px;top:'+rect.top+'px;width:'+rect.width+'px;height:'+rect.height+'px';$('table').append(clone);el.style.visibility='hidden';let dx=f.x-rect.left-rect.width/2,dy=f.y-rect.top-rect.height/2;clone.animate([{transform:'translate('+dx+'px,'+dy+'px) scale(1.10) rotateX(40deg)',filter:'drop-shadow(0 14px 8px #0009)'},{transform:'translate('+dx*.5+'px,'+(dy*.5-18)+'px) scale(1.20) rotateX(18deg)',offset:.5},{transform:'translate(0,0) scale(1) rotateX(0deg)'}],{duration:530,easing:'cubic-bezier(.18,.65,.35,1)'}).finished.then(()=>{clone.remove();el.style.visibility='';clickSound()}).catch(()=>{clone.remove();el.style.visibility=''})}
 }
 for(let side of e){if(side==='left'&&i===0||side==='right'&&i===items.length-1){
 el.classList.add('glow');let b=target(side),xx=x,yy=y,ww=w,hh=h;
 if(items.length===1){if(swap){hh=h/2;if(side==='right')yy+=hh}else{ww=w/2;if(side==='right')xx+=ww}}
 b.style.cssText='position:absolute;left:'+xx+'px;top:'+yy+'px;width:'+ww+'px;height:'+hh+'px;background:transparent;border:0';board.append(b)
 }}
});
}

function label(u,own=false){let l=document.createElement('div');l.className='label'+(pub.turn===u?' active':'');let a=document.createElement('span');a.className='avatar';a.textContent=own?'😎':'♟';profile(db,u,playerName(u)).then(p=>a.replaceChildren(face(p))).catch(()=>{});a.style.cursor='pointer';a.onclick=()=>openProfile(db,u,playerName(u));l.append(a,document.createTextNode(' '+playerName(u)+(own?' (أنت)':'')+(forfeits[u]?' · كمبيوتر':'')+' · '+(pub.counts?.[u]??0)+' حجر'+(pub.last?.kind==='pass'&&pub.last.uid===u?' · Pass':'')));return l}
function seat(id,u){let el=$(id);el.replaceChildren();if(!u)return;el.append(label(u));let cards=document.createElement('div');cards.className='opponent';for(let i=0;i<(pub.counts?.[u]||0);i++)cards.append(tile([0,0],null,'mini',true));el.append(cards)}
function teamName(order,i){return order.length===4?order.filter((_,j)=>j%2===i).map(playerName).join(' + '):playerName(order[i])}
function render(){
 if(!pub||!priv||pub.rev!==priv.rev){if(!pub)wait('ينتظر المضيف بدء المباراة...');return}
 if(dragActive){renderQueued=true;return}
 $('waiting').hidden=true;$('game').hidden=false;
 const order=arr(pub.order),rawChain=arr(pub.chain),h=arr(priv.tiles),myTurn=pub.phase==='playing'&&!forfeits[uid]&&pub.turn===uid&&(!pending||lastRevision!==pub.rev);
 if(roundSeen!==pub.round){roundSeen=pub.round;anchorKey='';handOrder=[];flipped.clear();layoutCache36=null;previousChain=[];previousSwap=false}
 if(lastRevision!==pub.rev){
 if(lastRevision>=0&&rawChain.length===previousChain.length+1&&(pub.last?.kind==='play'||pub.last?.kind==='result')){
 let placed=pub.last.side==='left'?0:rawChain.length-1;
 if(pub.last.kind==='result'&&rawChain.slice(1).join('|')===previousChain.join('|'))placed=0;
 let actor=pub.last.uid,idx=order.indexOf(uid),rel=(order.indexOf(actor)-idx+order.length)%order.length;
 let origin=actor===uid?$('hand').querySelector('[data-tile="'+(pub.last.tile||selected)+'"]')||$('myLabel'):$(order.length===4&&rel===1?'extra1':order.length===4&&rel===3||order.length===3&&rel===2?'extra2':'topSeat');
 let r=origin?.getBoundingClientRect();
 if(r&&r.width>0)flight={index:placed,x:r.left+r.width/2,y:r.top+r.height/2};else clickSound()
 }else if(lastRevision>=0&&pub.last?.kind==='play')clickSound();
 lastRevision=pub.rev;pending=false;selected=''
 }
 previousChain=[...rawChain];$('table').dataset.seats=order.length;
 handOrder=handOrder.filter(t=>h.includes(t));for(let t of h)if(!handOrder.includes(t))handOrder.push(t);
 chain=rawChain.map(t=>t.split('-').map(Number));if(chain.length&&!anchorKey)anchorKey=canonical(rawChain.find(t=>t==='6-6')||rawChain[0]);anchor32=chain[rawChain.findIndex(t=>canonical(t)===anchorKey)]||chain[0];
 lastYou=null;lastBot=null;if(pub.last?.kind==='play'){let t=chain[pub.last.side==='left'?0:chain.length-1];if(pub.last.uid===uid)lastYou=t;else lastBot=t}
 let idx=order.indexOf(uid),others=order.slice(idx+1).concat(order.slice(0,idx));seat('topSeat',others.length===3?others[1]:others[0]);seat('extra1',others.length===3?others[0]:null);seat('extra2',others.length>=2?others.at(-1):null);$('myLabel').replaceChildren(label(uid,true));
 const scores=arr(pub.mode==='three'?pub.roundWins:pub.scores);$('score').replaceChildren();scores.forEach((n,i)=>{const el=document.createElement('span');el.className='teamScoreCell '+(i%2?'teamB':'teamA');const name=document.createElement('span');name.textContent=teamName(order,i);const num=document.createElement('b');num.textContent=n;el.append(name,num);$('score').append(el)});$('roundLabel').textContent='جولة '+pub.round+' · '+(pub.mode==='151'?'151 نقطة':pub.mode==='three'?'فوز بجولتين':'جولة واحدة');

 let legal=t=>legalSides({chain:rawChain,round:pub.round},t),can=h.some(t=>legal(t).length),mustDraw=pub.phase==='playing'&&!forfeits[uid]&&pub.turn===uid&&!can&&pub.stockCount>0,locked=!!forfeits[uid]||pub.phase==='playing'&&pub.turn===uid&&(!can||pending);needDrawNow=mustDraw&&!pending; if(locked)selected='';$('table').classList.toggle('mustDraw',mustDraw);$('draw').classList.toggle('draw-alert',needDrawNow);$('status').classList.toggle('draw-notice',mustDraw);drawCue();
 function target(side){let b=document.createElement('button');b.className='target';b.dataset.side=side;b.setAttribute('aria-label','وضع الحجر هنا');b.onclick=()=>command('play',selected,side);return b}
 function boardRender(){let b=$('board');b.replaceChildren();let sides=myTurn&&selected?legal(selected):[];layout(sides,target);if(!chain.length){if(sides.includes('start')){let t=target('start');t.classList.add('opening');t.textContent='ضع الحجر هنا';b.append(t)}else{let t=document.createElement('span');t.className='empty';t.textContent=pub.round===1?'صاحب ٦/٦ يبدأ الجولة':'الفائز السابق يبدأ بأي حجر';b.append(t)}}}
 $('hand').replaceChildren();for(let t of handOrder){let pair=t.split('-').map(Number);if(flipped.has(t))pair.reverse();let el=tile(pair,locked?null:()=>{if(!myTurn)return;selected=t;render()},(myTurn&&legal(t).length?'starter ':'')+(selected===t?'selected':''));el.dataset.tile=t;el.onpointerdown=locked?null:ev=>{if(ev.button!==0)return;let x=ev.clientX,y=ev.clientY,pid=ev.pointerId,r=el.getBoundingClientRect(),ghost=null;function move(e){if(e.pointerId!==pid)return;let dx=e.clientX-x,dy=e.clientY-y;if(!ghost&&Math.hypot(dx,dy)>9){dragActive=true;ghost=el.cloneNode(true);ghost.style.cssText='position:fixed;pointer-events:none;z-index:10000;left:'+r.left+'px;top:'+r.top+'px;width:'+r.width+'px;height:'+r.height+'px';document.body.append(ghost);el.style.opacity='.35';if(myTurn){selected=t;boardRender()}}if(ghost)ghost.style.transform='translate('+dx+'px,'+dy+'px) scale(1.06)'}function end(e){if(e.pointerId!==pid)return;window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',end);if(!ghost)return;ghost.remove();el.style.opacity='';el.onclick=null;dragActive=false;let hit=document.elementFromPoint(e.clientX,e.clientY),side=hit?.closest('[data-side]')?.dataset.side;if(e.type==='pointerup'&&myTurn&&!rawChain.length&&$('board').contains(hit)&&legal(t).includes('start')){command('play',t,'start');return}if(e.type==='pointerup'&&myTurn&&side&&legal(t).includes(side)){command('play',t,side);return}if(e.type==='pointerup'){let dx=e.clientX-x,dy=e.clientY-y;if(Math.abs(dy)>18&&Math.abs(dy)>Math.abs(dx)){if(flipped.has(t))flipped.delete(t);else flipped.add(t)}else if(Math.abs(dx)>12){let nodes=[...$('hand').children];let j=nodes.reduce((best,node,k)=>Math.abs(node.getBoundingClientRect().left+node.offsetWidth/2-e.clientX)<Math.abs(nodes[best].getBoundingClientRect().left+nodes[best].offsetWidth/2-e.clientX)?k:best,0);let i=handOrder.indexOf(t);if(i>=0){handOrder.splice(i,1);handOrder.splice(j,0,t)}}}renderQueued=false;render()}window.addEventListener('pointermove',move);window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end)};$('hand').append(el)}
 boardRender();$('draw').disabled=!(myTurn&&!can&&pub.stockCount>0);$('draw').textContent=mustDraw?'اسحب حجراً الآن ('+(pub.stockCount||0)+')':'سحب ('+(pub.stockCount||0)+')';$('next').hidden=!(host&&pub.phase==='roundEnd');
 $('result').hidden=pub.phase==='playing';
 if(pub.phase==='finished'&&!finishedSince)finishedSince=now();if(pub.phase==='finished'&&host&&!recording&&!recorded){recording=true;saveMatch(db,code,pub,forfeits).then(()=>{recorded=true}).catch(e=>console.warn('results',e.code||e.message)).finally(()=>recording=false)}
 if(pub.phase!=='playing'){let r=pub.result||{};$('result').textContent=(r.winnerTeam===-1?'تعادل':('🏆 '+(order.length===4?teamName(order,r.winnerTeam):playerName(r.winner))+' فاز · +'+r.points))+(pub.phase==='finished'?' — انتهت المباراة، نغلق الغرفة تلقائياً':' — الجولة الجديدة بعد 10 ثوانٍ');say(pub.phase==='finished'?'انتهت المباراة — الرجوع للغرف بعد عرض النتائج':'انتظر الجولة التالية')}
 else say(forfeits[uid]?'الكمبيوتر يكمل بدالك':pending?'يتم إرسال الحركة...':pub.turn===uid?(can?'دورك — اسحب الحجر أو اختاره ثم اضغط على الطرف المضيء':(pub.stockCount>0?'ما عندك بولة مناسبة — لازم تسحب':'ما عندك حركة — Pass تلقائي')):'دور '+playerName(pub.turn));
}
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(render,100)});
async function command(kind,tile='',side=''){
 if(forfeits[uid]||pending||!pub||pub.turn!==uid||pub.phase!=='playing')return;
 pending=true;render();
 try{await set(ref(db,path+'/actions/'+uid),{rev:pub.rev,kind,tile,side,nonce:crypto.randomUUID()});}catch(e){pending=false;render();say(errText(e),true)}
}
$('draw').onclick=()=>command('draw');
async function dispatch(auto=false,next=false){
 if(!host||processing||closed||!hostFull?.state)return;processing=true;
 try{await runTransaction(matchRef,current=>{
  if(!current?.state)return;
  const s=normalize(current.state),a=current.actions?.[s.turn];
  if(next){if(s.phase!=='roundEnd'||now()<s.nextAt)return;return packageMatch(nextRound(s,now(),cryptRandom),current.public.players,current.owner)}
  if(s.phase!=='playing')return;
  let req=forfeits[s.turn]?automatic(s):a;if(!req&&auto&&(now()>=s.deadline||(noMove(s)&&now()>=s.deadline-19000)))req=automatic(s);if(!req)return;
  try{return packageMatch(move(s,s.turn,req,now()),current.public.players,current.owner)}
  catch(e){if(a){let actions={...(current.actions||{})};delete actions[s.turn];return {...current,actions}}return}
 },{applyLocally:false})}catch(e){say(errText(e),true)}finally{processing=false}
}
$('next').onclick=()=>dispatch(false,true);
async function start(){
 if(!valid){wait('كود الغرفة غير صحيح. ارجع إلى الغرف.');return}
 const snapshot=await get(roomRef);room=snapshot.val();
 if(!room||room.game!=='domino'||room.status!=='open'||!isMember(room)){wait('الغرفة ليست متاحة لك. ارجع إلى الغرف.');return}
 host=room.owner===uid;
 if(!isReady(room)){wait('لازم جميع المقاعد ممتلئة واللاعبون جاهزون.');return}
 if(host){
   const seats=seatList(room),players=Object.fromEntries(seats.map(p=>[p.uid,p.name]));
   await runTransaction(matchRef,current=>current?undefined:packageMatch(deal(seats.map(p=>p.uid),1,null,null,0,now(),cryptRandom,room.mode||'legacy'),players,uid),{applyLocally:false});
   unsubs.push(onValue(matchRef,s=>{hostFull=s.val();if(hostFull?.state&&hostFull?.actions?.[hostFull.state.turn])dispatch()},e=>say(errText(e),true)))
 }
 unsubs.push(onValue(ref(db,'asatForfeitsV1/'+code),s=>{forfeits=s.val()||{};render()},e=>console.warn(e.code)));
 unsubs.push(onValue(ref(db,path+'/public'),s=>{pub=s.val();render()},e=>wait(errText(e))));
 unsubs.push(onValue(ref(db,path+'/hands/'+uid),s=>{priv=s.val();render()},e=>wait(errText(e))));
 unsubs.push(onValue(ref(db,path+'/actions/'+uid),s=>{pending=s.exists()&&s.val()?.rev===pub?.rev;render()},e=>say(errText(e),true)));
 unsubs.push(onValue(roomRef,s=>{room=s.val();if(!room||room.status!=='open'||!isMember(room)){let completed=pub?.phase==='finished'||finishedSince>0;closed=true;detach();if(completed){allowExit=true;location.replace(lobbyUrl)}else wait('تم إغلاق الغرفة أو مغادرتها.')}} ,()=>{closed=true;detach();wait('انتهت صلاحية الغرفة.')}));
}
onAuthStateChanged(auth,async u=>{detach();closed=false;if(!u?.emailVerified){wait('سجّل الدخول وأكّد بريدك من صفحة الغرف أولاً.');return}uid=u.uid;try{await start()}catch(e){wait(errText(e));}});
setInterval(()=>{if(!pub)return;let deadline=pub.phase==='playing'?pub.deadline:pub.nextAt;$('timer').textContent=deadline&&pub.phase!=='finished'?Math.max(0,Math.ceil((deadline-now())/1000))+' ث':'—';if(host&&pub.phase==='playing'&&(forfeits[pub.turn]||now()>=pub.deadline||(hostFull?.state&&noMove(normalize(hostFull.state))&&now()>=pub.deadline-19000)))dispatch(true);if(host&&pub.phase==='roundEnd'&&now()>=pub.nextAt)dispatch(false,true);if(pub.phase==='finished'&&host&&recorded&&finishedSince&&now()-finishedSince>=10000)closeCompleted();},500);



async function closeCompleted(){if(closing||!host||!pub||pub.phase!=='finished')return;closing=true;try{if(room?.publicUntil)await set(ref(db,'asatPublicRoomsV1/'+code),null).catch(e=>console.warn(e.code));await set(ref(db,'asatLobbyV1/'+code+'/status'),'closed');allowExit=true;location.replace(lobbyUrl)}catch(e){closing=false;say('تعذر الإغلاق، نحاول مجدداً.',true)}}
async function leaveMatch(e){e?.preventDefault();if(!pub||closed||pub.phase==='finished'){if(host&&pub?.phase==='finished'&&!recorded){say('انتظر حتى يكتمل تسجيل النتيجة.');return}if(host&&pub?.phase==='finished'){await closeCompleted();return}allowExit=true;location.replace(lobbyUrl);return}if(host){alert('أنت المضيف؛ خليك متصل حتى تستمر المباراة. نقل الاستضافة قيد التطوير.');return}if(!confirm('تريد تنسحب من المباراة؟ الكمبيوتر يكمل بدالك، ويُسجل انسحابك. الغرامة الافتراضية غير مفعلة في الاختبار.'))return;try{await set(ref(db,'asatForfeitsV1/'+code+'/'+uid),true);allowExit=true;location.replace(lobbyUrl)}catch(e){say(errText(e),true)}}
$('back').onclick=leaveMatch;
window.addEventListener('beforeunload',e=>{if(!allowExit&&pub&&pub.phase!=='finished'&&!closed&&!forfeits[uid]){e.preventDefault();e.returnValue=''}});
