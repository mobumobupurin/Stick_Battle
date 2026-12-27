import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('src/index.template.html');
const block=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end));

test('World select sits between title and mode select with the four games',()=>{
 const world=block('<div id="sc-world"','<div id="sc-mode"');
 assert.ok(html.indexOf('id="sc-title"')<html.indexOf('id="sc-world"'));
 for(const [id,name] of [['go-world-battle','STICK BATTLE ONLINE'],['go-hub','アソビ大全'],['go-casino','STICK CASINO'],['go-incremental','INCREMENTAL WORLD']])
  assert.match(world,new RegExp('id="'+id+'"[\\s\\S]*?<b>'+name+'</b>'),id);
 assert.equal((world.match(/class="ax-world-card"/g)||[]).length,4);
});

test('Mode select only keeps STICK BATTLE modes',()=>{
 const mode=block('<div id="sc-mode"','<div id="sc-raid"');
 assert.equal((mode.match(/class="ax-menu-item"/g)||[]).length,4);
 for(const id of ['go-hub','go-casino','go-incremental'])assert.ok(!mode.includes('id="'+id+'"'),id);
 for(const id of ['go-hub','go-casino','go-incremental'])assert.ok(!mode.includes('data-for="'+id+'"'),id);
 const ids=html.match(/\sid="([^"]+)"/g);assert.equal(new Set(ids).size,ids.length,'no duplicate ids');
});

test('Navigation: title → world → mode, back buttons return one step',()=>{
 const js=read('src/game/30-world-select.js');
 assert.match(js,/show\('sc-world'\)/);
 assert.match(js,/go-world-battle'\)\.onclick=\(\)=>show\('sc-mode'\)/);
 assert.match(js,/menu-title-back'\)\.onclick=\(\)=>show\('sc-world'\)/);
 assert.match(js,/requestedOnlineMode==='hub'\?show\('sc-world'\)/);
 const manifest=JSON.parse(read('src/manifest.json'));
 assert.equal(manifest.scripts.at(-1),'src/game/30-world-select.js','runs after every other buildMenus wrapper');
});
