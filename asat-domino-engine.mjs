export const allTiles=()=>Array.from({length:7},(_,a)=>Array.from({length:7-a},(_,j)=>a+'-'+(a+j))).flat();
export const pips=t=>String(t).split('-').map(Number);
const sum=h=>(h||[]).reduce((n,t)=>n+pips(t).reduce((a,b)=>a+b,0),0);
const list=x=>Array.isArray(x)?x.filter(t=>t!=null):Object.values(x||{});
const team=(s,uid)=>s.order.length===4?s.order.indexOf(uid)%2:s.order.indexOf(uid);
function shuffle(a,random=Math.random){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
export function deal(order,round=1,starter=null,scores=null,revision=0,now=Date.now(),random=Math.random,mode='legacy',roundWins=null){
 if(![2,3,4].includes(order.length)||new Set(order).size!==order.length)throw Error('Invalid seats');
 let deck=shuffle(allTiles(),random);
 // The first round always opens with 6/6. For 2/3 seats keep it in the dealt portion.
 if(round===1){const idx=deck.indexOf('6-6');if(idx>=7*order.length){const swap=Math.floor(random()*7*order.length);[deck[idx],deck[swap]]=[deck[swap],deck[idx]]}}
 let hands={};order.forEach((uid,i)=>hands[uid]=deck.slice(i*7,i*7+7));const stock=deck.slice(order.length*7);
 const first=round===1?order.find(uid=>hands[uid].includes('6-6')):(order.includes(starter)?starter:order[0]);
 return {order:[...order],round,mode,roundWins:roundWins||Array(order.length===4?2:order.length).fill(0),starter:first,turn:first,chain:[],hands,stock,passes:0,rev:revision,deadline:now+20000,phase:'playing',scores:scores||Array(order.length===4?2:order.length).fill(0),last:{kind:'deal',uid:first}};
}
export function normalize(s){return {...s,order:list(s.order),chain:list(s.chain),stock:list(s.stock),scores:list(s.scores),roundWins:s.roundWins?list(s.roundWins):Array(list(s.order).length===4?2:list(s.order).length).fill(0),mode:s.mode||'legacy',hands:Object.fromEntries(list(s.order).map(uid=>[uid,list(s.hands?.[uid])]))}}
export function legalSides(s,t){
 if(!s.chain.length)return s.round===1&&t!=='6-6'?[]:['start'];
 let [a,b]=pips(t),l=pips(s.chain[0])[0],r=pips(s.chain.at(-1))[1];
 return [ ...(a===l||b===l?['left']:[]), ...(a===r||b===r?['right']:[]) ];
}
const canPlay=(s,uid)=>s.hands[uid].some(t=>legalSides(s,t).length);
function ended(s,uid,now,blocked=false){
 let totals=s.scores.map((_,i)=>s.order.filter(u=>team(s,u)===i).reduce((n,u)=>n+sum(s.hands[u]),0));
 let winTeam=uid===null?-1:team(s,uid);
 if(blocked){let min=Math.min(...totals);let best=totals.map((n,i)=>n===min?i:-1).filter(i=>i>=0);winTeam=best.length===1?best[0]:-1;if(winTeam>=0)uid=s.order.filter(u=>team(s,u)===winTeam).sort((a,b)=>sum(s.hands[a])-sum(s.hands[b]))[0];}
 let earned=winTeam<0?0:totals.reduce((n,v,i)=>i===winTeam?n:n+v,0);
 if(winTeam>=0){s.scores[winTeam]+=earned;s.roundWins[winTeam]=(s.roundWins[winTeam]||0)+1}
 let won=winTeam>=0&&(s.mode==='single'||s.mode==='three'&&s.roundWins[winTeam]>=2||s.mode==='151'&&s.scores[winTeam]>=151||s.mode==='legacy'&&(s.order.length!==4||s.scores[winTeam]>=151));
 s.phase=won?'finished':'roundEnd';
 s.result={winner:uid||'',winnerTeam:winTeam,points:earned,blocked,totals};s.turn='';s.deadline=0;s.nextAt=now+10000;s.last={kind:'result',uid:uid||''};return s
}
export function move(raw,uid,a,now=Date.now()){
 const s=normalize(raw);
 if(s.phase!=='playing'||uid!==s.turn||a.rev!==s.rev||!s.order.includes(uid))throw Error('Wrong turn or revision');
 const h=s.hands[uid];let kind=a.kind;
 if(kind==='play'){
   if(!h.includes(a.tile)||!legalSides(s,a.tile).includes(a.side))throw Error('Illegal tile');
   const [x,y]=pips(a.tile);h.splice(h.indexOf(a.tile),1);
   if(a.side==='start')s.chain=[a.tile];else if(a.side==='left'){let e=pips(s.chain[0])[0];s.chain.unshift(y===e?a.tile:y+'-'+x)}else{let e=pips(s.chain.at(-1))[1];s.chain.push(x===e?a.tile:y+'-'+x)}
   s.passes=0;s.rev++;s.last={kind:'play',uid,tile:a.tile,side:a.side};
   if(!h.length)return ended(s,uid,now);
 }else if(kind==='draw'){
   if(canPlay(s,uid)||!s.stock.length)throw Error('Illegal draw');
   h.push(s.stock.pop());s.rev++;s.deadline=now+20000;s.last={kind:'draw',uid};return s;
 }else if(kind==='pass'){
   if(canPlay(s,uid)||s.stock.length)throw Error('Illegal pass');
   s.passes++;s.rev++;s.last={kind:'pass',uid};
   if(s.passes>=s.order.length)return ended(s,null,now,true);
 }else throw Error('Unknown move');
 s.turn=s.order[(s.order.indexOf(uid)+1)%s.order.length];s.deadline=now+20000;return s
}
export function automatic(s){s=normalize(s);let uid=s.turn;for(const t of s.hands[uid]||[]){let sides=legalSides(s,t);if(sides.length)return {kind:'play',tile:t,side:sides[0],rev:s.rev}}return {kind:s.stock.length?'draw':'pass',tile:'',side:'',rev:s.rev}}
export function nextRound(raw,now=Date.now(),random=Math.random){
 const s=normalize(raw);if(s.phase!=='roundEnd'||now<s.nextAt)throw Error('Wait for result');
 return deal(s.order,s.round+1,s.result?.winner||s.starter,s.scores,s.rev+1,now,random,s.mode,s.roundWins)
}
export function packageMatch(raw,players,owner){
 const s=normalize(raw);
 return {owner,state:s,public:{order:s.order,players,round:s.round,mode:s.mode,roundWins:s.roundWins,starter:s.starter,turn:s.turn,chain:s.chain,stockCount:s.stock.length,counts:Object.fromEntries(s.order.map(uid=>[uid,s.hands[uid].length])),rev:s.rev,phase:s.phase,deadline:s.deadline,scores:s.scores,last:s.last,...(s.result?{result:s.result,nextAt:s.nextAt}:{}),},hands:Object.fromEntries(s.order.map(uid=>[uid,{rev:s.rev,tiles:s.hands[uid]}]))}
}
