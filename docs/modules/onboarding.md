# onboarding — FactoryOnboarding

Листаемый онбординг с одной кнопкой. Зависит от `design`.

## Что даёт
- `OnboardingPage(systemImage:title:text:)` — страница: SF Symbol, заголовок, текст.
- `OnboardingView(pages:nextTitle:finishTitle:onFinish:)`.

## Подключение
Продукт `FactoryOnboarding`. Показ один раз — через `@AppStorage("didFinishOnboarding")` в `App` (так сделано в шаблоне).

## Пример
```swift
OnboardingView(pages: AppContent.onboarding, nextTitle: "Далее", finishTitle: "Начать") {
    didFinishOnboarding = true
}
```

## Ограничения
- Подписи кнопок по умолчанию английские: для другого языка передавать `nextTitle` и `finishTitle`.
- Только иконки SF Symbols, без своих иллюстраций. Вариант один; запрос разрешений и пейвол в онбординг не встроены.
