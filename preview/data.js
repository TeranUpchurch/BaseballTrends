"use strict";

// Unpack a bounded integer column without truncating its decimal scale.
function unpackOffsets({offsets,width,count,low,scale}){
  if(!Number.isInteger(width)||width<1||width>32||!Number.isSafeInteger(count)||count<1||
     !Number.isSafeInteger(low)||!Number.isSafeInteger(scale)||scale<1||typeof offsets!=="string")
    throw Error("Invalid numeric column");
  const bytes=atob(offsets);
  if(bytes.length!==Math.ceil(count*width/8))throw Error("Invalid numeric column length");
  // Decode up to 32 low bits at once. Preserve any remaining high bits
  // of the last byte for the next value, including for 32-bit columns.
  const values=new Array(count),mask=0xffffffff>>>(32-width);
  let pos=0,bits=0,word=0;
  for(let i=0;i<count;i++){
    let last=0;
    while(bits<width){
      last=bytes.charCodeAt(pos++);
      word|=last<<bits;
      bits+=8;
    }
    const value=low+((word&mask)>>>0);
    if(!Number.isSafeInteger(value))throw Error("Invalid numeric offset");
    values[i]=value/scale;
    bits-=width;
    word=width<=24?word>>>width:last>>>(8-bits);
  }
  if(word)throw Error("Invalid numeric padding");
  return values;
}

// The exporter guarantees aligned counting columns. Restore source exceptions
// after integer rounding so the same raw values reach all scoring paths.
function unpackColumns(block){
  const columns=block.columns.map(c=>c?.ratio?null:unpackRows(c));
  for(let i=0;i<columns.length;i++){
    if(columns[i]!==null)continue;
    const {ratio,fixes}=block.columns[i];
    const [top,bottom]=ratio.map(part=>part.map(k=>columns[k]));
    const count=top[0].length;
    if(!bottom.length||[...top,...bottom].some(c=>c.length!==count))throw Error("Invalid rate inputs");
    const values=new Array(count);
    for(let j=0;j<count;j++){
      let n=0,d=0;
      for(const c of top)n+=c[j];
      for(const c of bottom)d+=c[j];
      values[j]=d?Math.floor((2000000*n+d)/(2*d))/1000000:0;
    }
    for(const [j,value] of fixes){
      if(!Number.isInteger(j)||j<0||j>=count||!Number.isFinite(value))throw Error("Invalid rate correction");
      values[j]=value;
    }
    columns[i]=values;
  }
  return columns;
}

// Inverse of build_public.pack. Reconstitute ordinary rows before any model runs.
function unpackRows(block){
  if(Array.isArray(block))return block;
  if(Object.hasOwn(block,"offsets"))return unpackOffsets(block);
  if(block.scale)return block.data.map(value=>value/block.scale);
  if(block.arrays){
    const columns=block.arrays.map(unpackRows);
    const rows=new Array(block.length);
    for(let i=0;i<rows.length;i++){
      const row=new Array(columns.length);
      for(let j=0;j<row.length;j++)row[j]=columns[j][i];
      rows[i]=row;
    }
    return rows;
  }
  const columns=unpackColumns(block),offsets=columns.map(()=>0);
  const {order,shapes,keys}=block,rows=new Array(order.length);
  for(let r=0;r<order.length;r++){
    const row={},shape=shapes[order[r]];
    for(let j=0;j<shape.length;j++){
      const i=shape[j],key=keys[i];
      if(key==="__proto__"||offsets[i]>=columns[i].length)throw Error("Invalid data column");
      row[key]=columns[i][offsets[i]++];
    }
    rows[r]=row;
  }
  return rows;
}

// The exporter names supplemental assets by content, not by a moving "latest" URL.
async function readAsset(path,timeout=25000){
  const response=await fetch(path,{credentials:"omit",signal:AbortSignal.timeout(timeout)});
  if(!response.ok)throw Error("Asset request failed");
  const raw=await response.arrayBuffer();
  const hash=await crypto.subtle.digest("SHA-256",raw);
  const prefix=[...new Uint8Array(hash,0,6)].map(x=>x.toString(16).padStart(2,"0")).join("");
  if(!path.endsWith("-"+prefix+".json"))throw Error("Wrong asset revision");
  return JSON.parse(new TextDecoder().decode(raw));
}
// Start full-route downloads alongside the roster, before explorer.js runs.
function marketEntry(){
  return matchMedia("(max-width:850px)").matches&&
    (/^#market(?:\/\d+)?$/.test(location.hash)||(!location.hash&&!preference("bt.startClub")));
}
function mobilePlayerEntry(){
  return matchMedia("(max-width:850px)").matches&&location.hash.startsWith("#player/");
}
function dashboardEntry(){
  const data=window.currentFit;
  if(!data?.depthAsset||!data.clubFitAsset||!data.minorFitAsset)return false;
  const id=location.hash?location.hash.match(/^#home\/(\d+)$/)?.[1]:preference("bt.startClub");
  return !!id&&Object.hasOwn(data.orgs,id);
}
// Watchlists show names and dated moves. Scoring starts on a profile or ranking.
function watchEntry(){return location.hash==="#watch"}
function prefetchPeers(assets){
  if(marketEntry()||dashboardEntry()||watchEntry())return;
  if(mobilePlayerEntry()){
    const suffix=location.hash.split(/%2f/i)[1];
    if(suffix&&Object.hasOwn(assets,suffix))requestPeerBlocks(assets[suffix]).catch(()=>{});
    return;
  }
  requestPeerBlocks(Object.values(assets).flat()).catch(()=>{});
}
const peerBlocks=new Map();
function requestPeerBlocks(paths){
  return Promise.all(paths.map(path=>{
    if(!peerBlocks.has(path)){
      peerBlocks.set(path,readAsset(path).catch(error=>{
        peerBlocks.delete(path);
        throw error;
      }));
    }
    return peerBlocks.get(path);
  }));
}
// The packed table already contains one vector per field. Keep that shape
// for percentile scans and construct ordinary objects only for rows read.
const hitterColumns=new WeakMap();
let cohortColumns=new WeakMap();
function hitterCohort(members){
  if(!cohortColumns.has(members))cohortColumns.set(members,cohortIndex(members));
  return cohortColumns.get(members);
}
// Reuse the packed columns for the cohort containing most of a table.
// Other seasons, levels, unranked rows and players outside this cohort must
// contribute nothing. Small cohorts fall back to their ordinary row reader.
function cohortIndex(members){
  const tables=new Map(),other=[];
  for(const p of members){
    const entry=hitterColumns.get(p);
    if(!entry){other.push(p);continue}
    if(!tables.has(entry.table))tables.set(entry.table,new Set());
    tables.get(entry.table).add(entry.r);
  }
  const included=[];
  for(const [table,rows] of tables){
    const skipped=table.order.map((_,r)=>r).filter(r=>!rows.has(r)&&table.shapes[table.order[r]].length);
    if(skipped.length>rows.size)return null;
    const omit=new Map();
    for(const r of skipped)table.shapes[table.order[r]].forEach(i=>{
      if(!omit.has(i))omit.set(i,new Set());
      omit.get(i).add(table.positions[r][i]-1);
    });
    included.push({table,omit});
  }
  return included.length?{included,other}:null;
}
// One-based offsets keep missing fields distinct from a real zero.
function hitterValue(p,name){
  const entry=hitterColumns.get(p);
  if(!entry)return p.fg?.[name];
  const {table,r}=entry,i=table.fields.get(name);
  const position=table.positions[r][i];
  return position?table.columns[i][position-1]:undefined;
}
function hitterFields(p){
  const entry=hitterColumns.get(p);
  if(!entry)return Object.keys(p.fg||{});
  const {table,r}=entry;
  return table.shapes[table.order[r]].map(i=>table.keys[i]);
}
function hitterTable(block){
  if(block.keys?.length!==2||block.keys[0]!=="index"||block.keys[1]!=="fg"||
     block.shapes.some(s=>s.length!==2||s[0]!==0||s[1]!==1))return null;
  const table=block.columns[1];
  if(!table?.columns?.some(c=>c.offsets))return null;
  const indices=unpackRows(block.columns[0]);
  const {keys,shapes,order}=table;
  if(indices.length!==order.length||indices.length!==block.order.length||
     block.order.some(i=>!block.shapes[i])||keys.includes("__proto__")||
     new Set(keys).size!==keys.length||keys.length!==table.columns.length||
     shapes.some(shape=>new Set(shape).size!==shape.length||
       shape.some(i=>!Number.isInteger(i)||i<0||i>=keys.length)))
    throw Error("Invalid hitter table");
  const columns=unpackColumns(table);
  if(!columns.every(c=>Array.isArray(c)&&c.every(Number.isFinite)))return null;
  const offsets=columns.map(()=>0);
  const Position=order.length<=65535?Uint16Array:Uint32Array;
  const positions=order.map(shape=>{
    if(!Number.isInteger(shape)||!shapes[shape])throw Error("Invalid hitter shape");
    if(!shapes[shape].length)return [];
    const row=new Position(keys.length);
    for(const i of shapes[shape])row[i]=++offsets[i];
    return row;
  });
  if(columns.some((c,i)=>c.length!==offsets[i]))throw Error("Invalid hitter column");
  const fields=new Map(keys.map((name,i)=>[name,i]));
  function materialize(index){
    const row={},shape=shapes[order[index]];
    for(let j=0;j<shape.length;j++){
      const i=shape[j];
      row[keys[i]]=columns[i][positions[index][i]-1];
    }
    return row;
  }
  const remaining=positions.reduce((n,row)=>n+Number(row.length>0),0);
  return {indices,keys,columns,fields,materialize,order,shapes,positions,remaining};
}
// Validate every pack before changing any player. Keep identity for search and history.
function applyPeerMetrics(players,blocks,roles){
  const patches=new Map(),lazy=new Map();
  function stage(index,role,fields){
    const player=players[index],patch=patches.get(player)||{};
    if(!Number.isInteger(index)||!player||player.free||player.role!==role||
       !Object.keys(fields).length)throw Error("Invalid peer metric pack");
    for(const key of Object.keys(fields)){
      if(!["fg","tracking","customRanks","statcastSplits"].includes(key)||
         Object.hasOwn(player,key)||Object.hasOwn(patch,key))throw Error("Invalid peer metric pack");
    }
    patches.set(player,Object.assign(patch,fields));
    return player;
  }
  for(const [i,block] of blocks.entries()){
    const table=roles[i]==="Hitter"&&hitterTable(block);
    if(table){
      // Reserve the field so overlapping packs fail before the commit.
      table.indices.forEach((index,r)=>{
        if(!table.positions[r].length)stage(index,roles[i],{fg:{}});
        else lazy.set(stage(index,roles[i],{fg:null}),{table,r});
      });
    }else for(const {index,...fields} of unpackRows(block))stage(index,roles[i],fields);
  }
  if(lazy.size)cohortColumns=new WeakMap();
  for(const [player,patch] of patches){
    const entry=lazy.get(player);
    if(entry){
      delete patch.fg;
      hitterColumns.set(player,entry);
      Object.defineProperty(player,"fg",{enumerable:true,configurable:true,get(){
        const value=entry.table.materialize(entry.r);
        hitterColumns.delete(player);
        // Once every row is materialized, drop cached views of the table.
        // Future distributions can read the ordinary records directly.
        if(--entry.table.remaining===0)cohortColumns=new WeakMap();
        Object.defineProperty(player,"fg",{enumerable:true,configurable:true,writable:true,value});
        return value;
      }});
    }
    Object.assign(player,patch);
  }
}
if(typeof module!=="undefined")module.exports=unpackRows;
