const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.transformer = {
  ...config.transformer,
  assetPlugins: [...config.transformer.assetPlugins, require.resolve('./scripts/webAssetPaths.js')],
};

module.exports = config;
