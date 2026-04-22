const path = require('path')
const webpack = require('webpack')
const HtmlWebpackPlugin = require('html-webpack-plugin')
const ModuleFederationPlugin = require('webpack/lib/container/ModuleFederationPlugin')

const mfePort = Number(process.env.MFE_PORT || __MFE_PORT__)

function createSharedConfig() {
  return {
    react: {
      singleton: true,
      strictVersion: false,
      import: false,
      requiredVersion: false,
    },
    'react-dom': {
      singleton: true,
      strictVersion: false,
      import: false,
      requiredVersion: false,
    },
    'react-router-dom': {
      singleton: true,
      strictVersion: false,
      import: false,
      requiredVersion: false,
    },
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
      'process.env.PREVIEW_SHELL_FRAME': JSON.stringify(
        process.env.PREVIEW_SHELL_FRAME || 'true',
      ),
      'process.env.REACT_APP_BACKEND_URL': JSON.stringify(
        process.env.REACT_APP_BACKEND_URL || 'http://localhost:4000',
      ),
      'process.env.REACT_APP_SHELL_URL': JSON.stringify(
        process.env.REACT_APP_SHELL_URL || 'http://localhost:6978',
      ),
    }),
    new ModuleFederationPlugin({
      name: '__MFE_SCOPE__',
      filename: 'remoteEntry.js',
      exposes: {
        './App': './src/App',
      },
      remotes: {
        shell: `shell@${process.env.REACT_APP_SHELL_URL || 'http://localhost:6978'}/remoteEntry.js`,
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
