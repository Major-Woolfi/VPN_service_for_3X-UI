# VPN_service_for_3X-UI - полноценный VPN-сервис для коммерческих VPN-проектов

[![Stars](https://img.shields.io/github/stars/Major-Woolfi/VPN_service_for_3X-UI?style=social)](https://github.com/Major-Woolfi/VPN_service_for_3X-UI/stargazers)
[![Issues](https://img.shields.io/github/issues/Major-Woolfi/VPN_service_for_3X-UI)](https://github.com/Major-Woolfi/VPN_service_for_3X-UI/issues)
[![License](https://img.shields.io/github/license/Major-Woolfi/VPN_service_for_3X-UI)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/Major-Woolfi/.github/blob/main/community/CONTRIBUTING.md)
![Status](https://img.shields.io/badge/Status-active-brightgreen)

[🐛 Сообщить о баге](https://github.com/Major-Woolfi/VPN_service_for_3X-UI/issues/new) •
[💡 Предложить идею](https://github.com/Major-Woolfi/VPN_service_for_3X-UI/discussions)

> Советую также посмотреть тематические репозитории:
> [рабочие и стабильные конфигурации для XRay, панели 3X-UI и настройки клиентских приложений](https://github.com/Major-Woolfi/3X-UI-Configs)
> и [продвинутый бот-Inviter для пиара всеми способами](https://github.com/Major-Woolfi/Inviter)

---

## 📖 Описание проекта

### Идея и концепция

**VPN_service_for_3X-UI** - это проект, созданный для решения конкретной задачи: автоматизация,
упрощение и удешевление VPN-бизнеса.

Проект разработан и поддерживается единственным владельцем и основателем VPN-сервиса Major Woolfi.
Основная идея родилась из необходимости иметь бота для собственного VPN-проекта. Проект воплощает
подход автоматизации, упрощения, ускорения и удешевления рутинных задач, что позволяет добиться
максимально комфортной и быстрой работы.

### Полное описание

Проект ориентирован на владельца VPN-проекта и помогает автоматизировать управление сервисом:

- Автоматизация сервиса
- Снижение ручной нагрузки на владельца проекта
- Упрощение UX до комфортного уровня

Ключевые принципы проекта:

1. **Простота** - упрощение сложных процессов
2. **Удобство** - сделать выполнение задачи максимально удобным
3. **Надёжность** - максимальная устойчивость к любому сценарию использования
4. **Гибкость** - максимально гибкие настройки

### Для кого этот проект

- Владельцы VPN-проектов
- Разработчики собственных ботов и сайтов

> Но на этом аудитория не ограничивается. Она ограничивается лишь вашей фантазией.

---

## ✨ Реализованные фичи

### 🤖 Bot

#### Основное меню

Главное меню бота (через `build_main_keyboard`) доступно всем пользователям. Владелец сервиса имеет
доступ к функциям управления:

- **Купить** - покупка/продление подписки
- **Моя подписка** - статус, трафик, VPN-ссылки (sub + JSON), продление
- **Настройка клиента** - инструкции и ссылки на приложения (INCY, v2RayTun)
- **FAQ** - часто задаваемые вопросы
- **Реферальная система** - ваша реферальная ссылка
- **Стать партнёром** - заявка на партнёрство
- **Язык** - смена языка интерфейса (7 языков)
- **Сайт** - ссылка на веб-интерфейс
- **Поддержка** - ссылка на Telegram-чат поддержки
- **Публичная оферта / Политика конфиденциальности / Условия ИПП** - юридические ссылки (для
  владельца: дополнительно "Ожидающие платежи", "Партнёрские заявки", "Инструменты отладки")

#### Подписки

- **Бесплатный trial** - тариф с ценой 0 (определяется автоматически по `price_rub == 0`).
 Доступен один раз для новых пользователей с привязанным Telegram.
 Администраторы, партнёры и совладельцы не могут оформлять тарифы и брать тестовые
 подписки - только просматривать актуальный список |
- **Готовые тарифы**: Try!, Simple, Medium, Unlimited; каталог выбирается через `TARIFF_MODE` в
  `bot/.env`: `old` - `bot/data/tarifs.json` (по умолчанию), `new` - `bot/data/tarifs_new.json`
- **Кастомный тариф** - пошаговый мастер (4 шага): трафик (1-36500 ГБ), IP-лимит (1-30), срок (1-365
  дней), локации (выбор из доступных inbound'ов). Цена рассчитывается по формуле:
  `total = base + GB × gb_coef + IP × D × ip_day_coef + ΣLOC × D`
- **Продление** - обновление конфигурации с сохранением данных пользователя
- **Удаление подписки** - очистка истекших/неактивных подписок (cleanup). В режиме `new` при
  исчерпании трафика подписка НЕ удаляется: клиент отключается на панели, штраф начисляется один
  раз, включение происходит только после сброса трафика
- **Вечные подписки** - каноничная админ-подписка и подписки совладельцев не истекают и не очищаются
  авто-нормализатором/cleanup по сроку или трафику
- **Согласованность партнёрки** - партнёрская подписка и статус партнёра очищаются только вместе
  (через деактивацию партнёрства); заявка на вывод средств не снимает партнёрку
- **Общий список локаций** - `bot/data/servers.json`, используется обоими режимами тарифов
- **Режим `new`** - все сервера доступны в каждом тарифе, трафик сбрасывается раз в 30 дней,
  при остатке меньше 10 ГБ отправляется уведомление с датой следующего сброса. Точка отсчёта цикла
  хранится в `users.traffic_reset_at` и обновляется после каждого сброса. Признак отключения за
  трафик хранится в `users.traffic_disabled`. Объём тарифа показывается как `200 ГБ/мес`, срок
  `360 дней` отображается как `1 год` (поддерживается и запись `duration_months: 12` в каталоге).
  ID тарифов в двух каталогах не должны пересекаться, проверка выполняется при старте. Если во всех
  платных тарифах `new` совпадают устройства или трафик, ограничение выводится одной строкой ниже
  карточек перед списком доступных стран.

#### Статистика трафика

- Отображение трафика по устройству и в агрегате
- Ручной и автоматический сброс (через меню владельца)

#### Платёжные системы

- **Перевод на карту (P2P)** - оплата через `create-checkout` с возвратом
  `payment_details.card_number`, проверка вручную (рекомендуется писать в поддержку через 5-10 минут
  с чеком)
- **ЮMoney (Быстрый платёж)** - оплата через `create-checkout` с возвратом `checkout_url` (YooMoney
  для некириллических языков, ЮMoney для RU/BE)
- **Общий флоу**: `POST /api/v1/payments/create-checkout` возвращает `payment_id`, `amount_rub`,
  `discount_percent` и `payment_details` (для карты) или `checkout_url` (для ЮMoney). Платёж
  подтверждается администратором в боте.
- Создание счёта и сессии по `create-checkout` и `POST /api/v1/payments/lava/session` запрещено для
  администраторов, совладельцев и партнёров (код `purchase_restricted_role`). Одноразовые страницы
  по токену доступны без авторизации и роли.

#### Очки доверия (Trust Score)

- **Включение**: управляется параметром `TRUST_SCORE_ENABLED`; при значении `false` отключаются
  начисления, штрафы, скидки и управление очками через debug-меню
- **Начисление**: 5% от суммы платежа за каждую покупку (максимум 100 очков)
- **Скидка**: `TRUST_SCORE_DISCOUNT_PERCENT_PER_POINT` процентов за каждое очко, автоматически
  применяется ко всем тарифам; итог ограничен 100%
- **Штрафы**: -5 очков при исчерпании трафика, -10 при отклонённом платеже
- **Бан**: обнуляет очки доверия до 0
- **Настройка**: `TRUST_SCORE_ENABLED`, `TRUST_SCORE_MIN`, `TRUST_SCORE_MAX`,
  `TRUST_SCORE_EARN_PERCENT`, `TRUST_SCORE_DISCOUNT_PERCENT_PER_POINT`,
  `TRUST_SCORE_PENALTY_TRAFFIC_EXHAUSTED`, `TRUST_SCORE_PENALTY_PAYMENT_REJECTED` (в `.env`)
- **Управление админом**: добавление/убавление очков через debug-меню

#### Партнёрская программа

- **Реферальные ссылки** - ссылка для привлечения новых пользователей (бонус: +7 дней)
- **Партнёрство** - заявка с указанием соцсетей (Telegram, YouTube, TikTok), минимум 1000
  подписчиков (по умолчанию, настраивается через `PARTNER_MIN_FOLLOWERS` в `.env`)
- **Личный кабинет партнёра**: баланс, статистика рефералов, вывод средств через СБП, бонусные дни
  (`PARTNER_BONUS_DAYS_MIN`-`PARTNER_BONUS_DAYS_MAX`) и очки доверия
  (`PARTNER_TRUST_POINTS_MIN`-`PARTNER_TRUST_POINTS_MAX`)
- **Период партнёрства**: `PARTNER_MIN_PERIOD_MONTHS`-`PARTNER_MAX_PERIOD_MONTHS` месяцев
- **Комиссия**: `PARTNER_COMMISSION_PERCENT`% от суммы оплаты каждого привлечённого пользователя
- **Дашборд партнёра**: `GET /api/v1/partner/payments` возвращает краткие карточки
  всех оплат пользователей из дерева рефералов партнёра.
- **Дашборд со-владельца**: `GET /api/v1/co-owners/payments` возвращает краткие карточки
  всех оплат пользователей из дерева со-владельца.
- **Дашборд администратора**: `GET /api/v1/admin/payments` возвращает краткие карточки
  всех записей оплат из `await_payments.json`.
- **Управление ТГК каналами** (когда `PARTNER_NEW_AUTO_MODE=true`):
  - Привязка/отвязка каналов к партнёрской программе
  - Верификация владельца канала и прав на публикацию
  - Автопостинг текста во все активные верифицированные каналы партнёров (только для администратора)

#### Поддержка

- **Переписка** - прямой чат с администратором через Telegram (кнопка "Поддержка" в меню)

#### Уведомления

- **Напоминание об окончании подписки** - за `EXPIRY_ALERT_DAYS` дней (по умолчанию 7; настраивается
  в `.env`)
- **Рассылки** - администратор может отправить уведомление всем пользователям или только активным
  подписчикам

#### Технические особенности

- **Мультиязычность** - 7 языков (ru, en, de, pl, ja, zh, be)
- **FSM** - 30+ состояний для многошаговых сценариев (покупка, вывод, отладка, верификация платежа)
- **Фоновые задачи**: проверка подписок (`SUBSCRIPTION_CHECK_INTERVAL_SEC`, по умолчанию 3600 с),
  ежедневный ABUSE-скан (`TRAFFIC_ABUSE_CHECK_INTERVAL_SEC`, 86400 с), очистка старых платежей
  (`PAYMENT_CLEANUP_INTERVAL_SEC`, 259200 с), sync панелей 3X-UI, бэкапы БД, daily-статистика.
  Обработка платежа ограничена `PAYMENT_PROCESSING_TIMEOUT_SEC` (по умолчанию 900 с, 15 минут).
- **Хранение записей оплат**: 30 дней (`PAYMENT_HISTORY_RETENTION_DAYS`, по умолчанию 30).
  Дашборды партнёра и администратора показывают краткие карточки всех оплат (UID, сумма,
  дата и время, название тарифа, статус).
- **Lava H2H SFP** - платёжные данные приходят webhook'ом на
  `/api/v1/payments/lava/callback`; подпись проверяется по `LAVA_WEBHOOK_SECRET`. Пока Lava не
  отправила данные, API возвращает `awaiting_provider` без QR; после webhook'а с `type=qr` и `url`
  общий рендер формирует `qr_data_url` в стиле из `bot/data/qr_settings.json`, и веб получает его
  из `/api/v1/payments/lava/session/{token}`. Итог оплаты подтверждается только webhook'ом
  `success`.
- **Одноразовые страницы оплаты**: `checkout_url` для Platega и Lava ведёт на страницу сайта
  (`/platega` или `/lava`) с токеном; оба экрана используют общий UI, отличается только сбор
  данных. Статус опрашивается публично через `/api/v1/payments/platega/session/{token}` или
  `/api/v1/payments/lava/session/{token}`; ответ содержит `expires_at` и `server_time` для таймера.
  При создании страницы операция с токеном записывается в `await_payments.json`. При отправке
  формы на странице email и `visitor_id` временно сохраняются в данные операции, затем
  очищаются. Ответы создания содержат `code: "ok"` и ссылку на страницу.
- **Таймер оплаты**: обратный отсчёт идёт над QR от серверного TTL с учётом `server_time`; по
  истечении сервер удаляет сессию и токен, снимает платёж с ожидающих операций, а страница
  показывает ошибку "Оплата не была произведена вовремя или токен операции не верный.
  Попробуйте заново.". Та же ошибка показывается для токена, не привязанного к пользователю.
- **Выбор банка СБП**: кнопка под QR на одноразовой странице обычным событием раскрывает список
  банков из реестра НСПК внутри экрана оплаты; ссылка банка открывает приложение по его схеме
  `bank<schema>://qr.nspk.ru/...`, универсальная ссылка и копирование работают на всех ОС.
- **3X-UI интеграция** - синхронизация клиентов/трафика, управление inbounds, health check панелей
- **Отладочное меню** - cleanup подписок, удаление подписок пользователей, поиск по UID/TID, скан
  ABUSE, управление trust points, нормализация подписок, техработы, компенсация днями, добавление
  трафика, ручное создание платёжной ссылки по UID/TID или на себя

#### API

- FastAPI REST API с session/Bearer-авторизацией
- Эндпоинты (полный список в `bot/BOT_API-doc.json`): авторизация (`/api/v1/auth/*`), профиль и
  подписки (`/api/v1/profile`, `/api/v1/subscription/*`), платежи
  (`/api/v1/payments/create-checkout`), тарифы (`/api/v1/tariffs/*`), партнёры
  (`/api/v1/partner/*`), админ (`/api/v1/admin/*`), статистика (`/api/v1/stats/*`).
- API принимает session token, `BOT_API_KEY`, `BOT_ADMIN_KEY` или admin JWT в заголовке
  `Authorization: Bearer <token>`; session token действует 6 часов.
- **Ручная платёжная ссылка**: `POST /api/v1/admin/payments/create-link` принимает `target_id`
  (UID или TID), `plan_id`, `method` (`platega_sfp` или `lava`), `email` и `notify_target`.
  При одном доступном способе `method` можно не передавать, при двух - он обязателен. Email нужен
  только для Platega. Ответ содержит `checkout_url`, `payment_url`, `qr_data_url`, сумму, срок
  действия и статус провайдера; чек или ссылка уходит создателю и целевому пользователю.
- **API со-владельцев**: `/api/v1/co-owners/*` работает только с клиентами из дерева со-владельца.
  Дополнительно доступны `GET /api/v1/co-owners/payments`,
  `POST /api/v1/co-owners/payments/create-link`, `GET /api/v1/co-owners/abuse-users`
  и `POST /api/v1/co-owners/users/{user_id}/clear-abuse`.
  Попытка обратиться к чужому пользователю, администратору или другому со-владельцу возвращает 403.

### 🌐 Web

#### Структура страниц

Навигация (из `lib/navigation.ts`):

- **Публичные страницы**: Главная, FAQ, ToS, Публичная оферта, Политика конфиденциальности, Партнёры
- **Страницы для авторизованных**: Подписка, Личный кабинет, Клиент, Реферальная программа (скрыта
  для админов), Настройки
- **Админ-страницы**: Health (`/admin/health`), Пользователи (`/admin/users`)
- **Страницы с ограничениями**: Бан (`/banned`), Ошибка 404 (`/not-found`)

#### Маршруты и их назначение

| Маршрут         | Описание                                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`             | Главная: статистика сервиса, живой статус серверов (LiveStatusBar, NodeGrid), сетка тарифов (TariffGrid), список фич                                                     |
| `/login`        | Авторизация: логин/пароль или через Telegram (deep-link `start=web_login_<state>`)                                                                                       |
| `/register`     | Регистрация аккаунта                                                                                                                                                     |
| `/subscribe`    | Покупка/продление: выбор тарифа (4 готовых + кастомный), динамический расчёт цены, P2P на карту или ЮMoney (YooMoney), ссылка на оплату создаётся кнопкой способа оплаты. Администраторы, партнёры и совладельцы видят только список тарифов без возможности оформления; обычные пользователи могут оформить подписку. Пробный тариф (цена 0) доступен один раз для новых пользователей с привязанным Telegram |
| `/profile`      | Личный кабинет: статус подписки, план, срок, трафик с прогресс-баром, очки доверия + скидка, VPN-ссылки (VLESS и JSON), кнопка "Настроить клиента"                       |
| `/client`       | Инструкции по настройке: VPN-ссылки и QR-коды для Android, iOS, Windows, macOS, Linux, Android TV, Router                                                                |
| `/settings`     | Настройки: язык (7 языков), тема (localStorage + auto-detected), смена пароля, привязка Telegram (через deep-link бота и API)                                            |
| `/qa`           | FAQ: поиск, категории, раскрывающиеся вопросы (48 Q&A в 8 категориях)                                                                                                    |
| `/referral`     | Реферальная программа: статистика, реферальная ссылка                                                                                                                    |
| `/partner`      | Партнёрская программа: заявка, личный кабинет, баланс, вывод                                                                                                             |
| `/offer`        | Публичная оферта (на 7 языках)                                                                                                                                           |
| `/privacy`      | Политика конфиденциальности (на 7 языках)                                                                                                                                |
| `/tos`          | Условия использования (на 7 языках)                                                                                                                                      |
| `/admin/health` | Админ: системное здоровье (статусы панелей, 3X-UI)                                                                                                                       |
| `/admin/users`  | Админ: список пользователей (пагинация, поиск только по UID/TID), ABUSE-управление                                                                                       |
| `/banned`       | Бан-страница (для забаненных пользователей)                                                                                                                              |
| `/payment`      | Страница оплаты (перенаправление после выбора тарифа)                                                                                                                    |
| `/subscription` | Редирект на `/subscribe` (для обратной совместимости)                                                                                                                    |

#### Потоки данных

1. **Авторизация**: сайт аутентифицируется через bot API (`/api/v1/auth/*`), токен хранится в
   httpOnly cookie. Вход через логин/пароль или Telegram (deep-link `start=web_login_<state>` в
   боте).
2. **Подписка**: `/subscribe` → `getTariffs()` + `getLocations()` → выбор тарифа → выбор способа
   оплаты вызывает `createCheckout()` (P2P или ЮMoney) → ссылка/реквизиты → подтверждение
   администратором.
3. **Кастомный тариф**: `getCustomTariffParams()` → пошаговый ввод (трафик, IP, дни, локации) →
   `generateCustomTariff()` → динамическая цена → оплата.
4. **Профиль**: `getMe()` → статус подписки, трафик (`used_gb`/`traffic_gb`), trust_score, скидка.
   `getSubscriptionLink()` → VPN-ссылки (VLESS + JSON).

#### Особенности веб-интерфейса

- **SSR** - серверный рендеринг с i18n (`i18n-server.ts`)
- **PWA** - манифест для установки веб-приложения
- **Live статус серверов** - polling: health 10 с, panel status 5 с, Telegram auth 2 с; ссылка
  привязки Telegram в настройках проверяется каждые 3 с (NodeGrid, LiveStatusBar)
- **Тёмная/светлая тема** - localStorage + автоопределение системной темы (ThemeContext)
- **Мультиязычность** - 7 языков с SSR, локализацией и синхронизацией между компонентами
  (LanguageContext)
- **SEO** - sitemap.xml, robots.txt, Open Graph, Twitter Cards, JSON-LD, динамический sitemap
- **Адаптивный дизайн** - CSS-переменные и `globals.css`, компоненты для всех устройств
- **Защита от перегрузок** - CSP с nonce, security-заголовки, rate limit в Next.js и
  reverse proxy, connection limit, лимиты на размер тела и таймауты, кэш статики
- **Изоляция API** - браузер ходит только в same-origin `/api/bot`, админ-роуты бота
  недоступны через публичный прокси, порт бота не публикуется наружу

---

## 🚀 Быстрый старт

### Предварительные требования

- Зависимости
  - bot
    - Runtime - Python 3.13.9+ (возможно и старше, тестирование не проводилось)
    - Библиотеки из requirements.txt
    - 3X-UI 3.0.0+ (на сервере)
    - XRay 26.11.9+ (на сервере)
    - Docker (для деплоя бота)
  - web
    - Runtime - Node.js 20+
    - Библиотеки из package.json
    - Nginx (для API, Reverse Proxy и защиты от флуда)
- Железо (выделенное, минимум для запуска и корректной работы)
  - Суммарно
    - CPU 1 ядро 1 ГГц
    - RAM 400 МБ
    - ROM 1 ГБ
  - bot
    - CPU 1 ядро 1 ГГц
    - RAM 250 МБ
    - ROM 350 МБ
  - web
    - CPU 1 ядро 1 ГГц
    - RAM 150 МБ
    - ROM 650 МБ

### Установка

```bash
# Клонируйте репозиторий
git clone https://github.com/Major-Woolfi/VPN_service_for_3X-UI.git
cd VPN_service_for_3X-UI
```

### Конфигурация

Настраивайте проект через файл конфигурации `.env`. Пример конфигурации можно найти в файлах
`.env.example`. Настройка требуется как у bot, так и у web. Проверяйте согласованность конфигураций.

Ключи `TARIFFS_PATH`, `TARIFFS_NEW_PATH` и `SERVERS_PATH` задают расположение каталогов тарифов и
общего списка локаций. Активный каталог выбирается ключом `TARIFF_MODE` (`old` по умолчанию).
Файлы из `bot/data/` должны существовать на сервере до запуска бота.

Все недостающие колонки (`low_traffic_alert_sent`, `traffic_reset_at`, `traffic_disabled`
и другие) добавляются в существующую базу автоматически при подключении (`Database.init_db`).

### Проверка

Перед запуском убедитесь, что:

- [ ] Все зависимости установлены корректно
- [ ] Файл конфигурации `.env` настроен правильно как в bot, так и в web
- [ ] Файлы `tarifs.json`, `tarifs_new.json`, `servers.json` есть в `bot/data/`
- [ ] 3X-UI установлен и работает корректно

После запуска убедитесь, что:

- [ ] Бот успешно подключился к 3X-UI и работает корректно
- [ ] Сайт доступен и корректно отображает информацию

### Деплой

Бот собирается и запускается скриптом `bot/deploy_bot.sh`. Перед запуском
заполните `bot/.env`:

```bash
cd bot
./deploy_bot.sh
```

Веб собирается и запускается штатными командами Next.js. Перед сборкой
заполните `web/.env`:

```bash
cd web
npm ci
npm run build
npm run start
```

Для продакшена поставьте перед сайтом reverse proxy (Nginx) с TLS, rate limiting,
ограничением размера запросов и таймаутами. API-домен бота держите отдельно от
сайта и не открывайте порт 2005 без необходимости. Реальный IP клиента
передавайте заголовком `X-Real-IP`, а в `web/.env` задайте `TRUST_PROXY_COUNT`
равным числу доверенных прокси.

---

## 🧪 Тестирование

### Веб-приложение

```bash
cd web
npm ci
npm test          # все юнит-тесты (105+ тестов, 0 падений)
npm run test:all  # то же самое
npm run typecheck # TypeScript строгая проверка типов
npm run lint      # ESLint с нулевым порогом предупреждений
npm run format:check # Prettier проверка форматирования
```

Тесты покрывают: платёжные статусы, SFP/SFP ссылки, безопасные URL, rate limiting,
прокси-запросы, и18н, middleware, грид-колонки.

### Бот (Python)

```bash
cd bot
pip install pytest
python -m pytest tests/ -v
```

Тесты покрывают: утилиты скаляров, валидацию email, логику purchase-restricted,
создание и переиспользование платежных чеков админами, лимиты сумм платежей.


---

## ✅ Продакшен-готовость

### Исправленные критические баги

| Компонент | Баг | Статус |
|-----------|-----|--------|
| Web / SFP банк-пикер | Иконки банков не грузились — `isValidLogo` была слишком строгой (требула `qr.nspk.ru` и `/proxyapp/logo/`) | ✅ Исправлено |
| Web / SFP банк-пикер | Выбор банка не работал — `onClick` не вызывал переход, `window.setTimeout` с `safePayment` вместо банковской ссылки | ✅ Исправлено |
| Web / SFP банк-пикер | `event.preventDefault()` не вызывался, браузер переходил по `href` вместо банковской схемы | ✅ Исправлено |
| Bot / Создание чеков админом | `_payment_check_create_or_reuse` переиспользовал любой активный платёж без проверки плана и суммы | ✅ Исправлено |
| Bot / Создание чеков админом | `_payment_check_actor` дублировался в `Platega` — вынесен в `BotServiceHelpers.resolve_payment_actor` (DRY) | ✅ Исправлено |
| Web / Переводы | Все ключи `platega_sbp`/`sbp_banks_*`/`SBP` переименованы в `platega_sfp`/`sfp_banks_*`/`SFP` во всех 7 языках | ✅ Исправлено |
| Web / API | Роут `/api/sbp/banks` → `/api/sfp/banks`, компоненты переименованы | ✅ Исправлено |

### Чек-лист продакшена

- [x] Все 105 веб-тестов проходят (TypeScript strict, ESLint 0 предупреждений, Prettier)
- [x] Все 25 тестов бота проходят (pytest)
- [x] TypeScript компиляция без ошибок (`tsc --noEmit`)
- [x] Python компиляция без ошибок (`py_compile`)
- [x] Все 7 языков перевода имеют идентичную структуру ключей
- [x] E2E сценарии описаны (`web/e2e/purchase.spec.ts`)
- [x] Админ UI ноды: NodeStatus, NodeGrid, стили globals.css проверены
- [x] Platform-специфичные банковские схемы (`bank<schema>://`) открывают приложение банка

---

## 🏗️ Архитектура проекта

```plaintext
├── bot/
│  ├── data/
│  │  ├── qr-assets/
│  │  │  ├── background.jpg
│  │  │  └── qr-logo.png
│  │  ├── qr_settings.json
│  │  ├── servers.json
│  │  ├── tarifs.json
│  │  └── tarifs_new.json
│  ├── langs/
│  │  ├── be.json
│  │  ├── de.json
│  │  ├── en.json
│  │  ├── ja.json
│  │  ├── pl.json
│  │  ├── ru.json
│  │  └── zh.json
│  ├── ssh/
│  │  └── CH.key
│  ├── .env
│  ├── .env.example
│  ├── 3X-UI_API-doc.json
│  ├── BOT_API-doc.json
│  ├── deploy_bot.sh
│  ├── Dockerfile
│  ├── LAVA_API-doc.json
│  ├── main.py
│  ├── PLATEGA_API-doc.json
│  ├── requirements.txt
│  └── tests/
│      ├── __init__.py
│      ├── test_utils.py
│      └── test_payment_checks.py
├── web/
│  ├── public/
│  │  ├── translations/
│  │  │  ├── be.json
│  │  │  ├── de.json
│  │  │  ├── en.json
│  │  │  ├── ja.json
│  │  │  ├── pl.json
│  │  │  ├── ru.json
│  │  │  └── zh.json
│  │  ├── apple-touch-icon.png
│  │  ├── icon-192.jpg
│  │  ├── icon-512.jpg
│  │  ├── icon.jpg
│  │  └── sfp-banks.json
│  ├── scripts/
│  │  └── generate-i18n.ts
│  ├── src/
│  │  ├── app/
│  │  │  ├── admin/
│  │  │  │  ├── health/
│  │  │  │  │  └── page.tsx
│  │  │  │  ├── users/
│  │  │  │  │  └── page.tsx
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── api/
│  │  │  │  ├── admin/
│  │  │  │  │  ├── abuse-users/
│  │  │  │  │  │  └── route.ts
│  │  │  │  │  ├── health/
│  │  │  │  │  │  └── route.ts
│  │  │  │  │  ├── panel-status/
│  │  │  │  │  │  └── route.ts
│  │  │  │  │  ├── payments/
│  │  │  │  │  │  └── create-link/
│  │  │  │  │  │     └── route.ts
│  │  │  │  │  └── users/
│  │  │  │  │     ├── [user_id]/
│  │  │  │  │     │  ├── [action]/
│  │  │  │  │     │  │  └── route.ts
│  │  │  │  │     │  ├── clear-abuse/
│  │  │  │  │     │  │  └── route.ts
│  │  │  │  │     │  ├── ip-limit/
│  │  │  │  │     │  │  └── route.ts
│  │  │  │  │     │  └── message/
│  │  │  │  │     │     └── route.ts
│  │  │  │  │     └── route.ts
│  │  │  │  ├── bot/
│  │  │  │  │  └── [...path]/
│  │  │  │  │     └── route.ts
│  │  │  │  ├── health/
│  │  │  │  │  └── route.ts
│  │  │  │  └── session/
│  │  │  │     └── expired/
│  │  │  │        └── route.ts
│  │  │  ├── banned/
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── client/
│  │  │  │  ├── layout.tsx
│  │  │  │  ├── link-state.test.ts
│  │  │  │  ├── link-state.ts
│  │  │  │  └── page.tsx
│  │  │  ├── co-owners/
│  │  │  │  ├── stats/
│  │  │  │  │  └── page.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── components/
│  │  │  │  └── LegalDocumentPage.tsx
│  │  │  ├── hooks/
│  │  │  │  ├── useAdminAuth.ts
│  │  │  │  └── useCopyToClipboard.ts
│  │  │  ├── lava/
│  │  │  │  └── page.tsx
│  │  │  ├── login/
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── manifest.json/
│  │  │  │  └── route.ts
│  │  │  ├── offer/
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── partner/
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── payment/
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── platega/
│  │  │  │  └── page.tsx
│  │  │  ├── privacy/
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── profile/
│  │  │  │  ├── components.tsx
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── qa/
│  │  │  │  └── page.tsx
│  │  │  ├── referral/
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── register/
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── settings/
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── subscribe/
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── subscription/
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── tos/
│  │  │  │  ├── layout.tsx
│  │  │  │  └── page.tsx
│  │  │  ├── error.tsx
│  │  │  ├── favicon.ico
│  │  │  ├── global-error.tsx
│  │  │  ├── globals.css
│  │  │  ├── layout.tsx
│  │  │  ├── not-found.tsx
│  │  │  ├── page.tsx
│  │  │  ├── robots.ts
│  │  │  └── sitemap.ts
│  │  ├── components/
│  │  │  ├── AuthCallback.tsx
│  │  │  ├── BackToTop.tsx
│  │  │  ├── CheckoutPage.tsx
│  │  │  ├── CopyableUrl.tsx
│  │  │  ├── DynamicGrid.tsx
│  │  │  ├── FaqList.tsx
│  │  │  ├── Header.tsx
│  │  │  ├── LiveStatusBar.tsx
│  │  │  ├── NodeGrid.tsx
│  │  │  ├── NodeStatus.tsx
│  │  │  ├── NoIndexLayout.tsx
│  │  │  ├── PaymentDetails.tsx
│  │  │  ├── PaymentEmailField.tsx
│  │  │  ├── PaymentQr.tsx
│  │  │  ├── PaymentTimer.tsx
│  │  │  ├── SafeHTML.test.tsx
│  │  │  ├── SafeHTML.tsx
│  │  │  ├── SbpBankPicker.tsx
│  │  │  ├── StatGrid.tsx
│  │  │  ├── TariffGrid.tsx
│  │  │  ├── TariffGridClient.tsx
│  │  │  ├── ThemeInit.tsx
│  │  │  ├── TrialAvailableNotice.tsx
│  │  │  └── UserMenu.tsx
│  │  ├── contexts/
│  │  │  ├── AuthContext.tsx
│  │  │  ├── FeaturesContext.tsx
│  │  │  ├── LanguageContext.tsx
│  │  │  ├── TariffsContext.tsx
│  │  │  └── ThemeContext.tsx
│  │  ├── lib/
│  │  │  ├── server/
│  │  │  │  ├── admin-proxy.test.ts
│  │  │  │  ├── admin-proxy.ts
│  │  │  │  ├── bot-data.ts
│  │  │  │  ├── bot-proxy.test.ts
│  │  │  │  ├── bot-proxy.ts
│  │  │  │  ├── json-body.ts
│  │  │  │  ├── request-origin.ts
│  │  │  │  └── session.ts
│  │  │  ├── api.test.ts
│  │  │  ├── api.ts
│  │  │  ├── constants.ts
│  │  │  ├── csv.ts
│  │  │  ├── error.ts
│  │  │  ├── i18n-format.ts
│  │  │  ├── i18n-generated.ts
│  │  │  ├── i18n-server.test.ts
│  │  │  ├── i18n-server.ts
│  │  │  ├── i18n-types.ts
│  │  │  ├── i18n.ts
│  │  │  ├── legal-contact-links.ts
│  │  │  ├── locale.ts
│  │  │  ├── middleware.test.ts
│  │  │  ├── navigation.ts
│  │  │  ├── page-metadata.ts
│  │  │  ├── payment.test.ts
│  │  │  ├── payment.ts
│  │  │  ├── rate-limit.test.ts
│  │  │  ├── rate-limit.ts
│  │  │  ├── safe-next.test.ts
│  │  │  ├── safe-next.ts
│  │  │  ├── sfp-banks.ts
│  │  │  ├── session-expired.ts
│  │  │  ├── site-url.ts
│  │  │  ├── storage.ts
│  │  │  ├── structured-data.ts
│  │  │  ├── types.ts
│  │  │  ├── useGridColumns.test.ts
│  │  │  └── useGridColumns.ts
│  │  └── proxy.ts
│  ├── .env
│  ├── .env.example
│  ├── .prettierignore
│  ├── .prettierrc
│  ├── eslint.config.mjs
│  ├── next.config.ts
│  ├── nginx.conf
│  ├── package-lock.json
│  ├── package.json
│  ├── postcss.config.mjs
│  └── tsconfig.json
├── .gitignore
├── LICENSE
└── README.md
```

## 📊 Статистика проекта

| Метрика         | Значение                                                                                                                                                                    |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ⭐ Stars        | [![Stars](https://img.shields.io/github/stars/Major-Woolfi/VPN_service_for_3X-UI)](https://github.com/Major-Woolfi/VPN_service_for_3X-UI/stargazers)                        |
| 🍴 Forks        | [![Forks](https://img.shields.io/github/forks/Major-Woolfi/VPN_service_for_3X-UI)](https://github.com/Major-Woolfi/VPN_service_for_3X-UI/network/members)                   |
| 🐛 Issues       | [![Issues](https://img.shields.io/github/issues/Major-Woolfi/VPN_service_for_3X-UI)](https://github.com/Major-Woolfi/VPN_service_for_3X-UI/issues)                          |
| 👥 Contributors | [![Contributors](https://img.shields.io/github/contributors/Major-Woolfi/VPN_service_for_3X-UI)](https://github.com/Major-Woolfi/VPN_service_for_3X-UI/graphs/contributors) |

---

## 🤝 Контрибьюция

Приветствуем любой вклад в проект! Перед созданием PR обязательно прочитай:

- 📋 [CONTRIBUTING](https://github.com/Major-Woolfi/.github/blob/main/community/CONTRIBUTING.md) -
  правила участия
- 💬 [CODE OF
  CONDUCT](https://github.com/Major-Woolfi/.github/blob/main/community/CODE_OF_CONDUCT.md) -
  кодекс поведения
- 🐛 [ISSUE TEMPLATE](https://github.com/Major-Woolfi/.github/tree/main/community/ISSUES.md) -
  шаблоны багов и фич
- 🔀 [PULL REQUEST
  TEMPLATE](https://github.com/Major-Woolfi/.github/blob/main/community/PULL_REQUEST_TEMPLATE.md) -
  требования к PR

Все общие правила хранятся в [репозитории `.github`](https://github.com/Major-Woolfi/.github) в
папке `community`.

---

## 👤 Владелец и основатель

VPN-сервис и проект `VPN_service_for_3X-UI` разработаны и поддерживаются единственным владельцем и
основателем - Major Woolfi.

---

## 📄 Лицензия

Этот проект распространяется под лицензией **MIT**. Подробности в файле [LICENSE](LICENSE).

---

**⭐ Поставь звезду, если проект понравился!**

**[📧 Контакты](https://Major_Woolfi.t.me)**
