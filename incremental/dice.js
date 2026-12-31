// INCRE DICE — テーブルのダイスにカーソルを重ねて（スマホはなぞって）振り、出目に応じてお金を稼ぐ。
// DiceSim は画面に依存しない計算部分（テストから直接呼べる）。数値の一覧は docs/INCREMENTAL_WORLD.md。
const DiceSim=(()=>{
 // ---- ダイス7種 ----
 // インフレ設計：新しいダイスは1つ前の15〜40倍稼ぐ。そのぶん解放DMは高い（我慢して貯める→解放で一気に跳ねる）
 // base：出目1あたりの収入 / price,r：購入価格 P(n)=price×r^n（n=いまの所持数）
 // upg：Moneyアップグレード「○○ Income」の価格 base×r^Lv / unlock：スキルツリーで解放するDM / dm：DM獲得量スキルの基準DM
 const TYPES=[
  {id:'just',   name:'ジャストダイス',     en:'Just Dice',    base:1,     price:10,  r:1.1,upg:{base:50,   r:1.6},unlock:0,     dm:15},
  {id:'bronze', name:'ブロンズダイス',     en:'Bronze Dice',  base:15,    price:150, r:1.1,upg:{base:600,  r:1.6},unlock:50,    dm:40},
  {id:'silver', name:'シルバーダイス',     en:'Silver Dice',  base:250,   price:410, r:1.1,upg:{base:3500, r:1.6},unlock:400,   dm:150},
  {id:'gold',   name:'ゴールドダイス',     en:'Gold Dice',    base:5000,  price:3000,r:1.1,upg:{base:32000,r:4},  unlock:3000,  dm:800},
  {id:'emerald',name:'エメラルドダイス',   en:'Emerald Dice', base:1.2e5, price:5e4, r:1.1,upg:{base:3.2e5,r:4},  unlock:2e4,   dm:5000},
  {id:'ruby',   name:'ルビーダイス',       en:'Ruby Dice',    base:3e6,   price:5e5, r:1.1,upg:{base:1.28e6,r:4}, unlock:1.5e5, dm:4e4},
  {id:'diamond',name:'ダイヤモンドダイス', en:'Diamond Dice', base:1e8,   price:5e6, r:1.1,upg:{base:4e7,  r:4},  unlock:1e6,   dm:3e5}
 ];
 const T=Object.fromEntries(TYPES.map(t=>[t.id,t]));
 const tier=id=>TYPES.findIndex(t=>t.id===id);
 const CAP_START=50,CAP_STEP=10,CAP_MAX=200,INCOME_MAX=50,AREA_MAX=50,DM_UNLOCK=1000,DMB_MAX=40;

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
  if(i>0)SKILLS.push({id:'unlock_'+t.id,x:i,y:0,dice:t.id,name:t.name+'解放',desc:`${t.name}を買えるようになる。出目1あたり$${t.base.toLocaleString('ja-JP')}（強化前）。`,max:1,base:t.unlock,g:1,req:[i===1?'overall':'unlock_'+TYPES[i-1].id]});
  const need=i?['unlock_'+t.id]:['overall'];
  SKILLS.push({id:'dm_'+t.id,x:i,y:1,dice:t.id,mini:'dm',name:t.name+' DM',desc:`${t.name}を振るたびにもらえるDMが+1ずつ増える（最大+5）。`,max:5,base:t.dm,g:2.5,req:need});
 });
 const SK=Object.fromEntries(SKILLS.map(n=>[n.id,n]));

 function fresh(){return {v:3,money:0,dm:0,dmOn:false,owned:{just:1},unlocked:['just'],mup:{},capx:{},dmb:0,area:0,skills:{},idle:false,stars:0,
  allTime:0,run:0,allDm:0,rolls:0,best:0,faces:[0,0,0,0,0,0],autoRate:0,autoDmRate:0,saved:Date.now()};}
 const num=v=>Number(v)>=0&&isFinite(v)?Number(v):0;
 function normalize(d){
  const f=fresh();if(!d||typeof d!=='object'||d.v!==3)return f;
  const s=Object.assign(f,d);
  for(const k of ['money','dm','stars','allTime','run','allDm','rolls','best','autoRate','autoDmRate'])s[k]=num(s[k]);
  s.dmOn=!!s.dmOn;s.idle=!!s.idle;
  // 旧版の「上限」スキル（DM）は、お金で買う上限拡張に同じ数だけ引き継ぐ
  const oldCap={};TYPES.forEach(t=>{const v=Math.floor(num((d.skills||{})['cap_'+t.id]));if(v)oldCap[t.id]=v;});
  const sk={};SKILLS.forEach(n=>{const v=Math.min(n.max,Math.floor(num((d.skills||{})[n.id])));if(v)sk[n.id]=v;});s.skills=sk;
  s.unlocked=TYPES.filter((t,i)=>i===0||sk['unlock_'+t.id]).map(t=>t.id);
  const cx={};TYPES.forEach(t=>{const v=Math.min((CAP_MAX-CAP_START)/CAP_STEP,Math.floor(num((d.capx||{})[t.id]))||oldCap[t.id]||0);if(v)cx[t.id]=v;});s.capx=cx;
  const o={},m={};s.unlocked.forEach(id=>{o[id]=Math.min(cap(s,id),Math.floor(num((d.owned||{})[id])));m[id]=Math.min(INCOME_MAX,Math.floor(num((d.mup||{})[id])));});
  if(!o.just)o.just=1;s.owned=o;s.mup=m;s.dmb=Math.min(DMB_MAX,Math.floor(num(s.dmb)));
  s.area=Math.min(AREA_MAX,Math.floor(num(s.area)));
  s.faces=Array.from({length:6},(_,i)=>Math.floor(num((d.faces||[])[i])));
  if(!sk.idle)s.idle=false;
  return s;
 }
 const lv=(s,id)=>s.skills[id]|0;
 const owned=(s,id)=>s.owned[id]|0;
 const totalDice=s=>TYPES.reduce((a,t)=>a+owned(s,t.id),0);
 const cap=(s,id)=>CAP_START+CAP_STEP*(s.capx[id]|0);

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
 // Lv10までは原案どおりの値段。そこから先は1Lvごとにさらに3倍ずつ高くなる
 const mupCost=(s,id)=>{const t=T[id],l=s.mup[id]|0;return t&&s.unlocked.includes(id)&&l<INCOME_MAX?Math.round(t.upg.base*Math.pow(t.upg.r,l)*Math.pow(3,Math.max(0,l-9))):Infinity;};
 // 購入上限の拡張（お金）：+10個ずつ、最大200個。値段は「上限ちょうどの1個の値段」の5倍
 const capCost=(s,id)=>{const t=T[id];return t&&s.unlocked.includes(id)&&cap(s,id)<CAP_MAX?Math.round(price(t,cap(s,id))*5):Infinity;};
 function buyCap(s,id){const c=capCost(s,id);if(c>s.money)return false;s.money-=c;s.capx[id]=(s.capx[id]|0)+1;return true;}
 // ダークマター増幅（お金）：1回のDMが×1.25ずつ。お金を稼ぐほどDMも増える
 const dmbCost=s=>s.dmOn&&s.dmb<DMB_MAX?Math.round(2000*Math.pow(3.5,s.dmb)):Infinity;
 function buyDmb(s){const c=dmbCost(s);if(c>s.money)return false;s.money-=c;s.dmb++;return true;}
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
 // DM：上位のダイスほど多い（ジャスト1、ブロンズ2…ダイヤ7）＋スキルで最大+5
 const dmPerRoll=(s,id)=>s.dmOn?(1+tier(id)+lv(s,'dm_'+id))*Math.pow(1.25,s.dmb)*starMult(s):0;
 const nextDice=s=>TYPES.find(t=>!s.unlocked.includes(t.id))||null;
 // 次のダイスが、いま持っている一番強いダイスの何倍稼ぐか（出目1あたりで比較）
 function nextBoost(s){const n=nextDice(s);if(!n)return 0;const best=Math.max(...s.unlocked.map(id=>incomeMult(s,id,1)));return incomeMult(s,n.id,1)/best;}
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
  return settle(s,id,rollFace(s,rng));
 }
 // 出目が決まったあとの精算（画面では転がり始めに出目を決め、着地したときに精算する）
 function settle(s,id,face){
  if(!T[id]||!(face>=1&&face<=6))return null;
  const money=payout(s,id,face),dm=dmPerRoll(s,id);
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
 return {TYPES,SKILLS,SK,CAP_START,CAP_STEP,CAP_MAX,INCOME_MAX,AREA_MAX,DM_UNLOCK,DMB_MAX,fresh,normalize,lv,owned,totalDice,cap,price,maxBuy,buy,unlockDM,mupCost,buyMup,capCost,buyCap,dmbCost,buyDmb,areaCost,buyArea,
  skillCost,skillOpen,buySkill,incomeMult,payout,dmPerRoll,landTime,rerollChance,highChance,areaRadius,rollFace,gain,roll,settle,tier,nextDice,nextBoost,avgFaceIncome,tableValue,starsFor,starGain,prestige,offline};
})();
if(typeof module!=='undefined')module.exports=DiceSim;

if(typeof document!=='undefined'&&typeof IW!=='undefined')(()=>{
 const KEY='iw.dice.v3',S=DiceSim,F=IW.fmt,MAX_POPS=36;
 // ダイスの材質ごとの音：金属は高い余韻、ダイヤはガラスっぽい余韻
 const SOUND={just:{},bronze:{low:1,ring:1900},silver:{ring:3100},gold:{low:1,ring:2500},emerald:{ring:3600},ruby:{ring:3300},diamond:{ring:4600}};
 const Snd={wake:()=>IW.sound.wake(),clack:(v,d)=>IW.sound.clack(v,SOUND[d.id]||{})};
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
    <div class="dx-hud"><button class="dx-back" data-act="back">‹ WORLD</button><span class="dx-name">INCRE DICE</span><button class="dx-idle" data-act="idle" data-k="idleBtn" hidden></button><button class="dx-snd" data-act="snd" data-k="snd" title="音のON/OFF"></button></div>
    <div class="dx-money"><span data-k="money">$0</span><b data-k="dm" hidden></b><small data-k="rate"></small><em data-k="stars"></em></div>
    <canvas class="dx-canvas" data-k="cvS"></canvas><canvas class="dx-canvas" data-k="cv"></canvas>
    <div class="dx-fx" data-k="fx"></div>
    <div class="dx-ring" data-k="ring" hidden></div>
    <div class="dx-hand" data-k="hand" hidden><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 1h2v6h1V5h2v3h1V7h2v6l-2 2H6l-3-4V8h2v2h1z" fill="#fff" stroke="#000" stroke-width="1"/></svg></div>
    <div class="dx-combo" data-k="combo" hidden></div>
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
  dice=[];R.init(els.cvS,els.cv);measure();syncDice();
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
  cancelAnimationFrame(raf);clearInterval(saveTimer);clearInterval(rateTimer);rolling.clear();
  removeEventListener('resize',measure);removeEventListener('keydown',onKey);
  root.innerHTML='';els={};dice=[];R.reset();
 }
 function measure(){if(!els.table)return;const r=els.table.getBoundingClientRect();W=r.width||1;H=r.height||1;dice.forEach(d=>{d.px=d.x/100*W;d.py=d.y/100*H;});R.resize();}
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
   for(let i=want;i<have.length;i++){moving.delete(have[i]);R.dirty(have[i]);dice.splice(dice.indexOf(have[i]),1);}
  });
  R.fit();   // 数に合わせてダイスの大きさを変える
 }
 function addDie(id,drop){
  const d={id,x:rnd(2,98),y:rnd(11,97),r:rnd(-25,25),face:1+Math.floor(Math.random()*6),busy:false,auto:false,vx:0,vy:0,z:0,vz:0,w:0};d.px=d.x/100*W;d.py=d.y/100*H;d.hx=d.x;d.hy=d.y;   // hx,hy：定位置（%）
  if(drop)d.drop=performance.now();
  dice.push(d);R.dirty(d);
 }
 // ---- 描画：キャンバス1枚に描く（ダイスをHTMLの部品にしないので700個でも軽い） ----
 // 止まっているダイスは別の絵（static）にまとめて描いておき、毎フレームは動いているダイスだけ描き足す
 const R=(()=>{
  let cv,ctx,cvS,ctxS,shadow=null,dpr=1,sz=24,pad=6,sprites=new Map(),needDraw=true;
  const STYLE={just:{fill:['#fbf9f3','#ece7da'],shade:'#c4bdae',pip:'#111'},bronze:{fill:['#f0a35a','#d9772a'],shade:'#9c5218',pip:'#3a1a00'},
   silver:{fill:['#f8fafc','#aeb6c0'],shade:'#7a838e',pip:'#1e2630'},gold:{fill:['#fff2a8','#f2c230','#b88a10'],shade:'#8e6206',pip:'#4a3000',glow:'#ffd84a'},
   emerald:{fill:['#9ff5c4','#1fa860'],shade:'#0f6e3c',pip:'#002a14',glow:'#3dffa0'},ruby:{fill:['#ffc8e0','#ff4f96'],shade:'#b8245f',pip:'#fff',glow:'#ff6fa8'},
   diamond:{fill:['#f6feff','#7fe4ff'],shade:'#3fb0d4',pip:'#0b4f63',glow:'#8feaff',edge:'#0b4f63'}};
  const PIP={1:[4],2:[2,6],3:[2,4,6],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};
  function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
  function sprite(id,face){
   const key=id+face;let c=sprites.get(key);if(c)return c;
   const S2=Math.ceil((sz+pad*2)*dpr);c=document.createElement('canvas');c.width=c.height=S2;
   const g=c.getContext('2d'),st2=STYLE[id]||STYLE.just;g.scale(dpr,dpr);
   const x=pad,y=pad,r=sz*0.2;
   if(st2.glow){g.shadowColor=st2.glow;g.shadowBlur=6;}
   g.fillStyle='#111';rr(g,x-1,y-1,sz+2,sz+2,r+1);g.fill();g.shadowBlur=0;               // 縁
   g.fillStyle=st2.shade;rr(g,x+1,y+1,sz-2,sz-2,r);g.fill();                              // 右下の影
   const gr=g.createLinearGradient(x,y,x+sz,y+sz);st2.fill.forEach((f,i)=>gr.addColorStop(i/(st2.fill.length-1||1),f));
   g.fillStyle=gr;rr(g,x+1,y+1,sz-4,sz-4,r*0.85);g.fill();
   if(st2.edge){g.strokeStyle=st2.edge;g.lineWidth=1;rr(g,x+0.5,y+0.5,sz-1,sz-1,r);g.stroke();}
   const cell=(sz-sz*0.26)/3,ps=cell*0.62,o=sz*0.13;g.fillStyle=st2.pip;
   PIP[face].forEach(i=>{const cx=x+o+(i%3+0.5)*cell,cy=y+o+(Math.floor(i/3)+0.5)*cell;rr(g,cx-ps/2,cy-ps/2,ps,ps,ps*0.25);g.fill();});
   sprites.set(key,c);return c;
  }
  function drawDie(c,d,sc,face,ox=0,oy=0){
   const sp=sprite(d.id,face),full=sz+pad*2,a=d.r*Math.PI/180,cos=Math.cos(a)*sc*dpr,sin=Math.sin(a)*sc*dpr;
   c.setTransform(cos,sin,-sin,cos,(d.px-ox)*dpr,(d.py-d.z*0.35-oy)*dpr);c.drawImage(sp,-full/2,-full/2,full,full);
  }
  function init(staticCanvas,canvas){cvS=staticCanvas;ctxS=cvS.getContext('2d');cv=canvas;ctx=cv.getContext('2d');}
  // 2枚重ね：下（cvS）は止まっているダイス。変わったダイスのまわりの小さい四角だけ書き換える（数個ぶん描くだけ）
  //          上（cv）は転がっているダイスだけ。毎フレーム消して描く
  let rects=[],full=true,seq=0;
  function resize(){
   if(!cv)return;
   dpr=Math.min(window.devicePixelRatio||1,dice.length>800?1.25:1.5);
   sz=dieHalf()*2;sprites.clear();shadow=null;
   for(const c of [cv,cvS]){c.width=Math.round(W*dpr);c.height=Math.round(H*dpr);c.style.width=W+'px';c.style.height=H+'px';}
   full=true;rects=[];needDraw=true;
  }
  function dirty(d){
   if(!cv)return;
   if(!d){full=true;return;}
   if(d.idx==null)d.idx=seq++;
   const m=sz*0.75+2;rects.push([d.px-m,d.py-m,d.px+m,d.py+m]);
  }
  const bucket=new Map();let BC=32;
  function buildBuckets(){
   BC=Math.max(16,sz*2);for(const a of bucket.values())a.length=0;
   for(const d of dice){if(moving.has(d)||d.drop)continue;if(d.idx==null)d.idx=seq++;const k=Math.floor(d.px/BC)*8192+Math.floor(d.py/BC);let a=bucket.get(k);if(!a)bucket.set(k,a=[]);a.push(d);}
  }
  function redrawRect(r){
   const m=sz*0.75+2,g=ctxS,x0=Math.floor(r[0]*dpr),y0=Math.floor(r[1]*dpr),x1=Math.ceil(r[2]*dpr),y1=Math.ceil(r[3]*dpr);
   g.save();g.setTransform(1,0,0,1,0,0);g.beginPath();g.rect(x0,y0,x1-x0,y1-y0);g.clip();g.clearRect(x0,y0,x1-x0,y1-y0);
   const list=[];
   for(let gx=Math.floor((r[0]-m)/BC);gx<=Math.floor((r[2]+m)/BC);gx++)for(let gy=Math.floor((r[1]-m)/BC);gy<=Math.floor((r[3]+m)/BC);gy++){
    const a=bucket.get(gx*8192+gy);if(!a)continue;
    for(const d of a)if(d.px+m>r[0]&&d.px-m<r[2]&&d.py+m>r[1]&&d.py-m<r[3])list.push(d);
   }
   list.sort((p,q)=>p.idx-q.idx);for(const d of list)drawDie(g,d,1,d.face);
   g.restore();
  }
  function draw(now){
   if(!cv)return;
   let anim=false;for(const d of dice)if(d.drop){if(now-d.drop>450){d.drop=0;dirty(d);}else anim=true;}
   if(rects.length>150)full=true;
   if(full){
    ctxS.setTransform(1,0,0,1,0,0);ctxS.clearRect(0,0,cvS.width,cvS.height);
    dice.forEach(d=>{if(d.idx==null)d.idx=seq++;});
    for(const d of [...dice].sort((p,q)=>p.idx-q.idx))if(!moving.has(d)&&!d.drop)drawDie(ctxS,d,1,d.face);
    full=false;rects=[];
   }else if(rects.length){buildBuckets();for(const r of rects)redrawRect(r);rects=[];}
   if(!needDraw&&!moving.size&&!anim)return;
   ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);
   if(!shadow){shadow=document.createElement('canvas');shadow.width=Math.ceil(sz*dpr);shadow.height=Math.ceil(sz*0.64*dpr);const g=shadow.getContext('2d');g.fillStyle='rgba(0,0,0,.28)';g.beginPath();g.ellipse(shadow.width/2,shadow.height/2,shadow.width/2,shadow.height/2,0,0,Math.PI*2);g.fill();}
   for(const d of moving)if(d.z>0.5)ctx.drawImage(shadow,(d.px+d.z*0.08-sz/2)*dpr,(d.py+4-sz*0.32)*dpr);
   for(const d of dice)if(d.drop){const p=Math.min(1,(now-d.drop)/450);ctx.globalAlpha=p;drawDie(ctx,d,1+(1-p)*1.4,d.face);ctx.globalAlpha=1;}
   for(const d of moving)drawDie(ctx,d,1+d.z/160,d.shownFace||d.face);
   needDraw=!!moving.size||anim;
  }
  function fit(){if(cv&&Math.abs(dieHalf()*2-sz)>=0.5)resize();}
  return {init,resize,draw,dirty,fit,reset:()=>{cv=ctx=cvS=ctxS=null;rects=[];sprites.clear();}};
 })();
 let lastPtr=null;
 function onPointer(e){
  if(e.target.closest&&e.target.closest('.dx-tree,.dx-hud'))return;
  Snd.wake();
  const r=els.table.getBoundingClientRect(),now=performance.now();
  pointer={x:e.clientX-r.left,y:e.clientY-r.top};
  let vx=0,vy=0;
  if(lastPtr&&now-lastPtr.t<120){const k=Math.max(8,now-lastPtr.t);vx=(pointer.x-lastPtr.x)/k;vy=(pointer.y-lastPtr.y)/k;}   // px/ms
  lastPtr={x:pointer.x,y:pointer.y,t:now};
  hitAround(pointer.x,pointer.y,false,vx,vy,e.pointerType==='mouse'?3:16);
 }
 // (x,y) のまわりのダイスを振る。エリア未解放ならカーソルの真下だけ。vx,vy はカーソルの速さ（弾く向き）
 // extra：指の太さぶんの当たり判定（マウスは小さめ）
 function hitAround(x,y,auto,vx=0,vy=0,extra=0){
  const rad=S.areaRadius(s),reach=rad+dieHalf()+extra,now=performance.now();
  let quota=auto?AUTO_PER_FRAME:1e9;   // 放置は1フレームに振る数を制限（重くならないように）
  const N=dice.length,off=auto?Math.floor(Math.random()*N):0;   // 放置は毎回ちがう位置から探す（種類がかたよらない）
  for(let i=0;i<N;i++){const d=dice[(i+off)%N];
   if(quota<=0)break;
   const dx=d.px-x,dy=d.py-y;
   if(dx*dx+dy*dy>reach*reach)continue;
   if(!d.busy){startRoll(d,auto,vx,vy,dx,dy);quota--;}
   else if(!auto&&moving.has(d)&&d.z<8&&now-(d.kickT||0)>110)kick(d,vx,vy,dx,dy,now);   // 転がっているダイスもなぞるとまた弾ける
  }
  if(rad&&!auto&&pointer){els.ring.hidden=false;els.ring.style.left=x+'px';els.ring.style.top=y+'px';els.ring.style.width=els.ring.style.height=rad*2+'px';}
 }
 // ダイスの大きさ：数が増えるほど小さくなって、最後は画面いっぱいに並ぶ
 const AUTO_PER_FRAME=4;
 const dieHalf=()=>{const mx=W<820?11:Math.min(15,Math.max(11,W*0.011)),n=Math.max(1,dice.length);return Math.max(5.5,Math.min(mx,Math.sqrt(W*H*0.75/n)/2));};
 // ---- 物理演算（動いているダイスだけ計算） ----
 // 弾かれて滑り、空中で回転しながら跳ねる。壁で跳ね返り、ダイス同士はぶつかって弾き合う。
 // 止まっているダイスに当たると押しのける（押されただけのダイスは振ったことにならない＝noRoll）
 const moving=new Set(),rolling=moving;
 const scaleK=()=>700/S.landTime(s);           // 「ロール速度」スキルで全体の時間が縮む
 // 同時に物理演算で転がすのは最大この数まで。超えた分はその場で出目が変わるだけの軽い転がり（お金は入る）
 const MAX_MOVING=()=>W<820?60:90;
 function quickRoll(d,auto){
  d.busy=true;d.auto=auto;d.result=S.rollFace(s);
  setTimeout(()=>{if(!mounted||!dice.includes(d))return;d.r+=rnd(-40,40);land(d);Snd.clack(0.3,d);},120+Math.random()*120);
 }
 function startRoll(d,auto,vx=0,vy=0,ox=0,oy=0){
  if(d.busy||!mounted)return;
  if(moving.size>=(auto?MAX_MOVING()*0.45:MAX_MOVING()))return quickRoll(d,auto);   // 放置は少なめ（手で振るダイスを優先）
  d.busy=true;d.auto=auto;d.noRoll=false;
  const sp=Math.hypot(vx,vy),ol=Math.hypot(ox,oy)||1;   // sp：カーソルの速さ px/ms
  // 向き：ランダム＋なぞった方向。定位置から離れているほど定位置の方へ戻りやすい（四隅に溜まらない）
  const [hx,hy]=homePull(d);
  let ax=(sp?vx/sp*Math.min(1,sp)*0.8:0)+rnd(-1,1)+hx,ay=(sp?vy/sp*Math.min(1,sp)*0.8:0)+rnd(-1,1)+hy;
  const al=Math.hypot(ax,ay)||1,k=scaleK(),mob=W<820?0.72:1;
  const v=(rnd(28,55)+Math.min(35,sp*30))*mob*k;   // その場の周りで転がる程度（ダイス1〜2個分）
  d.vx=ax/al*v;d.vy=ay/al*v;d.vz=rnd(200,250)*mob*k;d.z=0.01;d.w=(Math.random()<0.5?-1:1)*rnd(520,980)*k;
  d.result=S.rollFace(s);d.flip=0;d.t0=performance.now();
  if(!moving.has(d))R.dirty(d);moving.add(d);
 }
 function homePull(d){
  const dx=(d.hx-d.x)/100*W,dy=(d.hy-d.y)/100*H,dist=Math.hypot(dx,dy)||1,w=Math.min(1.6,dist/(dieHalf()*3));
  return [dx/dist*w,dy/dist*w];
 }
 function kick(d,vx,vy,ox,oy,now){
  d.kickT=now;const k=scaleK(),sp=Math.hypot(vx,vy),[hx,hy]=homePull(d);
  let ax=(sp?vx/sp:0)*0.8+rnd(-0.8,0.8)+hx,ay=(sp?vy/sp:0)*0.8+rnd(-0.8,0.8)+hy;const al=Math.hypot(ax,ay)||1,v=(rnd(25,45)+Math.min(30,sp*25))*k;
  d.vx+=ax/al*v;d.vy+=ay/al*v;if(d.z<1){d.vz=rnd(90,140)*k;d.z=0.01;}d.w+=(Math.random()<0.5?-1:1)*rnd(300,600)*k;d.t0=Math.max(d.t0,now-2500);
  Snd.clack(0.45,d);
 }
 function pushRest(o,nx,ny,v){            // 止まっているダイスを押す
  if(o.busy&&!o.noRoll)return;
  o.vx+=nx*v;o.vy+=ny*v;o.noRoll=true;o.busy=false;o.t0=o.t0&&moving.has(o)?o.t0:performance.now();
  if(!o.w)o.w=(Math.random()<0.5?-1:1)*v*1.5;if(!moving.has(o))R.dirty(o);moving.add(o);
 }
 let grid=new Map();
 function physStep(dt,now){
  if(!moving.size)return;
  const k=scaleK(),G=1500*k*k,FR=1700*k,half=dieHalf(),minD=half*1.8,top=H*0.11;
  for(const d of moving){
   // 高さ：重力で落ちてきて、テーブルに当たると跳ねる
   if(d.z>0||d.vz>0){
    d.vz-=G*dt;d.z+=d.vz*dt;
    if(d.z<=0){d.z=0;const imp=-d.vz;
     if(imp>70*k){Snd.clack(Math.min(1,imp/(300*k)),d);d.vz=imp*0.42;d.vx*=0.86;d.vy*=0.86;d.w*=0.8;}
     else d.vz=0;}
   }
   // 床の摩擦（空中ではほとんど減速しない）
   let sp=Math.hypot(d.vx,d.vy);
   const dec=(d.z>0?60*k:FR)*dt;
   if(sp<=dec){d.vx=d.vy=0;sp=0;}else{const f=(sp-dec)/sp;d.vx*=f;d.vy*=f;sp-=dec;}
   // 端はゆるい坂（お皿のふち）になっていて、ダイスが壁に溜まりすぎないよう内側へ戻る
   {const m=Math.min(W,H)*0.09,K=55*k*k;
    if(d.px<m)d.vx+=(m-d.px)*K*dt;else if(d.px>W-m)d.vx-=(d.px-(W-m))*K*dt;
    if(d.py<top+m)d.vy+=(top+m-d.py)*K*dt;else if(d.py>H-m)d.vy-=(d.py-(H-m))*K*dt;}
   d.px+=d.vx*dt;d.py+=d.vy*dt;
   // 壁で跳ね返る
   if(d.px<half){d.px=half;if(d.vx<0){d.vx=-d.vx*0.55;if(d.vx>80)Snd.clack(0.35,d);}}
   else if(d.px>W-half){d.px=W-half;if(d.vx>0){d.vx=-d.vx*0.55;if(-d.vx>80)Snd.clack(0.35,d);}}
   if(d.py<top){d.py=top;if(d.vy<0){d.vy=-d.vy*0.55;if(d.vy>80)Snd.clack(0.35,d);}}
   else if(d.py>H-half){d.py=H-half;if(d.vy>0){d.vy=-d.vy*0.55;if(-d.vy>80)Snd.clack(0.35,d);}}
   // 回転：空中では勢いよく、床では速さに合わせて弱まる
   d.r+=d.w*dt;if(d.z===0){d.w*=Math.max(0,1-5*dt);const lim=sp*2.2;if(Math.abs(d.w)>lim)d.w=Math.sign(d.w)*lim;}
   // 跳ねている間は出目がパラパラ変わる
   if(!d.noRoll){if((d.z>0||sp>70*k)&&now-d.flip>55){d.flip=now;d.shownFace=1+Math.floor(Math.random()*6);}
    else if(d.z===0&&sp<=70*k)d.shownFace=d.result;}
   d.x=d.px/W*100;d.y=d.py/H*100;
   // 止まったら精算
   if((d.z===0&&d.vz===0&&sp<18*k)||now-d.t0>4000){
    moving.delete(d);d.vx=d.vy=d.vz=d.w=0;d.z=0;d.shown=0;
    if(d.noRoll){d.noRoll=false;d.busy=false;d.shownFace=0;R.dirty(d);}
    else land(d);
   }
  }
  // ダイス同士の衝突（低いところにいるダイスだけ。近くのマスだけ調べる）
  const cell=minD;if(grid.size>4000)grid.clear();
  for(const a of grid.values())a.length=0;
  for(const d of dice){const key=Math.floor(d.px/cell)*8192+Math.floor(d.py/cell);let a=grid.get(key);if(!a)grid.set(key,a=[]);a.push(d);}
  for(const d of moving){
   if(d.z>10)continue;
   const cx=Math.floor(d.px/cell),cy=Math.floor(d.py/cell);
   for(let gx=cx-1;gx<=cx+1;gx++)for(let gy=cy-1;gy<=cy+1;gy++){
    const a=grid.get(gx*8192+gy);if(!a||!a.length)continue;
    for(const o of a){
     if(o===d||o.z>10)continue;
     let dx=o.px-d.px,dy=o.py-d.py,dist=Math.hypot(dx,dy);
     if(dist>=minD)continue;
     if(dist<0.01){dx=rnd(-1,1);dy=rnd(-1,1);dist=Math.hypot(dx,dy);}
     const nx=dx/dist,ny=dy/dist,ov=minD-dist;
     if(moving.has(o)){
      if(o.id<d.id||(o.id===d.id&&dice.indexOf(o)<dice.indexOf(d)))continue;   // 1組につき1回
      const rv=(o.vx-d.vx)*nx+(o.vy-d.vy)*ny;
      if(rv<0){const j=-(1.7)*rv/2;d.vx-=j*nx;d.vy-=j*ny;o.vx+=j*nx;o.vy+=j*ny;if(-rv>90*k)Snd.clack(Math.min(0.8,-rv/(500*k)),d);}
      d.px-=nx*ov/2;d.py-=ny*ov/2;o.px+=nx*ov/2;o.py+=ny*ov/2;
     }else{
      const vn=d.vx*nx+d.vy*ny;
      if(vn>25*k){pushRest(o,nx,ny,vn*0.3);d.vx-=nx*vn*0.5;d.vy-=ny*vn*0.5;if(vn>110*k)Snd.clack(Math.min(0.7,vn/(600*k)),o);}
      if(!moving.has(o))R.dirty(o);
      o.px+=nx*ov*0.6;o.py+=ny*ov*0.6;d.px-=nx*ov*0.4;d.py-=ny*ov*0.4;
      o.x=o.px/W*100;o.y=o.py/H*100;if(!moving.has(o))R.dirty(o);
     }
    }
   }
  }
 }
 function land(d){
  if(!mounted||!dice.includes(d))return;
  const r=S.settle(s,d.id,d.result);d.face=r.face;d.busy=false;d.shownFace=0;R.dirty(d);
  if(d.auto){autoMoney+=r.money;autoDm+=r.dm;IW.sound.coin(1,0.35);}
  else combo(r.money);
  pop(d,r);
  if(Math.random()<S.rerollChance(s))setTimeout(()=>startRoll(d,d.auto),60);
 }
 // 手で振ったダイスが続けて着地するとコンボ。音程が上がって、HIT数と合計を表示
 let comboN=0,comboM=0,comboT=0,comboHide=0;
 function combo(money){
  const now=performance.now();
  if(now-comboT>700){comboN=0;comboM=0;}
  comboN++;comboM+=money;comboT=now;
  IW.sound.coin(comboN);
  if(comboN>=5&&els.combo){els.combo.hidden=false;els.combo.innerHTML=`<b>${comboN}</b> HIT <span>+$${F(comboM)}</span>`;els.combo.classList.remove('bump');void els.combo.offsetWidth;els.combo.classList.add('bump');
   clearTimeout(comboHide);comboHide=setTimeout(()=>{if(els.combo)els.combo.hidden=true;},1100);}
 }
 function pop(d,r){
  if(pops>=MAX_POPS)return;pops++;
  const p=document.createElement('span');p.className='dx-pop'+(r.face===6?' six':'');p.textContent='$'+F(r.money);
  p.style.left=d.x+'%';p.style.top=d.y+'%';els.fx.appendChild(p);setTimeout(()=>{p.remove();pops--;},800);
 }
 function onClick(e){
  const t=e.target.closest('[data-tab],[data-q],[data-act=idle],[data-act=snd]');if(!t)return;
  if(t.dataset.act==='idle')return toggleIdle();
  if(t.dataset.act==='snd'){if(IW.sound.state()==='sleep')IW.sound.wake();else IW.sound.toggle();setTimeout(()=>render(true),50);return;}
  if(t.dataset.tab){if(t.dataset.tab==='skill'&&!s.dmOn)return toast('ショップで「ダークマター」を解放するとスキルツリーが使える',2500);tab=t.dataset.tab;lastSide='';lastTree='';render(true);}
  else{buyQty=t.dataset.q==='max'?'max':+t.dataset.q;lastSide='';render(true);}
 }
 // 新しいダイスを解放した瞬間の演出：画面が光って倍率をドンと出す
 function celebrate(id){
  const t=S.TYPES[S.tier(id)],prev=S.TYPES[S.tier(id)-1],boost=S.incomeMult(s,id,1)/S.incomeMult(s,prev.id,1);
  const b=document.createElement('div');b.className='dx-newdice';
  b.innerHTML=`<small>NEW DICE!</small>${mini(id,6)}<b>${t.name}</b><em>収入 ×${F(boost)}</em><span>ショップで買えるようになった</span>`;
  els.table.appendChild(b);els.table.classList.remove('flash');void els.table.offsetWidth;els.table.classList.add('flash');
  setTimeout(()=>b.remove(),2600);
  [0,90,180,300].forEach((ms,i)=>setTimeout(()=>IW.sound.coin(8+i*6),ms));
 }
 function toast(msg,ms){const t=els.toast;if(!t)return;t.textContent=msg;t.hidden=false;clearTimeout(t._h);t._h=setTimeout(()=>t.hidden=true,ms);}
 function onSide(e){
  const b=e.target.closest('button[data-buy],button[data-cap],button[data-dmb],button[data-dmunlock],button[data-mup],button[data-area],button[data-skill],button[data-prestige],button[data-wipe]');if(!b||b.disabled)return;
  if(b.dataset.buy){if(S.buy(s,b.dataset.buy,buyQty)){syncDice();IW.sound.buy();}}
  else if(b.dataset.dmunlock){if(S.unlockDM(s)){IW.sound.fanfare();}if(s.dmOn)toast('ダークマター解放！ ダイスを振るとDMが貯まる。「スキル」タブでスキルツリーへ',4000);}
  else if(b.dataset.mup){if(S.buyMup(s,b.dataset.mup))IW.sound.buy();}
  else if(b.dataset.cap){if(S.buyCap(s,b.dataset.cap))IW.sound.buy();}
  else if(b.dataset.dmb){if(S.buyDmb(s))IW.sound.buy();}
  else if(b.dataset.area){if(S.buyArea(s))IW.sound.buy();}
  else if(b.dataset.skill){const id=b.dataset.skill;if(S.buySkill(s,id)){const n=S.SK[id];(id.startsWith('unlock_')||id==='area'||id==='idle'?IW.sound.fanfare:IW.sound.buy)();if(id.startsWith('unlock_'))celebrate(n.dice);else if(id==='idle')toast('放置モード解放！ 左上のボタンかIキーで切り替え',3500);else if(id==='area')toast('エリア解放！ カーソルのまわりもまとめて振れる',3000);}}
  else if(b.dataset.wipe){
   if(confirm('INCRE DICEのデータを全部リセットしますか？\nお金・DM・ダイス・強化・スキル・スター・記録がすべて消えます。')&&confirm('本当に消しますか？元には戻せません。')){
    s=S.fresh();IW.store.remove(KEY);moving.clear();dice.length=0;syncDice();R.dirty();tab='shop';save();toast('全部リセットしました。ダイス1個からスタート！',3500);
   }
  }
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
    c.target=d;if(d){c.tx=d.px;c.ty=d.py;}
   }
   const dx=c.tx-c.x,dy=c.ty-c.y,dist=Math.hypot(dx,dy)||1,step=Math.min(dist,sp*dt);
   c.x+=dx/dist*step;c.y+=dy/dist*step;
   hitAround(c.x,c.y,true,dx/dist*sp/1000,dy/dist*sp/1000);
   els.hand.hidden=false;els.hand.style.left=c.x+'px';els.hand.style.top=c.y+'px';
   els.hand.style.setProperty('--rad',S.areaRadius(s)*2+'px');
  }else els.hand.hidden=true;
  physStep(Math.min(0.033,dt),t);R.draw(t);render();raf=requestAnimationFrame(frame);
 }
 let sideClock=0;
 const setText=(el,t)=>{if(el._t!==t){el._t=t;el.textContent=t;}};
 function render(force){
  if(!mounted)return;
  setText(els.money,'$'+F(s.money));
  els.dm.hidden=!s.dmOn;setText(els.dm,'◆ '+F(s.dm)+' DM');
  els.rate.textContent=s.idle&&s.autoRate?`放置 毎秒 約$${F(s.autoRate)}`:'';
  els.stars.textContent=s.stars?'★'+s.stars:'';
  els.hint.hidden=s.rolls>8;
  const idleOk=!!S.lv(s,'idle');els.idleBtn.hidden=!idleOk;if(idleOk){els.idleBtn.textContent='放置 '+(s.idle?'ON':'OFF');els.idleBtn.classList.toggle('on',s.idle);}
  els.skillTab.classList.toggle('dim',!s.dmOn);
  const st=IW.sound.state();els.snd.textContent=st==='on'?'🔊':st==='off'?'🔇':'🔈 音ON';els.snd.classList.toggle('sleep',st==='sleep');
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
   let capItem='';const cc=S.capCost(s,t.id);
   if(n>=c0*0.8&&c0<S.CAP_MAX)capItem=item(`data-cap="${t.id}"`,cc<=s.money,'<span class="dx-ic">📦</span>',`${t.name}の上限 +${S.CAP_STEP}`,`<small>${c0}個 → ${c0+S.CAP_STEP}個（最大${S.CAP_MAX}個）</small>`,`<span class="dx-c">$${F(cc)}</span>`);
   return item(`data-buy="${t.id}"`,!full&&c<=s.money,mini(t.id),t.name+(q>1&&!full?` ×${q}`:''),`<small>出目1あたり $${F(S.incomeMult(s,t.id,1))}</small>`,`<em>${n}/${c0}</em>${full?'<span class="dx-c max">MAX</span>':`<span class="dx-c">$${F(c)}</span>`}`)+capItem;
  }).join('');
  if(!s.dmOn)h+=item('data-dmunlock="1"',s.money>=S.DM_UNLOCK,'<span class="dx-ic dm">◆</span>','ダークマターを解放','<small>ダイスを振るとDMがもらえるようになり、スキルツリーが使える。</small>',`<span class="dx-c">$${F(S.DM_UNLOCK)}</span>`);
  else{const nx=S.nextDice(s);if(nx){const open=S.skillOpen(s,'unlock_'+nx.id),pct=Math.min(100,s.dm/nx.unlock*100),ok=open&&s.dm>=nx.unlock;
   h+=`<div class="dx-next${ok?' ready':''}"><div class="dx-next-top">${mini(nx.id,6)}<div><small>NEXT DICE</small><b>${nx.name}</b></div><em>×${F(S.nextBoost(s))}</em></div>
    <p>出目1あたり <b>$${F(S.incomeMult(s,nx.id,1))}</b>（いまの最強ダイスの<b>${F(S.nextBoost(s))}倍</b>）</p>
    <div class="dx-bar"><i style="width:${pct.toFixed(1)}%"></i><span>◆ ${F(s.dm)} / ${F(nx.unlock)} DM</span></div>
    ${ok?`<button class="dx-gold" data-skill="unlock_${nx.id}">解放する！</button>`:open?'<small>DMを貯めて解放しよう</small>':'<small>スキルツリーで手前のスキルを先に取ろう</small>'}</div>`;}}
  return h;
 }
 function upHtml(){
  let h='';
  if(s.dmOn){const c=S.dmbCost(s),max=s.dmb>=S.DMB_MAX;
   h+=item('data-dmb="1"',!max&&c<=s.money,'<span class="dx-ic dm">◆</span>',`ダークマター増幅　Lv${s.dmb}`,`<small>1回でもらえるDMが1.25倍ずつ増える。お金でDMを増やせる。</small><small class="dx-sub">×${F(Math.pow(1.25,s.dmb))}${max?'':' → ×'+F(Math.pow(1.25,s.dmb+1))}</small>`,max?'<span class="dx-c max">MAX</span>':`<span class="dx-c">$${F(c)}</span>`);}
  h+=S.TYPES.filter(t=>s.unlocked.includes(t.id)).map(t=>{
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
  const boost=n.id.startsWith('unlock_')&&!max?S.incomeMult(s,n.dice,1)/Math.max(...s.unlocked.map(id=>S.incomeMult(s,id,1))):0;
  return `<div class="dx-dmbox">◆ ${F(s.dm)} DM</div><div class="dx-skill"><h3>${n.name}</h3><p>${n.desc}</p>${boost?`<p class="dx-boost">いまの最強ダイスの <b>×${F(boost)}</b> 稼ぐ！</p>`:''}<dl><dt>レベル</dt><dd>${l} / ${n.max}</dd>${max?'':`<dt>必要DM</dt><dd>${F(c)}</dd>`}</dl>
   ${reqs.length?`<p class="dx-note">先に「${reqs.join('」「')}」を取ろう</p>`:''}
   <button class="dx-gold" data-skill="${n.id}" ${!max&&open&&c<=s.dm?'':'disabled'}>${max?'取得済み':open?`取得する（${F(c)} DM）`:'まだ取れない'}</button></div>
   <p class="dx-note">ツリーのアイコンを押すと説明が出る。光っているのはいま取れるスキル。</p>`;
 }
 function prHtml(){
  const g=S.starGain(s),next=Math.pow(S.starsFor(s.allTime)+1,3)*1e8;
  return `<div class="dx-prestige"><h3>転生</h3><p>これまでに稼いだお金の合計に応じてスターがもらえます。お金・DM・ダイス・強化・スキルはリセットされますが、<b>スター1つにつき収入とDMが+10%</b>されます。</p>
   <dl><dt>いまのスター</dt><dd>★${s.stars}（+${s.stars*10}%）</dd><dt>累計のお金</dt><dd>$${F(s.allTime)}</dd><dt>累計のDM</dt><dd>${F(s.allDm)}</dd><dt>最高の1投</dt><dd>$${F(s.best)}</dd><dt>振った回数</dt><dd>${F(s.rolls)}回</dd><dt>転生でもらえるスター</dt><dd class="big">+${g}</dd><dt>次のスターまで</dt><dd>累計 $${F(next)}</dd></dl>
   <button class="dx-gold" data-prestige="1" ${g?'':'disabled'}>${g?`転生する（★+${g}）`:'まだ転生できません'}</button></div>
   <div class="dx-reset"><button data-wipe="1">データを全部リセット</button><small>スターも記録もすべて消えて、ダイス1個からやり直します。</small></div>`;
 }
 if(typeof window!=='undefined'){addEventListener('pagehide',()=>mounted&&save());document.addEventListener('visibilitychange',()=>{if(document.hidden&&mounted)save();});}
 IW.register({
  id:'dice',no:'01',title:'INCRE DICE',kicker:'DICE INCREMENTAL',color:'#4ad7a0',art:ART,status:'play',
  desc:'ダイスにカーソルを重ねて振り、出目のぶんお金をゲット。ダークマターでスキルツリーを進めて、7種類のダイスを集めよう。',
  summary(){const d=S.normalize(IW.store.load(KEY));return d.allTime?`$${F(d.money)} ／ ダイス${S.totalDice(d)}個${d.dmOn?` ／ ◆${F(d.dm)}`:''}${d.stars?` ／ ★${d.stars}`:''}`:'まだ遊んでいません';},
  mount,unmount
 });
})();
