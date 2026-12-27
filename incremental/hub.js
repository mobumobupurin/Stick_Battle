// INCREMENTAL WORLD — hub page: lists registered games and opens them (#dojo など).
(()=>{
 // 準備中のゲーム。完成したら別ファイルで IW.register して、ここから外す。
 const SOON=[
  {id:'factory',no:'03',title:'STICK FACTORY',kicker:'FACTORY',color:'#5fd4ff',desc:'素材→部品→製品のラインを組んで、工場の生産量を増やしていく。',art:'<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="400" height="220" fill="#0c0f16"/><g fill="none" stroke="#5fd4ff" stroke-width="4" stroke-linejoin="round"><path d="M60 180V100L120 130V100L180 130V100L240 130V60H280V180Z"/><path d="M40 180H360"/><circle cx="320" cy="150" r="22"/><circle cx="320" cy="150" r="8"/></g></svg>'},
  {id:'quest',no:'04',title:'STICK QUEST',kicker:'IDLE RPG',color:'#b98bff',desc:'棒人間が勝手に戦い続ける放置RPG。ゴールドで装備を強化して、もっと深い階層へ。',art:'<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="400" height="220" fill="#0c0f16"/><g stroke="#b98bff" stroke-width="7" stroke-linecap="round" fill="none"><circle cx="150" cy="70" r="15" fill="#b98bff"/><path d="M150 85L148 135M148 135L128 178M148 135L170 176M150 100L190 80"/><path d="M186 84L236 34" stroke-width="5"/></g><path d="M270 170Q300 110 330 170Z" fill="#3a2a55" stroke="#b98bff" stroke-width="3"/></svg>'}
 ];
 const list=document.getElementById('games'),view=document.getElementById('gameView'),hub=document.getElementById('hub');
 let current=null;
 function card(g,soon){
  return `<${soon?'div':'button'} class="iw-card${soon?' soon':''}" ${soon?'':`data-open="${g.id}"`} style="--c:${g.color}">
   <span class="iw-card-art" aria-hidden="true">${g.art}</span>
   <span class="iw-card-copy"><small>${g.no} · ${g.kicker}</small><b>${g.title}</b><span>${g.desc}</span>
   <em>${soon?'COMING SOON':g.summary?g.summary():''}</em></span>
   ${soon?'':'<span class="iw-play">PLAY ▶</span>'}
  </${soon?'div':'button'}>`;
 }
 function renderHub(){list.innerHTML=[...IW.games].sort((a,b)=>a.no.localeCompare(b.no)).map(g=>card(g,false)).join('')+SOON.filter(x=>!IW.games.some(g=>g.id===x.id)).map(g=>card(g,true)).join('');}
 function open(id){
  const g=IW.games.find(x=>x.id===id);
  if(current){current.unmount();current=null;}
  if(!g){hub.hidden=false;view.hidden=true;document.body.dataset.view='hub';renderHub();return;}
  hub.hidden=true;view.hidden=false;document.body.dataset.view=id;current=g;
  g.mount(view,{onBack:()=>{location.hash='';}});
  scrollTo(0,0);
 }
 list.addEventListener('click',e=>{const b=e.target.closest('[data-open]');if(b)location.hash=b.dataset.open;});
 addEventListener('hashchange',()=>open(location.hash.slice(1)));
 open(location.hash.slice(1));
})();
