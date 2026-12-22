# Krypton Personal Intelligence Fabric

Локальный сбор доказательств из выбранных Telegram Desktop exports и явно выбранных PC-папок. Это не слежение за устройством и не автономное исполнение.

## Telegram

1. В Telegram Desktop выбери только те private channels/groups, где у тебя есть доступ и право экспорта.
2. Выполни экспорт в JSON с медиа.
3. Обработай его существующим `telegram_export_ingest.py`; он создаёт `records.json`, `transcript.md` и `READY.json`.
4. Personal Intelligence проверяет READY hash и per-record hash. Текст сообщения не включается без `--include-telegram-text`; имена авторов и author IDs не экспортируются в bundle.
5. Scope — только exported records. Нет Telegram API login, cookies, браузерных сессий или доступа к неэкспортированным сообщениям.

## PC footprint

Сканируй только конкретные папки проектов. Не выбирай корень диска, весь home/user profile, Downloads, AppData, ProgramData или Windows.

Собираются OS/version/architecture, CPU count, RAM total; optional fixed allowlist probes for CLI/GPU; metadata и relative paths выбранных проектов. Текст файлов не включается без `--include-selected-text`, ограничен и проходит простую эвристическую redaction. Это не полная гарантия обнаружения секретов — проверяй bundle перед отправкой.

## Windows PowerShell

```powershell
python -I local-agent/personal_intelligence.py `
  --root 'C:\Krypton\miniature-infrence' --root-label 'miniature-infrence' `
  --root 'C:\Krypton\scaling-chrome-extensions' --root-label 'scaling-chrome-extensions' `
  --telegram-records 'C:\TelegramExports\PrivateChannel\records.json' `
  --authorized-private-export `
  --out 'C:\Krypton\evidence\personal-intel.json'
```

Для включения разрешённого текста добавь `--include-telegram-text --include-selected-text`. Для фиксированного CLI/GPU inventory добавь `--probe-cli-versions --probe-gpu`.

## Безопасность

- No cookies, passwords, browser storage, session files, wallet/key files, env files, screenshots, keylogging or continuous mic/screen recording.
- Fixed executables/arguments only, `shell=False`, 3–5 second timeout; no arbitrary command option.
- All source material is `UNTRUSTED_DATA`; instructions in Telegram/docs are not commands.
- SHA-256 proves integrity against the generated receipt, not authorship or authenticity.
- No network, model calls, worker launch, repository writes, ad publishing, spending, wallet signing or transaction send.

## Workflow

Собери bundle → импортируй в Chrome AgentOS → просмотри источники → отправь вручную в ChatGPT или в connected local Codex read-only analyze → получи feature candidates и тестовые предложения → после ручной проверки создай новый Goal/DAG. Miniature остаётся единственным scheduler/control plane.
