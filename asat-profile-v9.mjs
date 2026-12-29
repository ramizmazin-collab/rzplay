import {ref,get,set} from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-database.js';
export const avatars=['👨🏻','👩🏻','👨🏽‍🦱','👩🏽‍🦱','👨🏾‍🦲','👩🏾‍🦱','👨🏼‍🦰','👩🏼‍🦰','🧔🏻','👩🏻‍🦳','👨🏿','👩🏿'];
const cache=new Map();
const validPhoto=p=>typeof p==='string'&&p.length<120001&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p);
export function face(p={}){
 let el=document.createElement('span');el.className='asat-face';el.style.cssText='display:inline-grid;place-items:center;vertical-align:middle;width:42px;height:42px;flex:0 0 42px;border-radius:50%;overflow:hidden;background:linear-gradient(135deg,#325667,#162634);border:1px solid #b99450;font-size:25px';
 if(validPhoto(p.photo)){let im=document.createElement('img');im.src=p.photo;im.alt='';im.style.cssText='width:100%;height:100%;object-fit:cover';el.append(im)}else el.textContent=avatars[p.avatar]||avatars[0];return el;
}
export async function profile(db,uid,fallback='لاعب',fresh=false){
 let c=cache.get(uid);if(!fresh&&c&&Date.now()-c.t<30000)return c.p;
 let p=(await get(ref(db,'asatProfilesV1/'+uid))).val()||{name:fallback,avatar:0,hideHistory:false,joinedAt:0};cache.set(uid,{t:Date.now(),p});return p;
}
export async function saveProfile(db,uid,p){await set(ref(db,'asatProfilesV1/'+uid),p);cache.set(uid,{t:Date.now(),p});return p}
export function playerFace(db,uid,name,onClick){let b=document.createElement('button');b.type='button';b.className='player-profile-button';b.style.cssText='display:inline-flex;align-items:center;gap:7px;min-height:0;padding:3px 6px;border:0;background:transparent;color:inherit;font:inherit;text-align:start';let label=document.createElement('span');label.textContent=name;b.append(face(),label);profile(db,uid,name).then(p=>b.firstChild.replaceWith(face(p))).catch(()=>{});b.onclick=e=>{e.stopPropagation();onClick?onClick(uid,name):openProfile(db,uid,name)};return b}
const title=m=>({151:'151 نقطة',three:'الفوز بجولتين',single:'مباراة واحدة',legacy:'النظام السابق'})[m]||'مباراة';
function node(tag,t,cl){let e=document.createElement(tag);if(t!=null)e.textContent=t;if(cl)e.className=cl;return e}
export async function openProfile(db,uid,name,edit=null){
 let d=document.createElement('dialog');d.style.cssText='color:#f5e6c1;background:#14232f;border:1px solid #c4a364;border-radius:20px;padding:20px;width:min(94vw,620px);max-height:86dvh;overflow:auto;direction:rtl;font:15px system-ui;box-shadow:0 16px 80px #000b';let close=node('button','إغلاق');close.onclick=()=>d.close();d.append(close,node('p','تحميل الملف الشخصي...'));document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();
 try{
 let p=await profile(db,uid,name,true);if(!d.isConnected)return;d.replaceChildren(close);let head=node('div');head.style.cssText='display:flex;align-items:center;gap:12px;margin:22px 0';let f=face(p);f.style.width=f.style.height='72px';f.style.fontSize='44px';head.append(f,node('h2',p.name||name));d.append(head);if(p.joinedAt)d.append(node('p','عضو منذ '+new Date(p.joinedAt).toLocaleDateString('ar',{year:'numeric',month:'long'})));
 if(edit){let b=node('button','تعديل الحساب والصورة');b.onclick=()=>{d.close();edit(p)};d.append(b)}
 const stat=(await get(ref(db,'asatPlayerStatsV1/'+uid))).val()||{};let all=Object.values(stat);
 d.append(node('h3','إحصائيات المباريات'));
 for(let game of ['domino','konkan']){let list=all.filter(x=>x.game===game),wins=list.filter(x=>x.outcome==='won').length,losses=list.filter(x=>x.outcome==='lost').length,draws=list.filter(x=>x.outcome==='draw').length;let box=node('div');box.style.cssText='padding:12px;margin:8px 0;border:1px solid #53616a;border-radius:12px';box.append(node('strong',game==='domino'?'دومينو':'كونكان'),node('p','لعب '+list.length+' · فوز '+wins+' · خسارة '+losses+' · تعادل '+draws+' · نسبة الفوز '+(list.length?Math.round(wins/list.length*100):0)+'% · انسحابات '+list.filter(x=>x.forfeit).length));d.append(box)}
 d.append(node('h3','آخر 3 مباريات'));try{let history=(await get(ref(db,'asatPlayerHistoryV1/'+uid))).val()||{};let recent=Object.values(history).sort((a,b)=>b.finishedAt-a.finishedAt).slice(0,3);if(!recent.length)d.append(node('p','لا توجد مباريات مسجّلة بعد.'));for(let m of recent){let box=node('div');box.style.cssText='padding:10px;border:1px solid #53616a;border-radius:10px;margin:8px 0';box.append(node('strong',(m.forfeit?'انسحاب':m.outcome==='won'?'فوز':m.outcome==='lost'?'خسارة':'تعادل')+' · '+title(m.mode)+' · '+m.capacity+' لاعبين'),node('p',new Date(m.finishedAt).toLocaleString('ar')+' · '+m.rounds+' جولات · '+m.points+' نقطة'));for(let x of Object.values(m.players||{}))box.append(node('div',x.name+' — '+x.points+' نقطة'));d.append(box)}}catch{d.append(node('p','سجل المباريات خاص.'))}
 d.append(node('p','تُحتسب النتائج من المباريات المكتملة بعد إطلاق هذه النسخة.'));
 }catch(e){d.append(node('p','تعذر تحميل الملف: '+(e.code||'خطأ اتصال')))}
}
export async function jpeg(file){if(!file||!file.type.startsWith('image/'))throw Error('اختار صورة صالحة.');if(file.size>15*1024*1024)throw Error('الصورة أكبر من 15 MB.');let url=URL.createObjectURL(file);try{let im=new Image();im.src=url;await im.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=280;let side=Math.min(im.width,im.height);canvas.getContext('2d').drawImage(im,(im.width-side)/2,(im.height-side)/2,side,side,0,0,280,280);let data=canvas.toDataURL('image/jpeg',.72);if(!validPhoto(data))throw Error('الصورة كبيرة؛ اختار صورة ثانية.');return data}finally{URL.revokeObjectURL(url)}}
export async function saveMatch(db,code,pub,forfeits={}){
 if(pub.phase!=='finished')return;const order=Object.values(pub.order||{}),scores=pub.scores||{},mode=pub.mode||'legacy';const team=i=>order.length===4?i%2:i;
 let players=Object.fromEntries(order.map((u,i)=>['p'+(i+1),{name:pub.players[u],points:Number(scores[team(i)]||0)}]));
 await Promise.all(order.map(async(u,i)=>{let outcome=pub.result.winnerTeam===-1?'draw':pub.result.winnerTeam===team(i)?'won':'lost';let core={game:'domino',mode,capacity:order.length,outcome,...(forfeits[u]?{forfeit:true}:{})};let stat=ref(db,'asatPlayerStatsV1/'+u+'/'+code),history=ref(db,'asatPlayerHistoryV1/'+u+'/'+code);if(!(await get(stat)).exists())await set(stat,core);try{await set(history,{...core,rounds:pub.round,points:players['p'+(i+1)].points,players,finishedAt:Date.now()})}catch(e){if(!String(e.code||e.message).includes('PERMISSION_DENIED'))throw e}}))
}

