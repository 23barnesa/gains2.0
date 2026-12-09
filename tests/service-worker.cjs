const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
test("worker installs the complete 3.0 shell and serves it offline",async()=>{
  const handlers={},deleted=[],entries=new Map(),scope="https://example.test/gains2.0/";
  const cache={addAll:async paths=>{for(const p of paths){
    const file=p==="./"?"index.html":p.split("?")[0].replace("./","");
    assert.ok(fs.existsSync("docs/"+file),file);entries.set(new URL(p,scope).href,file);
  }},match:async key=>entries.get(new URL(key.url||key,scope).href)};
  const caches={open:async()=>cache,keys:async()=>["unrelated","gainlog-v2.6.3","gainlog-v3.0.0"],delete:async k=>deleted.push(k)};
  const self={registration:{scope},location:new URL(scope),clients:{claim(){}},addEventListener:(n,fn)=>handlers[n]=fn};
  vm.runInNewContext(fs.readFileSync("docs/service-worker.js","utf8"),{self,caches,URL,fetch:()=>{throw Error("offline");}});
  for(const type of ["install","activate"]){let pending;handlers[type]({waitUntil:p=>pending=p});await pending;}
  assert.deepEqual(deleted,["gainlog-v2.6.3"]);
  const html=fs.readFileSync("docs/index.html","utf8");
  const assets=[...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map(m=>m[1]);
  for(const asset of assets)assert.ok(entries.has(new URL(asset,scope).href),asset);
  for(const [url,mode,expected] of [[scope,"navigate","index.html"],[scope+"library.js?v=3.0.0","cors","library.js"]]){
    let pending;handlers.fetch({request:{method:"GET",url,mode},respondWith:p=>pending=p});
    assert.equal(await pending,expected);
  }
});
