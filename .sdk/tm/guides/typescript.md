# Frankfurter TypeScript client

Use `Rate().load()` for a single observation and `Rate().list()` for a series or several currencies. Both return entities. Call `.data()` on each one to read the record.

## Install

This package is available from the [repository](https://github.com/MauricioTaguchi/frankfurter-sdk) only. From the repository root, build with Node.js 24 and check the client before installing it in an application.

```sh
npm ci --prefix ts
npm test --prefix ts
```

From your application directory, run `npm install /absolute/path/to/frankfurter-sdk/ts`, replacing the path with the directory you built. The package exports CommonJS and TypeScript declarations. It includes the Node.js types used in those declarations.

## Compare two requests

The examples use an async function or a module that supports top-level await. This one makes two public requests. Both ask for the same historical observation.

```ts
import { FrankfurterSDK } from '@mauriciotaguchi/frankfurter-sdk'

const client = new FrankfurterSDK()
const pair = { base: 'EUR', quote: 'BRL', date: '2026-10-01' }
const one = await client.Rate().load(pair)
const rows = await client.Rate().list(pair)
console.log(one.data(), rows.map(row => row.data()))
```

| TypeScript call | HTTP request |
| --- | --- |
| `Rate().load(pair)` | `GET /v2/rate/EUR/BRL?date=2026-10-01` |
| `Rate().list(pair)` | `GET /v2/rates?base=EUR&date=2026-10-01&quotes=BRL` |

Keep `quote` singular in both calls. The client renames it for the list request. For a date range, pass `from` and `to` to `list()` instead of `date`. Invalid dates and reversed ranges fail before the request is sent.

Use `rates.list(rates.match())` to repeat a list request. The saved filters use the SDK names `quote` and `provider`. To switch to `load()`, pass one `base`, one `quote` and, optionally, `date` and `provider`. The list filters `from`, `to`, `group` and `expand` fail with `rate_list_filter` before a single-rate request is sent.

## Choose a provider

Use `provider: 'ECB'` to read a single provider's data. For a blend, pass a comma-separated string such as `provider: 'ECB,TCMB'`. Both `load()` and `list()` send the blend as a `providers` query parameter. Omit `provider` to use the default feed, even if the previous call on that entity selected one.

Pass both currencies to every `Rate().load()`. A missing pair fails with `rate_pair_required` before a request leaves the client. A new call never borrows a currency from a previous result.

The client checks each returned pair and its observation date. When a market closes for a holiday, Frankfurter may carry forward an earlier rate. A date later than the requested day or range end is invalid. Compare `data().date` with the requested date if you need a same-day observation.

A successful `load()` updates the entity in place. Call `.data()` before reusing it if you want to keep the first record. A failed request leaves the last successful data and match intact. The client rejects an empty or malformed rate record with `response_shape_invalid`. An empty array is a valid list.

For concurrent requests create a separate entity per call, for example `Promise.all(pairs.map(pair => client.Rate().load(pair)))`. A second `load()` or `list()` on an entity with a pending request fails with `entity_busy`. You can reuse that entity once the first request settles.

## Try a currency list offline

The mock starts empty. Here the only currency is the one supplied to the test client.

```ts
import { FrankfurterSDK } from '@mauriciotaguchi/frankfurter-sdk'

const client = FrankfurterSDK.test({
  entity: { currency: { BRL: { id: 'BRL', iso_code: 'BRL', name: 'Brazilian real' } } },
})
const currencies = await client.Currency().list()
console.log(currencies.map(item => item.data().iso_code))
```

## Inspect the URL without sending a request

```ts
import { FrankfurterSDK } from '@mauriciotaguchi/frankfurter-sdk'

const client = new FrankfurterSDK()
const request = await client.prepare({
  path: '/rate/{base}/{quote}',
  params: { base: 'EUR', quote: 'BRL' },
  query: { date: '2026-10-01' },
})
console.log(request.url)
```

For a raw HTTP response, `direct()` takes the same arguments and sends the request. Check `result.ok` before reading `result.data`. On HTTP errors, `result.err` describes the failure and `result.data` retains any JSON response. A network failure can leave `result.status` undefined. Entity operations throw by default.

## Other lookups

| Question | Call |
| --- | --- |
| Which currencies are listed? | `client.Currency().list()` |
| What does the API return for the real? | `client.Currency().load({ id: 'BRL' })` |
| Which institutions publish rates? | `client.Provider().list()` |
| Which dates are available for a pair? | `client.Coverage().load({ base: 'EUR', quote: 'BRL' })` |

See the [reference](REFERENCE.md) for field names and the [offline checks](../QUICKSTART.md) for a runnable example. This independent SDK uses the Frankfurter v2 specification and [Voxgig SDKGen](https://github.com/voxgig/sdkgen).
