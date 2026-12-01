const fs = require('fs')
const path = require('path')
const HtmlWebpackPlugin = require('html-webpack-plugin')
const Dotenv = require('dotenv-webpack')
const ModuleFederationPlugin = require('webpack/lib/container/ModuleFederationPlugin')
const deps = require('./package.json').dependencies

const DEFAULT_MFE_PORT = __MFE_PORT__
const DEFAULT_SHELL_PORT = 6978

const ensureTrailingSlash = (value = '') => {
  const normalized = String(value || '').trim()
  if (!normalized) return ''
  return normalized.endsWith('/') ? normalized : `${normalized}/`
}

const normalizeProtocol = (value = '') => {
  const normalized = String(value || '').trim().toLowerCase()
  if (normalized === 'https' || normalized === 'https:') return 'https:'
  return 'http:'
}

const normalizeHost = (value = '') => {
  const normalized = String(value || '').trim()
  return normalized || 'localhost'
}

const normalizePort = (value, fallback) => {
  const parsed = Number(value)
  if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
    return String(parsed)
  }
  return String(fallback)
}

const toBaseUrl = ({ protocol, host, port }) => `${protocol}//${host}:${port}`

const loadDotEnv = (envPath) => {
  if (!fs.existsSync(envPath)) return

  const raw = fs.readFileSync(envPath, 'utf8')
  raw
    .split(/\r?\n/)
    .forEach((line) => {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) return

      const eqIndex = trimmed.indexOf('=')
      if (eqIndex <= 0) return

      const key = trimmed.slice(0, eqIndex).trim()
      const value = trimmed.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, '')
      if (!key) return
      if (process.env[key] === undefined) {
        process.env[key] = value
      }
    })
}

loadDotEnv(path.resolve(__dirname, '.env'))

module.exports = (env, argv) => {
  const isDev = argv.mode !== 'production'
  const isStandalone = process.env.STANDALONE === 'true'
  const appProtocol = normalizeProtocol(process.env.APP_PROTOCOL)
  const appHost = normalizeHost(process.env.APP_HOST)
  const mfePort = normalizePort(process.env.MFE_PORT, DEFAULT_MFE_PORT)
  const shellPort = normalizePort(process.env.SHELL_PORT, DEFAULT_SHELL_PORT)

  const defaultPublicUrl = ensureTrailingSlash(
    toBaseUrl({ protocol: appProtocol, host: appHost, port: mfePort }),
  )
  const defaultShellUrl = toBaseUrl({
    protocol: appProtocol,
    host: appHost,
    port: shellPort,
  })

  const createSharedConfig = () => {
    const baseStandaloneShared = {
      singleton: true,
      strictVersion: false,
      eager: false,
    }

    const hostOnlyShared = {
      singleton: true,
      strictVersion: false,
      eager: false,
      import: false,
      requiredVersion: false,
    }

    const reactQueryShared = {
      singleton: true,
      strictVersion: false,
      eager: false,
    }

    return {
      react: isStandalone
        ? { ...baseStandaloneShared, requiredVersion: deps.react }
        : hostOnlyShared,
      'react-dom': isStandalone
        ? { ...baseStandaloneShared, requiredVersion: deps['react-dom'] }
        : hostOnlyShared,
      'react-router-dom': isStandalone
        ? { ...baseStandaloneShared, requiredVersion: deps['react-router-dom'] }
        : hostOnlyShared,
      '@tanstack/react-query': isStandalone
        ? { ...reactQueryShared, requiredVersion: deps['@tanstack/react-query'] }
        : hostOnlyShared,
    }
  }

  const explicitPublicUrl = ensureTrailingSlash(process.env.PUBLIC_URL)
  const fallbackPublicUrl = isDev ? defaultPublicUrl : '/'
  const resolvedPublicUrl = explicitPublicUrl || fallbackPublicUrl
  // Federated mode should resolve chunk URL from actual remoteEntry URL.
  // Standalone mode keeps explicit URL for direct local run.
  const resolvedPublicPath = isStandalone ? resolvedPublicUrl : 'auto'
  const shellRemoteBaseUrl = ensureTrailingSlash(
    process.env.REACT_APP_SHELL_URL || process.env.SHELL_URL || defaultShellUrl,
  )
  let wsClientConfig

  try {
    const parsed = new URL(resolvedPublicUrl)
    wsClientConfig = {
      webSocketURL: {
        protocol: parsed.protocol === 'https:' ? 'wss' : 'ws',
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? '443' : '80'),
        pathname: '/ws',
      },
    }
  } catch {
    wsClientConfig = undefined
  }

  return {
    // Standalone chạy index.ts để tự bootstrap toàn bộ app.
    // Federated chạy entry side-effect free để tránh inject CSS/global runtime ngoài ý muốn.
    entry: isStandalone ? './src/index.ts' : './src/federated.ts',
    mode: isDev ? 'development' : 'production',
    devtool: isDev ? 'source-map' : false,
    output: {
      publicPath: resolvedPublicPath,
      path: path.resolve(__dirname, 'dist'),
      filename: '[name].[contenthash].js',
      uniqueName: '__MFE_SCOPE__',
      clean: true,
    },
    resolve: {
      extensions: ['.ts', '.tsx', '.js', '.jsx'],
      modules: [
        path.resolve(__dirname, 'node_modules'),
        path.resolve(__dirname, '../shell-app/node_modules'),
        'node_modules',
      ],
    },
    module: {
      rules: [
        {
          test: /\.(ts|tsx|js|jsx)$/,
          use: 'babel-loader',
          exclude: /node_modules/,
        },
        {
          test: /\.css$/,
          oneOf: [
            {
              include: /node_modules/,
              use: ['style-loader', 'css-loader'],
            },
            {
              exclude: /node_modules/,
              use: ['style-loader', 'css-loader', 'postcss-loader'],
            },
          ],
        },
      ],
    },
    plugins: [
      new Dotenv({ systemvars: true }),
      new ModuleFederationPlugin({
        name: '__MFE_SCOPE__',
        library: {
          type: 'global',
          name: '__MFE_SCOPE__',
        },
        filename: 'remoteEntry.js',
        exposes: {
          './App': './src/App',
        },
        remotes: isStandalone ? {} : {
          shell: `shell@${shellRemoteBaseUrl}remoteEntry.js`,
        },
        shared: {
          ...createSharedConfig(),
          'react/jsx-runtime': { ...createSharedConfig().react },
          'react/jsx-dev-runtime': { ...createSharedConfig().react },
        },
      }),
      new HtmlWebpackPlugin({
        template: './public/index.html',
      }),
    ],
    devServer: {
      port: Number(mfePort),
      host: '0.0.0.0',
      allowedHosts: 'all',
      headers: { 'Access-Control-Allow-Origin': '*' },
      historyApiFallback: true,
      hot: true,
      client: wsClientConfig,
    },
    optimization: {
      runtimeChunk: false,
      splitChunks: false,
    },
  }
}

module.exports = require('@dnu/mfe-shell-runtime/webpack').withShellRuntime(module.exports)
