"use strict";
// Compare retained percentile buffers in separate Node processes. Only the
// sorted columns live in the cache. Heap deltas are diagnostic, not a budget.
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),crypto=require("node:crypto");
const {execFileSync}=require("node:child_process");
const [file,revision,mode]=process.argv.slice(2);
assert.match(revision,/^[a-f0-9]{7,40}$/);
if(!mode){
  const run=label=>JSON.parse(execFileSync(process.execPath,
    ["--expose-gc",__filename,file,revision,label],{encoding:"utf8"}));
  const before=run("reference"),after=run("dev");
  console.log({before,after});
  assert(before.ranks>0&&before.columns>0);
  for(const key of ["ranks","columns","hash","bytes"])assert.equal(after[key],before[key],key);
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
  const scope=vm.createContext({snapshot,players,orgs:snapshot.orgs,stats,sample});
  vm.runInContext(`
    const original=Float64Array.prototype.sort;
    Float64Array.prototype.sort=function(...args){
      if(++stats.columns%16===0)sample();
      stats.bytes+=this.buffer.byteLength;
      stats.slack+=this.buffer.byteLength-this.byteLength;
      return original.call(this,...args);
    };
  `,scope);
  for(const name of ["model","metrics"]){
    const path="preview/"+name+".js";
    const source=mode==="reference"&&name==="metrics"?
      execFileSync("git",["show",revision+":"+path],{encoding:"utf8"}):fs.readFileSync(path,"utf8");
    vm.runInContext(source,scope,{filename:path});
  }
  const digest=crypto.createHash("sha256");
  global.gc();
  const start=process.memoryUsage();
  for(const player of players){
    if(!player.ranks)continue;
    const values=scope.metricKeys(player).map(key=>scope.metricRank(player,key));
    stats.ranks+=values.length;
    digest.update(JSON.stringify(values));
  }
  global.gc();
  const end=process.memoryUsage();
  console.log(JSON.stringify({...stats,hash:digest.digest("hex"),
    sampledPeak:peak-start.heapUsed-start.arrayBuffers,buffers:end.arrayBuffers-start.arrayBuffers,heap:end.heapUsed-start.heapUsed}));
}
