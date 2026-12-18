# Frankfurter SDK for TypeScript

I used the [Frankfurter v2 API](https://frankfurter.dev) to check a small but easy-to-miss detail. How does a client look up a euro–real exchange rate when two routes take the currency pair in different places?

For one rate, the currencies belong in the path. For a list, the API expects a plural `quotes` filter. In TypeScript I can use the same `{ base, quote, date }` object for both. The [route tests](scripts/check-rate-routes.cjs) show the HTTP requests the client builds.

I generated this unofficial client from the [OpenAPI specification](.sdk/def/frankfurter-openapi.json) with [Voxgig SDKGen](https://github.com/voxgig/sdkgen). I maintain it independently of Frankfurter and Voxgig.

## Run the checks

Use Node.js 24 and npm from a source checkout. The package is unpublished.

```sh
git clone https://github.com/MauricioTaguchi/frankfurter-sdk.git
cd frankfurter-sdk
npm ci --prefix ts
npm test --prefix ts
node scripts/quickstart-offline.cjs
node --test "scripts/check-*.cjs" scripts/rate-regression.cjs
```

After installation the checks work offline. They use synthetic responses to verify currency pairs, provider filters and error handling. A separate test installs the local package in a temporary application and compiles the TypeScript examples.

## Quickstart

In an application with the [local package installed](ts/README.md#install), this example requests one historical rate. The public API returns the number of Brazilian reais per euro for the requested date.

```ts
import { FrankfurterSDK } from '@mauriciotaguchi/frankfurter-sdk'

const client = new FrankfurterSDK()
const pair = { base: 'EUR', quote: 'BRL', date: '2026-10-01' }
const rate = await client.Rate().load(pair)
console.log(rate.data())
```

To try the same query directly from this checkout, run `node scripts/smoke-live.cjs` with internet access. It compares the single rate with the filtered list, reads the currency catalogue and checks how the API handles an invalid code. The [first-run guide](QUICKSTART.md) explains the expected output and failure cases.

## Project notes

- [TypeScript guide](ts/README.md) and [reference](ts/REFERENCE.md) for currencies, providers, rates and coverage.
- [My original evaluation](REPORT.md) covers a route the model missed and what I could verify with real requests.
- [Rebuild and verification](VERIFICATION.md) records the toolchain, specification checksum and first measurements.
- [Contributing](CONTRIBUTING.md) explains which files to edit and how to test a change.

[MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Report a security issue](SECURITY.md)
