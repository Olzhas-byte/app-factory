# core — FactoryCore

Базовые вещи, которые нужны остальным модулям. Подключается всегда.

## Что даёт
- `AppConfig(displayName:privacyPolicyURL:termsURL:supportEmail:)` — факты о приложении. `supportURL` — готовая ссылка `mailto:`. `AppConfig.versionString` — «1.0.0 (3)».
- `Log(category:)` — `info(_:)`, `error(_:)` в системный лог под bundle id приложения.

## Подключение
`project.yml` → `dependencies`: `- package: FactoryKit` / `product: FactoryCore`.

## Пример
```swift
static let config = AppConfig(displayName: "Demo", supportEmail: "help@example.com")
```

## Ограничения
Сообщения лога пишутся как публичные: личные данные пользователя в них не передавать.
