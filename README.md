# ❄️ Sport Quest — зимний трекер «Операция „Анти-спячка“»

С 1 декабря 2026 года по 28 февраля 2027 года участники записывают тренировки и выполняют девять
заданий Зимнего Бинго. Трекер считает Снежинки, серии активных дней и места в таблице лидеров.
Отчёты принимаются на [tl-sport.ru](https://tl-sport.ru) и в чате квеста. [Спецификация](SPEC.md)

## Стек
Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind v4 · Prisma 7 · PostgreSQL (Docker) · Vitest.

## Запуск локально
Требуются Node (через fnm) и Docker (Colima).

```bash
eval "$(fnm env)" && npm install
docker compose up -d              # Postgres на localhost:5433
cp .env.example .env              # при первом запуске
npm run db:migrate                # применяет миграции и создаёт зимний квест
npm run db:generate               # генерирует клиент Prisma
npm run db:seed                   # по желанию добавляет демонстрационные отчёты
npm run dev                       # http://localhost:3000
```

Seed добавляет трёх тестовых участников и примеры отчётов за уже наступившие даты квеста.

## Как это работает
- **Вход** — только через Telegram (OpenID Connect, `TELEGRAM_CLIENT_ID`/`TELEGRAM_CLIENT_SECRET`).
  Аккаунт создаётся при первом входе; usernames из `TELEGRAM_ADMIN_USERNAMES` получают права админа.
  С российского сервера Telegram недоступен, поэтому серверные запросы идут через `TELEGRAM_PROXY_URL`.
- В **отчёте** (`/log`) можно указать активности, шаги и задание бинго, приложить фото, видео или GPX-трек.
  Для «Йети» указывают суммарные шаги или километры, пройденные и пробежанные на улице за день.
  При `autoApprove` (по умолчанию включён) отчёт засчитывается сразу; иначе попадает в очередь модерации.
- **Подсчёт** — чистая функция `computeScore` в `src/lib/scoring/` пересчитывает всё из отчётов на каждый запрос.
  Правила и тесты там же (`npm test`).
- **Админка** (`/admin`) — модерация, участники, ручные корректировки баллов, номинации, настройки.
- **Итоги** (`/results`) открываются 28 февраля или раньше, если организатор их опубликует. «Снеговика Года» выбирают голосованием в чате,
  затем организатор записывает победителя в админке.

Загрузки хранятся в `./uploads` (переменная `UPLOAD_DIR`) и отдаются только авторизованным.

## Telegram-бот
Спецификация — [SPEC-TELEGRAM-BOT.md](SPEC-TELEGRAM-BOT.md). Отдельный процесс `scripts/bot.ts` (в проде — сервис `bot`
в `compose.prod.yml` на образе `-tools`) long-poll'ит Telegram через `TELEGRAM_PROXY_URL` (вебхуки с VPS не работают),
классифицирует сообщения группы через LLM (`LLM_BASE_URL`, официальный OpenAI API) и записывает отчёты через общий
`createReport` из `src/lib/reports/create.ts`. Веб-приложение с Telegram не общается вовсе. Бот молчалив: обычный
зачёт отмечается реакцией на исходном сообщении, а полноценный ответ уходит,
только если в нём есть кнопка или объяснение. Отчёты с сайта не анонсируются. Раз в неделю (вс 20:00 МСК) — дайджест.

Режимы `BOT_MODE`: `off` (не запускается), `shadow` (только классифицирует и пишет в лог на админке), `live`.
Первый запуск: задать `TELEGRAM_BOT_TOKEN`, отправить `/id` в группе, чтобы узнать `TELEGRAM_GROUP_CHAT_ID`, затем `shadow` на 2–3 дня.

```bash
npm run bot            # локально; нужны переменные из .env.example
npm run bot:eval       # прогон эвал-набора по промпту (нужен LLM)
npm run bot:import -- --dir ~/Downloads/ChatExport_…   # импорт истории чата из экспорта Telegram Desktop (JSON); --apply чтобы записать
npm run bot:replay-shadow                                # при переходе в live: записать отчёты, которые бот только фиксировал в shadow
```

## Скрипты
| Команда | Что делает |
|---|---|
| `npm run dev` | dev-сервер |
| `npm test` | vitest (движок подсчёта) |
| `npm run lint` | eslint |
| `npm run db:migrate` | prisma migrate dev |
| `npm run db:seed` | добавить тестовые данные зимнего квеста |
| `npm run db:studio` | Prisma Studio |
| `npm run bot` | Telegram-бот (worker) |
| `npm run bot:eval` | эвал LLM-извлечения |

## Начисление Снежинок

День с тренировкой любой длительности приносит 1 ❄️. Для бодрой прогулки порог — 10 000 шагов.
На третий, пятый и седьмой день серии бонус достигает 2, 5 и 10 ❄️ соответственно.
Семь дней подряд дают титул «Ледокол» на неделю. Задание бинго приносит ещё 3 ❄️ один раз за зиму.
В день засчитывается одно задание, за все девять можно набрать 27 ❄️.

## Деплой на VPS (tl-sport.ru)
На сервере RU1 `compose.prod.yml` поднимает Postgres, приложение, бота, Caddy и Xray-sidecar.
Telegram и HTTPS-соединение с официальным API OpenAI идут через Xray-sidecar, RU2 и выход `45.86.68.186`.
Топология, порты, доступ к панелям и порядок переноса описаны в [docs/infra.md](docs/infra.md).
Перенос выполняется через чистую установку и проверку свежего снимка данных. Перед публикацией старые app/bot останавливаются, данные обновляются ещё раз, а секреты CI в окружении `production` переключаются на RU1. Старый сервер и предыдущие тома сохраняются для отката; одновременно работает только один бот.

Разово на сервере: установить Docker, создать `/opt/sport-quest/.env.prod` по образцу `.env.prod.example`
(сгенерировать `POSTGRES_PASSWORD` и `SESSION_SECRET` через `openssl rand -hex 32`).
Также заполнить `XRAY_*` из приватной инфраструктурной конфигурации и `TELEGRAM_PROXY_URL=http://xray:18080`.
Для LLM задать `LLM_BASE_URL=https://api.openai.com`, `LLM_MODEL=gpt-6.1-terra` и `OPENAI_API_KEY`
из OpenAI API Platform (ключ CLIProxyAPI не подходит), а также `LLM_PROXY_URL=http://xray:18080`.
Порт sidecar на хост не публикуется; TLS устанавливается с `api.openai.com`, без CLIProxyAPI.
При переходе с CLIProxyAPI обновить старые `LLM_BASE_URL` и `LLM_MODEL` в `.env.prod`: они
переопределяют значения по умолчанию в Compose. Перед выкладкой проверить доступ к OpenAI
с сервера и выполнить `npm run bot:eval` с новым ключом; импорт и replay для проверки не нужны.
Проверка 2026-11-09 подтвердила доступ к модели Terra в официальном API OpenAI через рабочий sidecar. [Инфраструктура](docs/infra.md)

### Деплой идёт сам: push в `main` → прод

**Отдельного шага «выкатить» нет.** Любой коммит в `main` запускает
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), и через ~2–3 минуты изменения уже на
tl-sport.ru. `check` и `build` идут параллельно, `deploy` ждёт обоих (`needs: [check, build]`):

1. **check** — `npm ci`, `prisma generate`, `npm run lint`, `npm test`. `DATABASE_URL` здесь фиктивный:
   он нужен только чтобы резолвился `prisma.config.ts`, к базе никто не подключается.
   Красные тесты останавливают деплой.
2. **build** — два образа в GHCR из одного `Dockerfile`: стадия `runner` → `:<sha>` и `:latest`
   (само приложение), стадия `build` → `:<sha>-tools` и `:latest-tools` (полный исходник с `tsx` и
   Prisma CLI — на нём работают бот и разовые команды). Слои кешируются через `type=gha`.
3. **deploy** — окружение `production`: поднимает SSH-ключ из секретов и вызывает тот же `./deploy.sh`
   с `IMAGE_TAG=<sha>`. `concurrency: deploy-production` без `cancel-in-progress` — два деплоя никогда
   не идут внахлёст, следующий ждёт в очереди.

Секреты репозитория: `DEPLOY_HOST` (`root@<vps>`), `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`.

Что делает сам `deploy.sh` (он одинаковый для CI и для ручного запуска): rsync'ит на сервер только
`compose.prod.yml`, `Caddyfile`, `infra/` и себя → дописывает `IMAGE_TAG` в `.env.prod` (чтобы ручной
`docker compose up -d` поднял те же образы) → проверяет Compose → скачивает образы приложения,
собирает закреплённый sidecar и ждёт готовности БД/прокси → **`prisma migrate deploy`** →
`up -d --wait --remove-orphans` → чистит старые образы и кеш билдера.
То есть миграции применяются на каждом деплое автоматически.

Ручной запуск нужен в трёх случаях:

```bash
# 1. Откатиться на прошлый образ (тег = SHA любого зелёного коммита)
IMAGE_TAG=<sha> DEPLOY_HOST=root@<vps> ./deploy.sh

# 2. Передеплоить без нового коммита — вкладка Actions → Deploy → Run workflow (workflow_dispatch)

# 3. Выкатить с ноутбука в обход CI (если GitHub лежит); соберёт НЕ ваш код, а :latest из GHCR
DEPLOY_HOST=root@<vps> ./deploy.sh
```

Статус выкатки: `gh run list --workflow=deploy.yml` или `gh run watch`.

При деплое миграция создаёт зимний сезон. Отчёты, ручные корректировки и результаты
номинаций остаются привязаны к осеннему квесту. Новый сезон наследует настройку автоматического зачёта отчётов.
Участники входят через Telegram, администраторы задаются в `TELEGRAM_ADMIN_USERNAMES`.

Бэкап: `docker compose -f compose.prod.yml --env-file .env.prod exec db pg_dump -U sportquest sportquest > backup.sql`
и volume `uploads`.
