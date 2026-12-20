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
  const columns=block.columns.map(unpackRows),offsets=columns.map(()=>0);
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
function prefetchPeers(assets){
  if(marketEntry())return;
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
// Validate every pack before changing any player. Keep identity for search and history.
function applyPeerMetrics(players,blocks,roles){
  const patches=new Map();
  for(const [i,block] of blocks.entries()){
    for(const {index,...fields} of unpackRows(block)){
      const player=players[index],patch=patches.get(player)||{};
      if(!Number.isInteger(index)||!Object.keys(fields).length||!player||player.free||player.role!==roles[i]||
         Object.keys(fields).some(k=>!["fg","tracking","customRanks","statcastSplits"].includes(k)||Object.hasOwn(player,k)||Object.hasOwn(patch,k)))
        throw Error("Invalid peer metric pack");
      patches.set(player,Object.assign(patch,fields));
    }
  }
  for(const [player,fields] of patches)Object.assign(player,fields);
}
if(typeof module!=="undefined")module.exports=unpackRows;
