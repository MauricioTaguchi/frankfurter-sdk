'use strict'

// From a built checkout, run node --test scripts/rate-regression.cjs.
// All responses are synthetic. No request reaches the public API.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { FrankfurterSDK } = require('../ts')

const pair = { base: 'EUR', quote: 'BRL', date: '2026-10-01' }
const row = { ...pair, rate: 5.25 }

function fixture(...responses) {
  const requests = []
  const client = new FrankfurterSDK({
    system: {
      async fetch(url, options) {
        const { pathname, searchParams } = new URL(url)
        requests.push({ method: options.method, pathname, query: Object.fromEntries(searchParams) })
        return responses.shift()
      },
    },
  })
  return { rates: client.Rate(), requests }
}

test('a second valid load replaces the first rate on the same entity', async () => {
  const next = { ...pair, quote: 'USD' }
  const usd = { ...next, rate: 1.09 }
  const { rates } = fixture(Response.json(row), Response.json(usd))
  assert.deepEqual((await rates.load(pair)).data(), row)
  assert.deepEqual((await rates.load(next)).data(), usd)
})

test('a 200 null body must reject instead of returning the previous pair', async () => {
  const { rates, requests } = fixture(Response.json(row), Response.json(null))
  assert.deepEqual((await rates.load(pair)).data(), row)
  const result = await rates.load({ ...pair, quote: 'USD' }).then(
    entity => entity.data(),
    error => error,
  )
  assert.equal(requests[1].pathname, '/v2/rate/EUR/USD')
  assert.ok(result instanceof Error, 'Expected rejection for EUR/USD, got ' + JSON.stringify(result))
})

for (const operation of ['load', 'list']) {
  const list = operation === 'list'
  const path = list ? '/rates' : '/rate/EUR/BRL'
  const query = list ? { base: pair.base, quotes: pair.quote, date: pair.date } : { date: pair.date }
  const payload = list ? [row] : row

  test(operation + ' without a provider uses the default route after a provider 404', async () => {
    const { rates, requests } = fixture(
      Response.json({ message: 'Unknown provider' }, { status: 404 }),
      Response.json(payload),
    )
    await assert.rejects(rates[operation]({ ...pair, provider: 'BOGUS' }), { status: 404 })
    assert.deepEqual(rates.match(), {})
    await rates[operation](pair)
    assert.deepEqual(requests, [
      { method: 'GET', pathname: '/v2/providers/BOGUS' + path, query },
      { method: 'GET', pathname: '/v2' + path, query },
    ])
  })

  // The model maps the API's comma-separated providers filter to "provider".
  // See .sdk/model/entity/rate.aontu and components.parameters.providers in OpenAPI.
  test(operation + ' sends multiple providers in the query on the blended route', async () => {
    const { rates, requests } = fixture(Response.json(payload))
    await rates[operation]({ ...pair, provider: 'ECB,TCMB' })
    assert.deepEqual(requests, [
      { method: 'GET', pathname: '/v2' + path, query: { ...query, providers: 'ECB,TCMB' } },
    ])
  })
}

test('a previous successful provider lookup does not narrow the next request', async () => {
  const { rates, requests } = fixture(Response.json(row), Response.json([row]))
  await rates.load({ ...pair, provider: 'ECB' })
  await rates.list(pair)
  assert.deepEqual(requests.map(r => r.pathname), ['/v2/providers/ECB/rate/EUR/BRL', '/v2/rates'])
})

test('invalid rate records cannot replace the last successful match or data', async () => {
  const bad = [
    {}, [], { ...row, rate: 0 }, { ...row, rate: '5.25' }, { ...row, base: null },
    { ...row, quote: '' }, { ...row, date: '2026-02-30' }, { ...row, providers: [null] },
  ]
  const { rates } = fixture(Response.json(row), ...bad.map(value => Response.json(value)))
  await rates.load(pair)
  for (const value of bad) {
    await assert.rejects(rates.load({ ...pair, quote: 'USD' }),
      { code: 'response_shape_invalid' }, JSON.stringify(value))
    assert.deepEqual(rates.data(), row)
    assert.deepEqual(rates.match(), pair)
  }
})

test('a list can be empty but cannot hide an error object or a malformed row', async () => {
  const invalid = [
    Response.json(null), Response.json({ message: 'invalid' }),
    Response.json([row, { ...row, rate: -1 }]), new Response(null, { status: 204 }),
  ]
  const { rates } = fixture(Response.json([]), ...invalid)
  assert.deepEqual(await rates.list(pair), [])
  for (const response of invalid) {
    await assert.rejects(rates.list(pair), { code: 'response_shape_invalid', status: response.status })
  }
})

test('direct keeps the JSON error response and includes the HTTP error', async () => {
  const body = { message: 'Invalid currency' }
  const client = new FrankfurterSDK({
    system: { fetch: async () => Response.json(body, { status: 422 }) },
  })
  const result = await client.direct({ path: '/rate/EUR/INVALID' })
  assert.equal(result.ok, false)
  assert.equal(result.status, 422)
  assert.deepEqual(result.data, body)
  assert.equal(result.err?.code, 'request_status')
})

test('valid expanded rates retain the provider observations', async () => {
  const providers = [
    { key: 'ECB', date: pair.date, rate: 5.25 },
    { key: 'TCMB', date: pair.date, rate: 6.1, excluded: true },
  ]
  const expanded = { ...row, providers }
  const { rates } = fixture(Response.json([expanded]))
  const result = await rates.list({ ...pair, expand: 'providers' })
  assert.deepEqual(result[0].data(), expanded)
})
