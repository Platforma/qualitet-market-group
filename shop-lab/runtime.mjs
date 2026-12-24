import {readFileSync,readdirSync,writeFileSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
const base=".cloudflare/output/v1/workers/default/bundle/";
const modules=readdirSync(base,{recursive:true}).filter(s=>/\.(mjs|js)$/.test(s)).map(s=>'(name = "' + s + '", esModule = embed "' + base + s + '")');
const tests=`import worker from "./${JSON.parse(readFileSync(base+"../worker.config.json","utf8")).manifest.mainModule}";
export default { async test(controller,env,ctx){
  for(const [path,status] of [["/",200],["/api/public/company",200],["/api/public/catalog",503],["/api/public/test-orders",404]]){
    const res=await worker.fetch(new Request("https://shop-qualitetmarket.org"+path),env,ctx);
    if(res.status!==status)throw Error(path+" returned "+res.status);
    const body=await res.text();
    if(path==="/"&&!body.includes("Qualitet Shop"))throw Error("Missing Shop");
    if(status!==404&&path!=="/"&&!JSON.parse(body))throw Error("Missing JSON");
    console.log(path,status);
  }
}};`;
const file="runtime-test.capnp";
writeFileSync(file,'using Workerd = import "/workerd/workerd.capnp";\nconst config :Workerd.Config = (services = [(name = "shop",worker = (compatibilityDate = "2026-12-16",modules = [(name = "test.mjs", esModule = '+JSON.stringify(tests)+'),'+modules.join(",")+']))]);');
try {
  const result=spawnSync("node_modules/.bin/workerd",["test",file],{stdio:"inherit",timeout:30000});
  process.exitCode=result.status??1;
} finally {rmSync(file,{force:true})}
