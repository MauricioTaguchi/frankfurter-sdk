# Checking EUR/BRL from a source checkout

The TypeScript package is unpublished. Start in the repository root with Node.js 24. The client needs no API key.

## Build and run the offline checks

```sh
npm ci --prefix ts
npm test --prefix ts
node scripts/quickstart-offline.cjs
node --test "scripts/check-*.cjs" scripts/rate-regression.cjs
```

The first command downloads locked dependencies. The test command compiles the package into `ts/dist` and runs its suite. The offline example then checks an empty currency list and a single synthetic BRL record. It fails if the client calls `fetch`.

```text
PASS: empty mock, seeded BRL record and zero network calls.
```

The route tests cover a different problem. They exercise the HTTP code with an in-memory response and inspect the path and query string. This catches a client that sends `quote` where the API expects `quotes`, even if both calls return the same test data.

The regression tests reuse an entity after a failed lookup, check single and multiple provider routes, and reject malformed responses. A separate test installs the local package in a temporary ES module application and compiles the guide examples with strict TypeScript checks. The API check also runs against synthetic responses so that a different base or date fails even when the numbers agree.

## Check a request before sending it

This command prints the URL without contacting Frankfurter.

```sh
node --input-type=module <<'JS'
import { FrankfurterSDK } from './ts/dist/FrankfurterSDK.js'

const client = new FrankfurterSDK()
const request = await client.prepare({
  path: '/rate/{base}/{quote}',
  params: { base: 'EUR', quote: 'BRL' },
  query: { date: '2026-10-01' },
})
console.log(request.url)
JS
```

Expected URL: `https://api.frankfurter.dev/v2/rate/EUR/BRL?date=2026-10-01`.

## Compare the historical rate with the live service

For the optional network check, run the following command from the same directory.

```sh
node scripts/smoke-live.cjs
```

It requests the EUR/BRL rate for 1 October 2026 and checks that the filtered list contains exactly one matching rate. It also checks for a nonempty currency catalogue and an error on an invalid currency code. The script makes four read-only requests. It deliberately avoids hard-coding the exchange rate or the number of currencies available.

If Node cannot find `ts/dist/FrankfurterSDK.js`, rebuild with `npm run build --prefix ts`. If the network check fails, compare the URL and status with the offline results before changing the client. The [verification notes](VERIFICATION.md) record the original run.
