"use strict";
// Compare retained percentile buffers in separate Node processes.
// Heap deltas are diagnostic, not a budget.
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),crypto=require("node:crypto");
const {execFileSync}=require("node:child_process");
const [file,revision,mode]=process.argv.slice(2);
assert.match(revision,/^[a-f0-9]{7,40}$/);
const packed=process.env.BT_PACKED_RANKS==="1";
if(!mode){
  // Rebuild just the supplemental files from the same local snapshot. Never
  // write private players or generated assets to the development checkout.
  const input=label=>packed?execFileSync("python",["-B","-c",`
import json,sys
sys.path.insert(0,"research")
import build_public
from build_public import split_metrics
if sys.argv[2]=="reference": build_public.RATIOS={}
with open(sys.argv[1],encoding="utf8") as source:
    rows=json.loads(source.read().split("=",1)[1].strip().rstrip(";"))["players"]
files={}
_,extras=split_metrics(files,rows)
print(json.dumps([json.loads(files[path]) for path in extras]))
`,file,label],{maxBuffer:32*1024*1024}):undefined;
  const run=label=>JSON.parse(execFileSync(process.execPath,
    ["--expose-gc",__filename,file,revision,label],{encoding:"utf8",input:input(label)}));
  const before=run("reference"),after=run("dev");
  console.log({before,after});
  assert(before.ranks>0&&before.columns>0);
  for(const key of ["ranks","columns","hash","bytes"])assert.equal(after[key],before[key],key);
  if(packed)assert.equal(after.expandedHash,before.expandedHash);
  assert.equal(after.slack,0);
}else{
  const raw=fs.readFileSync(file,"utf8");
  const snapshot=JSON.parse(raw.slice(raw.indexOf("{"),raw.lastIndexOf("}")+1));
  const players=snapshot.players.concat(snapshot.internationalPlayers);
  for(const p of players)p.org=p.members.at(-1);
  const stats={columns:0,bytes:0,slack:0,ranks:0};
  let peak=0;
  function sample(){
    const usage=process.memoryUsage();
    peak=Math.max(peak,usage.heapUsed+usage.arrayBuffers);
  }
  const scope=vm.createContext({atob,snapshot,players,orgs:snapshot.orgs,stats,sample});
  vm.runInContext(`
    const original=Float64Array.prototype.sort;
    Float64Array.prototype.sort=function(...args){
      if(++stats.columns%16===0)sample();
      stats.bytes+=this.buffer.byteLength;
      stats.slack+=this.buffer.byteLength-this.byteLength;
      return original.call(this,...args);
    };
  `,scope);
  for(const name of packed?["data","model","metrics"]:["model","metrics"]){
    const path="preview/"+name+".js";
    const source=mode==="reference"?
      execFileSync("git",["show",revision+":"+path],{encoding:"utf8"}):fs.readFileSync(path,"utf8");
    vm.runInContext(source,scope,{filename:path});
  }
  if(packed)for(const p of snapshot.players)if(!p.free&&p.role==="Hitter")delete p.fg;
  const digest=crypto.createHash("sha256");
  global.gc();
  const start=process.memoryUsage();
  if(packed){
    function apply(){
      const blocks=JSON.parse(fs.readFileSync(0,"utf8"));
      assert(blocks.length);
      scope.applyPeerMetrics(snapshot.players,blocks,blocks.map(()=>"Hitter"));
      const hitter=players.find(p=>p.free&&p.role==="Hitter"&&p.ranks&&Object.keys(p.fg||{}).length>100);
      assert(hitter);
      for(const key of scope.metricKeys(hitter))scope.metricRank(hitter,key);
    }
    apply();
    global.gc();
    const usage=process.memoryUsage();
    stats.firstHeap=usage.heapUsed-start.heapUsed;
    stats.firstTotal=stats.firstHeap+usage.arrayBuffers-start.arrayBuffers;
  }
  for(const player of players){
    if(!player.ranks)continue;
    const values=scope.metricKeys(player).map(key=>scope.metricRank(player,key));
    stats.ranks+=values.length;
    digest.update(JSON.stringify(values));
  }
  global.gc();
  const end=process.memoryUsage();
  if(packed){
    // Separately stress consumers that explicitly request every raw row.
    // Keep this out of the normal ranking peak and include array buffers.
    const rawDigest=crypto.createHash("sha256");
    let expandedPeak=0;
    for(const p of players){
      if(p.role!=="Hitter"||!p.fg)continue;
      rawDigest.update(JSON.stringify(p.fg));
      const usage=process.memoryUsage();
      expandedPeak=Math.max(expandedPeak,usage.heapUsed+usage.arrayBuffers);
    }
    global.gc();
    const final=process.memoryUsage();
    const baseline=start.heapUsed+start.arrayBuffers;
    stats.expandedHash=rawDigest.digest("hex");
    stats.expandedPeak=expandedPeak-baseline;
    stats.expandedRetained=final.heapUsed+final.arrayBuffers-baseline;
  }
  console.log(JSON.stringify({...stats,hash:digest.digest("hex"),
    sampledPeak:peak-start.heapUsed-start.arrayBuffers,buffers:end.arrayBuffers-start.arrayBuffers,heap:end.heapUsed-start.heapUsed}));
}
