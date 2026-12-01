import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'
function runtime({ cookie = '', fetchImpl } = {}) {
 const cookies = new Map(cookie.split(';').filter(Boolean).map(s => s.trim().split('=')))
 const requests = [], redirects = []
 let cleaned
 const document = {}
 Object.defineProperty(document,'cookie',{get:()=>[...cookies].map(([k,v])=>k+'='+v).join('; '),set:line=>{const [pair,...flags]=line.split(';');const [k,...v]=pair.split('=');if(flags.some(f=>f.trim()==='Max-Age=0'))cookies.delete(k);else cookies.set(k,v.join('='))}})
 const location = { href:'https://module.test/path',protocol:'https:',assign:value=>redirects.push(String(value)) }
 const code=fs.readFileSync(new URL('../templates/integrate/shell-session.js',import.meta.url),'utf8').replace('import.meta.env',JSON.stringify({VITE_MFE_SHELL_URL:'https://shell.test',VITE_MFE_BACKEND_URL:'https://api.test'})).replaceAll('export ','')+'\n;({bootstrap,getAccessToken,refresh,logout,login})'
 const api=vm.runInNewContext(code,{document,window:{location},location,URL,history:{state:null,replaceState:(_s,_t,url)=>{cleaned=url}},fetch:async(url,opts)=>{requests.push({url,opts});return fetchImpl?fetchImpl(url,opts):{ok:true,json:async()=>({data:{access_token:'refreshed'}})}}})
 return {api,cookies,requests,redirects,location,get cleaned(){return cleaned}}
}
test('uses Shell cookie without login or extra token store',async()=>{const r=runtime({cookie:'access_token=existing'});assert.equal(await r.api.bootstrap(),true);assert.equal(await r.api.getAccessToken(),'existing');assert.equal(r.requests.length,0);assert.equal(r.redirects.length,0)})
test('concurrent refresh deduplicates and never calls business auth',async()=>{const r=runtime();assert.deepEqual(await Promise.all([r.api.getAccessToken(),r.api.getAccessToken()]),['refreshed','refreshed']);assert.equal(r.requests.length,1);assert.equal(r.requests[0].url,'https://api.test/auth/refresh');assert.equal(r.requests[0].opts.credentials,'include')})
test('callback tokens are removed from URL, refresh retained for local callback',async()=>{const r=runtime();r.location.href='https://module.test/path?access_token=callback&refresh_token=refresh&filter=1';await r.api.bootstrap();assert.equal(r.cleaned,'/path?filter=1');assert.equal(r.cookies.get('refresh_token'),'refresh')})
test('failed refresh redirects only to configured Shell login',async()=>{const r=runtime({fetchImpl:async()=>({ok:false})});assert.equal(await r.api.bootstrap(),false);const u=new URL(r.redirects[0]);assert.equal(u.origin,'https://shell.test');assert.equal(u.pathname,'/login');assert.equal(u.searchParams.get('returnUrl'),'https://module.test/path')})
test('logout revokes Shell session and clears local credentials even on errors',async()=>{const r=runtime({cookie:'access_token=existing; refresh_token=secret',fetchImpl:async()=>{throw Error('offline')}});await assert.rejects(r.api.logout());assert.equal(r.requests[0].url,'https://api.test/auth/logout');assert.equal(r.cookies.has('access_token'),false);assert.equal(r.cookies.has('refresh_token'),false);assert.equal(r.redirects.length,1)})
