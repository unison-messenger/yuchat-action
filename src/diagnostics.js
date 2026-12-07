/**
 * What to check, by the code YuChat's answer carries: `errorType` of an access error, `constraintType` of a
 * validation one.
 */
const HINTS_BY_CODE = {
  UNAUTHENTICATED: "Check the `token` input: YuChat does not accept this bot token.",
  INCORRECT_MENTION: 'Check the ids in the mentions of `message`: YuChat refuses the whole message over one of them.',
  TOO_LONG_MESSAGE_TEXT: 'Shorten `message`, or attach the long part through `files`.',
  UNSUPPORTED_FILE_TYPE: 'Check the extensions in `files`: pack a file of a refused type into an archive.',
}

const HINTS_BY_STATUS = {
  403: 'Check that the bot is in the workspace and in the chat, and may write there.',
  404: 'Check `api-url`, `workspace-id`, `chat-id` and `member-id`.',
  429: 'The bot sends too many requests: wait and re-run the job.',
}

/** The error for an answer YuChat refused with; `goal` finishes "Could not …". */
export function refused(goal, status, body) {
  const { explanation, codes } = explain(body)
  const hint = codes.map((code) => HINTS_BY_CODE[code]).find(Boolean)
    ?? HINTS_BY_STATUS[status]
    ?? (status >= 500 ? 'The failure is on the server: re-run the job later.' : '')
  const details = [`HTTP ${status}`, ...codes].join(', ')
  return new Error(`Could not ${goal}. YuChat answered: ${explanation} (${details}). ${hint}`.trim())
}

/** The error for a request that got no answer. */
export function unreachable(goal, server, error, hint) {
  // A connection refused on every address of a host is an AggregateError, whose own message is empty.
  const reason = error.message || error.code
  return new Error(`Could not ${goal}. No answer from ${server}: ${reason}. ${hint}`)
}

function explain(body) {
  const answer = parse(body)
  const errors = Array.isArray(answer?.violations) ? answer.violations : [answer]
  const messages = errors.map((error) => error?.message).filter(Boolean)
  return {
    explanation: messages.join('; ') || body.trim() || 'nothing',
    codes: errors.map((error) => error?.errorType ?? error?.constraintType).filter(Boolean),
  }
}

export function parse(body) {
  try {
    return JSON.parse(body)
  } catch {
    return null
  }
}
