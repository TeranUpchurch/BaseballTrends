"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {asset,retained,proposals}=require("../preview/office.js");

const target={id:1,org:111,role:"Hitter",level:"MLB",performanceYear:2026,bio:{age:26,position:"SS"},fg:{WAR:2},price:10};
const pool=[10,6,4,2,10,6,4].map((price,i)=>({...target,id:i+2,org:110,level:i<4?"MLB":"AA",price}));
const estimate=p=>({value:p.price,low:p.price*.5,high:p.price*1.5});
const suggest=(candidates=pool,locked=[[],[target]],terms={})=>
  proposals(["110","111"],locked,candidates,estimate,terms,{111:{SS:{rank:3,thin:false}}});

test("retention affects fixed pay once and preserves the range width",()=>{
  const contract={fixed:1,pv:10000000,stages:[0,1]};
  const a=asset(target,{1:contract},{season:2026});
  const b=retained(a,contract,50);
  assert.equal(b.retained,5);
  assert.equal(b.value,a.value+5);
  assert.equal(b.cost,a.cost-5);
  assert.equal(b.low,a.low+5);
  assert.equal(b.high,a.high+5);
  assert.equal(retained(a,contract,101),null);
  assert.equal(retained(a,{fixed:0,pv:0},50),null);
  assert.equal(retained(null,contract,50),null);
});

test("three distinct return types and need explanation without mutating input",()=>{
  const before=structuredClone(pool);
  const {options,side,target:gap}=suggest();
  assert.equal(side,0);assert.equal(gap,10);
  assert.deepEqual(options.map(o=>o.style).sort(),["MLB help","Mixed","Prospects"]);
  assert.deepEqual(options.find(o=>o.style==="MLB help").priorities,["SS"]);
  assert.deepEqual(pool,before);
  for(const o of options){
    assert.equal(o.total,10);
    assert.equal(o.gap,0);
    assert.equal(o.low,5);
    assert.equal(o.high,15);
  }
});

test("lock ownership and prohibit duplicate identities, restrictions and incomplete values",()=>{
  const selected=pool[1];
  const locked=[[selected],[target]];
  const offer=suggest([...pool,{...selected,role:"Starter",price:4}],locked);
  assert.equal(offer.target,4);
  assert(offer.options.length);
  for(const o of offer.options)assert(!o.players.some(p=>p.id===selected.id));
  assert.match(suggest(pool,[[target],[target]]).reason,/ownership/);
  assert.match(suggest(pool,[[selected,selected],[target]]).reason,/duplicate/);
  assert.match(suggest(pool,locked,{1:{restriction:true}}).reason,/restrictions/);
  assert.match(suggest(pool,[[],[{...target,price:null}]]).reason,/missing/);
  const invalid=[{org:111},{price:null},{price:0},{free:true},{activeRoster:false},{marketStatus:"retired"},
    {international:true},{discoverable:false}].map((v,i)=>({...pool[0],id:i+20,...v}));
  assert.equal(suggest([...invalid,pool[0]],undefined,{2:{restriction:true}}).options.length,0);
});

test("bounded deterministic search and negative target explanation",()=>{
  const many=Array.from({length:500},(_,i)=>({...pool[i%pool.length],id:i+5,price:3}));
  const a=suggest(many);
  assert(a.tested<=7806);
  assert.deepEqual(a,suggest(many.reverse()));
  assert.match(suggest([], [[],[{...target,price:-2}]]).reason,/negative/);
});
