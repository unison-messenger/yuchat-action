import { createReadStream } from 'node:fs'
import { basename } from 'node:path'
import { parse, refused, unreachable } from './diagnostics.js'
import { request } from './http.js'

/** The calls of YuChat's public API the action makes. A failed one throws an Error written for the workflow's author. */
export class YuChat {
  #apiUrl
  #token
  #workspaceId

  constructor({ apiUrl, token, workspaceId }) {
    this.#apiUrl = apiUrl
    this.#token = token
    this.#workspaceId = workspaceId
  }

  async personalChat(memberId) {
    const goal = `open a personal chat with member ${memberId}`
    const [chatId] = await this.#call(goal, 'getOrCreatePersonalChat', { participant: memberId }, ['chatId'])
    return chatId
  }

  async uploadFile(chatId, { path, size }) {
    const goal = `attach ${path}`
    const [fileId, uploadUrl] = await this.#call(
      goal,
      'getFileUploadUrl',
      { accessChatId: chatId, fileName: basename(path) },
      ['fileId', 'uploadUrl'],
    )
    const storage = `the file storage ${new URL(uploadUrl).host}`
    const { status } = await request('PUT', uploadUrl, { 'Content-Length': size }, createReadStream(path))
      .catch((error) => { throw unreachable(goal, storage, error, 'Check that the runner can reach it.') })
    if (status < 200 || status >= 300) {
      // The storage's answer stays out of the log: it can quote the signed url.
      throw new Error(`Could not ${goal}. It was refused by ${storage} with HTTP ${status}.`)
    }
    return fileId
  }

  async sendMessage(chatId, text, fileIds) {
    const goal = `send the message to chat ${chatId}`
    const [messageId] = await this.#call(goal, 'sendMessage', { chatId, text, fileIds }, ['messageId'])
    return messageId
  }

  /** Returns the named fields of the answer, every one of them present. */
  async #call(goal, endpoint, parameters, fields) {
    const payload = JSON.stringify({ workspaceId: this.#workspaceId, ...parameters })
    const headers = {
      'Accept': 'application/json',
      'Authorization': `Bearer ${this.#token}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
    }
    const { status, body } = await request('POST', `${this.#apiUrl}/public/v2/${endpoint}`, headers, payload)
      .catch((error) => {
        throw unreachable(goal, this.#apiUrl, error, 'Check `api-url`, and that the runner can reach it.')
      })
    if (status !== 200) throw refused(goal, status, body)

    const answer = parse(body)
    const missing = fields.filter((field) => !answer?.[field])
    if (missing.length > 0) {
      throw new Error(`Could not ${goal}. The answer to ${endpoint} has no ${missing.join(', ')}. `
        + `Check that \`api-url\` is a YuChat server: ${this.#apiUrl}`)
    }
    return fields.map((field) => answer[field])
  }
}
