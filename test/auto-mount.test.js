import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { parse } from '@babel/parser'
import { integrate } from '../src/integrate.js'
function project(files, extra = {}) {
 const root = fs.mkdtempSync(path.join(os.tmpdir(),'mfe-auto-'))
 fs.writeFileSync(path.join(root,'package.json'),JSON.stringify({name:'mod-auto-app',dependencies:{react:'19.3.0','react-dom':'19.3.0','react-router':'7.18.4',...extra},scripts:{dev:'vite --mode api',build:'vite build'}}))
 for (const [file,content]of Object.entries(files)) {fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});fs.writeFileSync(path.join(root,file),content)}
 return root
}
for (const [name,files,expected] of [
 ['modern aliased createRoot',{'src/main.tsx':"import { createRoot as root } from 'react-dom/client'; import App from './App'; import './style.css'; const app = root(document.getElementById('root')!); app.render(<App />);"},'src/main.tsx'],
 ['async bootstrap',{'src/main.tsx':"import {createRoot} from 'react-dom/client'; import App from './App'; async function bootstrap(){ const root=createRoot(document.getElementById('root')!); await Promise.resolve(); root.render(<App/>); } void bootstrap();"},'src/main.tsx'],
 ['forwarded webpack entry',{'src/index.ts':"import('./bootstrap')",'src/bootstrap.tsx':"import {createRoot} from 'react-dom/client'; import App from './App'; createRoot(document.getElementById('root')!).render(<App/>);"},'src/bootstrap.tsx'],
 ['legacy ReactDOM',{'src/index.jsx':"import ReactDOM from 'react-dom'; import App from './App'; ReactDOM.render(<App/>,document.getElementById('root'));"},'src/index.jsx'],
]) test('automatic mount: '+name,async()=>{
 const root=project(files)
 try {
  await integrate(['--dir',root,'--dry-run'])
  assert.equal(fs.existsSync(path.join(root,'.mfe')),false)
  await integrate(['--dir',root])
  const config=JSON.parse(fs.readFileSync(path.join(root,'.mfe/config.json')))
  assert.equal(config.scope,'auto-app');assert.equal(config.envMode,'api');assert.equal(config.automaticEntry,expected)
  assert.equal(config.entry,'./.mfe/auto-mount.tsx')
  const generated=fs.readFileSync(path.join(root,'.mfe/auto-mount.tsx'),'utf8')
  parse(generated,{sourceType:'module',plugins:['jsx','typescript']})
  if(name==='async bootstrap')assert.match(generated,/await bootstrap\(\)/)
  if(name==='legacy ReactDOM')assert.match(generated,/unmountComponentAtNode\(__mfeTarget\)/)
  for(const[file,content]of Object.entries(files))assert.equal(fs.readFileSync(path.join(root,file),'utf8'),content)
  await integrate(['--dir',root]);await integrate(['--dir',root,'--rollback'])
  assert.ok(!fs.existsSync(path.join(root,'.mfe/auto-mount.tsx')))
 }finally{fs.rmSync(root,{recursive:true,force:true})}
})
test('multiple roots reject atomically; no dummy mount file',async()=>{
 const root=project({'src/main.jsx':"import {createRoot} from 'react-dom/client'; createRoot(a).render(<div/>); createRoot(b).render(<div/>);"})
 try {await assert.rejects(integrate(['--dir',root]),/đúng một React root/);assert.ok(!fs.existsSync(path.join(root,'.mfe')))}finally{fs.rmSync(root,{recursive:true,force:true})}
})
test('root element lookup and guard use the mount target, including a non-root id',async()=>{
 const root=project({'src/main.tsx':"import {createRoot} from 'react-dom/client'; const element=document.getElementById('app')!; if(!element) throw Error('missing'); createRoot(element).render(<div/>);"})
 try {await integrate(['--dir',root]);const c=JSON.parse(fs.readFileSync(path.join(root,'.mfe/config.json')));assert.equal(c.rootId,'app');assert.match(fs.readFileSync(path.join(root,'.mfe/auto-mount.tsx'),'utf8'),/const element = __mfeTarget/)}finally{fs.rmSync(root,{recursive:true,force:true})}
})
