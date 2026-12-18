"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const __1 = require("..");
const types_1 = require("../dist/types");
const MediaUtility_1 = require("../dist/utility/MediaUtility");
(0, node_test_1.test)('query, header and cookie parameters stay out of the body and replace defaults', () => {
    const sdk = new __1.SDK({ headers: { Cookie: 'currency=USD; theme=dark', 'X-Region': 'old' } });
    const point = new types_1.Point({
        args: {
            query: [{ name: 'quote', orig: 'quotes' }],
            header: [{ name: 'region', orig: 'X-Region' }],
            cookie: [{ name: 'currency' }, { name: 'prefs' }],
        },
        transform: { req: '`reqdata`' },
    });
    const ctx = __1.stdutil.makeContext({
        point, reqmatch: { quote: 'BRL', region: 'BR', currency: 'BRL' },
        reqdata: { region: 'BR', currency: 'BRL', prefs: { view: 'a b' }, amount: 12 },
    }, sdk._rootctx);
    const headers = __1.stdutil.prepareHeaders(ctx);
    strict_1.default.equal(headers.cookie, 'theme=dark; currency=BRL; view=a%20b');
    strict_1.default.equal(headers['x-region'], 'BR');
    strict_1.default.deepEqual(__1.stdutil.prepareQuery(ctx), { quotes: 'BRL' });
    strict_1.default.deepEqual(__1.stdutil.transformRequest(ctx), { amount: 12 });
});
(0, node_test_1.test)('media negotiation keeps custom headers and preserves UTF-8 and binary chunks', async () => {
    const point = { response: { kind: 'raw', media: 'application/x-ndjson',
            alternatives: [{ media: 'application/json' }] }, body: { kind: 'raw', media: 'text/csv' } };
    strict_1.default.deepEqual((0, MediaUtility_1.mediaHeaders)(point, { 'Content-Type': 'application/problem+json' }), { accept: 'application/x-ndjson, application/json', 'content-type': 'text/csv' });
    strict_1.default.deepEqual((0, MediaUtility_1.mediaHeaders)(point, { Accept: 'text/plain', 'Content-Type': 'text/plain' }), { Accept: 'text/plain', 'Content-Type': 'text/plain' });
    async function* content() {
        yield 'cotação';
        yield new Uint8Array([44]).buffer;
        yield new Uint8Array([48, 49, 10]).subarray(1);
    }
    const stream = (0, MediaUtility_1.rawBody)({ $body: content() });
    strict_1.default.equal(new TextDecoder().decode(await (0, MediaUtility_1.readStream)(stream)), 'cotação,1\n');
});
(0, node_test_1.test)('the structure view returns independent records for repeated rate observations', () => {
    const { condense, condenseview, expand } = __1.stdutil.struct;
    const usd = { quote: 'USD', rate: 1.09 };
    const rows = { EUR: [usd, { ...usd }], missing: null };
    const packed = condense(rows);
    const view = condenseview(packed);
    strict_1.default.deepEqual(view.keys(), ['EUR', 'missing']);
    strict_1.default.deepEqual(view.get('EUR.0'), usd);
    const rates = view.at('EUR');
    strict_1.default.equal(rates.size(), 2);
    strict_1.default.equal(rates.has('2'), false);
    strict_1.default.equal(rates.at('1').exists(), true);
    strict_1.default.equal(rates.at('0').ref(), rates.at('1').ref());
    rates.value()[0].rate = 9;
    strict_1.default.deepEqual(expand(packed), rows);
});
(0, node_test_1.test)('ambiguous paths report missing parameters instead of selecting an unrelated route', () => {
    const sdk = new __1.SDK();
    const ctx = __1.stdutil.makeContext({ spec: new types_1.Spec({}), result: new types_1.Result({}) }, sdk._rootctx);
    ctx.op = new types_1.Operation({ name: 'load', input: 'match', entity: 'lookup', points: [
            new types_1.Point({ parts: ['providers', '{provider}', 'rates'], select: { exist: ['provider'] } }),
            new types_1.Point({ parts: ['currency', '{id}'], select: { exist: ['id'] } }),
        ] });
    const result = __1.stdutil.makePoint(ctx);
    strict_1.default.ok(result instanceof Error);
    strict_1.default.match(result.message, /missing: id/);
});
(0, node_test_1.test)('a client with a server variable resolves only the provided instance', async () => {
    const client = new __1.SDK({ base: 'https://{region}.example.test', server: { region: 'eu' } });
    const request = await client.prepare({ path: '/currencies' });
    strict_1.default.ok(!(request instanceof Error));
    strict_1.default.equal(new URL(request.url).host, 'eu.example.test');
    strict_1.default.throws(() => new __1.SDK({ base: 'https://{region}.example.test' }), /region/);
    const local = client.tester();
    const rates = local.Rate();
    rates.match({ quote: 'BRL' });
    strict_1.default.equal(rates.match().quote, 'BRL');
    strict_1.default.equal(rates.make().match().quote, undefined);
});
//# sourceMappingURL=transport-contract.test.js.map