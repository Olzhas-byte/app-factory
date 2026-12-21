# analytics — FactoryAnalytics

Единая точка отправки событий. Подключается всегда. Зависит от `core`.

## Что даёт
- `Analytics.shared.track("event", properties: ["key": "value"])`.
- `AnalyticsProvider` — протокол назначения событий.
- `ConsoleAnalyticsProvider` — пишет события в системный лог.

## Подключение
Продукт `FactoryAnalytics`. В `init()` приложения: `Analytics.shared.add(ConsoleAnalyticsProvider())`.

## Свой сервис
Написать тип с `AnalyticsProvider` в приложении и добавить через `add`. Экраны при этом не меняются.

## Ограничения
- Событий без провайдеров никто не получает: это не ошибка.
- Провайдера стороннего сервиса в модуле пока нет. Сбор данных сторонним сервисом нужно отразить в App Privacy в App Store Connect.

## Имена событий
`snake_case`, глагол в прошедшем времени: `onboarding_finished`, `paywall_shown`, `purchase_completed`.
