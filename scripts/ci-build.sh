#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

RUN_EAS=false
EAS_PLATFORM="android"

usage() {
  cat <<'EOF'
Usage: scripts/ci-build.sh [--eas-local] [--platform android|ios]

Default: smoke path (npm ci, typecheck, lint, tests, expo export) — no secrets required.

With --eas-local and EXPO_TOKEN set, also runs:
  eas build --local --profile preview --platform <android|ios>
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --eas-local)
      RUN_EAS=true
      shift
      ;;
    --platform)
      EAS_PLATFORM="${2:-}"
      shift 2
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ "$EAS_PLATFORM" != "android" && "$EAS_PLATFORM" != "ios" ]]; then
  echo "Invalid platform: $EAS_PLATFORM (use android or ios)" >&2
  exit 1
fi

echo "==> npm ci"
npm ci

echo "==> typecheck"
npm run typecheck

echo "==> lint"
npm run lint

if node -e "const s=require('./package.json').scripts; process.exit(s&&s.test?0:1)"; then
  echo "==> test"
  npm test
fi

echo "==> expo export (smoke bundle)"
npx expo export --platform android

if [[ "$RUN_EAS" == true ]]; then
  if [[ -z "${EXPO_TOKEN:-}" ]]; then
    echo "EXPO_TOKEN is required for --eas-local" >&2
    exit 1
  fi
  echo "==> eas local preview build ($EAS_PLATFORM)"
  npx eas-cli build --local --profile preview --platform "$EAS_PLATFORM" --non-interactive
fi

echo "CI build finished successfully."