import http from 'node:http'
import https from 'node:https'
import { Readable } from 'node:stream'
import { text } from 'node:stream/consumers'
import { pipeline } from 'node:stream/promises'

/**
 * Sends `body`, a string or a stream, and resolves to the answer, whatever its status.
 *
 * The agent takes http_proxy, https_proxy and no_proxy from the environment, which `fetch` by default does not.
 */
export async function request(method, url, headers, body) {
  const client = new URL(url).protocol === 'http:' ? http : https
  const agent = new client.Agent({ proxyEnv: process.env })
  const outgoing = client.request(url, { method, headers, agent })
  const answer = new Promise((resolve, reject) => {
    outgoing.on('error', reject)
    outgoing.on('response', (response) => {
      text(response).then((body) => resolve({ status: response.statusCode, body }), reject)
    })
  })
  // A failure to read or send the body reaches `answer` as the request's error. One that comes after the answer is a
  // server that refused without reading to the end, and its answer is what counts.
  pipeline(Readable.from(body), outgoing).catch(() => {})
  return answer
}
