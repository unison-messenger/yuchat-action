# YuChat Notify GitHub Action

GitHub Action для отправки сообщений в [YuChat](https://yuchat.ai) чаты.

## Inputs

| Параметр | Обязательный | Описание |
|----------|:---:|----------|
| `api-url` | да | Базовый URL API YuChat (например `https://api.yuchat.ru`). Для on-prem инсталляций укажите свой URL. |
| `token` | да | Bearer-токен бота YuChat |
| `workspace-id` | да | ID воркспейса |
| `chat-id` | да | ID чата-получателя |
| `message` | да | Текст сообщения (поддерживается Markdown) |

## Использование

### Базовый пример

```yaml
- name: Send YuChat notification
  uses: unison-messenger/gh-yuchat-action@main
  with:
    api-url: https://api.yuchat.ru
    token: ${{ secrets.YUCHAT_BOT_TOKEN }}
    workspace-id: ${{ secrets.YUCHAT_WORKSPACE_ID }}
    chat-id: ${{ secrets.YUCHAT_CHAT_ID }}
    message: 'Hello from GitHub Actions!'
```

### Уведомление о неудачном билде

```yaml
- name: Notify on failure
  if: failure()
  uses: unison-messenger/gh-yuchat-action@main
  with:
    api-url: https://api.yuchat.ru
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
