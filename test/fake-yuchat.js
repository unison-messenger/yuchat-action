import { createServer } from 'node:http'
import { buffer } from 'node:stream/consumers'
import { pathToFileURL } from 'node:url'

export const TOKEN = 'bot-token'

/**
 * YuChat's API and its file storage on one port. It takes one token and refuses any other as YuChat does. `answers`
 * replaces the answer to an endpoint, or to `upload`, with `{ status, body }`; `onRequest` sees every request.
 */
export async function startFakeYuChat({ port = 0, answers = {}, onRequest = () => {} } = {}) {
  let files = 0

  const server = createServer(async (request, response) => {
    const body = await buffer(request)
    // A request made through a proxy has the whole url here, so this server can be the proxy as well.
    const { pathname } = new URL(request.url, 'http://yuchat')
    const endpoint = request.method === 'PUT' ? 'upload' : pathname.replace('/public/v2/', '')
    onRequest({ endpoint, headers: request.headers, body })

    const { status = 200, body: answer } = answers[endpoint] ?? defaultAnswer(endpoint, request.headers)
    response.writeHead(status).end(typeof answer === 'object' ? JSON.stringify(answer) : answer)
  })

  function defaultAnswer(endpoint, headers) {
    if (endpoint === 'upload') return { body: '' }
    if (headers.authorization !== `Bearer ${TOKEN}`) {
      return { status: 403, body: { message: 'Authorization token is not valid', errorType: 'UNAUTHENTICATED' } }
    }
    switch (endpoint) {
      case 'getOrCreatePersonalChat': return { body: { chatId: 'p:personal' } }
      case 'getFileUploadUrl': {
        files += 1
        return { body: { fileId: `file-${files}`, uploadUrl: `${url}/storage/${files}?signature=signed` } }
      }
      case 'sendMessage': return { body: { messageId: 'message-1' } }
      default: return { status: 404, body: '' }
    }
  }

  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${server.address().port}`
  return { url, close: () => new Promise((resolve) => server.close(resolve)) }
}

// `node test/fake-yuchat.js <port>`: the server the workflow runs the action against, printing what it was sent.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await startFakeYuChat({
    port: Number(process.argv[2]),
    onRequest: ({ endpoint, body }) => console.log(`${endpoint} ${body}`),
  })
}
