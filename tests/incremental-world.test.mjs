import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function load(){const ctx={Math,Date,console};vm.createContext(ctx);vm.runInContext(read('incremental/core.js')+';'+read('incremental/dojo.js')+';globalThis.IW=IW;globalThis.D=DojoSim;',ctx);return ctx;}

test('INCREMENTAL WORLD: main menu has entry 07 that opens /incremental/',()=>{
 const html=read('src/index.template.html');
 assert.match(html,/id="go-incremental"[\s\S]*?<b>INCREMENTAL WORLD<\/b>/);
 assert.match(html,/data-for="go-incremental"/);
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
