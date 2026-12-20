const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../src/components/public-catalog.tsx'),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const states=[];let cursor=0,effect,requested;
const react={useState(initial){const i=cursor++;if(!(i in states))states[i]=initial;return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v;}];},useEffect(fn){effect=fn;}};
const jsx=(type,props)=>({type,props});
const mod={exports:{}};
global.location={search:'?q=TEST'};
global.fetch=async url=>{requested=url;return {ok:true,json:async()=>({products:[{id:'a',name:'TEST ONLY',description:'',priceGrosze:1234}]})};};
new Function('require','module','exports',code)(n=>n==='react'?react:n==='react/jsx-runtime'?{jsx,jsxs:jsx}:require(n),mod,mod.exports);
function render(){cursor=0;return mod.exports.default();}
function buttons(n,out=[]){if(Array.isArray(n))n.forEach(v=>buttons(v,out));else if(n&&typeof n==='object'){if(n.type==='button')out.push(n);buttons(n.props?.children,out);}return out;}
function content(n){if(Array.isArray(n))return n.map(content).join('');if(n&&typeof n==='object')return content(n.props?.children);return String(n??'');}
(async()=>{
  render();const cleanup=effect();await new Promise(setImmediate);
  assert.equal(requested,'/api/public/catalog?q=TEST');
  let tree=render();assert.equal(buttons(tree).length,1);
  buttons(tree)[0].props.onClick();buttons(render())[0].props.onClick();
  tree=render();assert.equal(states[1].a,2);assert.ok(content(tree).includes('24,68'));
  buttons(tree)[1].props.onClick();assert.equal(states[1].a,1);
  buttons(render())[1].props.onClick();assert.equal(states[1].a,0);
  for(let i=0;i<101;i++)buttons(render())[0].props.onClick();
  assert.equal(states[1].a,99);
  cleanup();
  console.log('PASS cart component: search request, add, remove, total, quantity limit; mocked hooks/fetch, not browser');
})().catch(e=>{console.error(e);process.exitCode=1;});
