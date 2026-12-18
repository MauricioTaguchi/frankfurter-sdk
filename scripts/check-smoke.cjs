'use strict'

const assert = require('node:assert/strict')
const { test } = require('node:test')
const { FrankfurterSDK } = require('../ts')
const { checkApi } = require('./smoke-live.cjs')

function runWithListRow(fields) {
  const row = { base: 'EUR', quote: 'BRL', date: '2026-10-01', rate: 5.25 }
  const client = new FrankfurterSDK({
    system: {
      async fetch(url) {
        switch (new URL(url).pathname) {
          case '/v2/rate/EUR/BRL': return Response.json(row)
          case '/v2/rates': return Response.json([{ ...row, ...fields }])
          case '/v2/currencies': return Response.json([{ iso_code: 'BRL', name: 'Brazilian real' }])
          case '/v2/rate/INVALID/BRL': return Response.json({ message: 'Invalid' }, { status: 422 })
          default: throw new Error('Unexpected request ' + url)
        }
      },
    },
  })
  return checkApi(client)
}

test('the API check accepts two matching observations', async () => {
  const result = await runWithListRow({})
  assert.equal(result.listCount, 1)
  assert.equal(result.invalidStatus, 422)
})

test('matching values cannot hide a different base or observation date', async () => {
  await assert.rejects(runWithListRow({ base: 'USD' }), { code: 'response_shape_invalid', status: 200 })
  await assert.rejects(runWithListRow({ date: '2026-09-30' }), { code: 'ERR_ASSERTION', actual: '2026-09-30' })
})
