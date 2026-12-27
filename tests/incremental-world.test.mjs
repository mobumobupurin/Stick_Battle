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

test('INCRE DICE: tapping a die pays its face value',()=>{
 const D=loadDice();const s=D.fresh();
 assert.equal(D.totalDice(s),1);
 const r=D.roll(s,'white',seq(0.99));     // 1+floor(0.99*6)=6
 assert.equal(r.face,6);assert.equal(r.money,6);assert.equal(s.money,6);assert.equal(s.rolls,1);
 D.roll(s,'white',seq(0));assert.equal(s.money,7);
 assert.equal(D.roll(s,'nope'),null);
});

test('INCRE DICE: buying dice, 50 cap and unlocking new types',()=>{
 const D=loadDice();const s=D.fresh();const W=D.TYPES[0];
 assert.equal(D.buyCost(W,1),Math.ceil(5*1.13));
 s.money=5.65;assert.equal(D.buy(s,'white'),0);s.money=6;assert.equal(D.buy(s,'white'),1);assert.equal(D.owned(s,'white'),2);
 s.money=1e12;assert.equal(D.buy(s,'white','max'),48);assert.equal(D.owned(s,'white'),50);assert.equal(D.buy(s,'white'),0);
 assert.equal(D.buy(s,'ruby'),0,'locked');
 assert.equal(D.unlock(s,'obsidian'),false,'must unlock in order');
 const m=s.money;assert.equal(D.unlock(s,'ruby'),true);assert.equal(s.money,m-1000);assert.equal(D.owned(s,'ruby'),1);
 assert.equal(D.roll(s,'ruby',seq(0)).money,8);
 assert.equal(D.nextLocked(s).id,'obsidian');
});

test('INCRE DICE: upgrades, auto roll, offline and prestige',()=>{
 const D=loadDice();const s=D.fresh();
 assert.equal(D.perSecond(s),0);
 s.money=100;assert.equal(D.upgrade(s,'auto'),true);assert.equal(D.autoInterval(1),10);
 assert.ok(Math.abs(D.perSecond(s)-0.35)<1e-9,'one die averages 3.5 per 10s');
 s.value=2;assert.equal(D.payout(s,'white',4),9);
 s.luck=10;assert.equal(D.rollFace(s,seq(0.4)),6);assert.equal(D.avgFace(s),4.75);
 assert.ok(D.autoInterval(15)>=1);s.auto=15;assert.equal(D.upgCost(s,'auto'),Infinity);assert.equal(D.upgrade(s,'zzz'),false);
 const o=D.fresh();o.auto=1;o.owned.white=10;o.saved=1e12-3600e3;
 assert.equal(Math.round(D.offline(o,1e12).money),Math.round(10*3.5/10*3600*0.5));
 const p=D.fresh();p.allTime=27e6;p.owned.white=30;p.money=1e6;p.unlocked.push('ruby');p.owned.ruby=4;
 assert.equal(D.starGain(p),3);assert.equal(D.prestige(p),3);assert.equal(D.totalDice(p),1);assert.equal(p.money,0);assert.equal(p.stars,3);
 assert.equal(D.roll(p,'white',seq(0.99)).money,6*1.3);
 const n=D.normalize({v:2,owned:{white:99,ruby:3},unlocked:['ruby'],auto:99,money:-5});
 assert.equal(n.owned.white,50);assert.equal(n.owned.ruby,3);assert.equal(n.auto,15);assert.equal(n.money,0);
 assert.equal(D.normalize({v:1,money:5}).money,0,'old format starts fresh');
});

test('INCREMENTAL WORLD blocks double-tap zoom and the copy menu on phones',()=>{
 const page=read('incremental/index.html'),css=read('incremental/iw.css');
 assert.match(page,/user-scalable=no/);
 assert.match(page,/'touchend'[\s\S]*passive:false/);
 assert.match(page,/contextmenu/);assert.match(page,/selectstart/);
 assert.match(css,/-webkit-touch-callout:none/);assert.match(css,/touch-action:manipulation/);
 assert.match(read('incremental/dice.js'),/'touchstart',e=>\{if\(!e\.target\.closest\('button:not\(\.dx-die\)'\)\)e\.preventDefault\(\);\},\{passive:false\}/);
});
