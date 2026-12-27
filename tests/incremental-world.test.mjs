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

test('INCRE DICE: a tap rolls the die and pays the face value',()=>{
 const D=loadDice();const s=D.fresh();
 const r=D.roll(s,seq(0.99));            // 1+floor(0.99*6)=6
 assert.deepEqual([...r.faces],[6]);assert.equal(r.money,6);assert.equal(s.money,6);assert.equal(s.rolls,1);
 D.roll(s,seq(0));assert.equal(s.money,7);
});

test('INCRE DICE: levels, extra dice and combos',()=>{
 const D=loadDice();const s=D.fresh();
 assert.equal(D.dieMult(1),1);assert.equal(D.dieMult(9),9);assert.equal(D.dieMult(10),20);
 s.money=10;assert.equal(D.levelUp(s,0),1);assert.equal(s.dice[0],2);assert.equal(s.money,0);
 assert.equal(D.addDie(s),false);s.money=60;assert.equal(D.addDie(s),true);assert.equal(s.dice.length,2);
 assert.equal(D.comboOf([3,3]).mult,2);assert.equal(D.comboOf([3,3,3,1]).mult,5);
 assert.equal(D.comboOf([2,3,4,5]).name,'ストレート');assert.equal(D.comboOf([2,3,4,5]).mult,10);
 assert.equal(D.comboOf([1,3,5]).mult,1);
 assert.equal(D.comboOf([4,4],4).mult,1+1*2);   // コンボLv4でボーナス2倍
 const p=D.payout(s,[3,3]);assert.equal(p.sum,3*2+3*1);assert.equal(p.money,18);
 s.money=1e9;const k=D.maxLevels(0,s.dice[0],1e9);assert.ok(D.levelCost(0,s.dice[0],k)<=1e9&&D.levelCost(0,s.dice[0],k+1)>1e9);
});

test('INCRE DICE: upgrades, luck, auto roll, offline and prestige',()=>{
 const D=loadDice();const s=D.fresh();
 assert.equal(D.perSecond(s),0);
 s.money=80;assert.equal(D.upgrade(s,'auto'),true);assert.equal(D.autoInterval(s.auto),2);
 assert.ok(Math.abs(D.perSecond(s)-3.5/2)<0.3,'average die is 3.5 per 2s');
 s.luck=10;assert.deepEqual([...D.rollFaces(s,seq(0.4))],[6]);
 s.auto=15;assert.ok(D.autoInterval(s.auto)>=0.2);assert.equal(D.autoCost(15),Infinity);
 const o=D.fresh();o.auto=1;o.saved=1e12-3600e3;const r=D.offline(o,1e12);assert.ok(r.money>2500&&r.money<3800);
 const p=D.fresh();p.allTime=27e6;p.dice=[50,20];p.money=1e6;
 assert.equal(D.starGain(p),3);assert.equal(D.prestige(p),3);assert.deepEqual([...p.dice],[1]);assert.equal(p.money,0);assert.equal(p.stars,3);
 assert.equal(D.roll(p,seq(0.99)).money,6*1.3);
 const n=D.normalize({dice:[0,'x',5,1,1,1,1,1],auto:99,money:-5});assert.equal(n.dice.length,6);assert.equal(n.dice[0],1);assert.equal(n.auto,15);assert.equal(n.money,0);
});
