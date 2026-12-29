import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js';
import {getDatabase,ref,onValue,get,set,runTransaction} from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-database.js';
import {deal,move,automatic,nextRound,packageMatch,legalSides,normalize} from './asat-domino-engine.mjs';
const config={apiKey:"AIzaSyCXTk_z7tt7r0JnhejlifKlX8jyIanynKA",authDomain:"rzplay.firebaseapp.com",databaseURL:"https://rzplay-default-rtdb.firebaseio.com",projectId:"rzplay",storageBucket:"rzplay.firebasestorage.app",messagingSenderId:"695331191650",appId:"1:695331191650:web:a8e4686364a0a1f97fca3b"};
const app=initializeApp(config),auth=getAuth(app),db=getDatabase(app);
const $=id=>document.getElementById(id),code=new URLSearchParams(location.search).get('room')?.toUpperCase()||'', valid=/^[A-HJ-NP-Z2-9]{10}$/.test(code);
const path='asatMatchV1/'+code,roomRef=ref(db,'asatLobbyV1/'+(valid?code:'INVALID')),matchRef=ref(db,path),now=()=>Date.now()+offset;
let uid='',room=null,host=false,pub=null,priv=null,offset=0,selected='',pending=false,processing=false,hostFull=null,unsubs=[],lastRevision=-1,closed=false;
const arr=x=>Array.isArray(x)?x.filter(v=>v!=null):Object.values(x||{}),playerName=u=>pub?.players?.[u]||'لاعب';
function say(t,err=false){$('status').textContent=t;$('status').classList.toggle('error',err)}
function wait(t){$('waiting').hidden=false;$('game').hidden=true;$('waitingText').textContent=t}
function detach(){unsubs.forEach(f=>f());unsubs=[];pub=null;priv=null;hostFull=null;}
function seatList(r){return Object.entries(r?.slots||{}).sort(([a],[b])=>+a-+b).map(([,p])=>p)}
function isMember(r){return seatList(r).some(p=>p.uid===uid)}
function isReady(r){let s=seatList(r);return s.length===r.capacity&&s.every(p=>p.ready)}
function projected(s){return packageMatch(s,hostFull?.public?.players||Object.fromEntries(seatList(room).map(p=>[p.uid,p.name])),room.owner)}
function cryptRandom(){let a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]/4294967296}
function errText(e){return e?.code==='PERMISSION_DENIED'?'ما عندك صلاحية لهذه الحركة، أو انتهت صلاحية الغرفة.':e?.message||'حدث خطأ أثناء الاتصال.'}
if(valid){$('back').href='asat-online-lobby.html?room='+code;$('roomCode').textContent='الغرفة '+code}
onValue(ref(db,'.info/connected'),s=>$('connected').textContent=s.val()?'متصل':'غير متصل');
onValue(ref(db,'.info/serverTimeOffset'),s=>offset=Number(s.val())||0);
function tile(t,horizontal=false,usable=false,click=null){
 let b=document.createElement('button');b.className='tile'+(horizontal?' horizontal':'')+(usable?' usable':'')+(t===selected&&!horizontal?' selected':'');b.type='button';b.disabled=!click;b.setAttribute('aria-label',t.replace('-',' و '));
 const layouts=[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
 for(let n of t.split('-').map(Number)){let half=document.createElement('span');half.className='half';for(let i of layouts[n]||[]){let p=document.createElement('span');p.className='pip';p.style.gridRow=String(Math.floor(i/3)+1);p.style.gridColumn=String(i%3+1);half.append(p)}b.append(half)}
 if(click)b.onclick=click;return b
}
function render(){
 if(!pub||!priv||pub.rev!==priv.rev){if(!pub)wait('ينتظر المضيف بدء المباراة...');return}
 $('waiting').hidden=true;$('game').hidden=false;
 if(lastRevision!==pub.rev){if(lastRevision>=0&&pub.last?.kind==='play')new Audio('ASAT-domino-click.mp3').play().catch(()=>{});lastRevision=pub.rev;pending=false;selected=''}
 let order=arr(pub.order),hand=arr(priv.tiles),chain=arr(pub.chain),myTurn=pub.phase==='playing'&&pub.turn===uid&&!pending;
 $('seats').replaceChildren();for(let u of order){let s=document.createElement('div');s.className='seat'+(pub.turn===u?' active':'');let n=document.createElement('strong');n.textContent=playerName(u)+(u===uid?' (أنت)':'');let c=document.createElement('span');c.className='count';c.textContent=(pub.counts?.[u]??0)+' حجر'+(pub.last?.kind==='pass'&&pub.last.uid===u?' · Pass':'');s.append(n,c);$('seats').append(s)}
 $('score').textContent='جولة '+pub.round+' · '+arr(pub.scores).map((n,i)=>(order.length===4?'فريق '+(i+1):playerName(order[i]))+': '+n).join(' | ');
 $('chain').replaceChildren();for(let t of chain)$('chain').append(tile(t,true));if(!chain.length){let t=document.createElement('div');t.className='empty';t.textContent=pub.round===1?'صاحب ٦/٦ يبدأ الجولة':'الفائز السابق يبدأ بأي حجر';$('chain').append(t)}
 let legal=t=>legalSides({chain,round:pub.round},t),can=hand.some(t=>legal(t).length);$('hand').replaceChildren();for(let t of hand)$('hand').append(tile(t,false,myTurn&&legal(t).length,myTurn?()=>{selected=t;let s=legal(t);if(s.length===1&&s[0]==='start'){command('play',t,'start');return}render()}:null));
 let sides=selected?legal(selected):[];
 $('left').disabled=!(myTurn&&sides.includes('left'));$('right').disabled=!(myTurn&&sides.includes('right'));$('draw').disabled=!(myTurn&&!can&&pub.stockCount>0);$('pass').disabled=!(myTurn&&!can&&pub.stockCount===0);$('next').hidden=!(host&&pub.phase==='roundEnd');
 $('result').hidden=pub.phase==='playing';
 if(pub.phase!=='playing'){let r=pub.result||{};$('result').textContent=(r.winnerTeam===-1?'تعادل':('🏆 '+(order.length===4?'الفريق '+(r.winnerTeam+1):playerName(r.winner))+' فاز · +'+r.points))+(pub.phase==='finished'?' — انتهت المباراة':' — الجولة الجديدة بعد 10 ثوانٍ');say(pub.phase==='finished'?'انتهت المباراة':'انتظر الجولة التالية');}
 else say(pending?'يتم إرسال الحركة...':pub.turn===uid?(can?'دورك — اختار الحجر ثم الجهة':'ما عندك حجر مناسب، اسحب أو Pass'):'دور '+playerName(pub.turn));
}
async function command(kind,tile='',side=''){
 if(pending||!pub||pub.turn!==uid||pub.phase!=='playing')return;
 pending=true;render();
 try{await set(ref(db,path+'/actions/'+uid),{rev:pub.rev,kind,tile,side,nonce:crypto.randomUUID()});}catch(e){pending=false;render();say(errText(e),true)}
}
$('left').onclick=()=>command('play',selected,'left');$('right').onclick=()=>command('play',selected,'right');$('draw').onclick=()=>command('draw');$('pass').onclick=()=>command('pass');
async function dispatch(auto=false,next=false){
 if(!host||processing||closed||!hostFull?.state)return;processing=true;
 try{await runTransaction(matchRef,current=>{
  if(!current?.state)return;
  const s=normalize(current.state),a=current.actions?.[s.turn];
  if(next){if(s.phase!=='roundEnd'||now()<s.nextAt)return;return packageMatch(nextRound(s,now(),cryptRandom),current.public.players,current.owner)}
  if(s.phase!=='playing')return;
  let req=a;if(!req&&auto&&now()>=s.deadline)req=automatic(s);if(!req)return;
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
   await runTransaction(matchRef,current=>current?undefined:packageMatch(deal(seats.map(p=>p.uid),1,null,null,0,now(),cryptRandom),players,uid),{applyLocally:false});
   unsubs.push(onValue(matchRef,s=>{hostFull=s.val();if(hostFull?.state&&hostFull?.actions?.[hostFull.state.turn])dispatch()},e=>say(errText(e),true)))
 }
 unsubs.push(onValue(ref(db,path+'/public'),s=>{pub=s.val();render()},e=>wait(errText(e))));
 unsubs.push(onValue(ref(db,path+'/hands/'+uid),s=>{priv=s.val();render()},e=>wait(errText(e))));
 unsubs.push(onValue(ref(db,path+'/actions/'+uid),s=>{pending=s.exists()&&s.val()?.rev===pub?.rev;render()},e=>say(errText(e),true)));
 unsubs.push(onValue(roomRef,s=>{room=s.val();if(!room||room.status!=='open'||!isMember(room)){closed=true;detach();wait('تم إغلاق الغرفة أو مغادرتها.')}} ,()=>{closed=true;detach();wait('انتهت صلاحية الغرفة.')}));
}
onAuthStateChanged(auth,async u=>{detach();closed=false;if(!u?.emailVerified){wait('سجّل الدخول وأكّد بريدك من صفحة الغرف أولاً.');return}uid=u.uid;try{await start()}catch(e){wait(errText(e));}});
setInterval(()=>{if(!pub)return;let deadline=pub.phase==='playing'?pub.deadline:pub.nextAt;$('timer').textContent=deadline&&pub.phase!=='finished'?Math.max(0,Math.ceil((deadline-now())/1000))+' ث':'—';if(host&&pub.phase==='playing'&&now()>=pub.deadline)dispatch(true);if(host&&pub.phase==='roundEnd'&&now()>=pub.nextAt)dispatch(false,true);},500);
