"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const __1 = require("..");
const types_1 = require("../dist/types");
const pair = { base: 'EUR', quote: 'BRL', date: '2026-10-01' };
const row = { ...pair, rate: 5.25 };
const invalid = { code: 'response_shape_invalid', status: 200 };
function fixture(...responses) {
    const urls = [];
    const client = new __1.SDK({
        system: { fetch: async (url) => {
                urls.push(new URL(url));
                strict_1.default.ok(responses.length, 'unexpected request');
                const value = responses.shift();
                return value instanceof Response ? value : Response.json(value);
            } },
    });
    return { client, urls };
}
(0, node_test_1.test)('a load requires a complete pair even after two successful lookups', async () => {
    const usd = { ...row, quote: 'USD', rate: 1.09 };
    const gbp = { ...row, base: 'GBP', rate: 7 };
    const { client, urls } = fixture(usd, [gbp], row);
    const rates = client.Rate();
    await rates.load({ base: 'EUR', quote: 'USD' });
    await rates.list({ base: 'GBP', quote: 'BRL', provider: 'ECB', date: pair.date });
    const match = rates.match();
    for (const input of [undefined, {}, { base: match.base, quotes: match.quote }, { base: 'JPY' }, { quote: 'JPY' },
        { ...pair, quote: ' ' }, { ...pair, quote: 'BRL,USD' }]) {
        await strict_1.default.rejects(rates.load(input), { code: 'rate_pair_required' });
    }
    strict_1.default.deepEqual(rates.match(), match);
    strict_1.default.deepEqual(rates.data(), usd);
    await rates.load(pair);
    strict_1.default.deepEqual(urls.map(url => url.pathname), [
        '/v2/rate/EUR/USD', '/v2/providers/ECB/rates', '/v2/rate/EUR/BRL',
    ]);
    strict_1.default.equal(urls[1].searchParams.get('quotes'), 'BRL');
    strict_1.default.equal(urls[2].search, '?date=' + pair.date);
});
(0, node_test_1.test)('a rate from a different pair or the future cannot replace the last observation', async () => {
    const bad = [{ ...row, base: 'USD' }, { ...row, quote: 'JPY' }, { ...row, date: '2026-10-02' },
        { ...row, date: '2026-02-29' }, { ...row, providers: [{ key: 'ECB', rate: 0, date: row.date }] }];
    const { client } = fixture(row, ...bad, ...bad.map(value => [row, value]));
    const rates = client.Rate();
    await rates.load(pair);
    for (const op of ['load', 'list']) {
        for (const _ of bad) {
            await strict_1.default.rejects(rates[op]({ ...pair, provider: 'ECB' }), invalid);
            strict_1.default.deepEqual(rates.data(), row);
            strict_1.default.deepEqual(rates.match(), pair);
        }
    }
});
(0, node_test_1.test)('filters allow carry-forward, mixed case and several quotes, but no future or invalid identity rate', async () => {
    const carried = { ...row, date: '2026-09-30', providers: [{ key: 'ECB', date: '2026-09-30', rate: 5.25 }] };
    const identity = { ...row, quote: 'EUR', rate: 1 };
    const { client } = fixture(carried, [carried, identity], [row], { ...identity, rate: 1.2 });
    const rates = client.Rate();
    strict_1.default.deepEqual((await rates.load(pair)).data(), carried);
    const list = await rates.list({ quote: 'brl,EUR', to: pair.date });
    strict_1.default.deepEqual(list.map(r => r.data()), [carried, identity]);
    await strict_1.default.rejects(rates.list({ to: carried.date }), invalid);
    await strict_1.default.rejects(rates.load({ ...pair, quote: 'EUR' }), invalid);
});
(0, node_test_1.test)('expanded observations respect the provider path, blend and date limits', async () => {
    const source = { key: 'ECB', date: pair.date, rate: row.rate };
    const expanded = (changes) => [{ ...row, providers: [{ ...source, ...changes }] }];
    const wrong = expanded({ key: 'FED' });
    const future = expanded({ date: '2026-10-02', excluded: true });
    const earlier = expanded({ date: '2026-09-30', key: 'ecb' });
    const { client, urls } = fixture(row, wrong, future, wrong, future, earlier, expanded({ key: 'TCMB' }), [row]);
    const rates = client.Rate();
    await rates.load(pair);
    for (const provider of ['ECB', 'ECB,TCMB']) {
        const filter = { base: pair.base, quote: pair.quote, provider, expand: 'providers' };
        await strict_1.default.rejects(rates.list({ ...filter, date: pair.date }), invalid);
        await strict_1.default.rejects(rates.list({ ...filter, from: '2026-09-01', to: pair.date }), invalid);
        strict_1.default.deepEqual(rates.match(), pair);
        strict_1.default.deepEqual(rates.data(), row);
    }
    strict_1.default.equal(urls[1].pathname, '/v2/providers/ECB/rates');
    strict_1.default.equal(urls[3].searchParams.get('providers'), 'ECB,TCMB');
    const blend = { ...pair, provider: 'ECB,TCMB', expand: 'providers' };
    strict_1.default.deepEqual((await rates.list(blend))[0].data(), earlier[0]);
    strict_1.default.equal((await rates.list(blend))[0].data().providers?.[0].key, 'TCMB');
    // Peg rows can omit providers even when expansion was requested.
    strict_1.default.deepEqual((await rates.list(blend))[0].data(), row);
});
(0, node_test_1.test)('currency and provider catalogues accept only string codes in optional arrays', async () => {
    const brl = { iso_code: 'BRL', name: 'Real', providers: ['ECB'] };
    const malformed = [[5], [null], ['ECB', ' '], 'ECB', null];
    const bank = { key: 'ECB', name: 'European Central Bank', currencies: ['EUR'] };
    const { client } = fixture(brl, ...malformed.map(providers => ({ ...brl, providers })), { ...bank, unknown_currencies: [5] });
    const currency = client.Currency();
    await currency.load({ id: 'BRL' });
    for (const _ of malformed) {
        await strict_1.default.rejects(currency.load({ id: 'BRL' }), invalid);
        strict_1.default.deepEqual(currency.data(), brl);
    }
    await strict_1.default.rejects(client.Provider().load({ id: 'ECB' }), invalid);
});
(0, node_test_1.test)('a busy entity rejects overlapping loads and lists before the transport runs', async () => {
    let finish;
    const pending = new Promise(resolve => { finish = resolve; });
    const requests = [];
    const client = new __1.SDK({ system: { fetch: async (url) => {
                requests.push(url);
                return requests.length === 1 ? pending : Response.json({ ...row, quote: 'USD', rate: 1.09 });
            } } });
    const rates = client.Rate();
    const first = rates.load(pair);
    const next = { ...pair, quote: 'USD' };
    await strict_1.default.rejects(rates.load(next), { code: 'entity_busy' });
    await strict_1.default.rejects(rates.list(next), { code: 'entity_busy' });
    const other = await rates.make().load(next);
    finish(Response.json(row));
    strict_1.default.deepEqual((await first).data(), row);
    strict_1.default.equal(other.data().quote, 'USD');
    strict_1.default.equal(requests.length, 2);
    strict_1.default.equal((await rates.load(next)).data().quote, 'USD');
});
(0, node_test_1.test)('a failed list releases the entity, including when throwing is disabled', async () => {
    const { client } = fixture(new Response(null, { status: 404 }), [row]);
    const ctrl = new types_1.Control({ throw: false });
    const rates = client.Rate();
    const pending = rates.list(pair, ctrl);
    await strict_1.default.rejects(rates.load(pair), { code: 'entity_busy' });
    await pending;
    strict_1.default.equal(ctrl.err.notFound, true);
    strict_1.default.equal((await rates.list(pair)).length, 1);
});
(0, node_test_1.test)('currency and provider must have the requested code and required fields', async () => {
    const brl = { iso_code: 'BRL', name: 'Brazilian real' };
    const bank = { key: 'ECB', name: 'European Central Bank', currencies: ['EUR', 'BRL'] };
    const { client } = fixture(brl, { message: 'Missing' }, brl, [brl, {}], bank, {}, bank, [bank, { ...bank, currencies: [null] }]);
    const currency = client.Currency();
    await currency.load({ id: 'brl' });
    await strict_1.default.rejects(currency.load({ id: 'USD' }), invalid);
    await strict_1.default.rejects(currency.load({ id: 'USD' }), invalid);
    await strict_1.default.rejects(currency.list(), invalid);
    strict_1.default.deepEqual(currency.data(), brl);
    const provider = client.Provider();
    await provider.load({ id: 'ecb' });
    await strict_1.default.rejects(provider.load({ id: 'FED' }), invalid);
    await strict_1.default.rejects(provider.load({ id: 'FED' }), invalid);
    await strict_1.default.rejects(provider.list(), invalid);
    strict_1.default.deepEqual(provider.data(), bank);
});
(0, node_test_1.test)('coverage echoes the filters and requires both nullable bounds', async () => {
    const empty = { base: 'EUR', quotes: null, providers: null, start_date: null, end_date: null };
    const full = { ...empty, quotes: ['USD', 'BRL'], providers: ['ECB'], start_date: '2022-05-01', end_date: pair.date };
    const filter = { provider: 'ECB', quote: 'BRL,USD' };
    const { client } = fixture(empty, full, {}, { ...full, quotes: ['USD'] }, { ...full, end_date: undefined }, { ...full, start_date: '2026-10-02' });
    const coverage = client.Coverage();
    strict_1.default.equal(coverage.client(), client);
    strict_1.default.deepEqual((await coverage.make().load()).data(), empty);
    await coverage.load(filter);
    for (let i = 0; i < 4; i++)
        await strict_1.default.rejects(coverage.load(filter), invalid);
    strict_1.default.deepEqual(coverage.data(), full);
});
(0, node_test_1.test)('saved filters use SDK names while the wire format remains plural', async () => {
    const filters = { ...pair, provider: 'ECB,TCMB' };
    const coverage = { base: 'EUR', quotes: ['BRL'], providers: ['ECB'], start_date: null, end_date: null };
    const { client, urls } = fixture([row], [row], [], coverage);
    const rates = client.Rate();
    await rates.list(filters);
    const saved = rates.match();
    strict_1.default.deepEqual(saved, filters);
    strict_1.default.deepEqual(saved.provider?.split(','), ['ECB', 'TCMB']);
    await rates.list(saved);
    strict_1.default.equal(urls[0].href, urls[1].href);
    strict_1.default.equal(urls[0].searchParams.get('providers'), filters.provider);
    strict_1.default.equal(urls[0].searchParams.get('quotes'), pair.quote);
    const currencies = client.Currency();
    await currencies.list({ provider: 'ECB' });
    strict_1.default.equal(currencies.match().provider, 'ECB');
    const entity = await client.Coverage().load({ quote: 'BRL', provider: 'ECB' });
    strict_1.default.deepEqual(entity.match(), { quote: 'BRL', provider: 'ECB' });
    strict_1.default.deepEqual(entity.data(), coverage);
});
(0, node_test_1.test)('a saved series cannot silently become a latest-rate request', async () => {
    const usd = { base: 'EUR', quote: 'USD', date: '2024-01-04', rate: 1.09 };
    const series = { base: 'EUR', quote: 'USD', provider: 'ECB', from: '2024-01-01', to: '2024-02-29', group: 'week' };
    const { client, urls } = fixture([usd], usd, [usd], usd);
    const rates = client.Rate();
    await rates.list(series);
    const error = { code: 'rate_list_filter' };
    await strict_1.default.rejects(rates.load(rates.match()), error);
    for (const filter of [{ from: series.from }, { to: series.to }, { group: 'month' },
        { expand: 'providers' }, { quotes: 'USD' }]) {
        await strict_1.default.rejects(rates.load({ base: 'EUR', quote: 'USD', ...filter }), error);
    }
    strict_1.default.deepEqual(rates.match(), series);
    strict_1.default.equal(urls.length, 1);
    const single = { base: 'EUR', quote: 'USD', date: usd.date, provider: 'ECB' };
    await rates.load(single);
    strict_1.default.equal(urls[1].pathname + urls[1].search, '/v2/providers/ECB/rate/EUR/USD?date=2024-01-04');
    await rates.list({ ...single, provider: 'ECB,TCMB' });
    await rates.load(rates.match());
    strict_1.default.equal(urls[3].pathname, '/v2/rate/EUR/USD');
    strict_1.default.equal(urls[3].searchParams.get('providers'), 'ECB,TCMB');
    strict_1.default.equal(urls[3].searchParams.get('date'), usd.date);
});
(0, node_test_1.test)('invalid days and conflicting date filters cannot reach the transport', async () => {
    const { client, urls } = fixture([]);
    const rates = client.Rate();
    const error = { code: 'rate_dates_invalid' };
    await strict_1.default.rejects(rates.load({ ...pair, date: '2026-02-29' }), error);
    await strict_1.default.rejects(rates.list({ ...pair, from: '2026-01-01' }), error);
    await strict_1.default.rejects(rates.list({ from: '2026-02-01', to: '2026-01-31' }), error);
    await strict_1.default.rejects(rates.list({ to: '2026-02-31' }), error);
    await rates.list({ from: '2024-02-29', to: '2024-02-29' });
    strict_1.default.equal(urls.length, 1);
});
(0, node_test_1.test)('an unfollowed redirect cannot replace a successful observation', async () => {
    const body = { ...row, rate: 8 };
    const { client } = fixture(row, Response.json(body, { status: 302 }), Response.json([body], { status: 307 }));
    const rates = client.Rate();
    await rates.load(pair);
    await strict_1.default.rejects(rates.load(pair), { code: 'request_status', status: 302 });
    await strict_1.default.rejects(rates.list(pair), { code: 'request_status', status: 307 });
    strict_1.default.deepEqual(rates.data(), row);
    strict_1.default.deepEqual(rates.match(), pair);
});
(0, node_test_1.test)('currency pegs and provider schedules must use the declared data types', async () => {
    const currency = { iso_code: 'AED', name: 'Dirham', peg: { base: 'USD', rate: 3.6725 } };
    const bank = { key: 'ECB', name: 'European Central Bank', currencies: ['EUR'],
        frequency: 'daily', publish_cadence: 'weekly', publishes_missed: 0 };
    const { client } = fixture(currency, { ...currency, peg: { rate: '3.6725' } }, bank, { ...bank, publishes_missed: -1 }, { ...bank, frequency: 'weekly' }, { ...bank, publish_cadence: [] });
    const aed = await client.Currency().load({ id: 'AED' });
    await strict_1.default.rejects(aed.load({ id: 'AED' }), invalid);
    strict_1.default.deepEqual(aed.data(), currency);
    const provider = await client.Provider().load({ id: 'ECB' });
    for (let i = 0; i < 3; i++)
        await strict_1.default.rejects(provider.load({ id: 'ECB' }), invalid);
    strict_1.default.deepEqual(provider.data(), bank);
});
//# sourceMappingURL=contracts.test.js.map