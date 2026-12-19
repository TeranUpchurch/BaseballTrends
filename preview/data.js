"use strict";

// Inverse of build_public.pack. Reconstitute ordinary rows before any model runs.
function unpackRows(block){
  if(Array.isArray(block))return block;
  if(block.scale)return block.data.map(value=>value/block.scale);
  if(block.arrays){
    const columns=block.arrays.map(unpackRows);
    return Array.from({length:block.length},(_,i)=>columns.map(values=>values[i]));
  }
  const columns=block.columns.map(unpackRows),offsets=columns.map(()=>0);
  return block.order.map(shape=>{
    const row={};
    for(const i of block.shapes[shape]){
      const key=block.keys[i];
      if(key==="__proto__"||offsets[i]>=columns[i].length)throw Error("Invalid data column");
      row[key]=columns[i][offsets[i]++];
    }
    return row;
  });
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
if(typeof module!=="undefined")module.exports=unpackRows;
