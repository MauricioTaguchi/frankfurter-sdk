
import { Result, Context } from '../types'
import { acceptsRecord } from './RecordContract'


function makeResult(ctx: Context): Result | Error {
  // PreResult feature hook has already provided a result.
  if (ctx.out.result) {
    return ctx.out.result
  }

  const utility = ctx.utility
  const transformResponse = utility.transformResponse

  const op = ctx.op
  const entity = ctx.entity

  const spec = ctx.spec
  const result = ctx.result

  if (null == spec) {
    return ctx.error('result_no_spec', 'Expected context spec property to be defined.')
  }

  if (null == result) {
    return ctx.error('result_no_result', 'Expected context result property to be defined.')
  }

  spec.step = 'result'

  transformResponse(ctx)

  // Check the wire payload before converting a list to entities or committing
  // the next match. The in-memory test transport also accepts partial fixtures.
  if (result.ok && ('list' === op.name || 'load' === op.name)) {
    const value = result.resdata
    const valid = acceptsRecord(ctx)
    const list = 'list' === op.name
    const validBody = list ? Array.isArray(value) && value.every(valid) : valid(value)
    if (!validBody) {
      result.resdata = undefined
      return ctx.error('response_shape_invalid',
        'Expected ' + (list ? 'a list of ' + op.entity + ' records' : 'a ' + op.entity + ' record'))
    }
  }

  if ('list' == op.name) {
    const resdata = result.resdata
    result.resdata = []

    if (null != resdata && 0 < resdata.length) {
      for (let entry of resdata) {
        const ent = entity.make()
        ent.data(entry)
        result.resdata.push(ent)
      }
    }
  }

  if (ctx.ctrl.explain) {
    ctx.ctrl.explain.result = result
  }

  return result
}


export {
  makeResult
}
