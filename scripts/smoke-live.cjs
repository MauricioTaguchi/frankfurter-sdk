const assert = require('node:assert/strict');
const { FrankfurterSDK } = require('../ts/dist/FrankfurterSDK.js');

async function checkApi(client) {
  const match = { base: 'EUR', quote: 'BRL', date: '2026-10-01' };
  const rate = (await client.Rate().load(match)).data();
  assert.equal(rate.base, 'EUR');
  assert.equal(rate.quote, 'BRL');
  assert.equal(rate.date, match.date);
  assert.ok(Number.isFinite(rate.rate) && rate.rate > 0);

  const list = await client.Rate().list(match);
  assert.equal(list.length, 1);
  const observation = list[0].data();
  assert.equal(observation.base, rate.base);
  assert.equal(observation.quote, rate.quote);
  assert.equal(observation.date, rate.date);
  assert.equal(observation.rate, rate.rate);

  const currencies = await client.Currency().list();
  assert.ok(currencies.length > 0);

  const invalid = await client.direct({
    method: 'GET', path: '/rate/{base}/{quote}',
    params: { base: 'INVALID', quote: 'BRL' },
  });
  assert.equal(invalid.ok, false);
  assert.ok([400, 404, 422].includes(invalid.status));
  return { rate, listCount: list.length, currencyCount: currencies.length, invalidStatus: invalid.status };
}

if (require.main === module) {
  checkApi(new FrankfurterSDK())
    .then(result => console.log(JSON.stringify(result, null, 2)))
    .catch(error => {
      console.error(error);
      process.exitCode = 1;
    });
}

module.exports = { checkApi };
