/** True only for `expo export --platform web`, never for a phone bundle (`export:embed`). */
function isWebExport(argv) {
  if (!argv.includes('export')) return false;
  const platforms = argv.flatMap((arg, i) => {
    if (arg === '--platform' || arg === '-p') return [argv[i + 1]];
    return arg.startsWith('--platform=') ? [arg.slice('--platform='.length)] : [];
  });
  return platforms.length > 0 && platforms.every((p) => p === 'web');
}

module.exports = { isWebExport };
