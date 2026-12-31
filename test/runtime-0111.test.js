import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
test('module template delegates gateway discovery to runtime 0.1.11', () => {
  const read = file => readFileSync(new URL('../templates/mfe-module-base/' + file, import.meta.url), 'utf8')
  assert.match(JSON.parse(read('package.json')).dependencies['@dnu/mfe-shell-runtime'], /#shell-runtime-v0\.1\.11$/)
  assert.match(read('webpack.config.js'), /withShellRuntime\(module.exports\)/)
  assert.match(read('src/lib/api.ts'), /fetchPreview\(url, init\)/)
  assert.match(read('src/lib/api.ts'), /export \{ getCurrentAccessToken \}/)
})
