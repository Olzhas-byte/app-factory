# purchases — FactoryPurchases

Покупки и подписки на StoreKit 2, без сервера и сторонних SDK. Зависит от `core`, `design`.

## Что даёт
- `PurchaseStore(productIDs:)` — `load()`, `purchase(_:)`, `restore()`, `isPro`, `products`, `purchasedProductIDs`, `lastError`.
- `PaywallView(store:title:benefits:config:)` — пейвол в стиле темы: выгоды, кнопка на каждый продукт, восстановление, ссылки Terms и Privacy.

## Подключение
Продукт `FactoryPurchases`.
```swift
@StateObject private var store = PurchaseStore(productIDs: ["com.example.app.pro.monthly"])
// на корневом view:
.task { await store.load() }
.sheet(isPresented: $showPaywall) {
    PaywallView(store: store, title: "Pro", benefits: ["…"], config: AppContent.config)
}
```
Платные функции закрывать по `store.isPro`.

## Что нужно вне кода
- Продукты с теми же id созданы в App Store Connect, у подписок заполнена группа.
- В `AppConfig` заданы `termsURL` и `privacyPolicyURL`: без ссылок на пейволе ревью отклоняет.
- Подписано Paid Apps Agreement и заполнены банковские данные, иначе продукты не загрузятся.

## Ограничения
- `isPro` = пользователь владеет любым продуктом из списка. Разных уровней доступа нет.
- Тексты «Restore purchases», «Terms of Use», «Privacy Policy» английские.
- Нет пробных периодов в интерфейсе, промо-предложений, аналитики выручки. Нужны — рассмотреть RevenueCat.
- Проверено только компиляцией: реальная покупка в TestFlight ещё не проходилась.
