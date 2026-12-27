// STICK DOJO — 棒人間の道場クリッカー。
// DojoSim は画面に依存しない計算部分（テストから直接呼べる）。
const DojoSim=(()=>{
 const GROWTH=1.15;
 const BUILDINGS=[
  {id:'deshi',  name:'弟子',       base:15,    rate:0.1,  desc:'見よう見まねで素振りする新入り。'},
  {id:'mokujin',name:'木人',       base:100,   rate:1,    desc:'叩かれても文句を言わない練習相手。'},
  {id:'shihan', name:'師範',       base:1100,  rate:8,    desc:'弟子たちをまとめて鍛えてくれる。'},
  {id:'taki',   name:'滝行場',     base:12000, rate:47,   desc:'冷たい滝に打たれて気を練る。'},
  {id:'yama',   name:'修行の山',   base:130000,rate:260,  desc:'山ごもりで一日中修行できる。'},
  {id:'tenka',  name:'天下一道場', base:1.4e6, rate:1400, desc:'全国から猛者が集まる大道場。'},
  {id:'toki',   name:'時の修練場', base:2e7,   rate:7800, desc:'1日が1年に感じるほど濃い修行。'},
  {id:'shinkai',name:'神域',       base:3.3e8, rate:44000,desc:'人の域を超えた者だけが入れる。'}
 ];
 const TIERS=[{need:1,cost:10},{need:5,cost:50},{need:25,cost:500},{need:50,cost:5e4},{need:100,cost:5e6}];
 const UPGRADES=[];
 [100,500,1e4,1e5,1e7,1e9].forEach((c,i)=>UPGRADES.push({id:'fist'+i,kind:'click',cost:c,name:['鍛えた拳','鉄の拳','岩砕き','真空拳','雷神拳','天破拳'][i],desc:'タップで得る気が2倍。'}));
 [5e4,5e6,5e8].forEach((c,i)=>UPGRADES.push({id:'flow'+i,kind:'flow',cost:c,name:['気の流れ','気の奔流','気の大河'][i],desc:'タップするたびに毎秒の気の1%を追加で得る。'}));
 BUILDINGS.forEach(b=>TIERS.forEach((t,i)=>UPGRADES.push({id:b.id+i,kind:'bld',bld:b.id,need:t.need,cost:b.base*t.cost,name:b.name+' 強化'+'ⅠⅡⅢⅣⅤ'[i],desc:b.name+'の生産が2倍。（'+t.need+'人/軒 から）'})));
 const UP=Object.fromEntries(UPGRADES.map(u=>[u.id,u]));

 function fresh(){return {v:1,ki:0,run:0,allTime:0,clicks:0,owned:{},ups:[],dan:0,frenzyUntil:0,saved:Date.now()};}
 function normalize(s){
  const f=fresh();
  if(!s||typeof s!=='object')return f;
  const o=Object.assign(f,s);
  for(const k of ['ki','run','allTime','clicks','dan','frenzyUntil'])if(!(Number(o[k])>=0))o[k]=0;
  o.owned=Object.assign({},o.owned);o.ups=Array.isArray(o.ups)?o.ups.filter(id=>UP[id]):[];
  return o;
 }
 const has=(s,id)=>s.ups.includes(id);
 const owned=(s,id)=>s.owned[id]|0;
 function cost(b,n,qty=1){
  // n 軒持っているときに qty 軒まとめて買う値段（等比数列の和）
  return Math.ceil(b.base*Math.pow(GROWTH,n)*(Math.pow(GROWTH,qty)-1)/(GROWTH-1));
 }
 function maxAffordable(b,n,ki){
  // 予算 ki で買える最大数
  const q=Math.floor(Math.log(ki*(GROWTH-1)/(b.base*Math.pow(GROWTH,n))+1)/Math.log(GROWTH));
  let k=Math.max(0,q);
  while(k>0&&cost(b,n,k)>ki)k--;
  return k;
 }
 const danMult=s=>1+0.1*s.dan;
 const frenzy=(s,now)=>now<s.frenzyUntil?7:1;
 function bldMult(s,id){let m=1;for(let i=0;i<TIERS.length;i++)if(has(s,id+i))m*=2;return m;}
 function rateOf(s,b){return b.rate*owned(s,b.id)*bldMult(s,b.id);}
 function kps(s,now=Date.now()){return BUILDINGS.reduce((a,b)=>a+rateOf(s,b),0)*danMult(s)*frenzy(s,now);}
 function clickValue(s,now=Date.now()){
  let m=1;UPGRADES.forEach(u=>{if(u.kind==='click'&&has(s,u.id))m*=2;});
  const flow=UPGRADES.filter(u=>u.kind==='flow'&&has(s,u.id)).length*0.01;
  return (m*danMult(s)*frenzy(s,now))+kps(s,now)*flow;
 }
 function gain(s,x){s.ki+=x;s.run+=x;s.allTime+=x;}
 function tick(s,dt,now=Date.now()){if(dt>0)gain(s,kps(s,now)*dt);}
 function click(s,now=Date.now()){const v=clickValue(s,now);s.clicks++;gain(s,v);return v;}
 function buy(s,id,qty=1){
  const b=BUILDINGS.find(x=>x.id===id);if(!b)return 0;
  const n=owned(s,id);
  if(qty==='max')qty=maxAffordable(b,n,s.ki);
  if(!(qty>0))return 0;
  const c=cost(b,n,qty);if(c>s.ki)return 0;
  s.ki-=c;s.owned[id]=n+qty;return qty;
 }
 function upgradeVisible(s,u){
  if(has(s,u.id))return false;
  if(u.kind==='bld')return owned(s,u.bld)>=u.need;
  return s.allTime>=u.cost*0.5;
 }
 function buyUpgrade(s,id){
  const u=UP[id];if(!u||has(s,id)||!upgradeVisible(s,u)||s.ki<u.cost)return false;
  s.ki-=u.cost;s.ups.push(id);return true;
 }
 // 免許皆伝：累計の気から段位を計算。1段ごとに全生産+10%。
 const danFor=all=>Math.floor(Math.cbrt(all/1e6));
 const danGain=s=>Math.max(0,danFor(s.allTime)-s.dan);
 function prestige(s){
  const g=danGain(s);if(!g)return 0;
  const keep={allTime:s.allTime,dan:s.dan+g,clicks:s.clicks};
  Object.assign(s,fresh(),keep);return g;
 }
 // 留守のあいだの進行：最大8時間、効率50%
 const OFFLINE_CAP=8*3600,OFFLINE_RATE=0.5;
 function offline(s,now=Date.now()){
  const sec=Math.min(OFFLINE_CAP,Math.max(0,(now-(s.saved||now))/1000));
  const base=Object.assign({},s,{frenzyUntil:0});
  const x=sec>=60?kps(base,now)*sec*OFFLINE_RATE:0;
  if(x>0)gain(s,x);
  return {sec,ki:x};
 }
 // 気の玉：半分の確率で7倍30秒、半分で5分ぶんの気
 function orb(s,rnd=Math.random(),now=Date.now()){
  if(rnd<0.5){s.frenzyUntil=now+30000;return {type:'frenzy'};}
  const x=Math.max(kps(s,now)*300,clickValue(s,now)*30)+13;gain(s,x);return {type:'lump',ki:x};
 }
 return {BUILDINGS,UPGRADES,TIERS,fresh,normalize,cost,maxAffordable,kps,clickValue,tick,click,buy,buyUpgrade,upgradeVisible,danFor,danGain,prestige,offline,orb,rateOf,bldMult,owned};
})();
if(typeof module!=='undefined')module.exports=DojoSim;

if(typeof document!=='undefined'&&typeof IW!=='undefined')(()=>{
 const KEY='iw.dojo.v1',S=DojoSim,F=IW.fmt;
 let s=S.normalize(IW.store.load(KEY));
 const ICON={deshi:'🥋',mokujin:'🪵',shihan:'🧓',taki:'🌊',yama:'⛰️',tenka:'🏯',toki:'⌛',shinkai:'✨'};
 const ART='<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="400" height="220" fill="#0c0f16"/><circle cx="200" cy="110" r="120" fill="#ff8a3d" opacity=".14"/><g stroke="#ffb15c" stroke-width="7" stroke-linecap="round" fill="none"><circle cx="150" cy="60" r="16" fill="#ffb15c"/><path d="M150 76L146 130M146 130L124 176M146 130L170 174M150 90L120 104M150 90L208 92"/></g><g transform="translate(262 40)"><path d="M0 0V20" stroke="#cfc6b8" stroke-width="3"/><rect x="-22" y="20" width="44" height="110" rx="20" fill="#a2452c" stroke="#ffb15c" stroke-width="3"/></g><g fill="#ffe08a" font-family="Arial Black,sans-serif" font-weight="900"><text x="214" y="80" font-size="22">+1</text><text x="238" y="54" font-size="15" opacity=".7">+1</text></g></svg>';

 let root,els={},buyQty=1,tab='bld',lastShop='',raf=0,last=0,saveTimer=0,orbTimer=0,mounted=false;
 function save(){s.saved=Date.now();IW.store.save(KEY,s);}
 function nextOrbDelay(){return 60000+Math.random()*60000;}

 function mount(el,{onBack}={}){
  root=el;mounted=true;
  const off=S.offline(s);
  root.innerHTML=`<div class="dj">
   <div class="dj-top">
    <button class="iw-back" data-act="back">‹ WORLD</button>
    <div class="dj-title"><small>INCREMENTAL WORLD 01</small><b>STICK DOJO</b></div>
    <div class="dj-dan" title="免許皆伝で上がる段位。1段ごとに全生産+10%">段位 <b data-k="dan"></b></div>
   </div>
   <div class="dj-stats"><div class="dj-ki"><span data-k="ki">0</span><small>気</small></div><div class="dj-kps">毎秒 <b data-k="kps">0</b> 気 <span class="dj-frenzy" data-k="frenzy" hidden>気合 ×7</span></div></div>
   <div class="dj-body">
    <div class="dj-stage" data-act="punch" role="button" tabindex="0" aria-label="サンドバッグを打って気を貯める">
     <svg class="dj-scene" viewBox="0 0 360 260" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <ellipse cx="180" cy="236" rx="150" ry="10" fill="#000" opacity=".35"/>
      <g class="dj-fighter" transform="translate(120 120)"><g class="dj-fbody" stroke="#ffb15c" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none">
       <circle cx="0" cy="-58" r="17" fill="#ffb15c" stroke="none"/><path d="M0-40L-4 18M-4 18L-30 62M-4 18L22 60M0-28L-26-10L-18 6"/>
       <g class="dj-arm"><path d="M0-28L30-24"/></g></g></g>
      <g class="dj-bag" transform="translate(248 24)"><path d="M0 0V26" stroke="#cfc6b8" stroke-width="4"/><rect x="-26" y="26" width="52" height="132" rx="24" fill="#a2452c" stroke="#ffb15c" stroke-width="3"/><path d="M-26 60H26M-26 124H26" stroke="#7a2f1c" stroke-width="4"/></g>
     </svg>
     <div class="dj-hint">タップで気を貯める</div>
     <div class="dj-fx" data-k="fx"></div>
     <button class="dj-orb" data-act="orb" hidden aria-label="気の玉">気</button>
    </div>
    <div class="dj-shop">
     <nav class="dj-tabs"><button data-tab="bld">施設</button><button data-tab="up">強化</button><button data-tab="pr">免許皆伝</button></nav>
     <div class="dj-qty" data-k="qty"><button data-q="1">×1</button><button data-q="10">×10</button><button data-q="max">MAX</button></div>
     <div class="dj-list" data-k="list"></div>
    </div>
   </div>
   <div class="dj-toast" data-k="toast" hidden></div>
  </div>`;
  root.querySelectorAll('[data-k]').forEach(e=>els[e.dataset.k]=e);
  root.addEventListener('click',onClick);
  els.list.addEventListener('click',onShop);
  root.querySelector('.dj-stage').addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();punch();}});
  root.querySelector('[data-act=back]').onclick=e=>{e.stopPropagation();onBack&&onBack();};
  if(off.ki>0)toast(`留守のあいだに弟子たちが ${F(off.ki)} 気 を稼ぎました（${IW.fmtTime(off.sec)}）`,6000);
  lastShop='';last=performance.now();raf=requestAnimationFrame(frame);
  saveTimer=setInterval(save,5000);
  orbTimer=setTimeout(showOrb,nextOrbDelay());
  render(true);
 }
 function unmount(){
  if(!mounted)return;mounted=false;save();
  cancelAnimationFrame(raf);clearInterval(saveTimer);clearTimeout(orbTimer);
  root.innerHTML='';els={};
 }
 function onClick(e){
  const t=e.target.closest('[data-tab],[data-q],[data-act]');if(!t)return;
  if(t.dataset.tab){tab=t.dataset.tab;lastShop='';render(true);}
  else if(t.dataset.q){buyQty=t.dataset.q==='max'?'max':+t.dataset.q;lastShop='';render(true);}
  else if(t.dataset.act==='orb'){e.stopPropagation();takeOrb(t);}
  else if(t.dataset.act==='punch')punch(e);
 }
 function punch(e){
  const v=S.click(s);
  const stage=root.querySelector('.dj-stage'),r=stage.getBoundingClientRect();
  const f=root.querySelector('.dj-fighter'),bag=root.querySelector('.dj-bag');
  f.classList.remove('hit');bag.classList.remove('hit');void f.getBoundingClientRect();f.classList.add('hit');bag.classList.add('hit');
  const p=document.createElement('span');p.className='dj-pop';p.textContent='+'+F(v);
  const x=e&&e.clientX?e.clientX-r.left:r.width*0.68,y=e&&e.clientY?e.clientY-r.top:r.height*0.35;
  p.style.left=x+'px';p.style.top=y+'px';els.fx.appendChild(p);setTimeout(()=>p.remove(),900);
  render();
 }
 function showOrb(){
  if(!mounted)return;
  const o=root.querySelector('.dj-orb');
  o.style.left=(10+Math.random()*70)+'%';o.style.top=(10+Math.random()*55)+'%';o.hidden=false;
  orbTimer=setTimeout(()=>{o.hidden=true;orbTimer=setTimeout(showOrb,nextOrbDelay());},10000);
 }
 function takeOrb(o){
  o.hidden=true;clearTimeout(orbTimer);
  const r=S.orb(s);
  toast(r.type==='frenzy'?'気合！ 30秒間、すべての気が7倍！':`気の玉！ ${F(r.ki)} 気 を手に入れた`,3500);
  orbTimer=setTimeout(showOrb,nextOrbDelay());render(true);
 }
 function toast(msg,ms){const t=els.toast;if(!t)return;t.textContent=msg;t.hidden=false;clearTimeout(t._h);t._h=setTimeout(()=>t.hidden=true,ms);}
 function onShop(e){
  const b=e.target.closest('button[data-buy],button[data-up],button[data-prestige]');if(!b||b.disabled)return;
  if(b.dataset.buy)S.buy(s,b.dataset.buy,buyQty);
  else if(b.dataset.up)S.buyUpgrade(s,b.dataset.up);
  else if(b.dataset.prestige){
   const g=S.danGain(s);
   if(g&&confirm(`免許皆伝しますか？\n気・施設・強化はリセットされ、段位が ${g} 上がります（全生産 +${g*10}%）。`)){S.prestige(s);save();toast(`免許皆伝！ 段位 ${s.dan} になった`,4000);}
  }
  lastShop='';render(true);
 }
 function frame(t){
  const dt=Math.min(3600,(t-last)/1000);last=t;
  S.tick(s,dt);render();raf=requestAnimationFrame(frame);
 }
 let shopClock=0;
 function render(force){
  if(!mounted)return;
  const now=Date.now();
  els.ki.textContent=F(s.ki);els.kps.textContent=F(S.kps(s,now));els.dan.textContent=s.dan;
  const fz=now<s.frenzyUntil;els.frenzy.hidden=!fz;if(fz)els.frenzy.textContent='気合 ×7 あと'+Math.ceil((s.frenzyUntil-now)/1000)+'秒';
  if(!force&&performance.now()-shopClock<200)return;shopClock=performance.now();
  root.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab));
  root.querySelectorAll('[data-q]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.q)===String(buyQty)));
  els.qty.hidden=tab!=='bld';
  const html=tab==='bld'?shopBld():tab==='up'?shopUp():shopPr();
  if(html!==lastShop){els.list.innerHTML=html;lastShop=html;}
 }
 function shopBld(){
  let shownLocked=false;
  return S.BUILDINGS.map((b,i)=>{
   const n=S.owned(s,b.id);
   const unlocked=n>0||i===0||S.owned(s,S.BUILDINGS[i-1].id)>0||s.allTime>=b.base*0.6;
   if(!unlocked){if(shownLocked)return '';shownLocked=true;return `<div class="dj-item locked"><span class="dj-ic">？</span><div><b>？？？</b><small>${F(b.base)} 気 で解放</small></div></div>`;}
   const q=buyQty==='max'?Math.max(1,S.maxAffordable(b,n,s.ki)):buyQty,c=S.cost(b,n,q),ok=c<=s.ki;
   const each=b.rate*S.bldMult(s,b.id)*(1+0.1*s.dan);
   return `<button class="dj-item" data-buy="${b.id}" ${ok?'':'disabled'}><span class="dj-ic">${ICON[b.id]}</span><div><b>${b.name}${q>1?` ×${q}`:''}</b><small>${b.desc}</small><small class="dj-sub">1つで毎秒 ${F(each)} ／ 合計 ${F(S.rateOf(s,b)*(1+0.1*s.dan))}</small></div><div class="dj-right"><em>${n}</em><span class="dj-cost">${F(c)} 気</span></div></button>`;
  }).join('');
 }
 function shopUp(){
  const list=S.UPGRADES.filter(u=>S.upgradeVisible(s,u)).sort((a,b)=>a.cost-b.cost);
  if(!list.length)return '<p class="dj-empty">いま買える強化はありません。施設を増やすと新しい強化が出てきます。</p>';
  return list.map(u=>`<button class="dj-item" data-up="${u.id}" ${u.cost<=s.ki?'':'disabled'}><span class="dj-ic">${u.kind==='bld'?ICON[u.bld]:u.kind==='click'?'👊':'🌀'}</span><div><b>${u.name}</b><small>${u.desc}</small></div><div class="dj-right"><span class="dj-cost">${F(u.cost)} 気</span></div></button>`).join('')+
   `<p class="dj-note">買った強化：${s.ups.length} / ${S.UPGRADES.length}</p>`;
 }
 function shopPr(){
  const g=S.danGain(s),next=Math.pow(S.danFor(s.allTime)+1,3)*1e6;
  return `<div class="dj-prestige"><h3>免許皆伝</h3><p>これまでに貯めた気の合計に応じて段位が上がります。気・施設・強化はリセットされますが、<b>段位1つにつき全生産が+10%</b>され、次の周回がどんどん速くなります。</p>
   <dl><dt>いまの段位</dt><dd>${s.dan}段（+${s.dan*10}%）</dd><dt>累計の気</dt><dd>${F(s.allTime)}</dd><dt>皆伝で上がる段位</dt><dd class="big">+${g}</dd><dt>次の段位まで</dt><dd>累計 ${F(next)} 気</dd></dl>
   <button class="iw-gold" data-prestige="1" ${g?'':'disabled'}>${g?`免許皆伝する（+${g}段）`:'まだ皆伝できません'}</button></div>`;
 }
 if(typeof window!=='undefined'){addEventListener('pagehide',()=>mounted&&save());document.addEventListener('visibilitychange',()=>{if(document.hidden&&mounted)save();});}
 IW.register({
  id:'dojo',no:'01',title:'STICK DOJO',kicker:'CLICKER',color:'#ff8a3d',art:ART,status:'play',
  desc:'サンドバッグを打って「気」を貯め、弟子や施設を増やして自動で修行。免許皆伝で段位を上げて、さらに速く。',
  summary(){const d=S.normalize(IW.store.load(KEY));return d.allTime?`気 ${F(d.ki)} ／ 毎秒 ${F(S.kps(d))} ／ ${d.dan}段`:'まだ遊んでいません';},
  mount,unmount
 });
})();
