
import { Context } from '../types'


function resultBasic(ctx: Context) {
  const utility = ctx.utility
  const struct = utility.struct
  const getprop = struct.getprop

  const response = ctx.response
  const result = ctx.result

  if (null != result && null != response) {
    result.status = getprop(response, 'status', -1)
    result.statusText = getprop(response, 'statusText', 'no-status')

    if (response.err) {
      result.err = response.err
    }
    else if (!(200 <= result.status && result.status < 300)) {
      const msg = 'request: ' + result.status + ': ' + result.statusText
      if (result.err) {
        const prevmsg = null == result.err.message ? '' : result.err.message
        result.err.message = prevmsg + ': ' + msg
      }
      else {
        result.err = ctx.error('request_status', msg)
      }
    }
  }

  return result
}


export {
  resultBasic
}
