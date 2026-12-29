// INCREMENTAL WORLD — shared helpers: big numbers, save data, game registry.
// Each game calls IW.register({...}) and is listed on the hub automatically.
const IW=(()=>{
 const UNITS=['','万','億','兆','京','垓','秭','穣','溝','澗','正','載','極'];
 function trim(v,d){const t=v.toFixed(d);return t.includes('.')?t.replace(/\.?0+$/,''):t;}
 // 日本式の単位で数字を短く表示（12,345 → 1.23万、4.5e9 → 45億）
 function fmt(n){
  if(!isFinite(n))return '∞';
  if(n<0)return '-'+fmt(-n);
  if(n<1e4)return n<100&&n%1?trim(n,1):Math.floor(n).toLocaleString('ja-JP');
  const i=Math.floor(Math.log10(n)/4);
  if(i>=UNITS.length)return trim(n/Math.pow(10,Math.floor(Math.log10(n))),2)+'e'+Math.floor(Math.log10(n));
  const v=n/Math.pow(10,i*4);
  return trim(v,v<10?2:v<100?1:0)+UNITS[i];
 }
 function fmtTime(sec){
  sec=Math.max(0,Math.floor(sec));
  const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;
  return h?h+'時間'+(m?m+'分':''):m?m+'分'+(s?s+'秒':''):s+'秒';
 }
 const store={
  load(key){try{const t=localStorage.getItem(key);return t?JSON.parse(t):null;}catch(e){return null;}},
  save(key,v){try{localStorage.setItem(key,JSON.stringify(v));return true;}catch(e){return false;}},
  remove(key){try{localStorage.removeItem(key);}catch(e){}}
 };
 // ---- 効果音（WebAudioで合成。音声ファイルなし） ----
 const sound=(()=>{
  let ctx=null,master=null,noise=null,on=store.load('iw.sound')!==false,win=0,cnt=0;
  function ensure(){
   if(ctx||typeof window==='undefined')return ctx;
   const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;
   try{ctx=new AC();}catch(e){return null;}
   const comp=ctx.createDynamicsCompressor();comp.threshold.value=-20;comp.knee.value=12;comp.ratio.value=8;comp.attack.value=0.002;comp.release.value=0.12;
   master=ctx.createGain();master.gain.value=0.8;master.connect(comp);comp.connect(ctx.destination);
   noise=ctx.createBuffer(1,Math.floor(ctx.sampleRate*0.08),ctx.sampleRate);
   const ch=noise.getChannelData(0);for(let i=0;i<ch.length;i++)ch[i]=(Math.random()*2-1)*Math.pow(1-i/ch.length,2);
   return ctx;
  }
  const ready=()=>on&&ctx&&ctx.state==='running';
  // ブラウザは操作があるまで音を出せないので、タップ・クリック・キーのたびに起こす
  function wake(){if(!on)return;const c=ensure();if(c&&c.state==='suspended')c.resume().catch(()=>{});}
  function env(g,t,v,len){g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(v,t+0.002);g.gain.exponentialRampToValueAtTime(0.0001,t+len);}
  // サイコロがテーブルや他のサイコロに当たる「カッ」。一度にたくさん鳴ると重なって「カラカラ」になる
  function clack(vol=1,opt={}){
   if(!ready())return;
   const now=ctx.currentTime;if(now-win>0.035){win=now;cnt=0;}if(++cnt>4)return;   // 35msに4音まで（鳴らしすぎると重くなる）
   const t=now+Math.random()*0.006,v=Math.min(1,vol)*(0.75+Math.random()*0.5);
   const n=ctx.createBufferSource();n.buffer=noise;n.playbackRate.value=0.8+Math.random()*0.5;
   const bp=ctx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=(opt.low?1500:2400)+Math.random()*2200;bp.Q.value=2.2;
   const g=ctx.createGain();env(g,t,v*0.7,0.05);n.connect(bp);bp.connect(g);g.connect(master);n.start(t);n.stop(t+0.06);
   const o=ctx.createOscillator();o.type='triangle';o.frequency.setValueAtTime((opt.low?700:1100)+Math.random()*900,t);o.frequency.exponentialRampToValueAtTime(400,t+0.03);
   const og=ctx.createGain();env(og,t,v*0.22,0.035);o.connect(og);og.connect(master);o.start(t);o.stop(t+0.04);
   if(opt.ring&&cnt<=2){const r=ctx.createOscillator();r.type='sine';r.frequency.value=opt.ring*(0.97+Math.random()*0.06);const rg=ctx.createGain();env(rg,t,v*0.09,0.14);r.connect(rg);rg.connect(master);r.start(t);r.stop(t+0.15);}
  }
  function tone(freqs,step=0.06,len=0.12,type='square',vol=0.12){
   if(!ready())return;const t0=ctx.currentTime;
   freqs.forEach((f,i)=>{const t=t0+i*step,o=ctx.createOscillator();o.type=type;o.frequency.value=f;const g=ctx.createGain();env(g,t,vol,len);o.connect(g);g.connect(master);o.start(t);o.stop(t+len+0.02);});
  }
  // 連続で着地させたときの「チャリン」。コンボが続くほど音程が上がる（最大2オクターブ）
  let coinT=0;
  function coin(n=1,vol=1){
   if(!ready())return;const t=ctx.currentTime;if(t-coinT<0.035)return;coinT=t;
   const f=988*Math.pow(2,Math.min(n,36)/18);
   [[f,'square',0.05],[f*1.5,'sine',0.04]].forEach(([fr,ty,v])=>{const o=ctx.createOscillator();o.type=ty;o.frequency.value=fr;const g=ctx.createGain();env(g,t,v*vol,0.09);o.connect(g);g.connect(master);o.start(t);o.stop(t+0.1);});
  }
  const buy=()=>tone([988,1319],0.05,0.08);
  const fanfare=()=>tone([523,659,784,1047],0.08,0.18,'square',0.1);
  const deny=()=>tone([220,180],0.06,0.08,'square',0.08);
  function toggle(){on=!on;store.save('iw.sound',on);if(on)wake();return on;}
  const state=()=>!on?'off':ctx&&ctx.state==='running'?'on':'sleep';
  if(typeof document!=='undefined'){['pointerdown','keydown','touchend'].forEach(n=>document.addEventListener(n,wake,{capture:true,passive:true}));}
  return {wake,clack,coin,buy,fanfare,deny,toggle,state};
 })();
 const games=[];
 function register(g){if(!games.some(x=>x.id===g.id))games.push(g);return g;}
 return {fmt,fmtTime,store,games,register,UNITS,sound};
})();
if(typeof module!=='undefined')module.exports=IW;
