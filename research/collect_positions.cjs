// Read the areas of the published Statcast home positioning contours.
const {chromium}=require("../data/qa/node_modules/playwright-core");
const fs=require("node:fs");
const root=__dirname+"/../data/lab/";
function centers(){
  return [...document.querySelectorAll("#svg-1 #contourChart")].map(g=>{
    let area=0,x=0,y=0;
    for(const path of g.querySelectorAll("path")){
      for(const ring of path.getAttribute("d").split("M").slice(1)){
        const v=ring.replace("Z","").split("L").map(p=>p.split(",").map(Number));
        for(let i=0;i<v.length;i++){
          const [a,b]=v[i],[c,d]=v[(i+1)%v.length],k=a*d-b*c;
          area+=k;x+=k*(a+c);y+=k*(b+d);
        }
      }
    }
    return [x/(3*area),y/(3*area)].map(v=>Math.round(v*100)/100);
  });
}
(async()=>{
 const b=await chromium.launch({channel:"chrome"});
 try{
  const p=await b.newPage();
  p.setDefaultTimeout(22000);
  for(const side of ["R","L"]){
   const file=root+"start-"+side+".csv";
   if(!fs.existsSync(file)){
     await p.goto("https://baseballsavant.mlb.com/visuals/fielder-positioning?season=2026&position=&batSide="+side+"&attempts=10&shift=0&firstBase=0",{waitUntil:"domcontentloaded"});
     await p.waitForSelector("#positionTable tr:nth-child(50)");
     const d=p.waitForEvent("download");
     await p.locator("#btnCSV").click();await (await d).saveAs(file);
   }
   for(const c of Object.keys(require(root+"parks.json").layout)){
    const dest=root+"field-"+c+"-"+side+".json";
    if(fs.existsSync(dest))continue;
    try{
      await p.goto("https://baseballsavant.mlb.com/visuals/team-positioning?season=2026&teamId="+c+"&batSide="+side+"&venue=home&shift=0&firstBase=0",{waitUntil:"domcontentloaded"});
      await p.waitForFunction(()=>document.querySelectorAll("#svg-1 #contourChart path").length>25);
      const values=await p.locator("select.ddl").evaluateAll(es=>es.map(e=>e.value));
      if(values.join()!==["2026",c,side,"0","home","0"].join())throw Error(values);
      const coords=await p.evaluate(centers);
      if(coords.length!==7||!coords.flat().every(Number.isFinite))throw Error("No coordinates");
      fs.writeFileSync(dest,JSON.stringify(coords));
      console.log(side,c,coords[4]);
    }catch(e){console.error(c,e.message.slice(0,100))}
   }
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
