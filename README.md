# YuChat Notify GitHub Action

GitHub Action для отправки сообщений в [YuChat](https://yuchat.ai) чаты.

## Inputs

| Параметр | Обязательный | Описание |
|----------|:---:|----------|
| `api-url` | нет | Базовый URL API YuChat. По умолчанию `https://yuchat.ai`. Для on-prem инсталляций укажите свой URL. |
| `token` | да | Bearer-токен бота YuChat |
| `workspace-id` | да | ID воркспейса |
| `chat-id` | * | ID чата-получателя |
| `member-id` | * | Membership ID получателя для личных сообщений (альтернатива `chat-id`) |
| `message` | да | Текст сообщения (поддерживается Markdown) |
| `files` | нет | Пути к файлам для прикрепления (каждый путь на новой строке) |

> \* Необходимо указать либо `chat-id`, либо `member-id`. При использовании `member-id` action автоматически создаст или найдёт личный чат с указанным участником.

## Использование

### Отправка в чат

```yaml
- name: Send YuChat notification
  uses: unison-messenger/gh-yuchat-action@main
  with:
    token: ${{ secrets.YUCHAT_BOT_TOKEN }}
    workspace-id: ${{ secrets.YUCHAT_WORKSPACE_ID }}
    chat-id: ${{ secrets.YUCHAT_CHAT_ID }}
    message: 'Hello from GitHub Actions!'
```

### Личное сообщение по member-id

```yaml
- name: Send direct message
  uses: unison-messenger/gh-yuchat-action@main
  with:
    token: ${{ secrets.YUCHAT_BOT_TOKEN }}
    workspace-id: ${{ secrets.YUCHAT_WORKSPACE_ID }}
    member-id: ${{ env.RECIPIENT_MEMBER_ID }}
    message: 'Build completed for your PR'
```

### Сообщение с файлами

```yaml
- name: Send report
  uses: unison-messenger/gh-yuchat-action@main
  with:
    token: ${{ secrets.YUCHAT_BOT_TOKEN }}
    workspace-id: ${{ secrets.YUCHAT_WORKSPACE_ID }}
    chat-id: ${{ secrets.YUCHAT_CHAT_ID }}
    message: 'Test report attached'
    files: |
      build/reports/tests/index.html
      build/reports/detekt/detekt.html
```

### Уведомление о неудачном билде

```yaml
- name: Notify on failure
  if: failure()
  uses: unison-messenger/gh-yuchat-action@main
  with:
    token: ${{ secrets.YUCHAT_BOT_TOKEN }}
    workspace-id: ${{ secrets.YUCHAT_WORKSPACE_ID }}
    chat-id: ${{ secrets.YUCHAT_CHAT_ID }}
    message: |
      **Build failed** in [${{ github.repository }}](${{ github.server_url }}/${{ github.repository }})
      Branch: `${{ github.ref_name }}`
      [View run](${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }})
```

### Уведомления об успехе и неудаче (PR checks)

```yaml
- name: Notify on failure
  if: failure()
  uses: unison-messenger/gh-yuchat-action@main
  with:
    api-url: ${{ vars.YUCHAT_API_URL }}
    token: ${{ secrets.YUCHAT_BOT_TOKEN }}
    workspace-id: ${{ secrets.YUCHAT_WORKSPACE_ID }}
    chat-id: ${{ env.YUCHAT_CHAT_ID }}
    message: |
      **Checks failed** in [${{ github.repository }}](${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }})
      PR: [${{ github.event.pull_request.title }}](${{ github.event.pull_request.html_url }})

- name: Notify on success
  if: success()
  uses: unison-messenger/gh-yuchat-action@main
  with:
    api-url: ${{ vars.YUCHAT_API_URL }}
    token: ${{ secrets.YUCHAT_BOT_TOKEN }}
    workspace-id: ${{ secrets.YUCHAT_WORKSPACE_ID }}
    chat-id: ${{ env.YUCHAT_CHAT_ID }}
    message: |
      **Checks passed** in [${{ github.repository }}](${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }})
      PR: [${{ github.event.pull_request.title }}](${{ github.event.pull_request.html_url }})
```

## Получение токена

Токен бота можно получить через `aibot@yuchat.ai` с помощью команды `/botcreate`.

## On-prem

Для on-prem инсталляций YuChat укажите соответствующий базовый URL вашего сервера в параметре `api-url`.
