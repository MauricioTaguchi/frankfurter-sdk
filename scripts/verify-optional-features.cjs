'use strict'

const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { cpSync, globSync, mkdtempSync, rmSync, symlinkSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { basename, join, relative, resolve } = require('node:path')
const { run } = require('node:test')

const root = resolve(__dirname, '..')
const features = 'validate,timeout,retry,netsim,ratelimit,cost,cache'

// Keep both the model changes and their generated output outside the checkout.
function buildVariant(dir) {
  const sdk = join(dir, '.sdk')
  const ts = join(dir, 'ts')
  cpSync(join(root, '.sdk'), sdk, {
    recursive: true,
    filter: path => !['node_modules', 'dist', 'dist-test'].includes(basename(path)) &&
      !/\.local(\.|$)|\.tsbuildinfo$/.test(basename(path)),
  })
  const npm = (cwd, ...args) => execFileSync('npm', ['run', ...args], {
    cwd, stdio: 'inherit', env: { ...process.env, npm_config_offline: 'true' },
  })

  symlinkSync(join(root, '.sdk/node_modules'), join(sdk, 'node_modules'), 'junction')
  npm(sdk, 'add-feature', '--', features)
  npm(sdk, 'generate')
  symlinkSync(join(root, 'ts/node_modules'), join(ts, 'node_modules'), 'junction')
  npm(ts, 'build')
}

// A skipped test also emits test:pass. Track the actual test names separately
// so deleting a gated test from the second build cannot produce a green run.
async function suite(dir) {
  const cwd = join(dir, 'ts')
  const files = globSync('dist-test/**/*.test.js', { cwd }).map(path => join(cwd, path))
  assert(files.length, 'Build the TypeScript tests first')
  const passed = new Set()
  const skipped = new Set()
  let costs, summary
  for await (const { type, data } of run({ cwd, files, concurrency: 1 })) {
    if (type === 'test:fail') console.error(data.name, data.details.error)
    if (type === 'test:pass' && data.details.type === 'test') {
      const key = relative(cwd, data.file) + ' / ' + data.name
      if (data.skip) skipped.add(key)
      else if (!data.todo) passed.add(key)
    }
    if (type === 'test:diagnostic' && data.message.startsWith('feature.cost: ran')) {
      console.log(data.message)
      costs = data.message.match(/ran (\d+) of (\d+) case/)
    }
    if (type === 'test:summary' && !data.file) summary = data
  }
  assert(summary?.success, 'Generated tests failed')
  console.log(summary.counts)
  assert.equal(summary.counts.todo, 0)
  assert.equal(summary.counts.skipped, skipped.size)
  return { passed, skipped, costs }
}

async function main() {
  process.env.FRANKFURTER_TEST_LIVE = 'FALSE'
  const baseline = await suite(root)
  const dir = mkdtempSync(join(tmpdir(), 'frankfurter-features-'))
  try {
    buildVariant(dir)
    const variant = await suite(dir)
    assert.deepEqual([...variant.skipped], [], 'Optional tests still skipped')
    assert(variant.costs && Number(variant.costs[1]) > 0, 'Missing cost cases')
    assert.equal(variant.costs[1], variant.costs[2], 'Incomplete cost corpus')
    for (const name of baseline.skipped) {
      assert(variant.passed.has(name), 'Missing optional test: ' + name)
      console.log('Passed in optional build:', name)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
