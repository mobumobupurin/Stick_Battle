// INCRE DICE — テーブルのダイスにカーソルを重ねて（スマホはなぞって）振り、出目に応じてお金を稼ぐ。
// DiceSim は画面に依存しない計算部分（テストから直接呼べる）。数値の一覧は docs/INCREMENTAL_WORLD.md。
const DiceSim=(()=>{
 // ---- ダイス7種 ----
 // base：出目1あたりの収入 / price,r：購入価格 P(n)=price×r^n（n=いまの所持数）
 // upg：Moneyアップグレード「○○ Income」の価格 base×r^Lv / unlock：スキルツリーで解放するDM / dm：DM獲得量スキルの基準DM
 const TYPES=[
  {id:'just',   name:'ジャストダイス',     en:'Just Dice',    base:1,     price:10,  r:1.1,upg:{base:50,   r:1.6},unlock:0,     dm:15},
  {id:'bronze', name:'ブロンズダイス',     en:'Bronze Dice',  base:8,     price:150, r:1.1,upg:{base:600,  r:1.6},unlock:50,    dm:40},
  {id:'silver', name:'シルバーダイス',     en:'Silver Dice',  base:20,    price:410, r:1.1,upg:{base:3500, r:1.6},unlock:250,   dm:150},
  {id:'gold',   name:'ゴールドダイス',     en:'Gold Dice',    base:120,   price:3000,r:1.1,upg:{base:32000,r:4},  unlock:1000,  dm:500},
  {id:'emerald',name:'エメラルドダイス',   en:'Emerald Dice', base:900,   price:5e4, r:1.1,upg:{base:3.2e5,r:4},  unlock:5000,  dm:2000},
  {id:'ruby',   name:'ルビーダイス',       en:'Ruby Dice',    base:6000,  price:5e5, r:1.1,upg:{base:1.28e6,r:4}, unlock:25000, dm:8000},
  {id:'diamond',name:'ダイヤモンドダイス', en:'Diamond Dice', base:50000, price:5e6, r:1.1,upg:{base:4e7,  r:4},  unlock:120000,dm:30000}
 ];
 const T=Object.fromEntries(TYPES.map(t=>[t.id,t]));
 const CAP_START=50,CAP_STEP=10,CAP_LEVELS=5,INCOME_MAX=10,AREA_MAX=50,DM_UNLOCK=1000;

 // ---- スキルツリー（DMで強化） x,y は画面上の位置 ----
 const SKILLS=[
  {id:'overall',x:0,y:0,icon:'💰',name:'全体収入アップ',desc:'すべての収入が+25%ずつ増える。',max:10,base:30,g:2.5,req:[]},
  {id:'area',   x:0,y:-1,icon:'⭕',name:'エリア解放',desc:'カーソルのまわりのダイスもまとめて振れる。範囲は「強化」タブで広げる。',max:1,base:300,g:1,req:['overall']},
  {id:'idle',   x:0,y:-2,icon:'🤖',name:'放置モード解放',desc:'カーソルが勝手に動いてダイスを振る。Iキーか画面のボタンで切り替え。',max:1,base:1000,g:1,req:['area']},
  {id:'income', x:-1,y:-1,icon:'📈',name:'ダイス収入アップ',desc:'すべてのダイスの収入が+10%ずつ増える。',max:10,base:100,g:2,req:['overall']},
  {id:'speed',  x:-1,y:0,icon:'⏩',name:'ロール速度',desc:'ダイスが早く着地して、すぐ振り直せる。',max:5,base:50,g:3,req:['overall']},
  {id:'reroll', x:-2,y:0,icon:'🔁',name:'自動振り直し',desc:'着地したダイスが、この確率でもう一度勝手に転がる。',max:10,base:80,g:2,req:['speed']},
  {id:'high',   x:-3,y:0,icon:'🎯',name:'高い目が出やすい',desc:'1〜3が出たとき、この確率で振り直して高いほうを取る。',max:10,base:120,g:2.2,req:['reroll']}
 ];
 for(let f=1;f<=6;f++)SKILLS.push({id:'face'+f,x:-1-((f-1)%3),y:1+Math.floor((f-1)/3),icon:'⚀⚁⚂⚃⚄⚅'[f-1],name:`出目${f}の収入`,desc:`出目${f}が出たときの収入が+50%ずつ増える。`,max:5,base:30+f*15,g:2,req:[f<=3?'speed':'face'+(f-3)]});
 TYPES.forEach((t,i)=>{
  if(i>0)SKILLS.push({id:'unlock_'+t.id,x:i,y:0,dice:t.id,name:t.name+'解放',desc:`${t.name}を買えるようになる。出目1あたり$${t.base}。`,max:1,base:t.unlock,g:1,req:[i===1?'overall':'unlock_'+TYPES[i-1].id]});
  const need=i?['unlock_'+t.id]:['overall'];
  SKILLS.push({id:'cap_'+t.id,x:i,y:1,dice:t.id,mini:'cap',name:t.name+' 上限',desc:`${t.name}の購入上限が+${CAP_STEP}個ずつ増える（最大100個）。`,max:CAP_LEVELS,base:Math.max(20,t.unlock*0.6),g:2,req:need});
  SKILLS.push({id:'dm_'+t.id,x:i,y:2,dice:t.id,mini:'dm',name:t.name+' DM',desc:`${t.name}を振るたびにもらえるDMが+1ずつ増える（最大+5）。`,max:5,base:t.dm,g:2.5,req:need});
 });
 const SK=Object.fromEntries(SKILLS.map(n=>[n.id,n]));

 function fresh(){return {v:3,money:0,dm:0,dmOn:false,owned:{just:1},unlocked:['just'],mup:{},area:0,skills:{},idle:false,stars:0,
  allTime:0,run:0,allDm:0,rolls:0,best:0,faces:[0,0,0,0,0,0],autoRate:0,autoDmRate:0,saved:Date.now()};}
 const num=v=>Number(v)>=0&&isFinite(v)?Number(v):0;
 function normalize(d){
  const f=fresh();if(!d||typeof d!=='object'||d.v!==3)return f;
  const s=Object.assign(f,d);
  for(const k of ['money','dm','stars','allTime','run','allDm','rolls','best','autoRate','autoDmRate'])s[k]=num(s[k]);
  s.dmOn=!!s.dmOn;s.idle=!!s.idle;
  const sk={};SKILLS.forEach(n=>{const v=Math.min(n.max,Math.floor(num((d.skills||{})[n.id])));if(v)sk[n.id]=v;});s.skills=sk;
  s.unlocked=TYPES.filter((t,i)=>i===0||sk['unlock_'+t.id]).map(t=>t.id);
  const o={},m={};s.unlocked.forEach(id=>{o[id]=Math.min(cap(s,id),Math.floor(num((d.owned||{})[id])));m[id]=Math.min(INCOME_MAX,Math.floor(num((d.mup||{})[id])));});
  if(!o.just)o.just=1;s.owned=o;s.mup=m;
  s.area=Math.min(AREA_MAX,Math.floor(num(s.area)));
  s.faces=Array.from({length:6},(_,i)=>Math.floor(num((d.faces||[])[i])));
  if(!sk.idle)s.idle=false;
  return s;
 }
 const lv=(s,id)=>s.skills[id]|0;
 const owned=(s,id)=>s.owned[id]|0;
 const totalDice=s=>TYPES.reduce((a,t)=>a+owned(s,t.id),0);
 const cap=(s,id)=>CAP_START+CAP_STEP*lv(s,'cap_'+id);

 // ---- お金 ----
 function price(t,n,qty=1){return Math.round(t.price*Math.pow(t.r,n)*(Math.pow(t.r,qty)-1)/(t.r-1));}
 function maxBuy(s,id){const t=T[id];if(!t||!s.unlocked.includes(id))return 0;const n=owned(s,id);let q=0;while(n+q<cap(s,id)&&price(t,n,q+1)<=s.money)q++;return q;}
 function buy(s,id,qty=1){
  const t=T[id];if(!t||!s.unlocked.includes(id))return 0;
  const n=owned(s,id);if(qty==='max')qty=maxBuy(s,id);
  qty=Math.min(qty,cap(s,id)-n);if(!(qty>0))return 0;
  const c=price(t,n,qty);if(c>s.money)return 0;
  s.money-=c;s.owned[id]=n+qty;return qty;
 }
 function unlockDM(s){if(s.dmOn||s.money<DM_UNLOCK)return false;s.money-=DM_UNLOCK;s.dmOn=true;return true;}
 const mupCost=(s,id)=>{const t=T[id],l=s.mup[id]|0;return t&&s.unlocked.includes(id)&&l<INCOME_MAX?Math.round(t.upg.base*Math.pow(t.upg.r,l)):Infinity;};
 function buyMup(s,id){const c=mupCost(s,id);if(c>s.money)return false;s.money-=c;s.mup[id]=(s.mup[id]|0)+1;return true;}
 const areaCost=s=>lv(s,'area')&&s.area<AREA_MAX?Math.ceil(100*Math.pow(1.3,s.area)):Infinity;
 function buyArea(s){const c=areaCost(s);if(c>s.money)return false;s.money-=c;s.area++;return true;}

 // ---- スキル ----
 const skillCost=(s,id)=>{const n=SK[id];if(!n)return Infinity;const l=lv(s,id);return l<n.max?Math.ceil(n.base*Math.pow(n.g,l)):Infinity;};
 const skillOpen=(s,id)=>{const n=SK[id];return !!n&&s.dmOn&&n.req.every(r=>lv(s,r)>0);};
 function buySkill(s,id){
  const c=skillCost(s,id);if(!skillOpen(s,id)||c>s.dm)return false;
  s.dm-=c;s.skills[id]=lv(s,id)+1;
  const n=SK[id];if(id.startsWith('unlock_')&&!s.unlocked.includes(n.dice)){s.unlocked.push(n.dice);s.owned[n.dice]=0;s.mup[n.dice]=0;}
  return true;
 }

 // ---- ロール ----
 const starMult=s=>1+0.1*s.stars;
 const incomeMult=(s,id,face)=>T[id].base*Math.pow(1.4,s.mup[id]|0)*(1+0.5*lv(s,'face'+face))*(1+0.25*lv(s,'overall'))*(1+0.1*lv(s,'income'))*starMult(s);
 const payout=(s,id,face)=>face*incomeMult(s,id,face);
 const dmPerRoll=(s,id)=>s.dmOn?(1+lv(s,'dm_'+id))*starMult(s):0;
 const landTime=s=>Math.round(700*(1-0.12*lv(s,'speed')));        // ms
 const rerollChance=s=>0.03*lv(s,'reroll');
 const highChance=s=>0.04*lv(s,'high');
 const areaRadius=s=>lv(s,'area')?30+5*s.area:0;                    // px
 function rollFace(s,rng=Math.random){
  let f=1+Math.floor(rng()*6);
  if(f<=3&&rng()<highChance(s))f=Math.max(f,1+Math.floor(rng()*6));
  return f;
 }
 function gain(s,money,dm=0){s.money+=money;s.run+=money;s.allTime+=money;s.dm+=dm;s.allDm+=dm;}
 function roll(s,id,rng=Math.random){
  if(!T[id])return null;
  const face=rollFace(s,rng),money=payout(s,id,face),dm=dmPerRoll(s,id);
  gain(s,money,dm);s.rolls++;s.faces[face-1]++;if(money>s.best)s.best=money;
  return {id,face,money,dm};
 }
 function avgFaceIncome(s,id){let a=0;for(let f=1;f<=6;f++)a+=payout(s,id,f);return a/6;}
 const tableValue=s=>TYPES.reduce((a,t)=>a+owned(s,t.id)*avgFaceIncome(s,t.id),0);

 // ---- 転生：累計のお金からスター。スター1つで収入とDMが+10% ----
 const starsFor=all=>Math.floor(Math.cbrt(all/1e8));
 const starGain=s=>Math.max(0,starsFor(s.allTime)-s.stars);
 function prestige(s){
  const g=starGain(s);if(!g)return 0;
  const keep={stars:s.stars+g,allTime:s.allTime,allDm:s.allDm,rolls:s.rolls,best:s.best,faces:s.faces};
  Object.assign(s,fresh(),keep);return g;
 }
 // ---- 留守のあいだ：放置モードをONにしたまま閉じたときだけ。最大8時間、効率50% ----
 const OFFLINE_CAP=8*3600,OFFLINE_RATE=0.5;
 function offline(s,now=Date.now()){
  const sec=Math.min(OFFLINE_CAP,Math.max(0,(now-(s.saved||now))/1000));
  if(sec<60||!s.idle||!lv(s,'idle'))return {sec,money:0,dm:0};
  const money=s.autoRate*sec*OFFLINE_RATE,dm=s.autoDmRate*sec*OFFLINE_RATE;
  gain(s,money,dm);return {sec,money,dm};
 }
 return {TYPES,SKILLS,SK,CAP_START,CAP_STEP,INCOME_MAX,AREA_MAX,DM_UNLOCK,fresh,normalize,lv,owned,totalDice,cap,price,maxBuy,buy,unlockDM,mupCost,buyMup,areaCost,buyArea,
  skillCost,skillOpen,buySkill,incomeMult,payout,dmPerRoll,landTime,rerollChance,highChance,areaRadius,rollFace,gain,roll,avgFaceIncome,tableValue,starsFor,starGain,prestige,offline};
})();
if(typeof module!=='undefined')module.exports=DiceSim;

if(typeof document!=='undefined'&&typeof IW!=='undefined')(()=>{
 const KEY='iw.dice.v3',S=DiceSim,F=IW.fmt,MAX_POPS=36;
 let s=S.normalize(IW.store.load(KEY));
 const PIPS={1:[5],2:[3,7],3:[3,5,7],4:[1,3,7,9],5:[1,3,5,7,9],6:[1,3,4,6,7,9]};
 const pips=n=>[1,2,3,4,5,6,7,8,9].map(p=>`<i${PIPS[n].includes(p)?' class="on"':''}></i>`).join('');
 const ART='<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="400" height="220" fill="#1d6b45"/><g stroke="#111" stroke-width="3"><rect x="60" y="40" width="34" height="34" rx="5" fill="#f4f1ea" transform="rotate(-14 77 57)"/><rect x="170" y="120" width="34" height="34" rx="5" fill="#e08a3a"/><rect x="250" y="50" width="34" height="34" rx="5" fill="#c9ced6" transform="rotate(20 267 67)"/><rect x="320" y="140" width="34" height="34" rx="5" fill="#f2c230"/><rect x="110" y="150" width="34" height="34" rx="5" fill="#2fbf71" transform="rotate(8 127 167)"/><rect x="215" y="160" width="34" height="34" rx="5" fill="#ff6fa8" transform="rotate(-10 232 177)"/><rect x="292" y="96" width="34" height="34" rx="5" fill="#7fe4ff"/></g><circle cx="150" cy="100" r="44" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="6 5" opacity=".7"/><g font-family="monospace" font-weight="900" font-size="18"><text x="96" y="40" fill="#d8e85a">$6</text><text x="290" y="44" fill="#d8e85a">$60</text><text x="232" y="152" fill="#c79bff">+1DM</text></g></svg>';

 let root,els={},tab='shop',buyQty=1,lastSide='',raf=0,last=0,saveTimer=0,rateTimer=0,mounted=false,selSkill='overall',lastTree='';
 let dice=[],pointer=null,idleCur={x:0,y:0,tx:0,ty:0,target:null},autoMoney=0,autoDm=0,pops=0,W=1,H=1;
 const rnd=(a,b)=>a+Math.random()*(b-a);
 function save(){s.saved=Date.now();IW.store.save(KEY,s);}

 function mount(el,{onBack}={}){
  root=el;mounted=true;
  const off=S.offline(s);
  root.innerHTML=`<div class="dx">
   <div class="dx-table" data-k="table">
    <div class="dx-hud"><button class="dx-back" data-act="back">‹ WORLD</button><span class="dx-name">INCRE DICE</span><button class="dx-idle" data-act="idle" data-k="idleBtn" hidden></button></div>
    <div class="dx-money"><span data-k="money">$0</span><b data-k="dm" hidden></b><small data-k="rate"></small><em data-k="stars"></em></div>
    <div class="dx-layer" data-k="layer"></div>
    <div class="dx-fx" data-k="fx"></div>
    <div class="dx-ring" data-k="ring" hidden></div>
    <div class="dx-hand" data-k="hand" hidden><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 1h2v6h1V5h2v3h1V7h2v6l-2 2H6l-3-4V8h2v2h1z" fill="#fff" stroke="#000" stroke-width="1"/></svg></div>
    <div class="dx-hint" data-k="hint">ダイスにカーソルを重ねて振ろう（スマホはなぞる）</div>
    <div class="dx-tree" data-k="tree" hidden></div>
   </div>
   <aside class="dx-side">
    <nav class="dx-tabs"><button data-tab="shop">ショップ</button><button data-tab="up">強化</button><button data-tab="skill" data-k="skillTab">スキル</button><button data-tab="pr">転生</button></nav>
    <div class="dx-qty" data-k="qty"><button data-q="1">×1</button><button data-q="10">×10</button><button data-q="max">MAX</button></div>
    <div class="dx-list" data-k="list"></div>
   </aside>
   <div class="dj-toast" data-k="toast" hidden></div>
  </div>`;
  root.querySelectorAll('[data-k]').forEach(e=>els[e.dataset.k]=e);
  dice=[];measure();syncDice();
  idleCur.x=W/2;idleCur.y=H/2;idleCur.tx=W/2;idleCur.ty=H/2;idleCur.target=null;
  root.addEventListener('click',onClick);
  els.list.addEventListener('click',onSide);
  els.tree.addEventListener('click',e=>{const b=e.target.closest('[data-node]');if(b){selSkill=b.dataset.node;lastTree='';lastSide='';render(true);}});
  const tb=els.table;
  tb.addEventListener('pointermove',onPointer);
  tb.addEventListener('pointerdown',e=>{if(e.target.closest('button:not(.dx-die),.dx-tree'))return;e.preventDefault();onPointer(e);});
  tb.addEventListener('pointerleave',()=>{pointer=null;els.ring.hidden=true;});
  tb.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse'){pointer=null;els.ring.hidden=true;}});
  tb.addEventListener('touchstart',e=>{if(!e.target.closest('button:not(.dx-die),.dx-tree'))e.preventDefault();},{passive:false});
  addEventListener('resize',measure);addEventListener('keydown',onKey);
  root.querySelector('[data-act=back]').onclick=e=>{e.stopPropagation();onBack&&onBack();};
  if(off.money>0)toast(`放置モードで $${F(off.money)}${off.dm?` と ${F(off.dm)} DM`:''} 稼ぎました（${IW.fmtTime(off.sec)}）`,6000);
  lastSide='';lastTree='';autoMoney=autoDm=0;last=performance.now();raf=requestAnimationFrame(frame);
  saveTimer=setInterval(save,5000);rateTimer=setInterval(measureRate,5000);
  render(true);
 }
 function unmount(){
  if(!mounted)return;mounted=false;save();
  cancelAnimationFrame(raf);clearInterval(saveTimer);clearInterval(rateTimer);
  removeEventListener('resize',measure);removeEventListener('keydown',onKey);
  root.innerHTML='';els={};dice=[];
 }
 function measure(){if(!els.table)return;const r=els.table.getBoundingClientRect();W=r.width||1;H=r.height||1;}
 // 放置モードの稼ぎを5秒ごとに測って、留守中の計算に使う
 function measureRate(){
  const k=0.3,on=s.idle&&S.lv(s,'idle');
  if(on){s.autoRate=s.autoRate*(1-k)+autoMoney/5*k;s.autoDmRate=s.autoDmRate*(1-k)+autoDm/5*k;}
  autoMoney=autoDm=0;
 }
 function onKey(e){if((e.key==='i'||e.key==='I')&&!e.repeat&&!/INPUT|TEXTAREA/.test(document.activeElement?.tagName||''))toggleIdle();}
 function toggleIdle(){if(!S.lv(s,'idle'))return;s.idle=!s.idle;toast(s.idle?'放置モード ON（Iキーでも切り替え）':'放置モード OFF',1800);render(true);}

 // 持っている数と画面のダイスの数をそろえる
 function syncDice(){
  S.TYPES.forEach(t=>{
   const want=S.owned(s,t.id),have=dice.filter(d=>d.id===t.id),drop=have.length>0;
   for(let i=have.length;i<want;i++)addDie(t.id,drop);
   for(let i=want;i<have.length;i++){have[i].el.remove();dice.splice(dice.indexOf(have[i]),1);}
  });
 }
 function addDie(id,drop){
  const d={id,x:rnd(2,98),y:rnd(11,97),r:rnd(-25,25),face:1+Math.floor(Math.random()*6),busy:false,auto:false};
  const el=document.createElement('span');el.className='dx-die t-'+id+(drop?' drop':'');
  el.innerHTML=pips(d.face);d.el=el;place(d);els.layer.appendChild(el);dice.push(d);
  if(drop)setTimeout(()=>el.classList.remove('drop'),450);
 }
 function place(d){d.el.style.left=d.x+'%';d.el.style.top=d.y+'%';d.el.style.setProperty('--r',d.r.toFixed(0)+'deg');}
 function onPointer(e){
  if(e.target.closest&&e.target.closest('.dx-tree,.dx-hud'))return;
  const r=els.table.getBoundingClientRect();pointer={x:e.clientX-r.left,y:e.clientY-r.top};
  hitAround(pointer.x,pointer.y,false);
 }
 // (x,y) のまわりのダイスを振る。エリア未解放ならカーソルの真下だけ
 function hitAround(x,y,auto){
  const rad=S.areaRadius(s),reach=rad+dieHalf();
  for(const d of dice){
   if(d.busy)continue;
   const dx=d.x/100*W-x,dy=d.y/100*H-y;
   if(dx*dx+dy*dy<=reach*reach)startRoll(d,auto);
  }
  if(rad&&!auto&&pointer){els.ring.hidden=false;els.ring.style.left=x+'px';els.ring.style.top=y+'px';els.ring.style.width=els.ring.style.height=rad*2+'px';}
 }
 const dieHalf=()=>(W<820?11:Math.min(15,Math.max(11,W*0.011)));
 function startRoll(d,auto){
  if(d.busy||!mounted)return;
  d.busy=true;d.auto=auto;
  d.x=Math.min(98,Math.max(2,d.x+rnd(-2.5,2.5)));d.y=Math.min(97,Math.max(11,d.y+rnd(-2.5,2.5)));d.r=rnd(-35,35);
  d.el.style.setProperty('--t',S.landTime(s)+'ms');
  d.el.innerHTML=pips(1+Math.floor(Math.random()*6));
  d.el.classList.remove('rolling');void d.el.offsetWidth;d.el.classList.add('rolling');place(d);
  setTimeout(()=>land(d),S.landTime(s));
 }
 function land(d){
  if(!mounted||!d.el.isConnected)return;
  const r=S.roll(s,d.id);d.face=r.face;d.busy=false;d.el.innerHTML=pips(r.face);
  if(d.auto){autoMoney+=r.money;autoDm+=r.dm;}
  pop(d,r);
  if(Math.random()<S.rerollChance(s))setTimeout(()=>startRoll(d,d.auto),60);
 }
 function pop(d,r){
  if(pops>=MAX_POPS)return;pops++;
  const p=document.createElement('span');p.className='dx-pop'+(r.face===6?' six':'');p.textContent='$'+F(r.money);
  p.style.left=d.x+'%';p.style.top=d.y+'%';els.fx.appendChild(p);setTimeout(()=>{p.remove();pops--;},800);
 }
 function onClick(e){
  const t=e.target.closest('[data-tab],[data-q],[data-act=idle]');if(!t)return;
  if(t.dataset.act==='idle')return toggleIdle();
  if(t.dataset.tab){if(t.dataset.tab==='skill'&&!s.dmOn)return toast('ショップで「ダークマター」を解放するとスキルツリーが使える',2500);tab=t.dataset.tab;lastSide='';lastTree='';render(true);}
  else{buyQty=t.dataset.q==='max'?'max':+t.dataset.q;lastSide='';render(true);}
 }
 function toast(msg,ms){const t=els.toast;if(!t)return;t.textContent=msg;t.hidden=false;clearTimeout(t._h);t._h=setTimeout(()=>t.hidden=true,ms);}
 function onSide(e){
  const b=e.target.closest('button[data-buy],button[data-dmunlock],button[data-mup],button[data-area],button[data-skill],button[data-prestige]');if(!b||b.disabled)return;
  if(b.dataset.buy){if(S.buy(s,b.dataset.buy,buyQty))syncDice();}
  else if(b.dataset.dmunlock){if(S.unlockDM(s))toast('ダークマター解放！ ダイスを振るとDMが貯まる。「スキル」タブでスキルツリーへ',4000);}
  else if(b.dataset.mup)S.buyMup(s,b.dataset.mup);
  else if(b.dataset.area)S.buyArea(s);
  else if(b.dataset.skill){const id=b.dataset.skill;if(S.buySkill(s,id)){const n=S.SK[id];if(id.startsWith('unlock_'))toast(`${n.name}！ ショップで買えるようになった`,3000);else if(id==='idle')toast('放置モード解放！ 左上のボタンかIキーで切り替え',3500);else if(id==='area')toast('エリア解放！ カーソルのまわりもまとめて振れる',3000);}}
  else if(b.dataset.prestige){
   const g=S.starGain(s);
   if(g&&confirm(`転生しますか？\nお金・DM・ダイス・強化・スキルはリセットされ、スターが ${g} 個増えます（収入とDM +${g*10}%）。`)){S.prestige(s);syncDice();tab='shop';save();toast(`転生！ スター ${s.stars} 個`,4000);}
  }
  lastSide='';lastTree='';render(true);
 }
 function frame(t){
  const dt=Math.min(0.1,(t-last)/1000);last=t;
  if(s.idle&&S.lv(s,'idle')&&dice.length){
   const c=idleCur,sp=Math.max(260,W*0.45);
   if(!c.target||Math.hypot(c.tx-c.x,c.ty-c.y)<6||c.target.busy){
    const free=dice.filter(d=>!d.busy);const d=free.length?free[Math.floor(Math.random()*free.length)]:null;
    c.target=d;if(d){c.tx=d.x/100*W;c.ty=d.y/100*H;}
   }
   const dx=c.tx-c.x,dy=c.ty-c.y,dist=Math.hypot(dx,dy)||1,step=Math.min(dist,sp*dt);
   c.x+=dx/dist*step;c.y+=dy/dist*step;
   hitAround(c.x,c.y,true);
   els.hand.hidden=false;els.hand.style.left=c.x+'px';els.hand.style.top=c.y+'px';
   els.hand.style.setProperty('--rad',S.areaRadius(s)*2+'px');
  }else els.hand.hidden=true;
  render();raf=requestAnimationFrame(frame);
 }
 let sideClock=0;
 function render(force){
  if(!mounted)return;
  els.money.textContent='$'+F(s.money);
  els.dm.hidden=!s.dmOn;els.dm.textContent='◆ '+F(s.dm)+' DM';
  els.rate.textContent=s.idle&&s.autoRate?`放置 毎秒 約$${F(s.autoRate)}`:'';
  els.stars.textContent=s.stars?'★'+s.stars:'';
  els.hint.hidden=s.rolls>8;
  const idleOk=!!S.lv(s,'idle');els.idleBtn.hidden=!idleOk;if(idleOk){els.idleBtn.textContent='放置 '+(s.idle?'ON':'OFF');els.idleBtn.classList.toggle('on',s.idle);}
  els.skillTab.classList.toggle('dim',!s.dmOn);
  if(!force&&performance.now()-sideClock<200)return;sideClock=performance.now();
  root.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab));
  root.querySelectorAll('[data-q]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.q)===String(buyQty)));
  els.qty.hidden=tab!=='shop';
  els.tree.hidden=tab!=='skill';
  if(tab==='skill'){const th=treeHtml();if(th!==lastTree){els.tree.innerHTML=th;lastTree=th;}}
  const html=tab==='shop'?shopHtml():tab==='up'?upHtml():tab==='skill'?skillSide():prHtml();
  if(html!==lastSide){els.list.innerHTML=html;lastSide=html;}
 }
 const mini=(id,face=1)=>`<span class="dx-die mini t-${id}">${pips(face)}</span>`;
 function item(attrs,ok,icon,title,sub,right){return `<button class="dx-item" ${attrs} ${ok?'':'disabled'}>${icon}<span class="dx-it"><b>${title}</b>${sub}</span><span class="dx-ir">${right}</span></button>`;}
 function shopHtml(){
  let h=S.TYPES.filter(t=>s.unlocked.includes(t.id)).map(t=>{
   const n=S.owned(s,t.id),c0=S.cap(s,t.id),full=n>=c0;
   const q=buyQty==='max'?Math.max(1,S.maxBuy(s,t.id)):Math.min(buyQty,Math.max(1,c0-n)),c=S.price(t,n,q);
   return item(`data-buy="${t.id}"`,!full&&c<=s.money,mini(t.id),t.name+(q>1&&!full?` ×${q}`:''),`<small>出目1あたり $${F(S.incomeMult(s,t.id,1))}</small>`,`<em>${n}/${c0}</em>${full?'<span class="dx-c max">MAX</span>':`<span class="dx-c">$${F(c)}</span>`}`);
  }).join('');
  if(!s.dmOn)h+=item('data-dmunlock="1"',s.money>=S.DM_UNLOCK,'<span class="dx-ic dm">◆</span>','ダークマターを解放','<small>ダイスを振るとDMがもらえるようになり、スキルツリーが使える。</small>',`<span class="dx-c">$${F(S.DM_UNLOCK)}</span>`);
  else{const nx=S.TYPES.find(t=>!s.unlocked.includes(t.id));if(nx)h+=`<p class="dx-note">次のダイス：${nx.name}（スキルツリーで ${F(nx.unlock)} DM）</p>`;}
  return h;
 }
 function upHtml(){
  let h=S.TYPES.filter(t=>s.unlocked.includes(t.id)).map(t=>{
   const l=s.mup[t.id]|0,c=S.mupCost(s,t.id),max=l>=S.INCOME_MAX;
   return item(`data-mup="${t.id}"`,!max&&c<=s.money,mini(t.id,6),`${t.en.replace(' Dice','')} Income　Lv${l}`,`<small>${t.name}の収入が1.4倍ずつ増える。</small><small class="dx-sub">×${F(Math.pow(1.4,l))}${max?'':' → ×'+F(Math.pow(1.4,l+1))}</small>`,max?'<span class="dx-c max">MAX</span>':`<span class="dx-c">$${F(c)}</span>`);
  }).join('');
  if(S.lv(s,'area')){const c=S.areaCost(s),max=s.area>=S.AREA_MAX,r=S.areaRadius(s);
   h+=item('data-area="1"',!max&&c<=s.money,'<span class="dx-ic">⭕</span>',`Area Increase　Lv${s.area}`,`<small>カーソルのまわりの、まとめて振れる範囲が広がる。</small><small class="dx-sub">半径${r}px${max?'':' → '+(r+5)+'px'}</small>`,max?'<span class="dx-c max">MAX</span>':`<span class="dx-c">$${F(c)}</span>`);}
  else h+='<p class="dx-note">スキルツリーで「エリア解放」を取ると、範囲を広げる強化が出てくる。</p>';
  return h;
 }
 function nodeState(n){const l=S.lv(s,n.id);return l>=n.max?'done':S.skillOpen(s,n.id)?(S.skillCost(s,n.id)<=s.dm?'buy':'open'):'locked';}
 function treeHtml(){
  const xs=S.SKILLS.map(n=>n.x),ys=S.SKILLS.map(n=>n.y),minX=Math.min(...xs),minY=Math.min(...ys);
  const G=84,P=44,pos=n=>({x:(n.x-minX)*G+P,y:(n.y-minY)*G+P});
  const w=(Math.max(...xs)-minX)*G+P*2,h=(Math.max(...ys)-minY)*G+P*2;
  const lines=S.SKILLS.flatMap(n=>n.req.map(r=>{const a=pos(S.SK[r]),b=pos(n);return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="${S.lv(s,r)?'on':''}"/>`;})).join('');
  const nodes=S.SKILLS.map(n=>{const p=pos(n),st=nodeState(n),l=S.lv(s,n.id);
   const icon=n.dice?mini(n.dice,6)+(n.mini?`<span class="dx-tag">${n.mini==='cap'?'＋':'◆'}</span>`:''):`<span class="dx-ni">${n.icon}</span>`;
   return `<button class="dx-node ${st}${selSkill===n.id?' sel':''}${n.mini?' small':''}" data-node="${n.id}" style="left:${p.x}px;top:${p.y}px" title="${n.name}">${icon}${n.max>1?`<span class="dx-lv">${l}/${n.max}</span>`:''}</button>`;}).join('');
  return `<div class="dx-tree-in" style="width:${w}px;height:${h}px"><svg class="dx-tree-lines" width="${w}" height="${h}">${lines}</svg>${nodes}</div>`;
 }
 function skillSide(){
  const n=S.SK[selSkill]||S.SKILLS[0],l=S.lv(s,n.id),c=S.skillCost(s,n.id),open=S.skillOpen(s,n.id),max=l>=n.max;
  const reqs=n.req.filter(r=>!S.lv(s,r)).map(r=>S.SK[r].name);
  return `<div class="dx-dmbox">◆ ${F(s.dm)} DM</div><div class="dx-skill"><h3>${n.name}</h3><p>${n.desc}</p><dl><dt>レベル</dt><dd>${l} / ${n.max}</dd>${max?'':`<dt>必要DM</dt><dd>${F(c)}</dd>`}</dl>
   ${reqs.length?`<p class="dx-note">先に「${reqs.join('」「')}」を取ろう</p>`:''}
   <button class="dx-gold" data-skill="${n.id}" ${!max&&open&&c<=s.dm?'':'disabled'}>${max?'取得済み':open?`取得する（${F(c)} DM）`:'まだ取れない'}</button></div>
   <p class="dx-note">ツリーのアイコンを押すと説明が出る。光っているのはいま取れるスキル。</p>`;
 }
 function prHtml(){
  const g=S.starGain(s),next=Math.pow(S.starsFor(s.allTime)+1,3)*1e8;
  return `<div class="dx-prestige"><h3>転生</h3><p>これまでに稼いだお金の合計に応じてスターがもらえます。お金・DM・ダイス・強化・スキルはリセットされますが、<b>スター1つにつき収入とDMが+10%</b>されます。</p>
   <dl><dt>いまのスター</dt><dd>★${s.stars}（+${s.stars*10}%）</dd><dt>累計のお金</dt><dd>$${F(s.allTime)}</dd><dt>累計のDM</dt><dd>${F(s.allDm)}</dd><dt>最高の1投</dt><dd>$${F(s.best)}</dd><dt>振った回数</dt><dd>${F(s.rolls)}回</dd><dt>転生でもらえるスター</dt><dd class="big">+${g}</dd><dt>次のスターまで</dt><dd>累計 $${F(next)}</dd></dl>
   <button class="dx-gold" data-prestige="1" ${g?'':'disabled'}>${g?`転生する（★+${g}）`:'まだ転生できません'}</button></div>`;
 }
 if(typeof window!=='undefined'){addEventListener('pagehide',()=>mounted&&save());document.addEventListener('visibilitychange',()=>{if(document.hidden&&mounted)save();});}
 IW.register({
  id:'dice',no:'01',title:'INCRE DICE',kicker:'DICE INCREMENTAL',color:'#4ad7a0',art:ART,status:'play',
  desc:'ダイスにカーソルを重ねて振り、出目のぶんお金をゲット。ダークマターでスキルツリーを進めて、7種類のダイスを集めよう。',
  summary(){const d=S.normalize(IW.store.load(KEY));return d.allTime?`$${F(d.money)} ／ ダイス${S.totalDice(d)}個${d.dmOn?` ／ ◆${F(d.dm)}`:''}${d.stars?` ／ ★${d.stars}`:''}`:'まだ遊んでいません';},
  mount,unmount
 });
})();
