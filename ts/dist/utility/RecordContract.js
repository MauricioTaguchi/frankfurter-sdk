"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validRateDates = validRateDates;
exports.acceptsRecord = acceptsRecord;
function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function text(value) {
    return typeof value === 'string' && value.trim().length > 0;
}
function code(value) {
    return value.trim().toUpperCase();
}
function day(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        return false;
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function validRateDates({ date, from, to }) {
    if (date !== undefined)
        return day(date) && from === undefined && to === undefined;
    return (from === undefined || day(from)) && (to === undefined || day(to)) &&
        (from === undefined || to === undefined || from <= to);
}
function validPeg(peg) {
    return peg === undefined || (isRecord(peg) &&
        (peg.rate === undefined || (typeof peg.rate === 'number' && Number.isFinite(peg.rate))) &&
        [peg.base, peg.authority, peg.source].every(value => value === undefined || typeof value === 'string'));
}
function bounds(row, required = false) {
    const { start_date: start, end_date: end } = row;
    if (required && (start === undefined || end === undefined))
        return false;
    return (start == null || day(start)) && (end == null || day(end)) &&
        (start == null || end == null || start <= end);
}
// A carried observation may precede the requested day, never follow it.
// Apply the same bound to every source, including excluded observations.
function observation(row, last) {
    return day(row.date) && (!last || row.date <= last) &&
        typeof row.rate === 'number' && Number.isFinite(row.rate) && row.rate > 0;
}
function codes(value) {
    return value ? new Set(value.split(',').map(code)) : null;
}
function matchesFilter(value, expected) {
    if (expected === null)
        return value === null;
    if (!Array.isArray(value) || !value.every(text))
        return false;
    const actual = new Set(value.map(code));
    return actual.size === expected.size && value.every(item => expected.has(code(item)));
}
// Read the actual path and query once. The entity can still hold a different
// pair, and a caller can mutate its original arguments while fetch is pending.
function acceptsRecord(ctx) {
    if (ctx.client?._mode === 'test')
        return isRecord;
    const { params, query } = ctx.spec;
    const entity = ctx.op.entity;
    const base = code(params?.base ?? query?.base ?? 'EUR');
    const quotes = codes(params?.quote ?? query?.quotes);
    const providers = codes(params?.provider ?? query?.providers);
    const last = query?.date ?? query?.to;
    return (row) => {
        if (!isRecord(row))
            return false;
        switch (entity) {
            case 'rate':
                if (!observation(row, last) || !text(row.base) || !text(row.quote))
                    return false;
                if (code(row.base) !== base || (quotes && !quotes.has(code(row.quote))))
                    return false;
                if (code(row.quote) === base && row.rate !== 1)
                    return false;
                return row.providers === undefined || (Array.isArray(row.providers) &&
                    row.providers.every(item => isRecord(item) && observation(item, last) && text(item.key) &&
                        (!providers || providers.has(code(item.key))) &&
                        (item.excluded === undefined || typeof item.excluded === 'boolean')));
            case 'currency':
                return text(row.iso_code) && text(row.name) && bounds(row) && validPeg(row.peg) &&
                    [row.iso_numeric, row.symbol].every(value => value == null || typeof value === 'string') &&
                    (row.providers === undefined || (Array.isArray(row.providers) && row.providers.every(text))) &&
                    (!params.id || code(row.iso_code) === code(params.id));
            case 'provider':
                return text(row.key) && text(row.name) && bounds(row) &&
                    (row.publishes_missed == null || (typeof row.publishes_missed === 'number' &&
                        Number.isSafeInteger(row.publishes_missed) && row.publishes_missed >= 0)) &&
                    (row.frequency === undefined || (text(row.frequency) &&
                        ['daily', 'monthly', 'quarterly'].includes(row.frequency))) &&
                    (row.publish_cadence == null || (text(row.publish_cadence) &&
                        ['daily', 'weekly', 'monthly', 'quarterly'].includes(row.publish_cadence))) &&
                    Array.isArray(row.currencies) && row.currencies.every(text) &&
                    (row.unknown_currencies === undefined ||
                        (Array.isArray(row.unknown_currencies) && row.unknown_currencies.every(text))) &&
                    (!params.id || code(row.key) === code(params.id));
            case 'coverage':
                return text(row.base) && code(row.base) === base && bounds(row, true) &&
                    matchesFilter(row.quotes, quotes) && matchesFilter(row.providers, providers);
            default:
                return true;
        }
    };
}
//# sourceMappingURL=RecordContract.js.map