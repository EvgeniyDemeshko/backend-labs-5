# Перевірка авторизації

Скрипт `scripts/auth-test.mjs` отримує токени і викликає API. Сирі JWT у цей файл не записуються.

## Хто в токені

Ролі лежать у `resource_access.products-app.roles`.

| Токен | Користувач | Ролі |
|---|---|---|
| Password grant `viewer` | `viewer` | `ProductsApiViewer` |
| Password grant `writer` | `writer` | `ProductsApiWriter` |
| Client credentials | `service-account-products-app` | `ProductsApiViewer`, `ProductsApiWriter` |
| Authorization code `viewer` | `viewer` | `ProductsApiViewer` |
| Authorization code `writer` | `writer` | `ProductsApiWriter` |

Authorization code проходить форму входу Keycloak і обмін `code` на token endpoint клієнта `products-app`. Client credentials іде на той самий token endpoint з `grant_type=client_credentials`.

## Відповіді API

| Запит | Результат |
|---|---|
| `GET /` без токена | 200 `Hello World!` |
| `GET /categories` без токена | 401 `Unauthorized` |
| `GET /categories` як `viewer` (password і authorization code) | 200 |
| `POST /categories` як `viewer` | 403 `Forbidden resource` |
| `GET /categories` як `writer` | 403 `Forbidden resource` |
| `POST /categories` як `writer` (password) | 201, створена категорія |
| `DELETE /categories/{id}` як `writer` | 204 |
| `GET /categories` як service account | 200 |
| `POST /products` як `writer` (authorization code) | 201 |
| `POST /products` як `viewer` (authorization code) | 403 `Forbidden resource` |

Приклад відмови без токена:

```json
{
  "statusCode": 401,
  "message": "Unauthorized"
}
```

Приклад відмови, коли роль не збігається:

```json
{
  "message": "Forbidden resource",
  "error": "Forbidden",
  "statusCode": 403
}
```

Swagger UI відкривається на http://localhost:3000/api. У специфікації `/api-json` є окремі схеми `authorizationCode` і `clientCredentials`. Ті самі виклики зняті в `screenshots`: `viewer` читає список (200) і не може створити запис (403), `writer` не читає список (403) і створює категорію (201), service account через client credentials читає список (200).
