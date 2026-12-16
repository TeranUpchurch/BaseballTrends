const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");

test("All park outlines preserve the distance anchors and Fenway has a right-center notch",()=>{
  const src=fs.readFileSync(require.resolve("../preview/lab.js"),"utf8");
  const {fencePoints,fenceSamples}=vm.runInNewContext(
    src.slice(src.indexOf("const fenceSamples="),src.indexOf("function parks("))+
    "({fencePoints,fenceSamples})");
  assert.equal(Object.keys(fenceSamples).length,30);
  for(const [club,points] of Object.entries(fenceSamples)){
    const wall=[320,365,400,373,333,415];
    const path=fencePoints(club,wall);
    assert(path.length>5);
    path.forEach(([a,r],i)=>{
      assert(Number.isFinite(r)&&r>250&&r<=415);
      if(i)assert(a>points[i-1][0]);
    });
    wall.slice(0,5).forEach((r,i)=>assert.equal(path.find(([a])=>a===i*22.5-45)[1],r));
  }
  const boston=fencePoints(111,[308.5,344.8,388.5,377.8,299.3,417.2]);
  const peak=boston.findIndex(([,r])=>r===417.2);
  assert(peak>0&&boston[peak][0]>0&&boston[peak][0]<20);
  assert(boston.some(([a,r])=>a>boston[peak][0]&&a<17&&r<390));
});
