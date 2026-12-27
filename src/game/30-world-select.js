// ========================================================
// World select: タイトルの次に「どのゲームで遊ぶか」を選ぶ画面
// STICK BATTLE ONLINE → モードセレクト / アソビ大全 → ゲームHUB
// STICK CASINO → ./world/ / INCREMENTAL WORLD → ./incremental/
// ========================================================
const worldBuildBase=buildMenus;
buildMenus=function(){
 worldBuildBase();
 document.getElementById('sc-title').onclick=()=>{
  if(urlRoom&&!online)joinRoom(urlRoom,true);   // QR/URLから来た人はそのまま部屋へ
  else show('sc-world');
 };
 document.getElementById('go-world-battle').onclick=()=>show('sc-mode');
 document.getElementById('world-title-back').onclick=()=>show('sc-title');
 document.getElementById('menu-title-back').onclick=()=>show('sc-world');
 const onlineBack=document.getElementById('online-back').onclick;
 document.getElementById('online-back').onclick=()=>requestedOnlineMode==='hub'?show('sc-world'):onlineBack();
 // ▲▼キーでカードを移動
 const cards=[...document.querySelectorAll('#sc-world .ax-world-card')];
 cards.forEach((b,i)=>b.addEventListener('keydown',e=>{
  const step={ArrowDown:1,ArrowRight:1,ArrowUp:-1,ArrowLeft:-1}[e.key];
  if(!step)return;e.preventDefault();cards[(i+step+cards.length)%cards.length].focus();
 }));
};
