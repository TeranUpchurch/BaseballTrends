// Local integration fixture for a generated Worker export. The database stays off the web root.
import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";

const site=resolve("data/qa/site");
const worker=(await import(pathToFileURL(site+"/dist/server/index.js"))).default;
const db=new DatabaseSync("data/qa/activity.sqlite");
if(!db.prepare("SELECT name FROM sqlite_master WHERE name='daily_activity'").get()){
  db.exec(readFileSync(site+"/drizzle/0000_daily_activity.sql","utf8"));
}
if(process.argv.includes("--report")){
  console.table(db.prepare("SELECT * FROM daily_activity ORDER BY day_utc DESC LIMIT 31").all());
  db.close();
}else{
  const origin="http://127.0.0.1:53325";
  const types={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json"};
  const assets=new Set(JSON.parse(readFileSync(site+"/public-files.json","utf8")));
  const ASSETS={
    fetch(request){
      const path=new URL(request.url).pathname;
      const name=path==="/"?"index.html":path.slice(1);
      if(!/^[a-zA-Z0-9_.-]+$/.test(name)||!assets.has("client/"+name))return new Response(null,{status:404});
      const type=types[name.split(".").at(-1)]||"text/plain";
      return new Response(readFileSync(site+"/dist/client/"+name),{headers:{"Content-Type":type+"; charset=utf-8"}});
    }
  };
  createServer(async(req,res)=>{
    try{
      if(req.headers.host!=="127.0.0.1:53325"||!req.url.startsWith("/")||req.headers["transfer-encoding"]){
        res.writeHead(400).end();return;
      }
      const request=new Request(origin+req.url,{method:req.method,headers:req.headers});
      const response=await worker.fetch(request,{DB:db,ASSETS});
      res.writeHead(response.status,Object.fromEntries(response.headers)).end(Buffer.from(await response.arrayBuffer()));
    }catch{res.writeHead(500).end();}
  }).listen(53325,"127.0.0.1",()=>console.log(origin));
}
