"use strict";
// Exercise full trade state with generated, role-qualified profiles in a local Chrome context.
const launch=require("./qa_browser.cjs");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await launch();
  try{
    const p=await browser.newPage({viewport:{width:390,height:850},colorScheme:"dark"});
    p.setDefaultTimeout(15000);
    await p.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{value:undefined}));
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await p.goto((process.env.BT_TEST_BASE||"http://127.0.0.1:53325/")+"#trade");
    // Navigation can finish before the trade route has loaded its valuation inputs.
    await p.getByLabel("Team 1",{exact:true}).waitFor();
    assert(await p.evaluate(()=>!snapshot.peerAssets),"Trade form appeared before valuations loaded");
    const [a,b,name]=await p.evaluate(()=>{
      const terms=snapshot.office.terms;
      const tradeable=players.filter(q=>q.org&&q.discoverable&&!q.free&&q.level==="MLB");
      for(const q of tradeable){
        const t=terms[q.id];
        if(!t?.fixed||t.restriction||!(t.pv>0))continue;
        const asset=p=>Office.asset(p,terms,{season:snapshot.season});
        if(!(asset(q)?.value>5&&asset(q).value<40))continue;
        for(const id of Object.keys(orgs)){
          if(q.org===Number(id))continue;
          const proposal=Office.proposals([id,q.org],[[],[q]],players,asset,terms,{});
          if(proposal.options.length===3)return [id,String(q.org),q.name];
        }
      }
      throw Error("Need a fixture with a guaranteed contract and three return types");
    });
    await p.selectOption('[aria-label="Team 1"]',a);
    await p.selectOption('[aria-label="Team 2"]',b);
    await p.locator(".fanGrid input[type=search]").last().fill(name);
    await p.locator(".fanGrid .fanHits button").filter({hasText:name}).first().click();
    const build=p.locator(".returnBuilder summary").first(),option=p.locator(".returnOption button");
    await build.click();
    await option.nth(2).waitFor();
    assert.equal(await option.count(),3);
    for(const width of [320,390,768,1380]){
      await p.setViewportSize({width,height:850});
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"overflow at "+width);
    }
    for(let i=0;i<3;i++){
      await option.nth(i).click();
      assert.equal(await p.locator(".incentive").count(),2);
      await p.getByText("Undo suggested return",{exact:true}).click();
      assert.equal(await p.locator(".fanGrid .officeBreak").count(),1);
      await build.click();
    }
    await p.locator(".returnBuilder details details summary").click();
    await p.locator(".returnBuilder").getByText("Add to deal",{exact:true}).first().click();
    assert.equal(await p.locator(".incentive").count(),2);
    await p.getByText("Undo suggested return",{exact:true}).click();
    const contract=p.locator(".fanGrid .fanCard").last().locator(".officeBreak summary").first();
    await contract.click();
    const retention=p.getByLabel("Retain base pay for "+name,{exact:true});
    await retention.selectOption("50");
    assert.match(await contract.innerText(),/50% retained/);
    await build.click();
    await option.first().click();
    assert.equal(await p.locator(".incentive").filter({hasText:"Fixed pay retained"}).count(),2);
    await p.getByText("Copy trade link",{exact:true}).click();
    const link=await p.getByLabel("Trade link",{exact:true}).inputValue();
    const remote=await browser.newPage();
    remote.setDefaultTimeout(15000);
    remote.on("pageerror",e=>errors.push(e.message));
    await remote.goto(link);
    await remote.getByText("Shared proposal",{exact:false}).waitFor();
    assert.deepEqual(await remote.locator(".incentive").allInnerTexts(),await p.locator(".incentive").allInnerTexts());
    assert.equal(await remote.getByText("Load saved trade",{exact:false}).count(),0);
    for(const bad of [link.replace("%7E50","%7E200"),link.replace("a="+a,"a="+b),link.replace(/day=[^&]+/,"day=1900-01-01")]){
      assert.notEqual(bad,link);
      await remote.goto(bad);
      await remote.getByText("No shared trade was loaded.",{exact:false}).waitFor();
      assert(remote.url().endsWith("#trade"));
    }
    await p.getByText("Save trade",{exact:true}).click();
    await p.reload();
    await p.getByText("Load saved trade",{exact:false}).click();
    assert.match(await contract.innerText(),/50% retained/);
    await p.getByText("Clear packages",{exact:true}).click();
    assert.equal(await p.locator(".returnBuilder").count(),0);
    await p.evaluate(()=>{
      const state=JSON.parse(localStorage.getItem("bt.fans.v1"));
      state.deal.scenarios={[state.deal.players[0][0]]:{years:21,war:2,pay:12}};
      localStorage.setItem("bt.fans.v1",JSON.stringify(state));
    });
    await p.reload();
    await p.getByText("Saved trade unavailable",{exact:false}).waitFor();
    assert.equal(await p.getByText("Load saved trade",{exact:false}).count(),0);
    await p.getByRole("button",{name:"Forget trade"}).click();
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("bt.fans.v1")).deal),undefined);
    assert.deepEqual(errors,[]);
    console.log("Three packages, undo, four widths, retained salary, save and restore passed.");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
