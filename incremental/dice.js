// INCRE DICE — タップでサイコロを振り、出た目のぶんお金がもらえるインクリメンタルゲーム。
// DiceSim は画面に依存しない計算部分（テストから直接呼べる）。
const DiceSim=(()=>{
 const MAX_DICE=6;
 const NEW_DIE=[0,60,3000,2e5,1.5e7,1.5e9];        // n個目を追加する値段
 const AUTO_MAX=15,LUCK_MAX=10,COMBO_MAX=12;
 const SAME={2:2,3:5,4:20,5:100,6:1000};            // ゾロ目（同じ目の数）の倍率
 const STRAIGHT={4:10,5:30,6:60};                    // 全部ちがう連番の倍率

 function fresh(){return {v:1,money:0,run:0,allTime:0,rolls:0,dice:[1],auto:0,luck:0,combo:0,stars:0,best:0,saved:Date.now()};}
 function normalize(d){
  const f=fresh();if(!d||typeof d!=='object')return f;
  const s=Object.assign(f,d);
  for(const k of ['money','run','allTime','rolls','stars','best'])if(!(Number(s[k])>=0))s[k]=0;
  s.dice=(Array.isArray(s.dice)?s.dice:[1]).slice(0,MAX_DICE).map(v=>Math.max(1,Math.floor(v)||1));if(!s.dice.length)s.dice=[1];
  s.auto=clampInt(s.auto,AUTO_MAX);s.luck=clampInt(s.luck,LUCK_MAX);s.combo=clampInt(s.combo,COMBO_MAX);
  return s;
 }
 const clampInt=(v,max)=>Math.min(max,Math.max(0,Math.floor(v)||0));
 // サイコロ1個の倍率：レベルに比例、10レベルごとにさらに2倍
 const dieMult=lv=>lv*Math.pow(2,Math.floor(lv/10));
 const dieBase=i=>10*Math.pow(25,i);
 function levelCost(i,lv,qty=1){const g=1.17;return Math.ceil(dieBase(i)*Math.pow(g,lv-1)*(Math.pow(g,qty)-1)/(g-1));}
 function maxLevels(i,lv,money){let q=Math.max(0,Math.floor(Math.log(money*0.17/(dieBase(i)*Math.pow(1.17,lv-1))+1)/Math.log(1.17)));while(q>0&&levelCost(i,lv,q)>money)q--;return q;}
 const newDieCost=s=>s.dice.length<MAX_DICE?NEW_DIE[s.dice.length]:Infinity;
 const autoInterval=lv=>lv>0?Math.max(0.2,2*Math.pow(0.85,lv-1)):Infinity;
 const autoCost=lv=>lv<AUTO_MAX?Math.ceil(80*Math.pow(2,lv)):Infinity;
 const luckChance=lv=>Math.min(0.5,0.05*lv);
 const luckCost=lv=>lv<LUCK_MAX?Math.ceil(300*Math.pow(3,lv)):Infinity;
 const comboBoost=lv=>1+0.25*lv;
 const comboCost=lv=>lv<COMBO_MAX?Math.ceil(1000*Math.pow(4,lv)):Infinity;
 const starMult=s=>1+0.1*s.stars;

 function comboOf(faces,comboLv=0){
  const n=faces.length;if(n<2)return {name:'',base:1,mult:1};
  const cnt={};faces.forEach(f=>cnt[f]=(cnt[f]||0)+1);
  const k=Math.max(...Object.values(cnt));
  const sorted=[...faces].sort((a,b)=>a-b);
  const straight=n>=4&&k===1&&sorted[n-1]-sorted[0]===n-1;
  let name='',base=1;
  if(k>=2&&SAME[k]>base){base=SAME[k];name=k===n?(n===2?'ゾロ目':n+'個ゾロ目'):k+'つ揃い';}
  if(straight&&STRAIGHT[n]>base){base=STRAIGHT[n];name='ストレート';}
  return {name,base,mult:1+(base-1)*comboBoost(comboLv)};
 }
 function rollFaces(s,rng=Math.random){const p=luckChance(s.luck);return s.dice.map(()=>rng()<p?6:1+Math.floor(rng()*6));}
 function payout(s,faces){
  const sum=faces.reduce((a,f,i)=>a+f*dieMult(s.dice[i]),0);
  const c=comboOf(faces,s.combo);
  return {sum,combo:c,money:sum*c.mult*starMult(s)};
 }
 function gain(s,x){s.money+=x;s.run+=x;s.allTime+=x;}
 function roll(s,rng=Math.random){
  const faces=rollFaces(s,rng),p=payout(s,faces);
  gain(s,p.money);s.rolls++;if(p.money>s.best)s.best=p.money;
  return Object.assign({faces},p);
 }
 // 1回あたりの平均（留守中の計算と表示用）
 function expected(s,samples=600){
  let seed=12345;const rng=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  let t=0;for(let i=0;i<samples;i++)t+=payout(s,rollFaces(s,rng)).money;return t/samples;
 }
 const perSecond=s=>s.auto?expected(s)/autoInterval(s.auto):0;

 function levelUp(s,i,qty=1){
  if(!(i>=0&&i<s.dice.length))return 0;
  if(qty==='max')qty=maxLevels(i,s.dice[i],s.money);
  if(!(qty>0))return 0;
  const c=levelCost(i,s.dice[i],qty);if(c>s.money)return 0;
  s.money-=c;s.dice[i]+=qty;return qty;
 }
 function addDie(s){const c=newDieCost(s);if(c>s.money)return false;s.money-=c;s.dice.push(1);return true;}
 const UPG={auto:autoCost,luck:luckCost,combo:comboCost};
 function upgrade(s,key){const f=UPG[key];if(!f)return false;const c=f(s[key]);if(c>s.money)return false;s.money-=c;s[key]++;return true;}

 // 転生：累計のお金からスターを計算。スター1つで全収入+10%。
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
 return {MAX_DICE,SAME,STRAIGHT,fresh,normalize,dieMult,levelCost,maxLevels,newDieCost,autoInterval,autoCost,luckChance,luckCost,comboBoost,comboCost,comboOf,rollFaces,payout,roll,expected,perSecond,levelUp,addDie,upgrade,starsFor,starGain,prestige,offline,AUTO_MAX,LUCK_MAX,COMBO_MAX};
})();
if(typeof module!=='undefined')module.exports=DiceSim;

if(typeof document!=='undefined'&&typeof IW!=='undefined')(()=>{
 const KEY='iw.dice.v1',S=DiceSim,F=IW.fmt;
 let s=S.normalize(IW.store.load(KEY));
 const PIPS={1:[5],2:[1,9],3:[1,5,9],4:[1,3,7,9],5:[1,3,5,7,9],6:[1,3,4,6,7,9]};
 const face=n=>`<span class="dc-die" data-face="${n}">${[1,2,3,4,5,6,7,8,9].map(p=>`<i${PIPS[n].includes(p)?' class="on"':''}></i>`).join('')}</span>`;
 const ART='<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="400" height="220" fill="#0c0f16"/><circle cx="200" cy="110" r="130" fill="#4ad7a0" opacity=".12"/><g transform="translate(118 64) rotate(-12)"><rect width="84" height="84" rx="16" fill="#f4f1ea" stroke="#4ad7a0" stroke-width="4"/><g fill="#1a1d26"><circle cx="22" cy="22" r="8"/><circle cx="62" cy="22" r="8"/><circle cx="22" cy="42" r="8"/><circle cx="62" cy="42" r="8"/><circle cx="22" cy="62" r="8"/><circle cx="62" cy="62" r="8"/></g></g><g transform="translate(222 86) rotate(14)"><rect width="76" height="76" rx="14" fill="#f4f1ea" stroke="#4ad7a0" stroke-width="4"/><g fill="#d8342f"><circle cx="38" cy="38" r="11"/></g></g><g fill="#ffe08a" font-family="Arial Black,sans-serif" font-weight="900"><text x="250" y="66" font-size="26">+$6</text><text x="60" y="190" font-size="15" opacity=".7">×5 ゾロ目!</text></g></svg>';

 let root,els={},buyQty=1,tab='dice',lastShop='',raf=0,last=0,saveTimer=0,autoAcc=0,mounted=false,animT=0,perSec=0,perSecKey='';
 function save(){s.saved=Date.now();IW.store.save(KEY,s);}

 function mount(el,{onBack}={}){
  root=el;mounted=true;
  const off=S.offline(s);
  root.innerHTML=`<div class="dc">
   <div class="dj-top">
    <button class="iw-back" data-act="back">‹ WORLD</button>
    <div class="dj-title"><small>INCREMENTAL WORLD 01</small><b>INCRE DICE</b></div>
    <div class="dj-dan" title="転生で増えるスター。1つごとに全収入+10%">★ <b data-k="stars"></b></div>
   </div>
   <div class="dj-stats"><div class="dj-ki dc-money"><small>$</small><span data-k="money">0</span></div><div class="dj-kps" data-k="rate"></div></div>
   <div class="dj-body">
    <div class="dj-stage dc-stage" data-act="roll" role="button" tabindex="0" aria-label="サイコロを振る">
     <div class="dc-table"><div class="dc-dice" data-k="dice"></div><div class="dc-combo" data-k="combo"></div></div>
     <div class="dj-hint" data-k="hint">タップでサイコロを振る</div>
     <div class="dj-fx" data-k="fx"></div>
    </div>
    <div class="dj-shop">
     <nav class="dj-tabs"><button data-tab="dice">サイコロ</button><button data-tab="up">強化</button><button data-tab="pr">転生</button></nav>
     <div class="dj-qty" data-k="qty"><button data-q="1">×1</button><button data-q="10">×10</button><button data-q="max">MAX</button></div>
     <div class="dj-list" data-k="list"></div>
    </div>
   </div>
   <div class="dj-toast" data-k="toast" hidden></div>
  </div>`;
  root.querySelectorAll('[data-k]').forEach(e=>els[e.dataset.k]=e);
  els.dice.innerHTML=s.dice.map(()=>face(1)).join('');
  root.addEventListener('click',onClick);
  els.list.addEventListener('click',onShop);
  root.querySelector('.dc-stage').addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();doRoll(null,true);}});
  root.querySelector('[data-act=back]').onclick=e=>{e.stopPropagation();onBack&&onBack();};
  if(off.money>0)toast(`留守のあいだに自動ロールで $${F(off.money)} 稼ぎました（${IW.fmtTime(off.sec)}）`,6000);
  lastShop='';perSecKey='';autoAcc=0;last=performance.now();raf=requestAnimationFrame(frame);
  saveTimer=setInterval(save,5000);
  render(true);
 }
 function unmount(){
  if(!mounted)return;mounted=false;save();
  cancelAnimationFrame(raf);clearInterval(saveTimer);clearTimeout(animT);
  root.innerHTML='';els={};
 }
 function onClick(e){
  const t=e.target.closest('[data-tab],[data-q],[data-act]');if(!t)return;
  if(t.dataset.tab){tab=t.dataset.tab;lastShop='';render(true);}
  else if(t.dataset.q){buyQty=t.dataset.q==='max'?'max':+t.dataset.q;lastShop='';render(true);}
  else if(t.dataset.act==='roll')doRoll(e,true);
 }
 function doRoll(e,byTap){
  const r=S.roll(s);
  showRoll(r,byTap,e);
  render();
 }
 function showRoll(r,byTap,e){
  if(!els.dice)return;
  els.dice.innerHTML=r.faces.map(face).join('');
  const dice=els.dice.querySelectorAll('.dc-die');
  dice.forEach((d,i)=>{d.style.setProperty('--r',(Math.random()*40-20).toFixed(0)+'deg');d.style.animationDelay=(i*25)+'ms';d.classList.add(byTap?'roll':'roll-auto');});
  if(r.combo.name){els.combo.innerHTML=`<b>${r.combo.name}</b> ×${F(r.combo.mult)}`;els.combo.classList.remove('show');void els.combo.offsetWidth;els.combo.classList.add('show');}
  const stage=els.fx.getBoundingClientRect();
  const p=document.createElement('span');p.className='dj-pop'+(r.combo.base>=20?' big':'');p.textContent='+$'+F(r.money);
  const x=e&&e.clientX?e.clientX-stage.left:stage.width*(0.35+Math.random()*0.3),y=e&&e.clientY?e.clientY-stage.top:stage.height*0.3;
  p.style.left=x+'px';p.style.top=y+'px';els.fx.appendChild(p);setTimeout(()=>p.remove(),900);
  while(els.fx.childElementCount>24)els.fx.firstChild.remove();
 }
 function toast(msg,ms){const t=els.toast;if(!t)return;t.textContent=msg;t.hidden=false;clearTimeout(t._h);t._h=setTimeout(()=>t.hidden=true,ms);}
 function onShop(e){
  const b=e.target.closest('button[data-lv],button[data-add],button[data-up],button[data-prestige]');if(!b||b.disabled)return;
  if(b.dataset.lv)S.levelUp(s,+b.dataset.lv,buyQty);
  else if(b.dataset.add){if(S.addDie(s)){els.dice.insertAdjacentHTML('beforeend',face(1));toast(`サイコロが ${s.dice.length} 個になった！ ゾロ目が出るとボーナス`,3000);}}
  else if(b.dataset.up)S.upgrade(s,b.dataset.up);
  else if(b.dataset.prestige){
   const g=S.starGain(s);
   if(g&&confirm(`転生しますか？\nお金・サイコロ・強化はリセットされ、スターが ${g} 個増えます（全収入 +${g*10}%）。`)){S.prestige(s);els.dice.innerHTML=face(1);save();toast(`転生！ スター ${s.stars} 個`,4000);}
  }
  lastShop='';render(true);
 }
 function frame(t){
  const dt=Math.min(3600,(t-last)/1000);last=t;
  const iv=S.autoInterval(s.auto);
  if(isFinite(iv)){
   autoAcc+=dt;
   if(autoAcc>=iv){
    const n=Math.floor(autoAcc/iv);autoAcc-=n*iv;
    if(n>20){const x=perSec*iv*n;s.money+=x;s.run+=x;s.allTime+=x;s.rolls+=n;}  // 長く離れていたぶんはまとめて計算
    else{let r;for(let i=0;i<n;i++)r=S.roll(s);showRoll(r,false);}
   }
  }
  render();raf=requestAnimationFrame(frame);
 }
 let shopClock=0;
 function render(force){
  if(!mounted)return;
  const key=[s.dice.join(','),s.auto,s.luck,s.combo,s.stars].join('|');
  if(key!==perSecKey){perSecKey=key;perSec=S.perSecond(s);}
  els.money.textContent=F(s.money);els.stars.textContent=s.stars;
  els.rate.innerHTML=s.auto?`自動ロール ${S.autoInterval(s.auto).toFixed(2)}秒ごと ／ 平均 毎秒 <b>$${F(perSec)}</b>`:'強化タブの「自動ロール」で放置でも稼げる';
  els.hint.hidden=s.rolls>5;
  if(!force&&performance.now()-shopClock<200)return;shopClock=performance.now();
  root.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab));
  root.querySelectorAll('[data-q]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.q)===String(buyQty)));
  els.qty.hidden=tab!=='dice';
  const html=tab==='dice'?shopDice():tab==='up'?shopUp():shopPr();
  if(html!==lastShop){els.list.innerHTML=html;lastShop=html;}
 }
 function shopDice(){
  let h=s.dice.map((lv,i)=>{
   const q=buyQty==='max'?Math.max(1,S.maxLevels(i,lv,s.money)):buyQty,c=S.levelCost(i,lv,q);
   const next=lv+q,bonus=Math.floor(next/10)>Math.floor(lv/10);
   return `<button class="dj-item" data-lv="${i}" ${c<=s.money?'':'disabled'}><span class="dj-ic dc-ic">${face(Math.min(6,i+1))}</span><div><b>サイコロ${i+1}　Lv ${lv} → ${next}</b><small>出た目 ×${F(S.dieMult(lv))} → ×${F(S.dieMult(next))}${bonus?'（10レベルボーナスで2倍！）':''}</small></div><div class="dj-right"><span class="dj-cost">$${F(c)}</span></div></button>`;
  }).join('');
  if(s.dice.length<S.MAX_DICE){const c=S.newDieCost(s);
   h+=`<button class="dj-item dc-add" data-add="1" ${c<=s.money?'':'disabled'}><span class="dj-ic">＋</span><div><b>サイコロを追加（${s.dice.length+1}個目）</b><small>振るたびの目が増える。同じ目が揃うとゾロ目ボーナス。</small></div><div class="dj-right"><span class="dj-cost">$${F(c)}</span></div></button>`;}
  return h;
 }
 function upItem(key,icon,name,desc,now,next){
  const lv=s[key],max={auto:S.AUTO_MAX,luck:S.LUCK_MAX,combo:S.COMBO_MAX}[key],c={auto:S.autoCost,luck:S.luckCost,combo:S.comboCost}[key](lv);
  return `<button class="dj-item" data-up="${key}" ${lv<max&&c<=s.money?'':'disabled'}><span class="dj-ic">${icon}</span><div><b>${name}　Lv ${lv}${lv>=max?'（最大）':''}</b><small>${desc}</small><small class="dj-sub">${now}${lv<max?' → '+next:''}</small></div><div class="dj-right">${lv<max?`<span class="dj-cost">$${F(c)}</span>`:'<em>MAX</em>'}</div></button>`;
 }
 function shopUp(){
  const iv=lv=>isFinite(S.autoInterval(lv))?S.autoInterval(lv).toFixed(2)+'秒ごと':'なし';
  const pct=lv=>Math.round(S.luckChance(lv)*100)+'%';
  return upItem('auto','🤖','自動ロール','タップしなくても勝手にサイコロを振る。',iv(s.auto),iv(s.auto+1))+
   upItem('luck','🍀','ラッキー','サイコロ1個ごとに、この確率で必ず6が出る。',pct(s.luck),pct(s.luck+1))+
   upItem('combo','🎰','コンボ強化','ゾロ目・ストレートのボーナスが大きくなる。','ボーナス ×'+S.comboBoost(s.combo).toFixed(2),'×'+S.comboBoost(s.combo+1).toFixed(2))+
   `<div class="dc-table-help"><b>役の倍率</b>（サイコロ2個から）<ul>${Object.entries(S.SAME).map(([k,v])=>`<li>同じ目が${k}つ<span>×${F(1+(v-1)*S.comboBoost(s.combo))}</span></li>`).join('')}${Object.entries(S.STRAIGHT).map(([k,v])=>`<li>${k}個ストレート<span>×${F(1+(v-1)*S.comboBoost(s.combo))}</span></li>`).join('')}</ul><small>いちばん高い役が1つだけ付く。ストレート＝全部ちがう目で連番（例：2・3・4・5）。</small></div>`;
 }
 function shopPr(){
  const g=S.starGain(s),next=Math.pow(S.starsFor(s.allTime)+1,3)*1e6;
  return `<div class="dj-prestige"><h3>転生</h3><p>これまでに稼いだお金の合計に応じてスターがもらえます。お金・サイコロ・強化はリセットされますが、<b>スター1つにつき全収入が+10%</b>され、次の周回がどんどん速くなります。</p>
   <dl><dt>いまのスター</dt><dd>★${s.stars}（+${s.stars*10}%）</dd><dt>累計のお金</dt><dd>$${F(s.allTime)}</dd><dt>最高の1投</dt><dd>$${F(s.best)}</dd><dt>振った回数</dt><dd>${F(s.rolls)}回</dd><dt>転生でもらえるスター</dt><dd class="big">+${g}</dd><dt>次のスターまで</dt><dd>累計 $${F(next)}</dd></dl>
   <button class="iw-gold" data-prestige="1" ${g?'':'disabled'}>${g?`転生する（★+${g}）`:'まだ転生できません'}</button></div>`;
 }
 if(typeof window!=='undefined'){addEventListener('pagehide',()=>mounted&&save());document.addEventListener('visibilitychange',()=>{if(document.hidden&&mounted)save();});}
 IW.register({
  id:'dice',no:'01',title:'INCRE DICE',kicker:'DICE CLICKER',color:'#4ad7a0',art:ART,status:'play',
  desc:'タップでサイコロを振って、出た目のぶんお金をゲット。サイコロを増やして鍛えて、ゾロ目で大当たり。',
  summary(){const d=S.normalize(IW.store.load(KEY));return d.allTime?`$${F(d.money)} ／ サイコロ${d.dice.length}個 ／ ★${d.stars}`:'まだ遊んでいません';},
  mount,unmount
 });
})();
