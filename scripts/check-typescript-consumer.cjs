'use strict'

const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { test } = require('node:test')

test('the installed package type-checks the guide in a clean ESM application', () => {
  const sdk = join(__dirname, '..', 'ts')
  const app = mkdtempSync(join(tmpdir(), 'frankfurter-consumer-'))
  try {
    writeFileSync(join(app, 'package.json'), JSON.stringify({ private: true, type: 'module' }))
    execFileSync('npm', [
      'install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', sdk,
    ], { cwd: app })
    const guide = readFileSync(join(sdk, 'README.md'), 'utf8')
    const files = Array.from(guide.matchAll(/```ts\n([\s\S]*?)```/g), ([, code], i) => {
      const file = 'example-' + i + '.ts'
      writeFileSync(join(app, file), code)
      return file
    })
    assert.ok(files.length > 0, 'No TypeScript examples in the guide')
    execFileSync(process.execPath, [
      join(sdk, 'node_modules/typescript/bin/tsc'), '--noEmit', '--strict',
      '--target', 'ES2022', '--module', 'nodenext', ...files,
    ], { cwd: app, stdio: 'inherit' })
    // A local installation links the built checkout, including its devDependencies.
    // The packed library must also declare the types its public declarations use.
    assert.ok(require('../ts/package.json').dependencies['@types/node'])
  } finally {
    rmSync(app, { recursive: true, force: true })
  }
})
