"use strict";
// Local, optional checks only. Keep browsers and output outside tracked sources.
const path=require("node:path");
process.env.PLAYWRIGHT_BROWSERS_PATH=process.env.BT_TEST_BROWSERS_PATH||path.resolve(__dirname,"../data/qa/browsers");
const {chromium,firefox,webkit}=require("../data/qa/node_modules/playwright-core");
module.exports=function launch(){
  switch(process.env.BT_TEST_BROWSER||"chrome"){
    case "chrome":return chromium.launch({channel:"chrome"});
    case "firefox":return firefox.launch();
    case "webkit":return webkit.launch();
    default:throw Error("Use chrome, firefox or webkit for BT_TEST_BROWSER");
  }
};
// An empty profile path asks Playwright to create and remove a temporary directory.
module.exports.cachedWebKit=options=>webkit.launchPersistentContext("",options);
