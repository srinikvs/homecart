const { getDefaultConfig } = require('expo/metro-config');

const { isWebExport } = require('./scripts/isWebExport.js');

const config = getDefaultConfig(__dirname);

// Website only. In a phone build the app would look for its icon font in a folder that
// does not exist, and every icon (checkboxes included) would be blank.
if (isWebExport(process.argv)) {
  config.transformer = {
    ...config.transformer,
    assetPlugins: [...config.transformer.assetPlugins, require.resolve('./scripts/webAssetPaths.js')],
  };
}

module.exports = config;
