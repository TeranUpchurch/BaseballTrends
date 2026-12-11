"use strict";
const {orgs, players} = window.fitSnapshot;
const el = id => document.getElementById(id);
const pitchNames = {FF:"Four-seamer", SI:"Sinker", FC:"Cutter", SL:"Slider", ST:"Sweeper", CU:"Curveball", KC:"Knuckle curve", CH:"Changeup", FS:"Splitter", SV:"Slurve"};
const orgEntries = Object.entries(orgs).sort((a,b) => a[1].localeCompare(b[1]));
const buttons = [...document.querySelectorAll("button[data-view]")];
let view = "player";
let results = [];
let visibleRows = [];
function options(select, choices, initial) {
  select.replaceChildren(...choices.map(([value, label]) => new Option(label, value)));
  if (choices.some(([value]) => String(value) === String(initial))) select.value = String(initial);
}
function metricNames() {
  if (el("preset").value === "tracked") return ["Chase rate","Contact rate","Pulled-air rate"];
  if (el("preset").value !== "season") return ["Velocity","Induced vertical break","Horizontal break magnitude"];
  return el("role").value === "Hitter" ? ["Walk rate","Strikeout rate","Isolated power"] : ["Walk rate","Strikeout rate","Home run rate"];
}
function presets() {
  const role = el("role").value;
  const choices = [["season", "Season stats · all levels"]];
  if (role === "Hitter") choices.push(["tracked","Tracked batting · MLB"]);
  else for (const [key,name] of Object.entries(pitchNames)) {
    if (players.some(p => p.role === role && p.tracking?.[key])) choices.push([key,name+" · MLB"]);
  }
  options(el("preset"), choices, el("preset").value);
}
function weights() {
  options(el("weight"), [["-1","Equal weights"],...metricNames().map((s,i) => [i,s+" ×3"])], "-1");
}
const normalize = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function playerOptions(id) {
  const query = normalize(el("search").value.trim());
  const pool = players.filter(p => p.role === el("role").value &&
    normalize(p.name).includes(query)).sort((a,b) => a.name.localeCompare(b.name));
  options(el("player"), pool.map(p => [p.id,p.name+" · "+p.level]), id ?? el("player").value);
}
function textNode(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
function setView(next) {
  view = next;
  for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.view === next));
  for (const label of ["searchLabel","playerLabel"]) el(label).hidden = next !== "player";
  el("sourceLabel").hidden = next !== "system";
  el("targetLabel").hidden = next === "player";
  render();
}
function render() {
  const role = el("role").value, preset = el("preset").value, weight = Number(el("weight").value);
  const groups = FitModel.buildGroups(players, role, preset);
  const source = Number(el("source").value), target = Number(el("target").value);
  const pool = players.filter(p => p.role === role);
  results = [];
  let description;
  if (view === "player") {
    const player = pool.find(p => p.id === Number(el("player").value));
    el("heading").textContent = player ? player.name : "Player ranking";
    if (player) results = orgEntries.map(([org]) => FitModel.compare(player, Number(org), groups, preset, weight)).filter(Boolean);
    description = player ? player.level+" · "+player.role+" · "+player.sample+" "+(role==="Hitter"?"PA":"batters faced") : "No matching player";
  } else {
    if (!target || (view === "system" && (!source || source === target))) {
      el("heading").textContent = view === "system" ? "Choose two different organizations" : "Choose a target organization";
      el("bars").replaceChildren();
      el("meta").textContent = "";
      visibleRows = [];
      selectRow(0);
      return;
    }
    el("heading").textContent = view === "system" ? orgs[source]+" to "+orgs[target] : "Free agents for "+orgs[target];
    const candidates = pool.filter(p => view === "system" ? p.org === source : p.elected);
    results = candidates.map(p => FitModel.compare(p, target, groups, preset, weight)).filter(Boolean);
    description = view === "system" ? "Players affiliated with the source in 2025" : "Elected free agency on November 4, 2025";
  }
  const label = r => view==="player" ? orgs[r.org] : r.player.name+" · "+r.player.level;
  results.sort((a,b) => b.score-a.score || label(a).localeCompare(label(b)));
  visibleRows = results.slice(0,Number(el("limit").value));
  el("meta").textContent = description+" · "+results.length+" eligible "+(view==="player"?"organizations":"players");
  el("bars").replaceChildren();
  for (const [i,r] of visibleRows.entries()) {
    const bar = textNode("button","","bar"), track = textNode("span","","track"), fill = textNode("span","","fill");
    bar.type="button"; bar.setAttribute("aria-pressed","false");
    fill.style.width = r.score+"%"; track.append(fill);
    bar.append(textNode("span",label(r)),track,textNode("span",r.score.toFixed(1),"points"));
    bar.addEventListener("click",() => selectRow(i));
    el("bars").append(bar);
  }
  if (!visibleRows.length) {
    const msg = view === "player" && preset !== "season"
      ? "This player has insufficient tracking coverage for this comparison. Select season stats to see available matches."
      : "No eligible matches for these settings. Try another player, profile or role.";
    el("bars").append(textNode("p",msg));
  }
  selectRow(0);
}
function formatRaw(value, index) {
  const preset = el("preset").value;
  if (preset !== "season" && preset !== "tracked") return value.toFixed(1)+(index===0?" mph":" in");
  if (preset === "season" && el("role").value === "Hitter" && index === 2) return value.toFixed(3);
  return (100*value).toFixed(1)+"%";
}
function selectRow(index) {
  const detail = el("detail");
  detail.replaceChildren();
  const row = visibleRows[index];
  if (!row) { detail.append(textNode("p","Select an eligible match to see the percentile comparison.")); return; }
  [...el("bars").children].forEach((b,i) => b.setAttribute("aria-pressed",String(i===index)));
  const p = row.player;
  detail.append(textNode("h3",p.name+" × "+orgs[row.org]),textNode("p",row.score.toFixed(1)+" / 100 · "+row.size+" contributing "+p.role.toLowerCase()+"s"));
  const table = document.createElement("table"), tr = table.createTHead().insertRow();
  for (const label of ["Metric","Player %ile","Org %ile","Gap"]) tr.append(textNode("th",label));
  const body=table.createTBody();
  const categories = el("preset").value === "tracked" ? ["Plate approach","Bat-to-ball contact","Batted-ball direction"] : null;
  metricNames().forEach((metric,i) => {
    const r=body.insertRow(), name=textNode("th",metric);
    name.scope="row"; name.append(document.createElement("br"),textNode("small",(categories ? categories[i]+" · " : "")+formatRaw(row.data.values[i],i)));
    r.append(name,...[row.data.ranks[i],row.average[i],row.gaps[i]].map(n => textNode("td",n.toFixed(1))));
  });
  detail.append(table);
  if (view !== "player") {
    const jump=textNode("button","See "+p.name+"’s teams","jump");
    jump.addEventListener("click",() => {el("search").value=p.name; playerOptions(p.id); setView("player");});
    detail.append(jump);
  }
}
options(el("source"),[["","Choose an organization"],...orgEntries],"");
options(el("target"),[["","Choose an organization"],...orgEntries],"");
presets(); weights(); playerOptions();
buttons.forEach(b => b.addEventListener("click",() => setView(b.dataset.view)));
el("role").addEventListener("change",() => {presets(); weights(); el("search").value=""; playerOptions(); render();});
el("preset").addEventListener("change",() => {weights(); playerOptions(); render();});
el("search").addEventListener("input",() => {playerOptions(); render();});
for (const id of ["weight","limit","player","source","target"]) el(id).addEventListener("change",render);
render();
