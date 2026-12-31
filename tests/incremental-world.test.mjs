import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function load(){const ctx={Math,Date,console};vm.createContext(ctx);vm.runInContext(read('incremental/core.js')+';'+read('incremental/dojo.js')+';globalThis.IW=IW;globalThis.D=DojoSim;',ctx);return ctx;}

test('INCREMENTAL WORLD: world select card opens /incremental/',()=>{
 const html=read('src/index.template.html');
 assert.match(html,/id="go-incremental"[\s\S]*?<b>INCREMENTAL WORLD<\/b>/);
 assert.match(read('src/game/29-arcade-ui.js'),/go-incremental[\s\S]*\.\/incremental\//);
 const page=read('incremental/index.html');
 for(const f of ['core.js','dojo.js','hub.js','iw.css'])assert.ok(page.includes(f),f);
 assert.ok(page.indexOf('core.js')<page.indexOf('dojo.js')&&page.indexOf('dojo.js')<page.indexOf('hub.js'));
});

test('IW.fmt uses Japanese units',()=>{
 const {IW}=load();
 assert.equal(IW.fmt(0),'0');assert.equal(IW.fmt(9999),'9,999');
 assert.equal(IW.fmt(12345),'1.23万');assert.equal(IW.fmt(4.5e9),'45億');
 assert.equal(IW.fmt(1e12),'1兆');assert.equal(IW.fmt(6.4e7),'6400万');assert.equal(IW.fmt(1.2e5),'12万');assert.match(IW.fmt(1e60),/e60$/);
});

test('STICK DOJO: click, buy, production and cost growth',()=>{
 const {D}=load();const s=D.fresh(),now=1e12;
 assert.equal(D.click(s,now),1);assert.equal(s.ki,1);
 s.ki=15;assert.equal(D.buy(s,'deshi'),1);assert.equal(s.ki,0);
 assert.ok(Math.abs(D.kps(s,now)-0.1)<1e-9);
 D.tick(s,10,now);assert.ok(Math.abs(s.ki-1)<1e-9);
 const b=D.BUILDINGS[0];
 assert.equal(D.cost(b,1),Math.ceil(15*1.15));
 assert.equal(D.cost(b,0,3),Math.ceil(15*(1+1.15+1.15**2)));
 s.ki=1000;const k=D.maxAffordable(b,1,1000);assert.ok(D.cost(b,1,k)<=1000&&D.cost(b,1,k+1)>1000);
 assert.equal(D.buy(s,'deshi','max'),k);
 assert.equal(D.buy(s,'nothing'),0);
});

test('STICK DOJO: upgrades double output and need requirements',()=>{
 const {D}=load();const s=D.fresh(),now=1e12;
 s.owned.mokujin=1;const before=D.kps(s,now);
 assert.equal(D.buyUpgrade(s,'mokujin1'),false,'tier 2 needs 5');
 s.ki=1e6;assert.equal(D.buyUpgrade(s,'mokujin0'),true);
 assert.equal(D.kps(s,now),before*2);
 assert.equal(D.buyUpgrade(s,'mokujin0'),false,'no double purchase');
 s.allTime=1e6;s.ki=1e6;const c=D.clickValue(s,now);D.buyUpgrade(s,'fist0');assert.equal(D.clickValue(s,now),c*2);
});

test('STICK DOJO: prestige, offline progress and ki orb',()=>{
 const {D}=load();const now=1e12;
 const s=D.fresh();s.allTime=8e6;s.ki=5e6;s.owned.deshi=40;
 assert.equal(D.danFor(8e6),2);assert.equal(D.danGain(s),2);
 assert.equal(D.prestige(s),2);assert.equal(s.dan,2);assert.equal(s.ki,0);assert.equal(D.owned(s,'deshi'),0);assert.equal(s.allTime,8e6);
 assert.equal(D.danGain(s),0);assert.equal(D.prestige(s),0);
 const o=D.fresh();o.owned.mokujin=10;o.saved=now-3600e3;
 const r=D.offline(o,now);assert.equal(Math.round(r.ki),Math.round(10*3600*0.5));
 const far=D.fresh();far.owned.mokujin=1;far.saved=now-48*3600e3;assert.equal(D.offline(far,now).sec,8*3600);
 const f=D.fresh();f.owned.mokujin=1;D.orb(f,0.1,now);assert.equal(D.kps(f,now),7);
 const l=D.fresh();l.owned.mokujin=1;const got=D.orb(l,0.9,now);assert.equal(got.type,'lump');assert.ok(l.ki>=300);
});

test('STICK DOJO: broken save data falls back safely',()=>{
 const {D}=load();
 const s=D.normalize({ki:'abc',ups:['fist0','hack'],owned:null,dan:-3});
 assert.equal(s.ki,0);assert.equal(s.dan,0);assert.deepEqual([...s.ups],['fist0']);
 assert.equal(D.normalize(null).ki,0);
});

function loadDice(){const ctx={Math,Date,console};vm.createContext(ctx);vm.runInContext(read('incremental/core.js')+';'+read('incremental/dice.js')+';globalThis.D=DiceSim;',ctx);return ctx.D;}
const seq=(...v)=>{let i=0;return ()=>v[i++%v.length];};

test('INCRE DICE is game 01 and loads before the hub',()=>{
 const page=read('incremental/index.html');
 assert.ok(page.indexOf('dice.js')>0&&page.indexOf('dice.js')<page.indexOf('hub.js'));
 assert.match(read('incremental/dice.js'),/id:'dice',no:'01',title:'INCRE DICE'/);
 assert.match(read('incremental/dojo.js'),/id:'dojo',no:'02'/);
});

test('INCRE DICE: rolling pays face × income, prices follow the draft',()=>{
 const D=loadDice();const s=D.fresh();
 assert.equal(D.totalDice(s),1);assert.equal(D.TYPES.length,7);
 const r=D.roll(s,'just',seq(0.99));assert.equal(r.face,6);assert.equal(r.money,6);assert.equal(r.dm,0,'no DM before unlocking it');
 assert.equal(s.faces[5],1);assert.equal(D.roll(s,'nope'),null);
 const [J,B,Sv,G,E,R]=D.TYPES;
 // 原案の「確認済み購入価格」と一致
 assert.equal(D.price(J,10),26);assert.equal(D.price(J,17),51);assert.equal(D.price(J,31),192);
 assert.equal(D.price(B,15),627);assert.equal(D.price(B,16),689);assert.equal(D.price(Sv,10),1063);assert.equal(D.price(Sv,15),1713);
 assert.equal(D.price(G,6),5315);assert.equal(D.price(E,8),107179);assert.equal(D.price(R,4),732050);
 s.unlocked.push('bronze','silver','gold','emerald','ruby','diamond');
 const up=(id,l)=>{s.mup[id]=l;return D.mupCost(s,id);};
 assert.equal(up('bronze',9),41232);assert.equal(up('silver',8),150324);assert.equal(up('gold',3),2048000);
 assert.equal(up('emerald',2),5120000);assert.equal(up('ruby',2),20480000);assert.equal(up('diamond',1),160000000);
});

test('INCRE DICE: dark matter, skill tree, unlocking dice and capacity',()=>{
 const D=loadDice();const s=D.fresh();
 assert.equal(D.buySkill(s,'overall'),false,'needs DM first');
 s.money=999;assert.equal(D.unlockDM(s),false);s.money=1000;assert.equal(D.unlockDM(s),true);assert.equal(s.money,0);
 assert.equal(D.roll(s,'just',seq(0)).dm,1);
 s.dm=29;assert.equal(D.buySkill(s,'overall'),false);s.dm=30;assert.equal(D.buySkill(s,'overall'),true);assert.equal(s.dm,0);
 assert.equal(D.roll(s,'just',seq(0)).money,1.25);
 assert.equal(D.buySkill(s,'idle'),false,'idle needs area');
 s.dm=1e9;assert.equal(D.buySkill(s,'area'),true);assert.equal(D.buySkill(s,'idle'),true);
 assert.equal(D.skillCost(s,'area'),Infinity);
 assert.equal(D.buy(s,'bronze'),0,'locked');assert.equal(D.buySkill(s,'unlock_silver'),false,'in order');
 assert.equal(D.buySkill(s,'unlock_bronze'),true);s.money=150;assert.equal(D.buy(s,'bronze'),1);
 assert.equal(D.cap(s,'just'),50);s.money=1e30;assert.equal(D.buy(s,'just','max'),49);assert.equal(D.buy(s,'just'),0);
 assert.equal(D.buySkill(s,'cap_just'),false,'capacity is bought with money now');
 const c0=D.capCost(s,'just');assert.equal(c0,Math.round(D.price(D.TYPES[0],50)*5));
 for(let i=0;i<15;i++)assert.equal(D.buyCap(s,'just'),true);
 assert.equal(D.cap(s,'just'),200);assert.equal(D.buyCap(s,'just'),false);assert.equal(D.buy(s,'just','max'),150);
 const dm0=D.dmPerRoll(s,'just');assert.equal(D.buyDmb(s),true);assert.equal(D.dmPerRoll(s,'just'),dm0*1.25);
 s.mup.just=9;const m9=D.mupCost(s,'just');s.mup.just=10;assert.equal(D.mupCost(s,'just'),Math.round(50*1.6**10*3));assert.ok(m9<D.mupCost(s,'just'));
 s.mup.just=50;assert.equal(D.mupCost(s,'just'),Infinity);
 for(let i=0;i<5;i++)D.buySkill(s,'dm_just');assert.equal(D.dmPerRoll(s,'just'),6*1.25,'max +5 DM per roll (×1.25 boost Lv1)');
});

test('INCRE DICE: area, money upgrades and roll skills',()=>{
 const D=loadDice();const s=D.fresh();
 assert.equal(D.areaRadius(s),0);assert.equal(D.areaCost(s),Infinity);
 s.dmOn=true;s.skills={overall:1,area:1};assert.equal(D.areaRadius(s),30);
 s.money=100;assert.equal(D.buyArea(s),true);assert.equal(D.areaRadius(s),35);
 s.money=50;assert.equal(D.buyMup(s,'just'),true);assert.equal(D.incomeMult(s,'just',1),1.4*1.25);
 s.skills.speed=5;assert.equal(D.landTime(s),280);
 s.skills.reroll=10;assert.ok(Math.abs(D.rerollChance(s)-0.3)<1e-9);
 s.skills.high=10;assert.equal(D.rollFace(s,seq(0,0.1,0.99)),6,'low roll rerolled into the higher face');
 s.skills.face6=2;assert.ok(Math.abs(D.payout(s,'just',6)-21)<1e-9);
});

test('INCRE DICE: idle offline earnings and prestige',()=>{
 const D=loadDice();const now=1e12;
 const o=D.fresh();o.autoRate=10;o.autoDmRate=2;o.saved=now-3600e3;
 assert.equal(D.offline(o,now).money,0,'nothing without idle mode');
 o.dmOn=true;o.skills={overall:1,area:1,idle:1};o.idle=true;
 const r=D.offline(o,now);assert.equal(r.money,10*3600*0.5);assert.equal(r.dm,2*3600*0.5);
 const far=D.normalize(JSON.parse(JSON.stringify(Object.assign({},o,{saved:now-48*3600e3}))));assert.equal(D.offline(far,now).sec,8*3600);
 const p=D.fresh();p.allTime=27e8;p.money=5e6;p.dm=900;p.dmOn=true;p.skills={overall:3};p.owned.just=40;
 assert.equal(D.starGain(p),3);assert.equal(D.prestige(p),3);
 assert.equal(p.money,0);assert.equal(p.dm,0);assert.equal(p.dmOn,false);assert.equal(D.totalDice(p),1);assert.deepEqual({...p.skills},{});
 assert.equal(p.stars,3);assert.equal(D.roll(p,'just',seq(0.99)).money,6*1.3);
 const n=D.normalize({v:3,owned:{just:500,bronze:9},skills:{cap_just:2,zzz:4,idle:1},idle:true,money:-1,area:999});
 assert.equal(n.owned.just,70,'old cap skill Lv2 becomes +20 capacity');assert.equal(n.capx.just,2);assert.equal(n.owned.bronze,undefined,'bronze not unlocked');assert.equal(n.skills.zzz,undefined);
 assert.equal(n.money,0);assert.equal(n.area,50);
 assert.equal(D.normalize({v:2,money:5}).money,0,'old format starts fresh');
});

test('INCREMENTAL WORLD blocks double-tap zoom and the copy menu on phones',()=>{
 const page=read('incremental/index.html'),css=read('incremental/iw.css');
 assert.match(page,/user-scalable=no/);
 assert.match(page,/'touchend'[\s\S]*passive:false/);
 assert.match(page,/contextmenu/);assert.match(css,/body,body \*\{[^}]*user-select:none/);assert.match(page,/selectstart/);
 assert.match(css,/-webkit-touch-callout:none/);assert.match(css,/touch-action:manipulation/);
 assert.match(read('incremental/dice.js'),/'touchstart',e=>\{if\(!e\.target\.closest\('button:not\(\.dx-die\),\.dx-tree'\)\)e\.preventDefault\(\);\},\{passive:false\}/);
});

test('INCRE DICE has sound and physics (no combo display)',()=>{
 const core=read('incremental/core.js'),dice=read('incremental/dice.js');
 assert.match(core,/return \{wake,clack,coin,buy,fanfare,deny,toggle,state\}/);
 assert.match(core,/createDynamicsCompressor/);
 assert.match(dice,/function physStep\(/);assert.match(dice,/function kick\(/);assert.doesNotMatch(dice,/function combo\(/,'combo HIT display was removed');
 const D=loadDice();const s=D.fresh();assert.equal(D.settle(s,'just',4).money,4);assert.equal(D.settle(s,'just',9),null);
});
