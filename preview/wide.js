"use strict";

// Sparse, player-specific profiles. Missing observations never become zeroes.
const WideFit=(()=>{
  const labels={complete:"All metrics",overall:"Overall stats",arsenal:"Pitch arsenal",motion:"Overall mechanics",
    execution:"Command & misses",approach:"Plate discipline & contact",impact:"Power & batted ball",running:"Speed & versatility",body:"Physical profile",fielding:"Defense"};
  function section(key,bat){
    const [source,k]=key.split(":");
    if(source==="bio")return "body";
    if(source==="track"){
      if(k==="defense"||k.startsWith("glove"))return "fielding";
      if(["season","production","value","runprevention","expected"].includes(k))return "overall";
      if(bat){
        if(["speed","baserunning","versatility"].includes(k))return "running";
        if(["tracked","decisions","zonecontact"].includes(k))return "approach";
        return k==="batpath"?"motion":"impact";
      }
      if(/^(origin_|delivery|extension|arm|release_)/.test(k))return "motion";
      if(/^(command|misses|location_|whiff_)/.test(k))return "execution";
      return /^(allowed|trajectory|balltypes|expectedContact)/.test(k)?"impact":"arsenal";
    }
    if(/BatSpeed|SwingLength|FastSwing|Attack|Tilt|DepthInBox|DistanceOffPlate|SquaredUp|Blast|Swords/.test(k))return "motion";
    if(/Swing|Contact|Strike%|SwStr|Zone|CStr|CSW|command|location/.test(k))return bat?"approach":"execution";
    if(bat&&/^(SB|CS|Spd|BsR|UBR|wSB|BaseRunning|stolenBases|caughtStealing)$/.test(k))return "running";
    if(!bat&&/^(pfx|pi[A-Zv]|pb_|sp_|w?[A-Z]{2}(%1|v|\/C)$)/.test(k))return "arsenal";
    if(/^(Pull|Oppo|Cent|EV|LA$|Hard|Soft|Barrel|GB|LD|FB|IFFB|HR\/FB|ISO)/.test(k))return "impact";
    return "overall";
  }
  const cache=new WeakMap();
  function profile(p){
    if(cache.has(p))return cache.get(p);
    const columns=[];
    if(p.ranks||p.tracking)for(const key of metricKeys(p)){
      const rank=metricRank(p,key);
      if(!Number.isFinite(rank))continue;
      columns.push({key,rank,category:section(key,p.role==="Hitter")});
    }
    cache.set(p,columns);return columns;
  }
  const peersByPlayer=new Map();
  function measurements(p,q,columns,key){
    // Each subject and peer may have multiple measured lines. Reuse only
    // the actual objects, and retain at most two subjects for comparison.
    if(!peersByPlayer.has(p)){
      if(peersByPlayer.size>=2)peersByPlayer.delete(peersByPlayer.keys().next().value);
      peersByPlayer.set(p,new Map());
    }
    const profiles=peersByPlayer.get(p);
    if(!profiles.has(key))profiles.set(key,new WeakMap());
    const rows=profiles.get(key);
    if(!rows.has(q))rows.set(q,columns.map(c=>metricRank(q,c.key)));
    return rows.get(q);
  }
  function similar(p,key,weights){
    const columns=profile(p).filter(c=>key==="complete"||c.category===key);
    if(!columns.length)return [];
    const rows=[];
    for(const q of players){
      if(q.id===p.id||q.role!==p.role||q.discoverable===false)continue;
      let n=0,cost=0,total=0;
      measurements(p,q,columns,key).forEach((v,i)=>{
        if(!Number.isFinite(v))return;
        const c=columns[i],w=weights[c.category]||1;
        n++;total+=w;cost+=Math.abs(v-c.rank)*w;
      });
      if(total)rows.push({q,n,score:100-cost/total});
    }
    const min=Math.ceil(.6*Math.max(1,...rows.map(r=>r.n)));
    return rows.filter(r=>r.n>=min).sort((a,b)=>b.score-a.score);
  }
  // Market-wide queries reuse club measurements across candidates. Construct
  // only the requested columns and leave the subject out of every club pool.
  function index(pool,clubsFor){
    const clubs=new Map();
    for(const q of pool){
      if(!q.ranks&&!q.tracking)continue;
      // Keep the original measured line, even for a different roster date.
      for(const org of clubsFor?clubsFor(q):[q.org]){
        if(!org)continue;
        if(!clubs.has(org))clubs.set(org,new Map());
        const club=clubs.get(org);
        if(!club.has(q.id))club.set(q.id,q);
      }
    }
    const shared=new Map();
    for(const [org,club] of clubs){
      const cells=new Map();
      shared.set(org,{members:club,cell(key){
        if(!cells.has(key)){
          const entries=[],read=rankReader(key);
          let total=0;
          for(const q of club.values()){
            const value=read(q);
            if(!Number.isFinite(value))continue;
            entries.push([q.id,value]);
            total+=value;
          }
          entries.total=total;
          cells.set(key,entries);
        }
        return cells.get(key);
      }});
    }
    return shared;
  }
  // Score all destinations with sufficient coverage once per set of weights.
  // Expand the winning row only, retaining full breakdowns on demand.
  function best(groups,p,weights,previous){
    return bestDetail(groups,p,weights,previous)?.org??null;
  }
  function bestDetail(groups,p,weights,previous,filter){
    if(groups.nearest)return null;
    const config=JSON.stringify([weights,previous]);
    if(!groups.shared.results)groups.shared.results=new WeakMap();
    const saved=groups.shared.results.get(p);
    if(!filter&&saved?.config===config)return saved.result;
    let club=null,score=-Infinity,metrics=0;
    for(const [org,team] of groups.shared){
      if(filter?.clubs&&!filter.clubs.has(org))continue;
      let cost=0,mass=0,shared=0;
      for(const c of groups.columns){
        const values=team.cell(c.key);
        let n=values.length,sum=values.total;
        if(team.members.has(p.id)){
          const self=values.find(([id])=>id===p.id);
          if(self){sum-=self[1];n--;}
        }
        if(n<3)continue;
        shared++;
        const w=weights[c.category]||1;
        cost+=Math.abs(c.rank-sum/n)*w;mass+=w;
      }
      if(!mass||shared<(filter?.minimum||0))continue;
      const value=100-cost/mass;
      if(org===previous){club=org;score=value;metrics=shared;break;}
      if(value>score||value===score&&orgs[org].localeCompare(orgs[club])<0){club=org;score=value;metrics=shared;}
    }
    const result=club?{org:club,score,metrics}:null;
    if(!filter)groups.shared.results.set(p,{config,result});
    return result;
  }
  function forPlayer(shared,p,key,nearest){
    const columns=profile(p).filter(c=>key==="complete"||c.category===key);
    const groups=new Map();
    return {shared,columns,nearest,get(org){
      const club=shared.get(org);
      if(!club||groups.has(org))return groups.get(org);
      const peers=new Map();
      const cells=columns.map(({key},i)=>{
        const all=club.cell(key);
        const cell=club.members.has(p.id)?all.filter(([id])=>id!==p.id):all;
        // Only neighbor ranking needs a row per peer. Other profiles use
        // the club columns directly and collect qualifying IDs in match.
        if(nearest)for(const [id,value] of cell){
          if(!peers.has(id))peers.set(id,{id,count:0,values:Array(columns.length).fill(null)});
          const peer=peers.get(id);peer.values[i]=value;peer.count++;
        }
        return cell;
      });
      groups.set(org,{columns,cells,nearest,peers:[...peers.values()]});
      return groups.get(org);
    }};
  }
  function build(pool,p,key,nearest){
    const columns=profile(p).filter(c=>key==="complete"||c.category===key);
    const groups=new Map();
    for(const q of pool){
      if(!q.org||q.id===p.id||q.role!==p.role)continue;
      if(!groups.has(q.org))groups.set(q.org,{ids:new Set(),cells:columns.map(()=>[]),peers:[]});
      const g=groups.get(q.org);
      if(g.ids.has(q.id))continue;
      let count=0;
      const values=measurements(p,q,columns,key);
      values.forEach((v,i)=>{
        if(!Number.isFinite(v))return;
        count++;g.cells[i].push([q.id,v]);
      });
      if(count){g.ids.add(q.id);if(nearest)g.peers.push({id:q.id,values,count});}
    }
    for(const g of groups.values()){
      g.columns=columns;g.nearest=nearest;
    }
    return groups;
  }
  function match(p,org,groups,weights,scoreOnly=false){
    const g=groups.get(org);
    // Ordinary groups qualify per metric below, after self-exclusion.
    if(!g||(g.nearest&&g.peers.length<3))return null;
    const count=g.columns.length;
    const mass=i=>weights[g.columns[i].category]||1;
    let peers;
    if(g.nearest){
      const min=Math.ceil(.6*Math.max(...g.peers.map(q=>q.count)));
      peers=g.peers.filter(q=>q.count>=min).map(q=>{
        let cost=0,total=0;
        q.values.forEach((v,i)=>{
          if(!Number.isFinite(v)||g.cells[i].length<3)return;
          cost+=Math.abs(v-g.columns[i].rank)*mass(i);total+=mass(i);
        });
        return {id:q.id,score:total?100-cost/total:null};
      }).filter(q=>q.score!=null).sort((a,b)=>b.score-a.score||a.id-b.id).slice(0,3);
    }
    const ids=new Set(),average=[],gaps=[],columns=[],counts=[];
    let cost=0,total=0;
    g.cells.forEach((cell,i)=>{
      if(peers)cell=cell.filter(([id])=>peers.some(q=>q.id===id));
      if(cell.length<3)return;
      const c=g.columns[i];
      // Unfiltered shared cells already have an ordered sum. Filtering out
      // the subject or selecting neighbors produces a new array without it.
      let sum=cell.total;
      if(sum===undefined){
        sum=0;
        for(const [id,value] of cell){if(!scoreOnly)ids.add(id);sum+=value;}
      }else if(!scoreOnly){
        for(const entry of cell)ids.add(entry[0]);
      }
      const avg=sum/cell.length;
      const gap=peers?cell.reduce((n,[,v])=>n+Math.abs(v-c.rank),0)/3:Math.abs(avg-c.rank);
      cost+=gap*mass(i);total+=mass(i);
      if(!scoreOnly){columns.push(c);average.push(avg);gaps.push(gap);counts.push(cell.length);}
    });
    if(!total)return null;
    if(scoreOnly)return 100-cost/total;
    return {player:p,org,average,gaps,size:ids.size,ids,columns,counts,count,neighbors:peers,score:100-cost/total,
      data:{ranks:columns.map(c=>c.rank),values:columns.map(c=>statValue(p,c.key))}};
  }
  // The lightweight preview and the interactive report use the same
  // coverage threshold, stable category order and display precision.
  function breakdown(row){
    const categories=new Map();
    row.columns.forEach((c,i)=>{
      if(!categories.has(c.category))categories.set(c.category,[]);
      categories.get(c.category).push(i);
    });
    const slices=Array.from(categories,([key,indices])=>({
      key,indices,score:100-indices.reduce((sum,i)=>sum+row.gaps[i],0)/indices.length
    }));
    const ranked=slices.filter(s=>s.indices.length>=3).sort((a,b)=>b.score-a.score);
    const highlights=ranked.length>1&&ranked[0].score.toFixed(1)!==ranked.at(-1).score.toFixed(1)
      ?[ranked[0],ranked.at(-1)]:[];
    return {slices,highlights};
  }
  function choices(p){
    const sections=new Set(profile(p).map(c=>c.category));
    return ["complete",...Object.keys(labels).filter(k=>sections.has(k))];
  }
  function editor(panel,p){
    panel.append(element("strong","Category weights"),element("p","Every measured metric starts at 1. Adjust its category multiplier below."));
    const grid=element("div",null,"weightsGrid");
    for(const k of (p?choices(p):Object.keys(labels)).slice(1)){
      const label=element("label",labels[k]),input=element("input");
      input.type="number";input.min=1;input.max=10;input.value=adjustments[k]||1;
      input.onchange=()=>{input.value=adjustments[k]=Math.min(10,Math.max(1,Math.round(Number(input.value)||1)));page=0;chosen=null;render();};
      label.append(input);grid.append(label);
    }
    panel.append(grid,button("Equal weights",()=>{adjustments={};controls();render();}));
  }
  return {best,bestDetail,index,forPlayer,similar,build,match,breakdown,labels,choices,profile,editor};
})();

function drawFitGraph(list,legend,start,size){
  let graph=$("fitGraph");
  if(!graph){
    graph=element("div",null,"fitGraph");graph.id="fitGraph";
    legend.before(graph);
  }
  graph.replaceChildren();graph.hidden=view!=="player"||!lastRows.length;
  if(graph.hidden)return;
  const head=element("div",null,"graphHead"),picker=element("select");
  let mode="horizontal";
  try{mode=localStorage.getItem("bt-fit-chart")||mode;}catch{}
  picker.setAttribute("aria-label","Chart style");
  options(picker,[["horizontal","Horizontal bars"],["vertical","Vertical bars"],["scatter","Scatter plot"]],mode);
  const caption=element("strong");
  head.append(caption,picker);graph.append(head);
  const tools=element("div",null,"fitShortcut"),count=WideFit.profile(active).length;
  const all=button(preset==="complete"?"✓ All metrics · "+count:"Use all "+count+" metrics",()=>{
    if(preset!=="complete")setPreset("complete");
  });
  all.disabled=preset==="complete";
  all.setAttribute("aria-pressed",String(preset==="complete"));
  tools.append(all,element("small",combinedMode?"Combined model · shares across all 30 clubs":preset==="complete"?"Uses every available percentile with 3+ club peers.":"Currently using "+info(preset,role)[0]));
  graph.append(tools);
  const board=element("div",null,"graphViewport");graph.append(board);
  function paint(){
    board.replaceChildren();
    const scatter=picker.value==="scatter";
    board.hidden=picker.value==="horizontal";
    caption.textContent=combinedMode?"Destination share":board.hidden?"Team fits":scatter?"Rank × fit score":"Fit score · 0–100";
    if(board.hidden)return;
    const rows=lastRows.slice(start,start+size).map(r=>combinedMode?{...r,score:100*r.destination.share}:r);
    const floor=scatter?Math.max(0,Math.floor(Math.min(...rows.map(r=>r.score))/5)*5-5):0;
    const high=combinedMode?Math.ceil(Math.max(...rows.map(r=>r.score)))+1:scatter?Math.min(100,Math.ceil(Math.max(...rows.map(r=>r.score))/5)*5+5):100;
    const plot=element("div",null,"clubPlot"+(scatter?" dots":""));
    plot.style.minWidth=rows.length*46+"px";
    for(const [i,r] of rows.entries()){
      const col=button("",()=>list.querySelector('[data-index="'+(start+i)+'"]').click(),"plotTeam");
      const value=r.score.toFixed(1)+(combinedMode?"%":"");
      col.dataset.point=start+i;
      col.setAttribute("aria-label","#"+(start+i+1)+" "+orgs[r.org]+" · "+value+(combinedMode?" model share":" fit"));
      col.setAttribute("aria-pressed",String(chosen===start+i));
      col.style.setProperty("--height",100*(r.score-floor)/(high-floor)+"%");
      col.append(element("span",value),element("i"),element("strong",clubCodes[r.org][0]),element("small","#"+(start+i+1)));
      plot.append(col);
    }
    board.append(plot);
    if(scatter)board.append(element("small",(combinedMode?"Y · Share % ":"Y · Fit ")+floor+"–"+high+"   /   X · Team rank"));
  }
  picker.onchange=()=>{try{localStorage.setItem("bt-fit-chart",picker.value);}catch{}paint();};
  paint();
}
