import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { integrate, inspectProject } from '../src/integrate.js'
const fixture = deps => {
 const root = fs.mkdtempSync(path.join(os.tmpdir(),'mfe-integrate-'))
 fs.writeFileSync(path.join(root,'package.json'),JSON.stringify({name:'existing',type:'module',scripts:{dev:'existing dev',build:'existing build'},dependencies:{react:'18.3.1','react-dom':'18.3.1',...deps}}))
 fs.mkdirSync(path.join(root,'src')); fs.writeFileSync(path.join(root,'src/mount.jsx'),'export function mount() { return () => {} }')
 return root
}
for (const [bundler,deps] of [['vite',{vite:'6.0.0','react-router':'7.0.0'}],['webpack',{webpack:'5.97.1','react-router-dom':'6.30.0'}],['cra',{'react-scripts':'5.0.1','react-router-dom':'5.3.4'}]]) {
 test('preserves '+bundler+' project, previews, repeats, refuses changed rollback, restores',async()=>{
  const root=fixture(deps), before=fs.readFileSync(path.join(root,'package.json'),'utf8')
  const args=['--dir',root,'--scope','existing','--entry','src/mount.jsx','--port','9300']
  try {
   assert.equal(inspectProject(root).bundler,bundler)
   await integrate([...args,'--dry-run']);assert.equal(fs.existsSync(path.join(root,'.mfe')),false)
   await integrate(args);await integrate(args)
   const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json')))
   assert.equal(pkg.dependencies.react,'18.3.1');assert.equal(pkg.scripts.build,'existing build');assert.equal(pkg.scripts.dev,pkg.scripts['mfe:dev']);assert.equal(pkg.scripts['dev:original'],'existing dev')
   const generated=path.join(root,'.mfe/exposed.jsx'), original=fs.readFileSync(generated)
   fs.appendFileSync(generated,'\n// user changed\n')
   await assert.rejects(integrate(['--dir',root,'--rollback']),/File đã thay đổi/)
   assert.ok(fs.existsSync(path.join(root,'.mfe/webpack.config.cjs')))
   fs.writeFileSync(generated,original)
   await integrate(['--dir',root,'--rollback'])
   assert.equal(fs.readFileSync(path.join(root,'package.json'),'utf8'),before)
   assert.equal(fs.existsSync(path.join(root,'.mfe/webpack.config.cjs')),false)
  }finally{fs.rmSync(root,{recursive:true,force:true})}
 })
}
test('Next and invalid prefix fail without writes',async()=>{
 const root=fixture({next:'15.0.0'})
 try {await assert.rejects(integrate(['--dir',root,'--scope','x','--entry','src/mount.jsx']),/Next.js/);assert.ok(!fs.existsSync(path.join(root,'.mfe')))}finally{fs.rmSync(root,{recursive:true,force:true})}
})

test('infers original Vite port and upgrades without losing original rollback data',async()=>{
 const root=fixture({vite:'6.0.0'})
 const before=fs.readFileSync(path.join(root,'package.json'),'utf8')
 try {
  fs.writeFileSync(path.join(root,'vite.config.ts'),'export default { server: { port: 5199 } }')
  const args=['--dir',root,'--scope','existing','--entry','src/mount.jsx']
  await integrate([...args,'--port','9310'])
  await integrate([...args,'--upgrade','--dry-run'])
  assert.equal(JSON.parse(fs.readFileSync(path.join(root,'.mfe/config.json'))).port,9310)
  await integrate([...args,'--upgrade','--port','5199'])
  const config=JSON.parse(fs.readFileSync(path.join(root,'.mfe/config.json')))
  assert.equal(config.port,5199)
  assert.ok(fs.existsSync(path.join(root,'.mfe/standalone.js')))
  await integrate(['--dir',root,'--rollback'])
  assert.equal(fs.readFileSync(path.join(root,'package.json'),'utf8'),before)
 }finally {fs.rmSync(root,{recursive:true,force:true})}
})
