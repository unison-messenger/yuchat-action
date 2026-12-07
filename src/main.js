import { readInputs } from './inputs.js'
import { YuChat } from './yuchat.js'

async function run() {
  const { memberId, message, files, ...inputs } = await readInputs()
  const yuchat = new YuChat(inputs)

  let { chatId } = inputs
  if (!chatId) {
    chatId = await yuchat.personalChat(memberId)
    console.log(`Resolved personal chat (chatId: ${chatId})`)
  }

  const fileIds = []
  for (const file of files) {
    const fileId = await yuchat.uploadFile(chatId, file)
    console.log(`Uploaded file: ${file.path} (fileId: ${fileId})`)
    fileIds.push(fileId)
  }

  // Code points, as YuChat counts them against its limit.
  console.log(`Sending the message to chat ${chatId}: characters: ${[...message].length}, files: ${fileIds.length}`)
  const messageId = await yuchat.sendMessage(chatId, message, fileIds)
  console.log(`Message sent successfully (messageId: ${messageId})`)
}

try {
  await run()
} catch (error) {
  // An annotation is one line: the runner turns these escapes back into the characters.
  const text = error.message.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')
  console.log(`::error title=YuChat message not sent::${text}`)
  process.exitCode = 1
}
