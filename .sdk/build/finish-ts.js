// Project-specific output runs after the model build, outside the shared target templates.
const { copyFileSync, readFileSync, writeFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { paths } = require('../def/frankfurter-openapi.json')

const root = resolve(__dirname, '../..')
for (const [guide, file] of [['project', 'README.md'], ['typescript', 'ts/README.md']]) {
  copyFileSync(resolve(__dirname, '../tm/guides', guide + '.md'), resolve(root, file))
}

// Release the tested archive instead of rebuilding in the publishing job.
copyFileSync(resolve(__dirname, '../tm/publish-ts.yml'), resolve(root, '.github/workflows/publish-ts.yml'))

// The default ignore pattern also hides ts/test/entity/coverage from Git.
const ignore = resolve(root, 'ts/.gitignore')
writeFileSync(ignore, readFileSync(ignore, 'utf8').replace(/^coverage\/$/m, '/coverage/'))

// Use concrete path values from the pinned API definition in the reference examples.
function parameter(route, name) {
  const field = paths[route].get.parameters.find(p => p.in === 'path' && p.name === name)
  const value = field?.schema?.example
  if (typeof value !== 'string') throw new Error('Missing example for ' + route + ' ' + name)
  return JSON.stringify(value)
}

const reference = resolve(root, 'ts/REFERENCE.md')
const pair = '/rate/{base}/{quote}'
const entries = readFileSync(reference, 'utf8')
  .replace("id: 'currency_id'", "id: " + parameter('/currency/{code}', 'code'))
  .replace("id: 'provider_id'", "id: " + parameter('/providers/{provider}', 'provider'))
  .replace("base: 'base', quote: 'quote'", 'base: ' + parameter(pair, 'base') + ', quote: ' + parameter(pair, 'quote'))
writeFileSync(reference, entries)

// The newly tracked Coverage suites include indented empty lines in the stock templates.
for (const suite of ['CoverageDirect', 'CoverageEntity']) {
  const test = resolve(root, 'ts/test/entity/coverage', suite + '.test.ts')
  const source = readFileSync(test, 'utf8').replace(/[ \t]+$/gm, '').trimEnd()
  writeFileSync(test, source + '\n')
}
