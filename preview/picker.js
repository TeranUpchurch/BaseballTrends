"use strict";

// Each item is [key, name, category, context]. Build the dialog on demand so
// only the active picker owns a long list, even in a search with many rules.
const StatPicker=(()=>{
  const recent=[];
  const common=["track:season:0","track:season:1","track:extensionAll:0","track:fastball:0",
    "track:command:2","track:misses:0","track:FF:1","track:tracked:0","track:tracked:1",
    "track:quality:0","track:quality:1","track:speed:0","fg:WAR","fg:wRC+","fg:Stuff+",
    "fg:FIP","stats:ops","stats:era","bio:birth","bio:height","bio:weight"];
  function category(key){
    const [type,group]=key.split(":");
    if(type==="bio")return "Player details";
    if(type==="stats")return "Season stats";
    if(type==="fg"){
      if(/^(?:sp_|pb_|pfx|pi[A-Z])/.test(group))return "Pitch models";
      if(/Swing|Contact|Strike|Zone|Str%|^K%|^BB%/.test(group))return "Plate discipline";
      if(/^(GB|FB%?$|LD|IFFB|HR\/FB|Pull|Oppo|Cent|Hard|Soft|Med|EV|Barrel|LA|xwOBA)/.test(group))return "Batted ball";
      if(/^(?:w?(?:FF|FB|SL|CT|CB|CH|SF|KN|XX)(?:v|%|\/C|$))/.test(group))return "Pitch mix";
      if(/WAR|WPA|wRC|RAR|RA9|SIERA|FIP|Clutch|Wins|Defense|Offense/.test(group))return "Value & results";
      return "Other FanGraphs";
    }
    if(group==="defense"||group.startsWith("glove"))return "Running & fielding";
    const trait=group.split("_")[0];
    if(pitches[group]||["shape","velocity","fastball"].includes(trait))return "Velocity & movement";
    if(["arm","delivery","release","spin","extension","extensionAll","origin","effective"].includes(trait))return "Release & spin";
    if(trait==="separation")return "Pitch separation";
    if(["location","whiff","usage","stuff"].includes(trait))return "Pitch mix";
    if(["command","misses","tracked","zonecontact","decisions"].includes(group))return "Plate discipline";
    if(["spray","trajectory","allowed","balltypes","expectedContact","quality","peakEV","expected","batpath"].includes(group))return "Batted ball";
    if(["speed","baserunning","versatility"].includes(group))return "Running & fielding";
    if(["production","value","runprevention"].includes(group))return "Value & results";
    return "Season stats";
  }
  function stat(key,r,source){
    const unit=metricUnit(key,r);
    const name=statTitle(key,r);
    const suffix=unit&&!["avg","int","num"].includes(unit)?" · "+unit:"";
    return [key,name,category(key),source+suffix];
  }
  function group(key,r){
    const [,metrics,,source]=info(key,r);
    const name=groupLabel(key,r);
    return [key,name,category("track:"+key),metrics===name?source:metrics.split("|").join(" · ")];
  }
  function trigger(title,open){
    const b=button("",open,"pickStat");
    b.setAttribute("aria-haspopup","dialog");
    b.showChoice=(text,detail="")=>{
      b.replaceChildren(element("span",text));
      if(detail)b.firstChild.append(element("small",detail));
      b.setAttribute("aria-label",title+" · "+text+(detail?" · "+detail:""));
    };
    return b;
  }
  function open(title,items,value,select){
    const dialog=element("dialog",null,"statBrowser");
    const head=element("div",null,"pickerHead"),heading=element("h2",title);
    heading.id="pickerTitle";dialog.setAttribute("aria-labelledby",heading.id);
    const close=button("×",()=>dialog.close(),"pickerClose");
    close.setAttribute("aria-label","Close without choosing");
    head.append(heading,close);
    const input=element("input");
    input.type="search";input.placeholder="Search all by name or abbreviation";
    input.setAttribute("aria-label","Search all statistics");input.autocomplete="off";
    const layout=element("div",null,"pickerLayout");
    const rail=element("div",null,"pickerCategories"),mobile=element("select");
    mobile.setAttribute("aria-label","Statistic category");
    const body=element("div",null,"pickerBody"),results=element("div",null,"pickerRows");
    const filters=element("div",null,"pickerFilters"),pitch=element("select");
    pitch.setAttribute("aria-label","Filter by pitch");
    const status=element("div",null,"pickerStatus");
    status.setAttribute("role","status");
    const byKey=new Map(items.map(row=>[row[0],row]));
    const defaults=items.filter(row=>row[2]==="Sources").map(row=>row[0]);
    const top=[...new Set([value,...defaults,...recent,...common,"season","tracked","quality","delivery","fastball","command","shape_FF","velocity_FF","spin_FF"])].map(k=>byKey.get(k)).filter(Boolean);
    const cats=[...new Set(items.map(row=>row[2]))].sort();
    const categories=[...(top.length>1?["Quick picks"]:[]),"All",...cats];
    let active=top.length>1?"Quick picks":"All";
    const words=s=>clean(s).replace(/[-_·/()]/g," ").replace(/\s+/g," ").trim();
    const aliases={"track:season:0":"BB% walks","track:season:1":"K% strikeouts",
      "track:fastball:0":"fastball speed velo four seam sinker","track:extensionAll:0":"release extension ext",
      "track:tracked:0":"O-Swing% chase","track:command:2":"CSW%","track:quality:0":"EV exit velocity",
      "track:quality:1":"HardHit% hard hit hard contact HH%", "track:quality:2":"barrels barrel% brl brls",
      "track:tracked:1":"contact% bat to ball", "track:tracked:2":"pull air% pulled fly balls",
      "stats:homeRuns":"HR homers dingers", "stats:stolenBases":"SB steals stolen bags",
      "stats:ops":"on base plus slugging OPS", "fg:wRC+":"weighted runs created plus wrc plus",
      "track:FF:1":"IVB","track:FF:2":"HB","fg:WAR":"wins above replacement","fg:FIP":"fielding independent pitching"};
    const searchable=items.map(([key,name,,context])=>words([key,name,context,aliases[key]].join(" ")));
    const pitchNames=Object.entries(pitches);
    const pitchMap=new Map(items.map(([key,name])=>{
      const parts=key.split(/[:_]/);
      return [key,pitchNames.filter(([id,title])=>parts.includes(id)||name.includes(title)).map(([id])=>id)];
    }));
    function change(name){
      input.value="";pitch.value="";active=name;draw();
    }
    for(const name of categories){
      const b=button(name,()=>change(name));
      rail.append(b);
      mobile.add(new Option(name,name));
    }
    mobile.onchange=()=>change(mobile.value);
    function draw(){
      const q=words(input.value);
      const chosen=q?"All":active;
      mobile.value=chosen;
      [...rail.children].forEach((b,i)=>b.setAttribute("aria-pressed",String(categories[i]===chosen)));
      const terms=q.split(" ");
      let rows=q?items.filter((_,i)=>terms.every(t=>searchable[i].includes(t))):
        chosen==="Quick picks"?top:items.filter(row=>chosen==="All"||row[2]===chosen);
      if(q){
        const rank=([key,name])=>key==="track:fastball:0"&&q==="fbv"?-1:
          words(name)===q||words(key.split(":").at(-1))===q?0:
          words(name).startsWith(q)||["track:fastball:0","track:extensionAll:0"].includes(key)?1:2;
        rows.sort((a,b)=>rank(a)-rank(b));
      }
      const codes=new Set(rows.flatMap(([key])=>pitchMap.get(key)));
      pitch.hidden=chosen==="Quick picks"||codes.size<2;
      if(!pitch.hidden){
        options(pitch,[["","All pitches"],...pitchNames.filter(([id])=>codes.has(id))],pitch.value);
        if(pitch.value)rows=rows.filter(([key])=>pitchMap.get(key).includes(pitch.value));
      }
      status.textContent=(q?"Search results":chosen)+" · "+rows.length;
      results.replaceChildren();
      if(!rows.length){
        results.append(element("p","No matches in the current player pool."),button("Clear search",()=>{change("All");input.focus();}));
      }
      for(const [key,name,cat,context] of rows){
        const b=button("",()=>{
          const i=recent.indexOf(key);
          if(i>=0)recent.splice(i,1);
          recent.unshift(key);recent.length=Math.min(recent.length,4);
          dialog.close();
          select(key);
        },"pickerOption");
        b.dataset.key=key;
        const text=element("span",name);
        if(context)text.append(element("small",context));
        b.append(text);
        if(key===value)b.setAttribute("aria-current","true");
        results.append(b);
      }
      results.scrollTop=0;
    }
    input.oninput=()=>{pitch.value="";draw();};
    pitch.onchange=draw;
    dialog.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.target===input&&e.key==="Enter"){
        e.preventDefault();results.querySelector(".pickerOption")?.click();return;
      }
      if(e.key==="/"&&e.target!==input){e.preventDefault();input.focus();return;}
      if(!["ArrowDown","ArrowUp"].includes(e.key))return;
      const down=e.key==="ArrowDown";
      if(e.target===input&&down){e.preventDefault();results.querySelector(".pickerOption")?.focus();}
      else if(e.target.classList.contains("pickerOption")){
        e.preventDefault();(down?e.target.nextElementSibling:e.target.previousElementSibling||input)?.focus();
      }
    };
    dialog.onclick=e=>{
      const r=dialog.getBoundingClientRect();
      if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();
    };
    const dismiss=()=>dialog.close();
    window.addEventListener("popstate",dismiss);
    dialog.onclose=()=>{window.removeEventListener("popstate",dismiss);dialog.remove();};
    filters.append(status,pitch);body.append(filters,results);layout.append(rail,body);dialog.append(head,input,mobile,layout);
    document.body.append(dialog);draw();dialog.showModal();
    if(matchMedia("(pointer:fine)").matches)input.focus();
  }
  return {category,group,stat,trigger,open};
})();
