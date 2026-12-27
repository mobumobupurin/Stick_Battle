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
 const games=[];
 function register(g){if(!games.some(x=>x.id===g.id))games.push(g);return g;}
 return {fmt,fmtTime,store,games,register,UNITS};
})();
if(typeof module!=='undefined')module.exports=IW;
