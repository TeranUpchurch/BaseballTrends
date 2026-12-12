const {chromium}=require("../data/qa/node_modules/playwright-core");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try{
 const p=await browser.newPage({viewport:{width:1300,height:900}});
 const errors=[];
 p.on("pageerror",e=>{errors.push(e.message);console.error(e.message,e.stack?.slice(0,230))});
 p.setDefaultTimeout(12000);
 const url=process.argv.includes("--live")?"https://baseballtrends.pages.dev/":"http://127.0.0.1:53324/";
 await p.goto(url+"#home/136");await p.waitForSelector(".fanHero");
 const go=async view=>{await p.goto(url+"#"+view);await p.waitForFunction(v=>document.body.dataset.section===v,view)};
 await p.getByText("+ Follow team",{exact:true}).click();
 await p.locator(".fanRow button").first().click();
 await p.getByText("Open watchlists").click();
 assert.equal(await p.locator(".fanRow").count(),1);
 await p.fill('[placeholder="New list name"]',"Targets");await p.getByText("Create list").click();
 await p.fill(".fanCard input[type=search]","Ohtani");await p.locator(".fanHits button").first().click();
 assert.match(await p.innerText(".fanRow"),/Ohtani/);
 await p.reload();await p.selectOption('[aria-label=Watchlist]',"0");
 assert.match(await p.innerText(".fanRow"),/Ohtani/);
 await go("home");await p.waitForSelector(".fanHero");
 await p.locator(".fanHero button").last().click();
 await p.selectOption('[aria-label="Team 2"]',"111");
 for(const col of [0,1])await p.locator(".fanGrid .fanCard").nth(col).getByText("+ Add").first().click();
 assert.equal(await p.locator(".fanStats").count(),2);
 await p.getByText("Save trade",{exact:true}).click();
 await p.reload();
 await p.getByText("Load saved trade",{exact:false}).click();
 assert.equal(await p.locator(".fanStats").count(),2);
 await p.getByText("Clear packages").click();
 assert.equal(await p.locator(".fanStats").count(),0);
 await p.setViewportSize({width:360,height:800});
 for(const route of ["trade","watch","home","market"]){
 await go(route);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route);
 }
 assert.deepEqual(errors,[]);
 console.log("Fan tools passed");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
