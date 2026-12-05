<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="200" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://coveralls.io/github/nestjs/nest?branch=master" target="_blank"><img src="https://coveralls.io/repos/github/nestjs/nest/badge.svg?branch=master#9" alt="Coverage" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Requirements

- Node.js **24.x** (required: NestJS 12 packages are ESM-only and are consumed from this
  CommonJS application via `require(esm)`, which needs Node >= 20.19 / 22.12 / 24)
- npm 11+

## Tooling notes

- **Prisma 7**: the client is generated with the `prisma-client` generator into
  `src/generated/prisma` (CommonJS output) and uses the PostgreSQL driver adapter
  (`@prisma/adapter-pg`). Connection URLs are configured in `prisma.config.ts`; the schema
  itself no longer declares `url`. `.env` is loaded explicitly (`dotenv/config`).
- **Hosted Postgres (Supabase/Neon)**: no extra Supabase keys are involved — it is just
  `DATABASE_URL`. If you use a connection pooler, keep the pooled URL (`:6543` on Supabase)
  in `DATABASE_URL` for the app and set `DIRECT_URL` (`:5432`) so migrations bypass the
  pooler. Supabase URLs need `?sslmode=require`. See `.env.example`.
- **Tests**: [Vitest](https://vitest.dev) with SWC (`vitest.config.mts`), because NestJS 12
  ships ESM-only packages that the Jest CommonJS runtime cannot load.
- **Linting**: ESLint 10 flat config (`eslint.config.mjs`).

## Installation

```bash
$ npm install
```

Create your local environment file from the template and fill in the required
values (`DATABASE_URL`, `JWT_SECRET_KEY`, `PUSHER_*`):

```bash
$ cp .env.example .env
```

## Running the app

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Bill of materials & assemblies (BOM)

A parent item (e.g. a complete engine) declares the components it is built from. `quantity` is
per **one** parent unit; `isOptional` components are only consumed when explicitly requested.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/items/:id/components` | add a component (`componentItemId`, `quantity` default 1, `isOptional`, `sortOrder`) |
| `GET` | `/items/:id/components` | list components with their on-hand stock |
| `DELETE` | `/items/:id/components/:componentItemId` | detach a component |
| `GET` | `/items/:id/availability` | on hand, buildable-from-parts, effective available |
| `POST` | `/stock-movements/assemble` | consume components → produce parent units |
| `POST` | `/stock-movements/disassemble` | consume parent units → return components to stock |
| `GET` | `/stock-movements` | movement history (`type`, `parentItemId`, pagination) |
| `GET` | `/stock-movements/:id` | one movement with its lines |

```bash
# engine = 4 pistons + 1 cylinder head (head is optional)
curl -X POST http://localhost:3000/items/1/components \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"componentItemId": 11, "quantity": 4}'

# build 2 engines from loose parts (fails with 400 if any component is short)
curl -X POST http://localhost:3000/stock-movements/assemble \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"parentItemId": 1, "quantity": 2, "note": "shop order 42"}'

# pull the head out of 1 engine and put it back into loose stock
curl -X POST http://localhost:3000/stock-movements/disassemble \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"parentItemId": 1, "quantity": 1}'

# only parents / only children
curl "http://localhost:3000/items?topLevelOnly=true" -H "Authorization: Bearer $TOKEN"
curl "http://localhost:3000/items?parentItemId=1" -H "Authorization: Bearer $TOKEN"
```

Guarantees:

- assemble/disassemble run in a single DB transaction; stock rows are decremented with a
  `quantity >= n` guard so concurrent movements can never drive stock negative;
- a component that would create a circular item hierarchy (`A → B → A`) is rejected, both when
  editing `parentItemId` and when adding a BOM line;
- stock only ever moves through these endpoints — selling still decrements the item that was
  actually sold, so a parent and its parts stay independent until you assemble/disassemble.

### Serialized units (opt-in: `trackingMode: "SERIAL"`)

High-value items (engines, gearboxes) can track one row per physical unit. Stock quantity is kept
in sync by these operations (receive/scrap/install/detach move it; selling moves it as before).

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/items/:id/units` | receive units, `{ "serials": ["ENG-001"] }` (item must be SERIAL; stock += n) |
| `GET` | `/items/:id/units?status=IN_STOCK` | list units |
| `GET` | `/item-units/:id` | unit detail |
| `POST` | `/item-units/:id/install` | `{ "parentUnitId": 12 }` — component must be in that parent's BOM; stock -= 1 |
| `POST` | `/item-units/:id/detach` | back to `IN_STOCK`, stock += 1 |
| `POST` | `/item-units/:id/scrap` | `{ "reason": "cracked head" }`, stock -= 1 |

Selling a SERIAL item requires the exact serials for the line:

```bash
curl -X POST http://localhost:3000/transactions \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"type":"SELL","customerId":3,"paymentMethod":"CASH",
       "items":[{"itemId":1,"quantity":1,"unitPrice":4500,"unitSerials":["ENG-001"]}]}'
```

`GET /items/:id/availability` reports `trackingMode`, `inStockUnits` and `drift`
(`stockQuantity - inStockUnits`). Switching `QUANTITY → SERIAL` requires stock 0; switching
`SERIAL → QUANTITY` requires every unit to be sold or scrapped.

Run the new migrations before deploying: `npx prisma migrate deploy` (the Docker entrypoint does
this automatically).

## Debt alerts

Alerts are classified hourly from open debts (`approaching` ≤3 days, `due` ≤1 day, `overdue`) and
persisted, so the API can list them and track read state. Pusher still delivers them live
(`debt-alerts` channel, payload now includes `alertId`).

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/debt-alerts/all` | list alerts (`entityType`, `alertType`, `isRead`, `skip`, `take`) |
| `GET` | `/debt-alerts/active` | unread alerts only |
| `GET` | `/debt-alerts/counters` | `{ total, unread, read, byEntityType, byAlertType }` |
| `GET` | `/debt-alerts/type/:type` | `customer` \| `supplier` |
| `GET` | `/debt-alerts/alert-type/:type` | `approaching` \| `due` \| `overdue` |
| `PUT` | `/debt-alerts/:id/mark-read` | mark one alert read (idempotent) |
| `PUT` | `/debt-alerts/mark-all-read` | mark all unread alerts read → `{ updated }` |
| `POST` | `/debt-alerts/trigger` | run the scan now (Admin) |
| `POST` | `/debt-alerts/reset-flags` | reset one-time flags **and** clear the feed (Admin) |
| `GET` | `/debt-alerts/status` | system status / `pusherConfigured` |

Alert rows are upserted per `(entityType, debtId, alertType)` — re-scanning updates amount/due date
without duplicating rows and never resets `isRead`.

## Docker

Build and run the API together with PostgreSQL:

```bash
$ cp .env.example .env     # set at least JWT_SECRET_KEY (and PUSHER_* if you use debt alerts)
$ docker compose up --build
```

- API: http://localhost:3000 · Swagger UI: http://localhost:3000/api
- `db` is PostgreSQL 18 with a named volume; `api` waits for its healthcheck, applies
  pending migrations (`prisma migrate deploy`) and then starts `node dist/main.js`.
  Set `RUN_MIGRATIONS=false` to start without touching the schema.
- Inside Compose the API connects to the `db` service: `DATABASE_URL` is built from
  `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB`. For an external database set
  `DOCKER_DATABASE_URL` (a `.env` value like `DATABASE_URL=...localhost...` is for
  running the app directly on the host, not inside the container).
- Uploaded profile images persist in the `uploads` volume (`/app/uploads`).
- Build the image alone: `docker build -t wms-api .`
- Seed demo data from the host (the DB port is published):

```bash
$ DATABASE_URL='postgresql://postgres:postgres@localhost:5432/warehouse?schema=public' npm run db:seed
```

`NODE_ENV=production` in the container marks cookies `Secure`, so use HTTPS in front of it
— or set `NODE_ENV=development` for throwaway local HTTP testing.

## Test

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://kamilmysliwiec.com)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](LICENSE).
