import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SDK, stdutil } from '..'
import { Point, Spec, Operation, Result } from '../dist/types'
import { mediaHeaders, rawBody, readStream } from '../dist/utility/MediaUtility'

test('query, header and cookie parameters stay out of the body and replace defaults', () => {
  const sdk = new SDK({ headers: { Cookie: 'currency=USD; theme=dark', 'X-Region': 'old' } })
  const point = new Point({
    args: {
      query: [{ name: 'quote', orig: 'quotes' }],
      header: [{ name: 'region', orig: 'X-Region' }],
      cookie: [{ name: 'currency' }, { name: 'prefs' }],
    },
    transform: { req: '`reqdata`' },
  })
  const ctx = stdutil.makeContext({
    point, reqmatch: { quote: 'BRL', region: 'BR', currency: 'BRL' },
    reqdata: { region: 'BR', currency: 'BRL', prefs: { view: 'a b' }, amount: 12 },
  }, sdk._rootctx)
  const headers = stdutil.prepareHeaders(ctx)
  assert.equal(headers.cookie, 'theme=dark; currency=BRL; view=a%20b')
  assert.equal(headers['x-region'], 'BR')
  assert.deepEqual(stdutil.prepareQuery(ctx), { quotes: 'BRL' })
  assert.deepEqual(stdutil.transformRequest(ctx), { amount: 12 })
})

test('media negotiation keeps custom headers and preserves UTF-8 and binary chunks', async () => {
  const point = { response: { kind: 'raw', media: 'application/x-ndjson',
    alternatives: [{ media: 'application/json' }] }, body: { kind: 'raw', media: 'text/csv' } }
  assert.deepEqual(mediaHeaders(point, { 'Content-Type': 'application/problem+json' }),
    { accept: 'application/x-ndjson, application/json', 'content-type': 'text/csv' })
  assert.deepEqual(mediaHeaders(point, { Accept: 'text/plain', 'Content-Type': 'text/plain' }),
    { Accept: 'text/plain', 'Content-Type': 'text/plain' })
  async function* content() {
    yield 'cotação'
    yield new Uint8Array([44]).buffer
    yield new Uint8Array([48, 49, 10]).subarray(1)
  }
  const stream = rawBody({ $body: content() })
  assert.equal(new TextDecoder().decode(await readStream(stream)), 'cotação,1\n')
})

test('the structure view returns independent records for repeated rate observations', () => {
  const { condense, condenseview, expand } = stdutil.struct
  const usd = { quote: 'USD', rate: 1.09 }
  const rows = { EUR: [usd, { ...usd }], missing: null }
  const packed = condense(rows)
  const view = condenseview(packed)
  assert.deepEqual(view.keys(), ['EUR', 'missing'])
  assert.deepEqual(view.get('EUR.0'), usd)
  const rates = view.at('EUR')
  assert.equal(rates.size(), 2)
  assert.equal(rates.has('2'), false)
  assert.equal(rates.at('1').exists(), true)
  assert.equal(rates.at('0').ref(), rates.at('1').ref())
  rates.value()[0].rate = 9
  assert.deepEqual(expand(packed), rows)
})

test('ambiguous paths report missing parameters instead of selecting an unrelated route', () => {
  const sdk = new SDK()
  const ctx = stdutil.makeContext({ spec: new Spec({}), result: new Result({}) }, sdk._rootctx)
  ctx.op = new Operation({ name: 'load', input: 'match', entity: 'lookup', points: [
    new Point({ parts: ['providers', '{provider}', 'rates'], select: { exist: ['provider'] } }),
    new Point({ parts: ['currency', '{id}'], select: { exist: ['id'] } }),
  ] })
  const result = stdutil.makePoint(ctx)
  assert.ok(result instanceof Error)
  assert.match(result.message, /missing: id/)
})

test('a client with a server variable resolves only the provided instance', async () => {
  const client = new SDK({ base: 'https://{region}.example.test', server: { region: 'eu' } })
  const request = await client.prepare({ path: '/currencies' })
  assert.ok(!(request instanceof Error))
  assert.equal(new URL(request.url).host, 'eu.example.test')
  assert.throws(() => new SDK({ base: 'https://{region}.example.test' }), /region/)
  const local = client.tester()
  const rates = local.Rate()
  rates.match({ quote: 'BRL' })
  assert.equal(rates.match().quote, 'BRL')
  assert.equal(rates.make().match().quote, undefined)
})
