const path = require('path')
const webpack = require('webpack')
const HtmlWebpackPlugin = require('html-webpack-plugin')
const ModuleFederationPlugin = require('webpack/lib/container/ModuleFederationPlugin')
const deps = require('./package.json').dependencies

const isStandalone = process.env.STANDALONE === 'true'
const mfePort = Number(process.env.MFE_PORT || __MFE_PORT__)

function createSharedConfig() {
  const baseStandaloneShared = {
    singleton: true,
    strictVersion: false,
  }

  const hostOnlyShared = {
    singleton: true,
    strictVersion: false,
    import: false,
    requiredVersion: false,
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
  }
}

module.exports = {
  entry: './src/index.js',
  output: {
    publicPath: `http://localhost:${mfePort}/`,
    path: path.resolve(__dirname, 'dist'),
    clean: true,
  },
  resolve: {
    extensions: ['.js', '.jsx'],
    alias: {
      ...(isStandalone
        ? {
            'shell/useAuth': path.resolve(__dirname, 'src/__mocks__/shell/useAuth.js'),
            'shell/api': path.resolve(__dirname, 'src/__mocks__/shell/api.js'),
            'shell/eventBus': path.resolve(__dirname, 'src/__mocks__/shell/eventBus.js'),
            'shell/errorReporter': path.resolve(
              __dirname,
              'src/__mocks__/shell/errorReporter.js',
            ),
          }
        : {}),
    },
  },
  module: {
    rules: [
      {
        test: /\.(js|jsx)$/,
        use: 'babel-loader',
        exclude: /node_modules/,
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader', 'postcss-loader'],
      },
    ],
  },
  plugins: [
    new webpack.DefinePlugin({
      'process.env.STANDALONE': JSON.stringify(process.env.STANDALONE || 'false'),
      'process.env.PREVIEW_SHELL_FRAME': JSON.stringify(
        process.env.PREVIEW_SHELL_FRAME || 'true',
      ),
      'process.env.REACT_APP_BACKEND_URL': JSON.stringify(
        process.env.REACT_APP_BACKEND_URL || 'http://localhost:4000',
      ),
      'process.env.REACT_APP_SHELL_URL': JSON.stringify(
        process.env.REACT_APP_SHELL_URL || 'http://localhost:3000',
      ),
    }),
    new ModuleFederationPlugin({
      name: '__MFE_SCOPE__',
      filename: 'remoteEntry.js',
      exposes: {
        './App': './src/App',
      },
      remotes: {
        shell: `shell@${process.env.REACT_APP_SHELL_URL || 'http://localhost:3000'}/remoteEntry.js`,
      },
      shared: createSharedConfig(),
    }),
    new HtmlWebpackPlugin({
      template: './public/index.html',
    }),
  ],
  devServer: {
    port: mfePort,
    headers: { 'Access-Control-Allow-Origin': '*' },
    historyApiFallback: true,
  },
}
