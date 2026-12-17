/**
 * Metro asset plugin. Exports put dependency assets (icon fonts, router images) under
 * `assets/node_modules/`, and the static host does not upload folders named node_modules,
 * so those files were missing on the web site. This renames the folder in exported paths.
 * Dev server URLs (`unstable_path`) map to real files and are left alone.
 */
module.exports = function renameNodeModulesAssetDir(asset) {
  const [base, exportPath] = asset.httpServerLocation.split('?export_path=');
  if (exportPath === undefined) return asset;
  const renamed = exportPath.replace(/\/node_modules(?=\/|$)/g, '/vendor_modules');
  return { ...asset, httpServerLocation: `${base}?export_path=${renamed}` };
};
