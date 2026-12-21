# Лабораторная работа №3. Принципы проектирования на уровне методов и классов

## Титульный блок

| Поле | Значение |
|---|---|
| **Учащийся** | Лицингер Алёна Алексеевна |
| **Группа** | РИС-23-4 |
| **Вариант** | №5 — Сайт продажи билетов на концерты с высокой нагрузкой |
| **Ссылка на работу №1** | [ЛР №1](../Lab_Work_№1/LAB_1_REPORT.md) |
| **Ссылка на работу №2** | [ЛР №2](../Lab_Work_№2/LAB_2_REPORT.md) |
| **Хранилище** | [Software-system-architecture](https://github.com/AlenaLits/Software-system-architecture) |
| **Выбранный вариант использования** | UC-03 [FR-03] Зарезервировать место |

**Тема:** Использование принципов проектирования на уровне методов и классов.

**Цель:** Получить опыт проектирования и реализации модулей с использованием принципов KISS, YAGNI, DRY, SOLID и других.

---

## Краткое описание выбранного варианта использования

Для детализации выбран **UC-03 [FR-03] «Зарезервировать место»** из ЛР №1. Покупатель выбирает свободное место на концерт, система должна атомарно закрепить его за одним заказом на **10 минут**, а конкурентным покупателям вернуть отказ. Сценарий выбран потому, что ошибка параллельного резервирования может привести к двойной продаже; участвуют компоненты `TicketController`, `BookingService`, `SeatInventoryPolicy`, `PgTicketRepository` и PostgreSQL из архитектуры ЛР №2. Реализация ограничена бронированием: оплата и возвраты относятся к другим вариантам использования.

**Связь с прошлыми работами:** FR-03; NFR-03 (нулевая двойная продажа); предположения A-03 (10 минут) и A-04 (единый источник состояния мест). Предложенный учебный код демонстрирует слои и контроль конкурентности, но не подтверждает NFR-01/NFR-02 о нагрузке 10 000 запросов/с.

---

## Оглавление

1. [Диаграмма контейнеров](#1-диаграмма-контейнеров)
2. [Диаграмма компонентов](#2-диаграмма-компонентов)
3. [Диаграмма последовательностей](#3-диаграмма-последовательностей)
4. [Модель базы данных](#4-модель-базы-данных)
5. [Применение основных принципов разработки](#5-применение-основных-принципов-разработки)
6. [Дополнительные принципы разработки](#6-дополнительные-принципы-разработки)

---

## 1. Диаграмма контейнеров

Ниже приведена **диаграмма C4-L2 из ЛР №2**. В рамках данной работы детализируется контейнер **Ticket API [Container: API, Node.js / NestJS]**, выполняющий резервирование мест. Web SPA направляет ему HTTPS-запрос; Ticket API проводит транзакцию в PostgreSQL. Redis и Notification Worker показаны для полноты архитектуры, но не участвуют в синхронном резервировании.

![Диаграмма контейнеров C4-L2](./docs/c4/02-containers.svg)

**Исходник:** [02-containers.puml](./docs/c4/02-containers.puml). **Выбранный контейнер:** Ticket API. Его выделение выполнено текстовым пояснением, без изменения исходной диаграммы ЛР №2.

---

## 2. Диаграмма компонентов

Ниже повторена **C4-L3 диаграмма Ticket API из ЛР №2**. В данном сквозном срезе реализованы `TicketController` (сценарий резервирования), `BookingService`, `SeatInventoryPolicy` и репозиторий доступа к состоянию мест. Остальные компоненты Ticket API остаются в архитектурной модели, но их реализация не требуется для UC-03. Политика срока резерва `FixedTenMinuteTtlPolicy` выделена как внутренняя зависимость BookingService при переходе к уровню классов.

![Диаграмма компонентов Ticket API C4-L3](./docs/c4/03-components-api.svg)

**Исходник:** [03-components-api.puml](./docs/c4/03-components-api.puml).

| № | Компонент / класс | Роль | Функциональное требование | Файл с кодом |
|---|---|---|---|---|
| 1 | `TicketController` | API Layer; принимает запрос, формирует HTTP-код | FR-03 | `src/server/controllers/ticket.controller.ts` |
| 2 | `BookingService` | Application Service; координирует резервирование | FR-03 | `src/server/services/booking.service.ts` |
| 3 | `SeatInventoryPolicy` | Domain Service; валидация параметров запроса | FR-03 | `src/server/domain/seat-inventory.policy.ts` |
| 4 | `ReservationTtlPolicy` / `FixedTenMinuteTtlPolicy` | Доменная политика срока удержания места | FR-03 | `src/server/domain/reservation-ttl.policy.ts` |
| 5 | `TicketRepository` | Контракт хранилища резервов (ISP) | FR-03, NFR-03 | `src/server/repositories/ticket.repository.ts` |
| 6 | `PgTicketRepository` | SQL-адаптер: атомарный переход состояния и запись резерва | FR-03, NFR-03 | `src/server/repositories/pg-ticket.repository.ts` |
| 7 | `InMemoryTicketRepository` | Тестовый заменитель БД; не предназначен для продакшена | Проверка FR-03 | `src/server/repositories/in-memory-ticket.repository.ts` |

**Примечание о соответствии C4:** на исходной диаграмме ЛР №2 репозиторий указан как `TicketRepository` (TypeORM + SQL); в данной ЛР отдельно показаны его интерфейс и конкретная PostgreSQL-реализация. Контроллер реализован в виде TypeScript-класса с методом, эквивалентным маршруту `POST /reservations`; запуск NestJS HTTP-сервера в минимальном примере не производится.

---

## 3. Диаграмма последовательностей

Диаграмма описывает полный жизненный цикл UC-03: покупатель → Web SPA → контроллер → сервис → доменная политика → репозиторий → PostgreSQL → ответ. У каждого вызова указан метод или SQL-операция с параметрами; блок `alt` разделяет успешное бронирование и отказ, если место уже занято.

```mermaid
sequenceDiagram
    autonumber
    actor Buyer as Покупатель
    participant Web as Web SPA
    participant API as TicketController
    participant Service as BookingService
    participant Policy as SeatInventoryPolicy
    participant TTL as FixedTenMinuteTtlPolicy
    participant Repo as PgTicketRepository
    participant DB as PostgreSQL

    Buyer->>Web: Выбрать место(concertId, seatId)
    Web->>API: POST /reservations {concertId, seatId, buyerId}
    API->>Service: reserveSeat({concertId, seatId, buyerId})

    Service->>Policy: validateIdentifiers(concertId, seatId, buyerId)
    Policy-->>Service: void / INVALID_REQUEST

    Service->>TTL: expiresAt(now)
    TTL-->>Service: Date (+10 минут)

    Service->>Repo: reserveAtomically({concertId, seatId, buyerId, expiresAt})

    Repo->>DB: BEGIN
    DB-->>Repo: OK

    Repo->>DB: UPDATE seats WHERE status=free OR expired RETURNING id
    DB-->>Repo: rowCount (0 или 1)

    alt Место свободно (rowCount=1)
        Repo->>DB: UPDATE expired reservations
        DB-->>Repo: OK

        Repo->>DB: INSERT reservation RETURNING id
        DB-->>Repo: reservationId

        Repo->>DB: UPDATE seats SET active_reservation_id
        DB-->>Repo: OK

        Repo->>DB: COMMIT
        DB-->>Repo: OK

        Repo-->>Service: Reservation
        Service-->>API: Reservation
        API-->>Web: 201 {reservationId, expiresAt}
        Web-->>Buyer: Подтверждение резерва (10 минут)

    else Место занято (rowCount=0)
        Repo->>DB: ROLLBACK
        DB-->>Repo: OK

        Repo-->>Service: null
        Service-->>API: ReservationError(SEAT_UNAVAILABLE)
        API-->>Web: 409 {error: SEAT_UNAVAILABLE}
        Web-->>Buyer: Выберите другое место
    end
```

**Исходник диаграммы:** [sequence.mmd](./docs/sequence.mmd).

**Пояснения к сценарию:** Web SPA передаёт `concertId`, `seatId`, `buyerId` в `TicketController.reserveSeat()`. Сервис проверяет непустые идентификаторы через `SeatInventoryPolicy`, рассчитывает срок действия резерва и вызывает `PgTicketRepository.reserveAtomically()`. Репозиторий выполняет условный `UPDATE seats ... RETURNING id` внутри транзакции: если обновлена одна строка, создаёт запись в `reservations` и возвращает идентификатор резерва (HTTP **201**); если строк не обновлено, выполняет `ROLLBACK` и возвращается ошибка HTTP **409**. При некорректных идентификаторах контроллер отвечает HTTP **400**; при исключении из БД ошибка не маскируется под конфликт мест.

**Почему не возникает двойного резерва:** проверка состояния и запись нового состояния выполняются **одним атомарным SQL UPDATE**, а не раздельными `SELECT` и `UPDATE`. PostgreSQL сериализует конкурирующие обновления одной строки; повторный запрос перепроверяет условие после освобождения блокировки и получает нулевое число изменённых строк. Ограничения в `schema.sql` дополнительно защищают единственность активного резерва и действительного билета.

---

## 4. Модель базы данных

Предложена схема PostgreSQL 16 из **шести сущностей**. Маркеры `PK`, `FK`, `UK`, `NOT NULL` и `NULL` указаны непосредственно у атрибутов. Обозначения связей Mermaid используют **Crow’s Foot**, в том числе `||` (ровно один), `o|` (ноль или один), `o{` (ноль или много), `|{` (один или много). Составной уникальный ключ `(concert_id, row_label, seat_number)` и частичные уникальные индексы определены в SQL, так как Mermaid ERD не отображает их полноценно.

```mermaid
erDiagram
    USERS ||--o{ RESERVATIONS : creates
    USERS ||--o{ ORDERS : places
    CONCERTS ||--|{ SEATS : contains
    SEATS ||--o{ RESERVATIONS : history
    SEATS ||--o| RESERVATIONS : active_reservation
    RESERVATIONS ||--o| ORDERS : generates
    ORDERS ||--o| TICKETS : issues
    SEATS ||--o{ TICKETS : history

    USERS {
        uuid id PK "NOT NULL"
        text email UK "NOT NULL"
    }
    CONCERTS {
        uuid id PK "NOT NULL"
        text title "NOT NULL"
        timestamptz starts_at "NOT NULL"
    }
    SEATS {
        uuid id PK "NOT NULL"
        uuid concert_id FK "NOT NULL"
        text row_label "NOT NULL"
        int seat_number "NOT NULL"
        text status "NOT NULL"
        timestamptz reserved_until "NULL"
        uuid active_reservation_id FK "NULL"
        int version "NOT NULL"
    }
    RESERVATIONS {
        uuid id PK "NOT NULL"
        uuid seat_id FK "NOT NULL"
        uuid buyer_id FK "NOT NULL"
        timestamptz expires_at "NOT NULL"
        text status "NOT NULL"
    }
    ORDERS {
        uuid id PK "NOT NULL"
        uuid buyer_id FK "NOT NULL"
        uuid reservation_id FK,UK "NOT NULL"
        text status "NOT NULL"
    }
    TICKETS {
        uuid id PK "NOT NULL"
        uuid order_id FK,UK "NOT NULL"
        uuid seat_id FK "NOT NULL"
        text status "NOT NULL"
    }
```

**Исходники:** [db-classes.mmd](./docs/db-classes.mmd), [schema.sql](./docs/schema.sql).

**Пояснения:** Один концерт содержит множество мест, каждое место относится к одному концерту. Для одного места возможны несколько исторических резервов, но **не более одного активного**; пользователь может создать несколько резервов. Резерв связан максимум с одним заказом, а оплаченный заказ — максимум с одним билетом в рамках данного упрощённого сценария; у места может быть несколько билетов в истории возвратов, но действительный билет только один. Поля `reserved_until` и `active_reservation_id` допускают `NULL`, поскольку у свободного места нет действующего резерва; все остальные перечисленные поля обязательны. Связь между `seats.active_reservation_id` и `reservations.id` и частичные уникальные индексы предусмотрены DDL.

**Граница реализации:** таблицы заказов и билетов подготовлены под будущие FR-04—FR-06, но код UC-03 записывает только `seats` и `reservations`. Отдельный механизм перевода оплаченного резерва в продажу и очистки истёкших резервов требует согласованной транзакционной обработки и не заявляется реализованным в этой ЛР.

---

## 5. Применение основных принципов разработки

Все восемь принципов отражены в **исходниках приложенного минимального приложения**. Сборка и тестирование выполняются без отдельной базы данных на тестовом репозитории; для реального окружения приведён SQL-адаптер PostgreSQL. Приведённые фрагменты не заменяют полных файлов в папке `src/server`.

| Принцип | Где применён | Конкретный пример | Что даёт |
|---|---|---|---|
| KISS | `domain/reservation-ttl.policy.ts` | Прибавление константы `10 * 60 * 1000` к времени запроса | Простое правило без универсального конструктора расписаний. |
| YAGNI | Граница UC-03, `services/booking.service.ts` | Сервис создаёт **только резерв**, не имитирует оплату и выдачу билета | Исключает код, который не требуется выбранному сценарию. |
| DRY | `domain/seat-inventory.policy.ts` | Единый метод `validateIdentifiers()` для всех трёх идентификаторов | Не дублирует валидацию в контроллере и сервисе. |
| SRP | `controllers`, `services`, `repositories` | Контроллер преобразует результат в HTTP, сервис координирует, репозиторий обращается к данным | Каждый класс имеет отдельную причину изменения. |
| OCP | `domain/reservation-ttl.policy.ts` | Новый расчёт TTL реализует `ReservationTtlPolicy` | Новая политика времени не требует правок BookingService. |
| LSP | `repositories/ticket.repository.ts`, тесты | Тестовый и PostgreSQL репозитории соблюдают контракт `Promise<Reservation \| null>` | При замене реализации смысл успеха/отказа сохраняется. |
| ISP | `repositories/ticket.repository.ts` | Интерфейс содержит только `reserveAtomically()` | Сервис не зависит от методов оплаты, возврата или каталога. |
| DIP | `services/booking.service.ts` | Конструктор принимает интерфейсы `TicketRepository`, `ReservationTtlPolicy` | Бизнес-логика не зависит от конкретного SQL-драйвера. |

### 5.1 KISS — «делай проще»

**Где:** `src/server/domain/reservation-ttl.policy.ts`.

```typescript
export class FixedTenMinuteTtlPolicy implements ReservationTtlPolicy {
  expiresAt(now: Date): Date {
    return new Date(now.getTime() + 10 * 60 * 1000);
  }
}
```

**Что даёт:** фиксированный срок резервирования из A-03 реализован прямым вычислением. Для одной бизнес-политики не создаётся сложный механизм конфигурации временных интервалов.

### 5.2 YAGNI — «не понадобится — не делай»

**Где:** `src/server/services/booking.service.ts`; сознательно **не реализованы** платёжные операции, генерация билетов и подбор рекомендаций.

```typescript
const reservation = await this.repository.reserveAtomically({ ...request, expiresAt });
if (reservation === null) throw new ReservationError('SEAT_UNAVAILABLE');
return reservation;
```

**Что даёт:** класс выполняет только необходимый для UC-03 сценарий. Остальные возможности системы остаются в архитектурной модели ЛР №2 и могут быть реализованы отдельно.

### 5.3 DRY — «не повторяйся»

**Где:** `src/server/domain/seat-inventory.policy.ts`.

```typescript
validateIdentifiers(concertId: string, seatId: string, buyerId: string): void {
  if (![concertId, seatId, buyerId].every(value => value.trim().length > 0)) {
    throw new ReservationError('INVALID_REQUEST');
  }
}
```

**Что даёт:** одна функция определяет правила проверки идентификаторов и применяется до обращения к репозиторию. Ошибки валидации не приходится исправлять в нескольких местах.

### 5.4 SRP — принцип единственной ответственности

**Где:** `controllers/ticket.controller.ts`, `services/booking.service.ts`, `repositories/pg-ticket.repository.ts`.

```typescript
// TicketController — адаптация результата к API:
const reservation = await this.bookingService.reserveSeat(request);
return { status: 201, body: { reservationId: reservation.id,
                              expiresAt: reservation.expiresAt } };
```

**Что даёт:** изменение HTTP-кодов относится к контроллеру, изменение бизнес-процесса — к сервису, изменение SQL — к репозиторию. Это уменьшает связанность логики.

### 5.5 OCP — принцип открытости/закрытости

**Где:** `src/server/domain/reservation-ttl.policy.ts`.

```typescript
export interface ReservationTtlPolicy {
  expiresAt(now: Date): Date;
}
```

**Что даёт:** для иной длительности удержания можно добавить новый класс реализации политики. Сервис продолжит работать с прежним интерфейсом без правок алгоритма резервирования.

### 5.6 LSP — принцип подстановки Барбары Лисков

**Где:** `repositories/ticket.repository.ts`, `repositories/in-memory-ticket.repository.ts`, `repositories/pg-ticket.repository.ts`, `tests/reservation.test.js`.

```typescript
export interface TicketRepository {
  reserveAtomically(command: ReserveCommand): Promise<Reservation | null>;
}
```

**Что даёт:** обе реализации возвращают `Reservation`, если место успешно зарезервировано, и `null`, если оно занято; ошибки хранилища выбрасываются, а не скрываются. Тест отдельно подставляет репозиторий, всегда возвращающий `null`, и проверяет, что контроллер выдаёт 409. Тестовый репозиторий обеспечивает атомарность **только внутри одного процесса**, поэтому не равноценен PostgreSQL для распределённой нагрузки.

### 5.7 ISP — принцип разделения интерфейсов

**Где:** `src/server/repositories/ticket.repository.ts`.

```typescript
export interface TicketRepository {
  reserveAtomically(command: ReserveCommand): Promise<Reservation | null>;
}
```

**Что даёт:** `BookingService` знает только об одной операции, нужной для FR-03, и не зависит от методов возврата билетов, оплаты и аналитики. Такой контракт проще подменять в тестах.

### 5.8 DIP — принцип инверсии зависимостей

**Где:** `src/server/services/booking.service.ts`.

```typescript
constructor(
  private readonly repository: TicketRepository,
  private readonly inventoryPolicy: SeatInventoryPolicy,
  private readonly ttlPolicy: ReservationTtlPolicy,
  private readonly clock: Clock = () => new Date(),
) {}
```

**Что даёт:** высокоуровневый сценарий резервирования зависит от абстракций репозитория и TTL, а не от `pg` или другого конкретного хранилища. Разные реализации можно передавать через конструктор, не изменяя сервис.

### Проверка сборки и запуска

Для учебного запуска требуется **Node.js 22+** и установленный компилятор TypeScript (`tsc`). Из папки `ЛР3` выполните:

```bash
npm test
```

Скрипт сначала компилирует TypeScript командой `tsc -p tsconfig.json`, затем запускает тест `tests/reservation.test.js`. Контрольный результат выполненной проверки в среде подготовки:

```text
PASS: 1000 запросов -> 1 резерв, 999 конфликтов; проверка 400; другое место; LSP
```

Тесты имитируют **1000 конкурирующих вызовов** в одном процессе и проверяют ровно один результат `201`, 999 результатов `409`, ошибку `400` для некорректного запроса и успешное резервирование другого места. **Это не нагрузочный тест и не доказательство свойств PostgreSQL на 1000 одновременных соединениях.** Для реального запуска `PgTicketRepository` необходимы работающая PostgreSQL, установленный клиентский драйвер и настройка подключения; интеграционный тест БД в этом комплекте не выполнялся.

---

## 6. Дополнительные принципы разработки

### 6.1 BDUF — масштабное проектирование прежде всего

**Что это:** попытка спроектировать значительную часть системы до начала реализации. **Применимость в проекте:** для продажи билетов необходимо заранее закрепить критические инварианты данных (запрет двойной продажи, единый источник состояния), но детально проектировать каждую будущую подсистему уведомлений, платежей и партнёров преждевременно. **Заключение:** **отклоняем BDUF как общий подход**; сохраняем предварительную проработку критических ограничений NFR-03.

### 6.2 SoC — разделение ответственности

**Что это:** разделение программы на независимые области с разными задачами. **Применимость в проекте:** контроллер обрабатывает запрос, сервис исполняет сценарий, доменная политика формулирует правило, репозиторий фиксирует данные; в ЛР №2 Ticket API и Notification Worker дополнительно разделены по способу выполнения. **Заключение:** **применяем**, поскольку это упрощает тестирование и независимое изменение частей системы.

### 6.3 MVP — минимально жизнеспособный продукт

**Что это:** первая версия с минимальным набором функций, позволяющим проверить основную ценность продукта. **Применимость в проекте:** для MVP нужны каталог концертов, выбор места, безопасный резерв, оплата и выдача билета; подписки и персональные уведомления можно расширять позднее. Текущий код UC-03 — **только вертикальный срез**, а не полноценный MVP. **Заключение:** **применяем как стратегию поэтапной поставки**, но не выдаём учебный срез за готовый продукт.

### 6.4 PoC — доказательство концепции

**Что это:** небольшой эксперимент, проверяющий технологически рискованную гипотезу. **Применимость в проекте:** важнейшая гипотеза — единственность резервирования при параллельных запросах, в том числе с разных площадок. Учебный тест уже демонстрирует контракт на in-memory реализации; следующий PoC должен запустить PostgreSQL и множество параллельных транзакций, а также проверить истечение резерва при задержке оплаты. **Заключение:** **применяем** для проверки NFR-03 до масштабирования системы.

---