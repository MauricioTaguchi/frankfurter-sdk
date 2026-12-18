# Reproduce the SDK and checks

Use Node.js 24 or later. No API key is required. This repository does not contain credentials.

## Use the existing SDK

Start with [QUICKSTART.md](QUICKSTART.md) to install from source, compile, run the offline example and optionally run the separate live check. Consuming the checked-in SDK does not require regeneration. The package is not published by these verification workflows.

## Versions used for the original scaffold

| Component | Version |
| --- | --- |
| Node.js | 24.19.0 |
| @voxgig/create-sdkgen | 0.30.7 |
| @voxgig/sdkgen | 4.34.7 |
| @voxgig/apidef | 8.25.2 |
| @voxgig/model | 12.0.1 |
| @voxgig/docgen | 0.30.1 |
| aontu | 0.76.0 |

The committed lockfiles capture the installed dependency versions.

## Original scaffold command

The official specification is preserved at `.sdk/def/frankfurter-openapi.json`.

```sh
npm exec --yes --package=@voxgig/create-sdkgen@0.30.7 -- \
  create-sdkgen frankfurter -d ./frankfurter-openapi.json \
  -o ./frankfurter-sdk -t ts -f test
```

SHA-256 of the specification:
`2f3e6a4012b8461401e462237ef4f5122fd6cf71b766db948fe86fd696745fe4`.

## Regenerate and verify from this checkout

Run the following from the repository root after installing the dependencies. Generation rewrites the TypeScript target. Make sure any work on the generator is saved first.

```sh
npm ci --prefix .sdk
npm run generate --prefix .sdk
npm ci --prefix ts
npm test --prefix ts
node scripts/quickstart-offline.cjs
node --test "scripts/check-*.cjs" scripts/rate-regression.cjs
node scripts/verify-optional-features.cjs
```

### What the offline suites cover

With Node.js 24.22.3 and npm 11.19.1, the checked-in SDK passed 237 of 249 tests. The other 12 exercise modules absent from this build. The last command above records the skipped tests by file and name, generates a temporary SDK with those modules and verifies that each test passes there. It reuses both local dependency installations and removes the temporary SDK when finished.

| Module | Tests skipped in the checked-in SDK | What the temporary SDK exercises |
| --- | ---: | --- |
| `validate` | 4 | Rejection of invalid inputs for Coverage, Currency, Provider and Rate |
| `timeout` | 2 | Caller cancellation and a deadline with a live signal |
| `retry` | 3 | Cancellation with two kinds of reason and during backoff |
| `netsim` | 1 | Cancellation during simulated latency |
| `ratelimit` | 1 | Cancellation while waiting for a token |
| `cost` | 1 | All 15 cost scenarios, including a cache hit and attribution across two operations |

The temporary SDK passed 288 tests with zero skips. It includes `cache` for the cache-hit case. The cost fixtures use `Coverage().load()` and `Currency().load({ id: 'EUR' })` with a scripted transport. A partial run of the cost cases fails verification even if the test runner counts the group as one pass. These additional modules stay out of the distributed SDK. Neither suite contacts Frankfurter.

The original [rate flow issue](REPORT.md#friction-and-recommendations) is fixed in the [project model](.sdk/model/project.aontu) and [test generator](.sdk/src/cmp/ts/TestEntity_ts.ts). The generated test lists rates, loads the first pair by `base` and `quote`, and checks the returned record and match. Generation fails if the load step disappears. The route and regression tests also check HTTP requests using simulated responses.

### Verify a fresh build

To check that regeneration also works without an existing target, start from a built checkout and run these commands in Bash with GNU tar and diff. The temporary directory starts with just the generator sources. The TypeScript lockfile comes from npm, so copy it in after generation.

```sh
scratch=$(mktemp -d)
git ls-files -z .sdk | tar --null --files-from=- -cf - | tar -C "$scratch" -xf -
npm ci --prefix "$scratch/.sdk"
npm run generate --prefix "$scratch/.sdk"
cp ts/package-lock.json "$scratch/ts/"
npm ci --prefix "$scratch/ts"
npm run build --prefix "$scratch/ts"
cmp README.md "$scratch/README.md"
cmp .sdk/model/sdk.json "$scratch/.sdk/model/sdk.json"
diff -ru --exclude=node_modules --exclude=.jostraca --exclude='*.tsbuildinfo' ts "$scratch/ts"
```

The comparisons should print nothing. They cover the guide, model, generated source, type declarations, compiled tests and JavaScript.

### Why generation still reports local changes

In `.sdk/`, `npx --no-install voxgig-sdkgen doctor` compares local generator files with the original distribution. With the pinned generator it reports eight forked files and three edited templates, with zero stale, missing or outdated files. It exits with status 1. Generation reports the same 11 files under `generate-copies`. The changes cover the Node.js type dependency, public reference, HTTP results, entity state, fixtures, composite rate lookup and cost scenarios. Review them before replacing the target with an upstream version. The fresh-build comparison above checks whether these local sources reproduce the checked-in SDK.

### Optional live check

Run `node scripts/smoke-live.cjs` from the repository root to contact Frankfurter. It compares the base, quote, observation date and value across the two routes.

If your environment requires its already-configured HTTP proxy, Node 24 supports `node --use-env-proxy scripts/smoke-live.cjs`. That flag was used for the original recorded live run. Do not change proxy or TLS settings unnecessarily.

The smoke script invokes generated entity methods, checks the filtered list against the single rate, and uses `direct()` to validate a real error response. A failure exits nonzero. It does not modify remote data.

## Original local observations

- Build and tests: 249 total, 237 passed, 12 skipped, zero failed.
- Skipped tests: optional validate, timeout, retry, netsim, ratelimit and cost features not enabled in this project.
- Doctor: `.sdk matches the scaffold (0 additive)`.
- Live historical rate: EUR/BRL, 2026-10-01, 5.8804.
- Live filtered list: one item, matching the single-rate response.
- Live currencies: 165 returned at execution time; the script asserts a nonempty list, not a fixed count.
- Invalid currency: HTTP 422.

Selected original output is retained in `evidence/`. Full generated tests are included. These original observations were local; they should not be confused with the later automated runs below. Counts and historical exchange-rate values are observations from an execution, not permanent test expectations.

## Subsequent automated evidence

| Scope | Recorded run | What was checked |
| --- | --- | --- |
| Offline quickstart | [41747308471](https://github.com/MauricioTaguchi/frankfurter-sdk/actions/runs/41747308471) | Locked installation, existing test suite and compiled-SDK example with zero fetch calls. |
| Live API integration | [41747308382](https://github.com/MauricioTaguchi/frankfurter-sdk/actions/runs/41747308382) | Locked installation, SDK build and the existing read-only historical API smoke check. |

These executions were recorded on 4 November 2026 UTC, corresponding to 3 November in Sao Paulo. The live job used the generated SDK and checked the historical single-rate/list agreement, a nonempty currency list and the invalid-currency response. It was not an offline mock and it did not perform a financial transaction.

The offline and live checks are separate workflows. A successful run is evidence for that checkout and execution, not proof that an external service will remain available. Updating this document does not rerun those historical jobs or regenerate the SDK. Read the current workflow result for new changes, and report failures and skipped tests explicitly.
