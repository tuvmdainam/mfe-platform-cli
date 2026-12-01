const fs = require('node:fs')
const path = require('node:path')
const webpack = require('webpack')
const { ModuleFederationPlugin } = webpack.container
const root = path.resolve(__dirname, '..')
const config = require('./config.json')
const pkg = require(path.join(root, 'package.json'))
// Emit the project's HTML with the standalone entry. Both modes use the same server.
class StandaloneHtmlPlugin {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap('StandaloneHtmlPlugin', compilation => {
      compilation.hooks.processAssets.tap({ name: 'StandaloneHtmlPlugin', stage: webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL }, () => {
        if (config.automaticEntryHash) {
          const original = path.join(root, config.automaticEntry)
          compilation.fileDependencies.add(original)
          if (require('node:crypto').createHash('sha256').update(fs.readFileSync(original)).digest('hex') !== config.automaticEntryHash) throw new Error('Bootstrap gốc đã thay đổi; chạy mfe integrate --upgrade để tự sinh lại adapter.')
        }
        const source = [path.join(root, 'index.html'), path.join(root, 'public/index.html')].find(file => fs.existsSync(file))
        let html = source ? fs.readFileSync(source, 'utf8') : '<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="' + (config.rootId || 'root') + '"></div></body></html>'
        html = html.replace(/<script\b[^>]*\bsrc=["'][^"']+["'][^>]*>[\s\S]*?<\/script>/gi, '')
        const scripts = compilation.entrypoints.get('standalone').getFiles().filter(file => file.endsWith('.js')).map(file => '<script defer src="/' + file + '"></script>').join('')
        html = html.replace(/<\/body>/i, scripts + '</body>')
        compilation.emitAsset('index.html', new webpack.sources.RawSource(html))
      })
    })
  }
}
module.exports = (_env = {}, argv = {}) => {
  const dev = argv.mode !== 'production'
  const mode = _env.profile || config.envMode
  const env = {}
  for (const name of ['.env', '.env.local', '.env.' + mode, '.env.' + mode + '.local']) {
    const file = path.join(root, name)
    if (fs.existsSync(file)) Object.assign(env, require('dotenv').parse(fs.readFileSync(file)))
  }
  Object.assign(env, process.env)
  const publicEnv = Object.fromEntries(Object.entries(env).filter(([key]) => /^(VITE_|REACT_APP_)/.test(key)))
  if (Object.keys(publicEnv).some(key => /TOKEN|SECRET|PASSWORD|PRIVATE|DATABASE|MONGO|POSTGRES/i.test(key))) throw Error('Không đưa credential vào biến môi trường frontend.')
  const postcss = (pkg.devDependencies?.tailwindcss || pkg.dependencies?.tailwindcss || '').match(/\b4\./) ? { postcssOptions: { plugins: [require('@tailwindcss/postcss')()] } } : {}
  return {
    context: root, mode: dev ? 'development' : 'production', entry: { standalone: path.join(__dirname, 'standalone.js') },
    output: { path: path.join(root, config.output), publicPath: 'auto', uniqueName: config.scope, clean: true, filename: '[name].[contenthash].js' },
    resolve: { extensions: ['.tsx', '.ts', '.jsx', '.js', '.json'], alias: { '@': path.join(root, 'src'), '__MFE_MOUNT_ENTRY__': path.resolve(root, config.entry) } },
    module: { rules: [
      { test: /\.[jt]sx?$/, exclude: /node_modules/, use: { loader: 'babel-loader', options: { babelrc: false, configFile: false, plugins: [path.join(__dirname, 'react-adapter-plugin.cjs')], presets: [['@babel/preset-env', { targets: 'defaults' }], ['@babel/preset-react', { runtime: 'automatic' }], '@babel/preset-typescript'] } } },
      { test: /\.css$/, oneOf: [
        { resourceQuery: /inline/, use: [{ loader: 'css-loader', options: { exportType: 'string' } }, { loader: 'postcss-loader', options: postcss }] },
        { use: [path.join(__dirname, 'style-loader.cjs'), { loader: 'css-loader', options: { modules: { auto: true, namedExport: false } } }, { loader: 'postcss-loader', options: postcss }] },
      ] },
      { test: /\.(png|jpe?g|gif|svg|woff2?|ttf|webp)$/, type: 'asset/resource' },
    ] },
    plugins: [new StandaloneHtmlPlugin(), new webpack.DefinePlugin({ 'import.meta.env': '(' + JSON.stringify({ ...publicEnv, VITE_MFE_ENABLED: 'true', BASE_URL: '/', MODE: mode, DEV: dev, PROD: !dev }) + ')', ...Object.fromEntries(Object.entries(publicEnv).map(([key, value]) => ['process.env.' + key, JSON.stringify(value)])) }),
      new ModuleFederationPlugin({ name: config.scope, library: { type: 'global', name: config.scope }, filename: 'remoteEntry.js', exposes: { './App': path.join(__dirname, 'exposed.jsx') }, shared: { 'mfe-host-react': { import: false, shareKey: 'react', singleton: true, requiredVersion: false } } }),
    ],
    devServer: { port: config.port, host: '0.0.0.0', allowedHosts: 'all', headers: { 'Access-Control-Allow-Origin': '*' }, historyApiFallback: { index: '/index.html' }, hot: false, static: fs.existsSync(path.join(root, 'public')) ? { directory: path.join(root, 'public') } : false },
    optimization: { runtimeChunk: false, splitChunks: false, minimize: !dev },
    devtool: dev ? 'source-map' : false,
  }
}
