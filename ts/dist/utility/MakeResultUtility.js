"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.makeResult = makeResult;
function makeResult(ctx) {
    // PreResult feature hook has already provided a result.
    if (ctx.out.result) {
        return ctx.out.result;
    }
    const utility = ctx.utility;
    const transformResponse = utility.transformResponse;
    const op = ctx.op;
    const entity = ctx.entity;
    const spec = ctx.spec;
    const result = ctx.result;
    if (null == spec) {
        return ctx.error('result_no_spec', 'Expected context spec property to be defined.');
    }
    if (null == result) {
        return ctx.error('result_no_result', 'Expected context result property to be defined.');
    }
    spec.step = 'result';
    transformResponse(ctx);
    // Check the wire payload before converting a list to entities or committing
    // the next match. The in-memory test transport also accepts partial fixtures.
    if (result.ok && ('list' === op.name || 'load' === op.name)) {
        const value = result.resdata;
        const valid = 'rate' === op.entity && 'test' !== ctx.client?._mode ? validRate : isRecord;
        const list = 'list' === op.name;
        const validBody = list ? Array.isArray(value) && value.every(valid) : valid(value);
        if (!validBody) {
            result.resdata = undefined;
            return ctx.error('response_shape_invalid', 'Expected ' + (list ? 'a list of ' + op.entity + ' records' : 'a ' + op.entity + ' record'));
        }
    }
    if ('list' == op.name) {
        const resdata = result.resdata;
        result.resdata = [];
        if (null != resdata && 0 < resdata.length) {
            for (let entry of resdata) {
                const ent = entity.make();
                ent.data(entry);
                result.resdata.push(ent);
            }
        }
    }
    if (ctx.ctrl.explain) {
        ctx.ctrl.explain.result = result;
    }
    return result;
}
function isRecord(value) {
    return null !== value && 'object' === typeof value && !Array.isArray(value);
}
function nonempty(value) {
    return 'string' === typeof value && value.trim().length > 0;
}
function observation(value) {
    if (!isRecord(value))
        return false;
    const { date, rate } = value;
    if ('number' !== typeof rate || !Number.isFinite(rate) || rate <= 0 ||
        'string' !== typeof date || !/^\d{4}-\d{2}-\d{2}$/.test(date))
        return false;
    const day = new Date(date);
    return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === date;
}
function validRate(value) {
    if (!observation(value) || !nonempty(value.base) || !nonempty(value.quote))
        return false;
    const providers = value.providers;
    return undefined === providers || (Array.isArray(providers) && providers.every(item => observation(item) && nonempty(item.key) &&
        (undefined === item.excluded || 'boolean' === typeof item.excluded)));
}
//# sourceMappingURL=MakeResultUtility.js.map