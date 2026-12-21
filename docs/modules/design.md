# design — FactoryDesign

Дизайн-система: токены стиля и базовые компоненты. Подключается всегда.

## Что даёт
- `Theme` — цвета (`accent`, `onAccent`, `background`, `surface`, `textPrimary`, `textSecondary`), `cornerRadius`, `spacing`, `fontDesign`, `titleWeight`; `font(_:weight:)`, `titleFont`.
- Пресеты: `.minimal`, `.playful`, `.premium`, `.utility`; `Theme.preset("id")`. Описания — в `registry/designs.yaml`.
- `.theme(_:)` — кладёт тему в окружение и красит системные элементы акцентом.
- Кнопки: `.buttonStyle(.factoryPrimary)`, `.buttonStyle(.factorySecondary)`.
- `.factoryCard()` — карточка; `.factoryScreen()` — фон экрана и цвет текста.
- `Color(light:dark:)`, `Color(hex:)`.

## Подключение
Продукт `FactoryDesign`. На корневом view: `.theme(AppContent.theme)`. В экранах: `@Environment(\.theme) private var theme`.

## Свой стиль приложения
Чтобы приложения не выглядели одинаково, брать пресет как основу и менять поля:
```swift
static let theme: Theme = {
    var theme = Theme.playful
    theme.accent = Color(hex: 0x2EC4B6)
    theme.cornerRadius = 28
    return theme
}()
```

## Ограничения
- Цвета и размеры шрифтов в экранах не зашивать: только через `theme`.
- Библиотеки готовых экранов и анимаций пока нет.
