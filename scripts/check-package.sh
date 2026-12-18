#!/usr/bin/env bash
# Build first. Exercise the real tarball without importing the source checkout.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/ts/dist-test" "$work/scripts"
tar -xzf "${1:?Pass the .tgz produced by npm pack}" -C "$work/ts" --strip-components=1

cp "$root"/scripts/{quickstart-offline,check-smoke,smoke-live,rate-regression}.cjs "$work/scripts/"
cp "$root"/ts/dist-test/{contracts,transport-contract}.test.js "$work/ts/dist-test/"
cd "$work"
node - <<'JS'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const pkg = require('./ts/package.json')
assert.equal(pkg.name, '@mauriciotaguchi/frankfurter-sdk')
if (process.env.CHECK_VERSION) assert.equal(pkg.version, process.env.CHECK_VERSION)
assert.ok(fs.statSync('./ts/' + pkg.types).isFile())
assert.equal(typeof require('./ts').FrankfurterSDK, 'function')
JS
node scripts/quickstart-offline.cjs
node --test scripts/check-smoke.cjs scripts/rate-regression.cjs ts/dist-test/*.test.js
