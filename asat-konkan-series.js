/* Independent ASAT match scoring. A round's card penalty values come from the existing game. */
(function(g){
function create(mode,n){
 if(!['single','121','team151','team3','round6'].includes(mode)||![2,3,4].includes(n)||(mode.startsWith('team')&&n!==4))throw Error('Invalid Konkan match settings');
 return {mode,n,active:Array.from({length:n},(_,i)=>i),scores:Array(n).fill(0),teams:[0,0],wins:[0,0],round:1,finished:false,winner:null,eliminated:[],history:[]}
}
function scoreRound(s,w,penalties,special=false){
 if(s.finished||!s.active.includes(w)||penalties.length!==s.n||penalties.some(x=>!Number.isFinite(x)))throw Error('Invalid round');
 let q={...s,active:[...s.active],scores:[...s.scores],teams:[...s.teams],wins:[...s.wins],eliminated:[...s.eliminated],history:[...s.history]};
 for(let i of s.active)q.scores[i]+=penalties[i];
 if(q.mode==='single'){q.finished=true;q.winner=w}
 else if(q.mode==='round6'){if(q.round>=6){const min=Math.min(...q.scores),leaders=q.active.filter(i=>q.scores[i]===min);if(special||leaders.length===1){q.finished=true;q.winner=special?w:leaders[0]}}}
 else if(q.mode==='121'){let out=q.active.filter(i=>q.scores[i]>=121);if(out.length===q.active.length){let min=Math.min(...out.map(i=>q.scores[i]));out=out.filter(i=>q.scores[i]>min)}q.eliminated.push(...out);q.active=q.active.filter(i=>!out.includes(i));if(q.active.length===1){q.finished=true;q.winner=q.active[0]}}
 else{q.wins[w%2]++;q.teams=[q.scores[0]+q.scores[2],q.scores[1]+q.scores[3]];if(q.mode==='team3'&&q.wins[w%2]>=2){q.finished=true;q.winner=w%2}if(q.mode==='team151'&&Math.max(...q.teams)>=151&&q.teams[0]!==q.teams[1]){q.finished=true;q.winner=q.teams[0]<q.teams[1]?0:1}}
 q.history.push({round:q.round,winner:w,penalties:[...penalties],scores:[...q.scores]});if(!q.finished)q.round++;return q;
}
g.ASATKonkanSeries={create,scoreRound};if(typeof module!=='undefined')module.exports=g.ASATKonkanSeries;
})(globalThis);
