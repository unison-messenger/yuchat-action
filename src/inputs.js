import { constants } from 'node:fs'
import { access, stat } from 'node:fs/promises'

/** The action's inputs, checked as far as they can be without a request. */
export async function readInputs() {
  const inputs = {
    apiUrl: required('api-url'),
    token: required('token'),
    workspaceId: required('workspace-id'),
    chatId: input('chat-id'),
    memberId: input('member-id'),
    message: input('message'),
  }
  if (!['http:', 'https:'].includes(URL.parse(inputs.apiUrl)?.protocol)) {
    throw new Error(`The \`api-url\` input is not an http or https address: ${inputs.apiUrl}`)
  }
  if (!inputs.chatId && !inputs.memberId) {
    throw new Error('Nobody to send the message to: both `chat-id` and `member-id` are empty.')
  }
  // All of them before the first upload: a typo in the last path should not cost the upload of the others.
  const files = await Promise.all(input('files').split(/\r?\n/).filter(Boolean).map(localFile))
  return { ...inputs, files }
}

/** The runner hands an input over as INPUT_<NAME>, dashes kept. */
function input(name) {
  return process.env[`INPUT_${name.toUpperCase()}`] ?? ''
}

/** The runner does not hold a step to `required: true`, and an unset secret comes as an empty string. */
function required(name) {
  const value = input(name)
  if (!value) throw new Error(`The \`${name}\` input is empty. Check that the secret or variable it comes from is set.`)
  return value
}

async function localFile(path) {
  try {
    await access(path, constants.R_OK)
  } catch (error) {
    const reason = error.code === 'ENOENT' ? `there is no such file in ${process.cwd()}` : error.message
    throw new Error(`Could not attach ${path}: ${reason}`)
  }
  const file = await stat(path)
  if (!file.isFile()) throw new Error(`Could not attach ${path}: it is not a file. Pack a directory into an archive.`)
  return { path, size: file.size }
}
