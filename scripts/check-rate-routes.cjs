'use strict'

const assert = require('node:assert/strict')
const { test } = require('node:test')
const { existsSync } = require('node:fs')
const { join } = require('node:path')
const { FrankfurterSDK } = require('../ts')

test('the checkout includes both tests for each entity', () => {
  for (const entity of ['Coverage', 'Currency', 'Provider', 'Rate']) {
    for (const kind of ['Entity', 'Direct']) {
      const file = join('ts/test/entity', entity.toLowerCase(), entity + kind + '.test.ts')
      assert.ok(existsSync(join(__dirname, '..', file)), 'Missing ' + file)
    }
  }
})

test('the pair uses a path for load and a plural quotes filter for list', async () => {
  const match = { base: 'EUR', quote: 'BRL', date: '2026-10-01' }
  const row = { ...match, rate: 5.25 } // Synthetic response for the transport test.
  const requests = []
  const client = new FrankfurterSDK({
    system: {
      async fetch(url, options) {
        const { pathname, searchParams } = new URL(url)
        requests.push({ method: options.method, pathname, query: Object.fromEntries(searchParams) })
        return Response.json(pathname === '/v2/rates' ? [row] : row)
      },
    },
  })

  const rate = await client.Rate().load(match)
  const rates = await client.Rate().list(match)
  assert.deepEqual(requests, [
    { method: 'GET', pathname: '/v2/rate/EUR/BRL', query: { date: match.date } },
    { method: 'GET', pathname: '/v2/rates', query: { base: 'EUR', quotes: 'BRL', date: match.date } },
  ])
  assert.deepEqual(rate.data(), row)
  assert.deepEqual(rates.map(item => item.data()), [row])
})
