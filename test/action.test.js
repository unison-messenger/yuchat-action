import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { text } from 'node:stream/consumers'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { startFakeYuChat, TOKEN } from './fake-yuchat.js'

const MAIN = fileURLToPath(new URL('../src/main.js', import.meta.url))

/** Runs the action as the runner does: a process of its own, its inputs in INPUT_* variables. */
async function runAction(inputs, { env = {}, cwd } = {}) {
  const variables = Object.entries(inputs).map(([name, value]) => [`INPUT_${name.toUpperCase()}`, value])
  const action = spawn(process.execPath, [MAIN], { cwd, env: { ...Object.fromEntries(variables), ...env } })
  const exit = new Promise((resolve) => action.on('close', resolve))
  const [output, errors, code] = await Promise.all([text(action.stdout), text(action.stderr), exit])
  assert.equal(errors, '')
  return { code, output, error: output.match(/^::error title=YuChat message not sent::(.*)$/m)?.[1] }
}

/** A fake YuChat for one test, the requests it got, and the inputs of a message to it. */
async function yuchat(t, answers) {
  const requests = []
  const server = await startFakeYuChat({ answers, onRequest: (request) => requests.push(request) })
  t.after(server.close)
  const inputs = { 'api-url': server.url, token: TOKEN, 'workspace-id': 'workspace', 'chat-id': 'w:chat', message: 'Hi' }
  return { requests, inputs, endpoints: () => requests.map(({ endpoint }) => endpoint) }
}

async function directory(t, files) {
  const path = await mkdtemp(join(tmpdir(), 'yuchat-action-'))
  t.after(() => rm(path, { recursive: true }))
  for (const [name, content] of Object.entries(files)) await writeFile(join(path, name), content)
  return path
}

test('a message goes to the chat as it was written', async (t) => {
  const { inputs, requests } = await yuchat(t)
  const message = '**Сборка** "упала" 💔\n\n`a\\nb` $HOME 100%\n'

  const { code, output } = await runAction({ ...inputs, message })

  assert.equal(code, 0)
  assert.match(output, /Message sent successfully \(messageId: message-1\)/)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].headers.authorization, `Bearer ${TOKEN}`)
  assert.deepEqual(JSON.parse(requests[0].body), { workspaceId: 'workspace', chatId: 'w:chat', text: message, fileIds: [] })
})

test('a message to a member goes to their personal chat', async (t) => {
  const { inputs, requests } = await yuchat(t)

  const { code } = await runAction({ ...inputs, 'chat-id': '', 'member-id': 'member' })

  assert.equal(code, 0)
  assert.deepEqual(JSON.parse(requests[0].body), { workspaceId: 'workspace', participant: 'member' })
  assert.equal(JSON.parse(requests[1].body).chatId, 'p:personal')
})

test('chat-id wins over member-id', async (t) => {
  const { inputs, endpoints } = await yuchat(t)

  await runAction({ ...inputs, 'member-id': 'member' })

  assert.deepEqual(endpoints(), ['sendMessage'])
})

test('files are uploaded byte for byte and attached in their order', async (t) => {
  const { inputs, requests, endpoints } = await yuchat(t)
  const large = Buffer.alloc(3_000_000, Buffer.from([0, 255, 10, 13]))
  const cwd = await directory(t, { 'app beta.apk': large, 'empty.txt': '' })

  const { code } = await runAction({ ...inputs, files: 'app beta.apk\n\nempty.txt\n' }, { cwd })

  assert.equal(code, 0)
  assert.deepEqual(endpoints(), ['getFileUploadUrl', 'upload', 'getFileUploadUrl', 'upload', 'sendMessage'])
  assert.deepEqual(JSON.parse(requests[0].body), {
    workspaceId: 'workspace', accessChatId: 'w:chat', fileName: 'app beta.apk',
  })
  assert.ok(requests[1].body.equals(large))
  // The url is signed: the storage needs a length and no token of ours.
  assert.equal(requests[1].headers['content-length'], String(large.length))
  assert.equal(requests[1].headers.authorization, undefined)
  assert.equal(requests[3].headers['content-length'], '0')
  assert.deepEqual(JSON.parse(requests[4].body).fileIds, ['file-1', 'file-2'])
})

const violation = (message, constraintType) => ({ violations: [{ field: '', message, constraintType }] })

for (const { name, answer, error } of [
  {
    name: 'a mention that does not resolve',
    answer: { status: 400, body: violation('Incorrect mention Neuro. Unable to find member by id x', 'INCORRECT_MENTION') },
    error: 'Could not send the message to chat w:chat. YuChat answered: Incorrect mention Neuro. Unable to find member '
      + 'by id x (HTTP 400, INCORRECT_MENTION). Check the ids in the mentions of `message`: YuChat refuses the whole '
      + 'message over one of them.',
  },
  {
    name: 'a message over the limit',
    answer: { status: 400, body: violation('Chat message text exceed limit in 10 symbols.', 'TOO_LONG_MESSAGE_TEXT') },
    error: 'Could not send the message to chat w:chat. YuChat answered: Chat message text exceed limit in 10 symbols. '
      + '(HTTP 400, TOO_LONG_MESSAGE_TEXT). Shorten `message`, or attach the long part through `files`.',
  },
  {
    name: 'a chat the bot has no access to',
    answer: { status: 403, body: { message: 'No access', errorType: 'FORBIDDEN' } },
    error: 'Could not send the message to chat w:chat. YuChat answered: No access (HTTP 403, FORBIDDEN). Check that the '
      + 'bot is in the workspace and in the chat, and may write there.',
  },
  {
    name: 'too many requests',
    answer: { status: 429, body: { message: 'Slow down' } },
    error: 'Could not send the message to chat w:chat. YuChat answered: Slow down (HTTP 429). The bot sends too many '
      + 'requests: wait and re-run the job.',
  },
  {
    name: 'a refusal of several lines that is not JSON',
    answer: { status: 502, body: '<html>\r\n100% down\n</html>\n' },
    error: 'Could not send the message to chat w:chat. YuChat answered: <html>%0D%0A100%25 down%0A</html> (HTTP 502). '
      + 'The failure is on the server: re-run the job later.',
  },
  {
    name: 'a refusal with no body and no hint for it',
    answer: { status: 418, body: '' },
    error: 'Could not send the message to chat w:chat. YuChat answered: nothing (HTTP 418).',
  },
]) {
  test(`the error explains ${name}`, async (t) => {
    const { inputs } = await yuchat(t, { sendMessage: answer })

    const result = await runAction(inputs)

    assert.equal(result.code, 1)
    assert.equal(result.error, error)
  })
}

test('the error explains a wrong token and does not print it', async (t) => {
  const { inputs } = await yuchat(t)

  const { code, output, error } = await runAction({ ...inputs, token: 'revoked-token' })

  assert.equal(code, 1)
  assert.match(error, /Authorization token is not valid \(HTTP 403, UNAUTHENTICATED\)\. Check the `token` input/)
  assert.doesNotMatch(output, /revoked-token/)
})

test('the error names the member whose chat did not open, and nothing is sent', async (t) => {
  const { inputs, endpoints } = await yuchat(t, { getOrCreatePersonalChat: { status: 404, body: { message: 'Not found' } } })

  const { code, error } = await runAction({ ...inputs, 'chat-id': '', 'member-id': 'member' })

  assert.equal(code, 1)
  assert.match(error, /^Could not open a personal chat with member member\. YuChat answered: Not found \(HTTP 404\)/)
  assert.deepEqual(endpoints(), ['getOrCreatePersonalChat'])
})

test('a 200 that is not from YuChat is a failure', async (t) => {
  const { inputs } = await yuchat(t, { sendMessage: { body: '<html>Sign in</html>' } })

  const { code, error } = await runAction(inputs)

  assert.equal(code, 1)
  assert.match(error, /The answer to sendMessage has no messageId\. Check that `api-url` is a YuChat server/)
})

test('the error says the server cannot be reached', async (t) => {
  const { inputs } = await yuchat(t)

  const { code, error } = await runAction({ ...inputs, 'api-url': 'http://127.0.0.1:1' })

  assert.equal(code, 1)
  assert.match(error, /No answer from http:\/\/127\.0\.0\.1:1: connect ECONNREFUSED .*Check `api-url`/)
})

for (const url of ['yuchat', 'ftp://yuchat.ai']) {
  test(`the api-url ${url} is refused`, async (t) => {
    const { inputs } = await yuchat(t)

    const { code, error } = await runAction({ ...inputs, 'api-url': url })

    assert.equal(code, 1)
    assert.equal(error, `The \`api-url\` input is not an http or https address: ${url}`)
  })
}

test('every path is checked before the first upload', async (t) => {
  const { inputs, requests } = await yuchat(t)
  const cwd = await directory(t, { 'app.apk': 'apk' })

  const { code, error } = await runAction({ ...inputs, files: 'app.apk\nmaping.txt' }, { cwd })

  assert.equal(code, 1)
  assert.match(error, /^Could not attach maping\.txt: there is no such file in .*yuchat-action-/)
  assert.equal(requests.length, 0)
})

for (const { name, answers, files, expected } of [
  { name: 'is a directory', files: '.', expected: /^Could not attach \.: it is not a file/ },
  {
    name: 'has a type YuChat refuses',
    answers: { getFileUploadUrl: { status: 400, body: violation('File type is not supported', 'UNSUPPORTED_FILE_TYPE') } },
    files: 'app.apk',
    expected: /^Could not attach app\.apk\. YuChat answered: File type is not supported .*Check the extensions in `files`/,
  },
  {
    name: 'is refused by the storage',
    answers: { upload: { status: 403, body: 'signature=signed' } },
    files: 'app.apk',
    expected: /^Could not attach app\.apk\. It was refused by the file storage 127\.0\.0\.1:\d+ with HTTP 403\.$/,
  },
  {
    name: 'finds no storage',
    answers: { getFileUploadUrl: { body: { fileId: 'file-1', uploadUrl: 'http://127.0.0.1:1/storage?signature=signed' } } },
    files: 'app.apk',
    expected: /^Could not attach app\.apk\. No answer from the file storage 127\.0\.0\.1:1: connect ECONNREFUSED/,
  },
]) {
  test(`no message is sent when a file ${name}`, async (t) => {
    const { inputs, endpoints } = await yuchat(t, answers)
    const cwd = await directory(t, { 'app.apk': 'apk' })

    const { code, output, error } = await runAction({ ...inputs, files }, { cwd })

    assert.equal(code, 1)
    assert.match(error, expected)
    assert.doesNotMatch(output, /signature/)
    assert.ok(!endpoints().includes('sendMessage'))
  })
}

for (const name of ['api-url', 'token', 'workspace-id']) {
  test(`an empty ${name} is named before anything is sent`, async (t) => {
    const { inputs, requests } = await yuchat(t)

    const { code, error } = await runAction({ ...inputs, [name]: '' })

    assert.equal(code, 1)
    assert.match(error, new RegExp(`^The \`${name}\` input is empty`))
    assert.equal(requests.length, 0)
  })
}

test('a message to nobody is refused', async (t) => {
  const { inputs, requests } = await yuchat(t)

  const { code, error } = await runAction({ ...inputs, 'chat-id': '' })

  assert.equal(code, 1)
  assert.match(error, /both `chat-id` and `member-id` are empty/)
  assert.equal(requests.length, 0)
})

test('requests go through the proxy of the environment', async (t) => {
  const { inputs, requests } = await yuchat(t)
  const env = { http_proxy: inputs['api-url'] }

  const { code } = await runAction({ ...inputs, 'api-url': 'http://yuchat.invalid' }, { env })

  assert.equal(code, 0)
  assert.match(requests[0].headers.host, /^yuchat\.invalid/)
})

test('an empty proxy variable and no_proxy mean no proxy', async (t) => {
  const { inputs } = await yuchat(t)

  const empty = await runAction(inputs, { env: { http_proxy: '', https_proxy: '' } })
  const excluded = await runAction(inputs, { env: { http_proxy: 'http://127.0.0.1:1', no_proxy: '127.0.0.1' } })

  assert.deepEqual([empty.code, excluded.code], [0, 0])
})
