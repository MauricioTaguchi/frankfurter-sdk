# Contributing and maintaining evidence

Start with [QUICKSTART.md](QUICKSTART.md) for installation from source. The npm package is not published. This is an unofficial project, not an endorsed upstream client.

## A small, reproducible change

Describe the behavior, the exact command, the expected result and the observed result. Include Node/npm versions and the commit tested. Use synthetic fixtures and never paste credentials, private correspondence or customer data.

Before changing runtime code, add a regression test that fails for the reported behavior. Keep documentation-only changes small and verify every command you add.

## Generated code boundary

`ts/` is generated output. For generated behavior, update the appropriate model, template or component under `.sdk/`, regenerate according to [AGENTS.md](AGENTS.md), review the diff and rerun tests. Do not hand-edit generated output and call it a durable generator fix. The quickstart and the offline checks live outside that output.

Edit the two README sources in [the guide templates](.sdk/tm/guides/). The last step of `npm run generate` in `.sdk/` runs [the TypeScript finishing step](.sdk/build/finish-ts.js). It copies both guides, inserts path examples from the OpenAPI document into the reference and limits the coverage ignore rule to the report at the package root. A recursive rule would hide the tests for the API entity named Coverage. Use the full generation command before submitting changes, since the file watcher only rebuilds the model.

## Offline checks

With Node.js 24, from the repository root:

```sh
npm ci --prefix ts
npm test --prefix ts
node scripts/quickstart-offline.cjs
node --test "scripts/check-*.cjs" scripts/rate-regression.cjs
```

The tests install the built package in a temporary application and compile the guide examples with strict type checking. They also exercise the smoke assertions with synthetic responses. The quickstart uses the compiled SDK and synthetic fixtures. Unexpected fetch calls fail it. The read-only Quickstart verification workflow runs for relevant changes and on main. Read its actual result; an old green run does not validate a new commit.

To exercise the skipped tests, install the generator with `npm ci --prefix .sdk` and run `node scripts/verify-optional-features.cjs` after the checks above. The [verification notes](VERIFICATION.md#what-the-offline-suites-cover) explain which modules run in the temporary SDK.

## Separate live verification

```sh
node scripts/smoke-live.cjs
```

This is an opt-in read-only public API check. No API key is needed. It compares the historical EUR/BRL single-rate and list responses for 2026-10-01, checks a nonempty currency list and validates an invalid-currency error. It does not execute a trade, use today's rate or assert a permanently fixed rate/count.

The separate Live API verification workflow can be started manually and runs on pull requests that change its workflow or smoke script. It has a bounded timeout and is not scheduled. It can fail because of the network, API availability, provider changes or a client regression; inspect the actual error rather than substituting a mock or concealing the failure.

## Pull request evidence

State what changed, the commands actually run, pass/fail/skip counts, any network use, and remaining limitations. A passing live run is evidence for that execution, not an availability guarantee. Keep historical observations in VERIFICATION.md separate from new evidence. Never fabricate test results or claim an upstream contribution merely because a change was merged into this personal repository.

## Release checks

Run `npm run test-coverage --prefix ts` with Node.js 24. The suite enforces
85% line coverage, 68% branch coverage and 88% function coverage.
To exercise the package locally, run these commands from the repository root.

```sh
archive="$(cd ts && npm pack --silent --ignore-scripts)"
bash scripts/check-package.sh "ts/$archive"
```

The [release template](.sdk/tm/publish-ts.yml) is copied into the workflow
during generation. Verification tests the packed bytes and records their
SHA-256 digest. The publishing job checks that digest and passes the same
archive to npm. It never installs the project or runs its lifecycle scripts.
