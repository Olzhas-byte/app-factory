---
name: ship
description: Выгрузить приложение фабрики в TestFlight. Использовать, когда владелец говорит «выгрузи», «в TestFlight», «отправь сборку», «/ship».
---

# Выгрузка в TestFlight

Выгрузка запускается из репозитория фабрики: ключи подписи лежат только здесь, код приложения подтягивается по имени репозитория.

## Перед запуском

1. Прочитать `docs/setup.md`. Если разовая настройка не завершена, сказать владельцу, чего не хватает, и остановиться.
2. В репозитории приложения `main` зелёный.
3. Запись приложения с этим bundle id есть в App Store Connect. Если нет — её создаёт владелец в браузере (Apps → «+» → New App); дать ему название, bundle id и SKU.
4. Иконка заменена с заглушки (1024×1024, без прозрачности), тексты разрешений на месте.
5. Внутри приложения открывается политика конфиденциальности (`privacyPolicyURL` в `AppContent.swift` не `nil`), есть `Sources/PrivacyInfo.xcprivacy` с причинами для всех используемых API и экран лицензий сторонних библиотек.
6. Есть покупки — на пейволе ссылки на Terms и Privacy и кнопка восстановления.

## Запуск

Профили подписи создаются сами, в том числе для расширений из `extensions` в `app.yaml` (их bundle id сначала зарегистрировать: `node scripts/asc.mjs bundle <id> <имя>`):

```
gh workflow run testflight.yml -R <owner>/app-factory -f app=<Name>
```

Следить: `gh run watch -R <owner>/app-factory`, при ошибке `gh run view --log-failed`.

## После

- `status: testflight` в `app.yaml` приложения и в `registry/apps.yaml` фабрики.
- Сказать владельцу номер сборки и что она появится в TestFlight после обработки Apple.
- Запустить навык `harvest`.

## App Store

Только по прямой команде владельца. Порядок: `listing`, `screenshots`, `review` (контакт), `territories`, `attach`, `submit` — всё командами `node scripts/asc.mjs`.
