# Лабораторна робота №5. Автентифікація та авторизація NestJS

**Студент:** Демешко Євгеній

NestJS API категорій і товарів перевіряє JWT від Keycloak. Читання дозволене ролі `ProductsApiViewer`, створення, зміна і видалення — ролі `ProductsApiWriter`.

## Запуск

Потрібні Docker і Node.js. Порт 8080 має бути вільний.

```bash
docker compose up -d
node keycloak/setup.mjs
cd api
npm install
copy .env.example .env
npm run build
npm run seed
npm run start:dev
```

Після старту:

- адмінка Keycloak: http://localhost:8080 (логін `admin`, пароль `admin`, realm `yevhenii`)
- API: http://localhost:3000
- Swagger UI: http://localhost:3000/api

PostgreSQL для API публікується на порту **5434**, бо 5433 на цій машині вже зайнятий іншим контейнером. У `.env` це `DB_PORT=5434`.

Зупинити контейнери: `docker compose down`.

## Keycloak

Realm `yevhenii` повторює конфігурацію попередньої лабораторної (`nest-app`, `swagger-app`, `service-app`, групи, `user1`–`user3`) і додає клієнт цієї роботи.

| Об'єкт | Значення |
|---|---|
| Клієнт `products-app` | Confidential. Authorization Code, Client Credentials, Direct access grants. Секрет `products-app-secret` |
| Роль клієнта | `ProductsApiViewer` — перегляд |
| Роль клієнта | `ProductsApiWriter` — створення, зміна, видалення |
| `viewer` | лише `ProductsApiViewer`, пароль `password` |
| `writer` | лише `ProductsApiWriter`, пароль `password` |
| Service account | обидві ролі |

Redirect URI для Swagger: `http://localhost:3000/api/oauth2-redirect.html`. Для Postman: `https://oauth.pstmn.io/v1/callback`.

Keycloak 24 не використовує префікс `/auth`. Адреса сервера: `http://localhost:8080`.

## API

Глобальні `AuthGuard`, `ResourceGuard` і `RoleGuard` з `nest-keycloak-connect`. На методах, які віддають дані, стоїть `@Roles('ProductsApiViewer')`. На методах, які змінюють дані, стоїть `@Roles('ProductsApiWriter')`. Корінь `GET /` позначений `@Public()`.

Swagger описує два потоки OAuth 2.0 клієнта `products-app`: `authorizationCode` і `clientCredentials`. Кнопка Authorize у Swagger підставляє client id і секрет.

Колекція Postman: `postman/products-api.postman_collection.json`. Запити й відповіді перевірки: `auth-test.md`. Повторити перевірку: `node scripts/auth-test.mjs` (Keycloak і API мають уже працювати).

Знімки ходу роботи лежать у `screenshots`: консоль Keycloak, клієнт `products-app`, ролі, користувачі `viewer` і `writer`, service account, а також Swagger з authorization code і client credentials.
