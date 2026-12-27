// INCRE DICE — テーブルに散らばったサイコロをタップして転がし、出た目のぶんお金がもらえる。
// DiceSim は画面に依存しない計算部分（テストから直接呼べる）。
const DiceSim=(()=>{
 const MAX_PER_TYPE=50,GROWTH=1.13;
 const TYPES=[
  {id:'white',   name:'ふつうのサイコロ',   mult:1,     base:5,     unlock:0},
  {id:'ruby',    name:'ルビーのサイコロ',   mult:8,     base:200,   unlock:1000},
  {id:'obsidian',name:'黒曜石のサイコロ',   mult:60,    base:8000,  unlock:5e4},
  {id:'gold',    name:'黄金のサイコロ',     mult:500,   base:4e5,   unlock:3e6},
  {id:'crystal', name:'水晶のサイコロ',     mult:4000,  base:3e7,   unlock:2e8},
  {id:'cosmic',  name:'宇宙のサイコロ',     mult:35000, base:2.5e9, unlock:1.5e10}
 ];
 const T=Object.fromEntries(TYPES.map(t=>[t.id,t]));
 const UPG={
  auto: {max:15,cost:lv=>Math.ceil(100*Math.pow(2.2,lv))},
  value:{max:25,cost:lv=>Math.ceil(300*Math.pow(4,lv))},
  luck: {max:10,cost:lv=>Math.ceil(400*Math.pow(3,lv))},
  chain:{max:3, cost:lv=>Math.ceil(3000*Math.pow(25,lv))}
 };
 function fresh(){return {v:2,money:0,run:0,allTime:0,rolls:0,best:0,stars:0,owned:{white:1},unlocked:['white'],auto:0,value:0,luck:0,chain:0,saved:Date.now()};}
 function normalize(d){
  const f=fresh();if(!d||typeof d!=='object'||d.v!==2)return f;
  const s=Object.assign(f,d);
  for(const k of ['money','run','allTime','rolls','best','stars'])if(!(Number(s[k])>=0))s[k]=0;
  s.unlocked=TYPES.filter(t=>t.id==='white'||(Array.isArray(s.unlocked)&&s.unlocked.includes(t.id))).map(t=>t.id);
  const o={};s.unlocked.forEach(id=>o[id]=Math.min(MAX_PER_TYPE,Math.max(0,Math.floor((s.owned||{})[id])||0)));
  if(!o.white)o.white=1;s.owned=o;
  for(const k in UPG)s[k]=Math.min(UPG[k].max,Math.max(0,Math.floor(s[k])||0));
  return s;
 }
 const owned=(s,id)=>s.owned[id]|0;
 const totalDice=s=>TYPES.reduce((a,t)=>a+owned(s,t.id),0);
 function buyCost(t,n,qty=1){return Math.ceil(t.base*Math.pow(GROWTH,n)*(Math.pow(GROWTH,qty)-1)/(GROWTH-1));}
 function maxBuy(s,id){
  const t=T[id];if(!t||!s.unlocked.includes(id))return 0;
  const n=owned(s,id);let q=0;
  while(n+q<MAX_PER_TYPE&&buyCost(t,n,q+1)<=s.money)q++;
  return q;
 }
 function buy(s,id,qty=1){
  const t=T[id];if(!t||!s.unlocked.includes(id))return 0;
  const n=owned(s,id);
  if(qty==='max')qty=maxBuy(s,id);
  qty=Math.min(qty,MAX_PER_TYPE-n);if(!(qty>0))return 0;
  const c=buyCost(t,n,qty);if(c>s.money)return 0;
  s.money-=c;s.owned[id]=n+qty;return qty;
 }
 const nextLocked=s=>TYPES.find(t=>!s.unlocked.includes(t.id));
 function unlock(s,id){
  const t=nextLocked(s);if(!t||t.id!==id||s.money<t.unlock)return false;
  s.money-=t.unlock;s.unlocked.push(id);s.owned[id]=1;return true;   // 解放すると1個もらえる
 }
 const upgCost=(s,key)=>UPG[key]&&s[key]<UPG[key].max?UPG[key].cost(s[key]):Infinity;
 function upgrade(s,key){const c=upgCost(s,key);if(c>s.money)return false;s.money-=c;s[key]++;return true;}

 const autoInterval=lv=>lv>0?Math.max(1,10*Math.pow(0.85,lv-1)):Infinity;   // サイコロ1個が自分で転がる間隔（秒）
 const valueMult=lv=>Math.pow(1.5,lv);
 const luckChance=lv=>Math.min(0.5,0.05*lv);
 const starMult=s=>1+0.1*s.stars;
 const avgFace=s=>{const p=luckChance(s.luck);return p*6+(1-p)*3.5;};
 function rollFace(s,rng=Math.random){return rng()<luckChance(s.luck)?6:1+Math.floor(rng()*6);}
 function payout(s,id,face){return face*T[id].mult*valueMult(s.value)*starMult(s);}
 function gain(s,x){s.money+=x;s.run+=x;s.allTime+=x;}
 function roll(s,id,rng=Math.random){
  if(!T[id])return null;
  const face=rollFace(s,rng),money=payout(s,id,face);
  gain(s,money);s.rolls++;if(money>s.best)s.best=money;
  return {id,face,money};
 }
 // テーブル全体を1回ずつ振ったときの合計の平均
 const tableValue=s=>TYPES.reduce((a,t)=>a+owned(s,t.id)*t.mult,0)*avgFace(s)*valueMult(s.value)*starMult(s);
 const perSecond=s=>s.auto?tableValue(s)/autoInterval(s.auto):0;

 // 転生：累計のお金からスター。スター1つで全収入+10%。
 const starsFor=all=>Math.floor(Math.cbrt(all/1e6));
 const starGain=s=>Math.max(0,starsFor(s.allTime)-s.stars);
 function prestige(s){
  const g=starGain(s);if(!g)return 0;
  const keep={allTime:s.allTime,stars:s.stars+g,rolls:s.rolls,best:s.best};
  Object.assign(s,fresh(),keep);return g;
 }
 // 留守のあいだ：自動ロールだけが進む。最大8時間、効率50%
 const OFFLINE_CAP=8*3600,OFFLINE_RATE=0.5;
 function offline(s,now=Date.now()){
  const sec=Math.min(OFFLINE_CAP,Math.max(0,(now-(s.saved||now))/1000));
  const x=sec>=60?perSecond(s)*sec*OFFLINE_RATE:0;
  if(x>0)gain(s,x);
  return {sec,money:x};
 }
 return {TYPES,UPG,MAX_PER_TYPE,fresh,normalize,owned,totalDice,buyCost,maxBuy,buy,nextLocked,unlock,upgCost,upgrade,autoInterval,valueMult,luckChance,avgFace,rollFace,payout,roll,tableValue,perSecond,starsFor,starGain,prestige,offline,gain};
})();
if(typeof module!=='undefined')module.exports=DiceSim;

if(typeof document!=='undefined'&&typeof IW!=='undefined')(()=>{
 const KEY='iw.dice.v2',S=DiceSim,F=IW.fmt;
 let s=S.normalize(IW.store.load(KEY));
 const PIPS={1:[5],2:[3,7],3:[3,5,7],4:[1,3,7,9],5:[1,3,5,7,9],6:[1,3,4,6,7,9]};
 const pips=n=>[1,2,3,4,5,6,7,8,9].map(p=>`<i${PIPS[n].includes(p)?' class="on"':''}></i>`).join('');
 const ART='<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="400" height="220" fill="#1d6b45"/><g fill="#f4f1ea" stroke="#111" stroke-width="3"><rect x="60" y="40" width="40" height="40" rx="6" transform="rotate(-14 80 60)"/><rect x="170" y="120" width="40" height="40" rx="6"/><rect x="250" y="50" width="40" height="40" rx="6" transform="rotate(20 270 70)"/><rect x="320" y="140" width="40" height="40" rx="6"/><rect x="110" y="150" width="40" height="40" rx="6" transform="rotate(8 130 170)"/></g><rect x="200" y="150" width="40" height="40" rx="6" fill="#c2213a" stroke="#111" stroke-width="3" transform="rotate(-10 220 170)"/><g fill="#111"><circle cx="190" cy="140" r="4"/><circle cx="270" cy="70" r="4"/><circle cx="340" cy="150" r="4"/><circle cx="340" cy="170" r="4"/></g><g fill="#d8e85a" font-family="monospace" font-weight="900" font-size="20"><text x="96" y="40">$6</text><text x="290" y="44">$3</text><text x="232" y="146" fill="#fff">$48</text></g></svg>';

 let root,els={},tab='shop',buyQty=1,lastShop='',raf=0,last=0,saveTimer=0,mounted=false,autoAcc=0,dragging=false;
 let dice=[];   // 画面上のサイコロ {id,el,x,y,r,face,busy}
 const rnd=(a,b)=>a+Math.random()*(b-a);
 function save(){s.saved=Date.now();IW.store.save(KEY,s);}

 function mount(el,{onBack}={}){
  root=el;mounted=true;
  const off=S.offline(s);
  root.innerHTML=`<div class="dx">
   <div class="dx-table" data-k="table">
    <div class="dx-hud"><button class="dx-back" data-act="back">‹ WORLD</button><span class="dx-name">INCRE DICE</span></div>
    <div class="dx-money"><span data-k="money">$0</span><small data-k="rate"></small><em data-k="stars"></em></div>
    <div class="dx-layer" data-k="layer"></div>
    <div class="dx-fx" data-k="fx"></div>
    <div class="dx-hint" data-k="hint">サイコロをタップ！（なぞってもOK）</div>
   </div>
   <aside class="dx-side">
    <nav class="dx-tabs"><button data-tab="shop">ショップ</button><button data-tab="up">強化</button><button data-tab="pr">転生</button></nav>
    <div class="dx-qty" data-k="qty"><button data-q="1">×1</button><button data-q="10">×10</button><button data-q="max">MAX</button></div>
    <div class="dx-list" data-k="list"></div>
   </aside>
   <div class="dj-toast" data-k="toast" hidden></div>
  </div>`;
  root.querySelectorAll('[data-k]').forEach(e=>els[e.dataset.k]=e);
  dice=[];syncDice();
  root.addEventListener('click',onClick);
  els.list.addEventListener('click',onShop);
  const tb=els.table;
  tb.addEventListener('pointerdown',e=>{if(e.target.closest('button:not(.dx-die)'))return;e.preventDefault();dragging=true;hitAt(e);});
  tb.addEventListener('pointermove',e=>{if(dragging)hitAt(e);});
  // iOSはpointerdownを止めても拡大・選択が起きるので、テーブル上のタッチ自体を止める（ボタンは除く）
  tb.addEventListener('touchstart',e=>{if(!e.target.closest('button:not(.dx-die)'))e.preventDefault();},{passive:false});
  addEventListener('pointerup',stopDrag);addEventListener('pointercancel',stopDrag);
  root.querySelector('[data-act=back]').onclick=e=>{e.stopPropagation();onBack&&onBack();};
  if(off.money>0)toast(`留守のあいだにサイコロが勝手に転がって $${F(off.money)} 稼ぎました（${IW.fmtTime(off.sec)}）`,6000);
  lastShop='';autoAcc=0;last=performance.now();raf=requestAnimationFrame(frame);
  saveTimer=setInterval(save,5000);
  render(true);
 }
 function stopDrag(){dragging=false;}
 function unmount(){
  if(!mounted)return;mounted=false;save();
  cancelAnimationFrame(raf);clearInterval(saveTimer);
  removeEventListener('pointerup',stopDrag);removeEventListener('pointercancel',stopDrag);
  root.innerHTML='';els={};dice=[];
 }
 // 持っている数と画面のサイコロの数をそろえる（買ったら置く、転生したら片付ける）
 function syncDice(){
  S.TYPES.forEach(t=>{
   const want=S.owned(s,t.id),have=dice.filter(d=>d.id===t.id);
   for(let i=have.length;i<want;i++)addDie(t.id,i>=have.length&&have.length>0);
   for(let i=want;i<have.length;i++){have[i].el.remove();dice.splice(dice.indexOf(have[i]),1);}
  });
 }
 function addDie(id,drop){
  const d={id,x:rnd(3,97),y:rnd(12,96),r:rnd(-25,25),face:1+Math.floor(Math.random()*6),busy:false};
  const el=document.createElement('button');el.type='button';el.className='dx-die t-'+id+(drop?' drop':'');el.tabIndex=-1;el.setAttribute('aria-label',S.TYPES.find(t=>t.id===id).name);
  el.innerHTML=pips(d.face);d.el=el;place(d);els.layer.appendChild(el);dice.push(d);
  if(drop)setTimeout(()=>el.classList.remove('drop'),500);
  return d;
 }
 function place(d){d.el.style.left=d.x+'%';d.el.style.top=d.y+'%';d.el.style.setProperty('--r',d.r.toFixed(0)+'deg');}
 function hitAt(e){
  const el=document.elementFromPoint(e.clientX,e.clientY);
  const die=el&&el.closest&&el.closest('.dx-die');if(!die)return;
  const d=dice.find(x=>x.el===die);if(d)rollDie(d,true);
 }
 function rollDie(d,anim){
  if(d.busy||!mounted)return null;
  const r=S.roll(s,d.id);d.face=r.face;
  if(!anim){d.el.innerHTML=pips(r.face);return r;}
  d.busy=true;
  d.x=Math.min(97,Math.max(3,d.x+rnd(-3,3)));d.y=Math.min(96,Math.max(12,d.y+rnd(-3,3)));d.r=rnd(-30,30);
  d.el.classList.remove('rolling');void d.el.offsetWidth;d.el.classList.add('rolling');place(d);
  let k=0;const spin=setInterval(()=>{if(!mounted)return clearInterval(spin);d.el.innerHTML=pips(1+Math.floor(Math.random()*6));if(++k>=3){clearInterval(spin);d.el.innerHTML=pips(r.face);d.busy=false;pop(d,r);if(r.face===6&&s.chain)chain(d);}},90);
  return r;
 }
 // 6が出たら近くのサイコロにぶつかって、そのサイコロも転がる
 function chain(from){
  const near=dice.filter(d=>d!==from&&!d.busy).map(d=>({d,k:(d.x-from.x)**2+((d.y-from.y)*0.6)**2})).sort((a,b)=>a.k-b.k).slice(0,s.chain);
  near.forEach(({d},i)=>setTimeout(()=>rollDie(d,true),60+i*40));
 }
 function pop(d,r){
  const p=document.createElement('span');p.className='dx-pop'+(r.face===6?' six':'');p.textContent='$'+F(r.money);
  p.style.left=d.x+'%';p.style.top=d.y+'%';els.fx.appendChild(p);setTimeout(()=>p.remove(),800);
  while(els.fx.childElementCount>40)els.fx.firstChild.remove();
 }
 function onClick(e){
  const t=e.target.closest('[data-tab],[data-q]');if(!t)return;
  if(t.dataset.tab){tab=t.dataset.tab;lastShop='';render(true);}
  else{buyQty=t.dataset.q==='max'?'max':+t.dataset.q;lastShop='';render(true);}
 }
 function toast(msg,ms){const t=els.toast;if(!t)return;t.textContent=msg;t.hidden=false;clearTimeout(t._h);t._h=setTimeout(()=>t.hidden=true,ms);}
 function onShop(e){
  const b=e.target.closest('button[data-buy],button[data-unlock],button[data-up],button[data-prestige]');if(!b||b.disabled)return;
  if(b.dataset.buy){if(S.buy(s,b.dataset.buy,buyQty))syncDice();}
  else if(b.dataset.unlock){if(S.unlock(s,b.dataset.unlock)){syncDice();toast(`${S.TYPES.find(t=>t.id===b.dataset.unlock).name}を解放！`,3000);}}
  else if(b.dataset.up)S.upgrade(s,b.dataset.up);
  else if(b.dataset.prestige){
   const g=S.starGain(s);
   if(g&&confirm(`転生しますか？\nお金・サイコロ・強化はリセットされ、スターが ${g} 個増えます（全収入 +${g*10}%）。`)){S.prestige(s);syncDice();save();toast(`転生！ スター ${s.stars} 個`,4000);}
  }
  lastShop='';render(true);
 }
 function frame(t){
  const dt=Math.min(3600,(t-last)/1000);last=t;
  const iv=S.autoInterval(s.auto);
  if(isFinite(iv)&&dice.length){
   autoAcc+=dt*dice.length/iv;              // 1秒あたり「サイコロの数÷間隔」回だけ勝手に転がる
   let n=Math.floor(autoAcc);autoAcc-=n;
   if(n>12){S.gain(s,S.tableValue(s)/dice.length*(n-12));s.rolls+=n-12;n=12;}   // 多すぎる分はまとめて計算
   for(let i=0;i<n;i++){const d=dice[Math.floor(Math.random()*dice.length)];if(!rollDie(d,true))rollDie(d,false);}
  }
  render();raf=requestAnimationFrame(frame);
 }
 let shopClock=0;
 function render(force){
  if(!mounted)return;
  els.money.textContent='$'+F(s.money);
  els.rate.textContent=s.auto?`毎秒 約$${F(S.perSecond(s))}`:'';
  els.stars.textContent=s.stars?'★'+s.stars:'';
  els.hint.hidden=s.rolls>8;
  if(!force&&performance.now()-shopClock<200)return;shopClock=performance.now();
  root.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab));
  root.querySelectorAll('[data-q]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.q)===String(buyQty)));
  els.qty.hidden=tab!=='shop';
  const html=tab==='shop'?shopHtml():tab==='up'?upHtml():prHtml();
  if(html!==lastShop){els.list.innerHTML=html;lastShop=html;}
 }
 const mini=id=>`<span class="dx-die mini t-${id}">${pips(id==='white'?1:6)}</span>`;
 function shopHtml(){
  let h=S.TYPES.filter(t=>s.unlocked.includes(t.id)).map(t=>{
   const n=S.owned(s,t.id),full=n>=S.MAX_PER_TYPE;
   const q=buyQty==='max'?Math.max(1,S.maxBuy(s,t.id)):Math.min(buyQty,Math.max(1,S.MAX_PER_TYPE-n)),c=S.buyCost(t,n,q),ok=!full&&c<=s.money;
   return `<button class="dx-item" data-buy="${t.id}" ${ok?'':'disabled'}>${mini(t.id)}<span class="dx-it"><b>${t.name}${q>1&&!full?` ×${q}`:''}</b><small>出た目 ×${F(t.mult)}</small></span><span class="dx-ir"><em>${n}/${S.MAX_PER_TYPE}</em>${full?'<span class="dx-c max">MAX</span>':`<span class="dx-c">$${F(c)}</span>`}</span></button>`;
  }).join('');
  const nx=S.nextLocked(s);
  if(nx)h+=`<button class="dx-item locked" data-unlock="${nx.id}" ${s.money>=nx.unlock?'':'disabled'}><span class="dx-die mini t-${nx.id} shadow">${pips(6)}</span><span class="dx-it"><b>${nx.name}を解放</b><small>出た目 ×${F(nx.mult)}・解放すると1個もらえる</small></span><span class="dx-ir"><span class="dx-c">$${F(nx.unlock)}</span></span></button>`;
  return h;
 }
 function upItem(key,icon,name,desc,now,next){
  const lv=s[key],max=S.UPG[key].max,c=S.upgCost(s,key);
  return `<button class="dx-item" data-up="${key}" ${lv<max&&c<=s.money?'':'disabled'}><span class="dx-ic">${icon}</span><span class="dx-it"><b>${name}　Lv${lv}</b><small>${desc}</small><small class="dx-sub">${now}${lv<max?' → '+next:''}</small></span><span class="dx-ir">${lv<max?`<span class="dx-c">$${F(c)}</span>`:'<span class="dx-c max">MAX</span>'}</span></button>`;
 }
 function upHtml(){
  const iv=lv=>isFinite(S.autoInterval(lv))?'1個あたり'+S.autoInterval(lv).toFixed(1)+'秒ごと':'なし';
  const pct=lv=>Math.round(S.luckChance(lv)*100)+'%';
  return upItem('auto','🤖','自動ロール','サイコロが勝手に転がるようになる。',iv(s.auto),iv(s.auto+1))+
   upItem('value','💰','出目ボーナス','すべてのサイコロの収入が1.5倍ずつ増える。','×'+F(S.valueMult(s.value)),'×'+F(S.valueMult(s.value+1)))+
   upItem('luck','🍀','ラッキー','この確率で必ず6が出る。',pct(s.luck),pct(s.luck+1))+
   upItem('chain','💥','連鎖','6が出ると近くのサイコロにぶつかって、それも転がる。',s.chain?s.chain+'個にぶつかる':'なし',(s.chain+1)+'個にぶつかる');
 }
 function prHtml(){
  const g=S.starGain(s),next=Math.pow(S.starsFor(s.allTime)+1,3)*1e6;
  return `<div class="dx-prestige"><h3>転生</h3><p>これまでに稼いだお金の合計に応じてスターがもらえます。お金・サイコロ・強化はリセットされますが、<b>スター1つにつき全収入が+10%</b>されます。</p>
   <dl><dt>いまのスター</dt><dd>★${s.stars}（+${s.stars*10}%）</dd><dt>累計のお金</dt><dd>$${F(s.allTime)}</dd><dt>最高の1投</dt><dd>$${F(s.best)}</dd><dt>転がした回数</dt><dd>${F(s.rolls)}回</dd><dt>転生でもらえるスター</dt><dd class="big">+${g}</dd><dt>次のスターまで</dt><dd>累計 $${F(next)}</dd></dl>
   <button class="dx-gold" data-prestige="1" ${g?'':'disabled'}>${g?`転生する（★+${g}）`:'まだ転生できません'}</button></div>`;
 }
 if(typeof window!=='undefined'){addEventListener('pagehide',()=>mounted&&save());document.addEventListener('visibilitychange',()=>{if(document.hidden&&mounted)save();});}
 IW.register({
  id:'dice',no:'01',title:'INCRE DICE',kicker:'DICE CLICKER',color:'#4ad7a0',art:ART,status:'play',
  desc:'テーブルのサイコロをタップして転がし、出た目のぶんお金をゲット。サイコロを買い足して、新しい種類を解放しよう。',
  summary(){const d=S.normalize(IW.store.load(KEY));return d.allTime?`$${F(d.money)} ／ サイコロ${S.totalDice(d)}個 ／ ★${d.stars}`:'まだ遊んでいません';},
  mount,unmount
 });
})();
