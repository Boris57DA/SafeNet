# ER диаграма за Етап 3

Актуализирано: 06.12.2026. Пет приложни таблици и системната auth.users. Моделът отразява приложените миграции, включително campaign_runs от stage3.sql. Архивирането е проверено с 16 реални теста и през интерфейса. auth.users е управлявана от Supabase таблица; показан е само ключът, нужен за връзките.

```mermaid
erDiagram
  AUTH_USERS ||--o{ ATTEMPTS : owns
  AUTH_USERS ||--o| NEWSROOM_PROGRESS : owns
  AUTH_USERS ||--o{ CAMPAIGN_RUNS : archives
  SCENARIOS ||--o{ CHOICES : offers
  SCENARIOS ||--o{ ATTEMPTS : receives
  CHOICES ||--o{ ATTEMPTS : selected
  AUTH_USERS {
    uuid id PK
  }
  SCENARIOS {
    integer id PK
    jsonb category
    jsonb title
    jsonb description
    text sender
    jsonb message
    text fake_link
    smallint difficulty_level
    smallint minutes
    text icon
    timestamptz created_at
  }
  CHOICES {
    integer id PK
    integer scenario_id FK
    smallint position
    jsonb text
    boolean is_correct
    jsonb feedback
  }
  ATTEMPTS {
    uuid id PK
    uuid user_id FK
    integer scenario_id FK
    integer choice_id FK
    boolean is_correct
    integer points_earned
    jsonb feedback
    timestamptz attempted_at
  }
  NEWSROOM_PROGRESS {
    uuid user_id PK,FK
    jsonb state
    jsonb adventure
    integer revision
    timestamptz updated_at
  }
  CAMPAIGN_RUNS {
    uuid id PK
    uuid user_id FK
    uuid last_attempt_id
    timestamptz completed_at
    integer mission_count
    integer correct_count
    integer points
    jsonb answers
    jsonb other_levels
  }
```

UNIQUE(user_id,scenario_id) в attempts; UNIQUE(scenario_id,position) и UNIQUE(id,scenario_id) в choices; съставен FK attempts(choice_id,scenario_id) → choices(id,scenario_id). Архивът има UNIQUE(user_id,last_attempt_id). last_attempt_id умишлено не е FK, защото текущите attempts се изтриват след успешното архивиране. answers пази неизменна JSONB снимка на деветте отговора; other_levels пази състоянието на нива 2–4.

Всички приложни таблици имат RLS. Данните на потребителя се филтрират чрез auth.uid(); записите са само чрез RPC. Пълната схема е supabase/schema.sql, а миграцията за съществуващ проект — supabase/stage3.sql.

## Връзки и правила

| Родител | Дете | Външен ключ | Кардиналност |
| --- | --- | --- | --- |
| auth.users | attempts | user_id → id | 1 към 0..N |
| auth.users | newsroom_progress | user_id → id (също PK) | 1 към 0..1 |
| auth.users | campaign_runs | user_id → id | 1 към 0..N |
| scenarios | choices | scenario_id → id | 1 към 0..N |
| scenarios | attempts | scenario_id → id | 1 към 0..N |
| choices | attempts | (choice_id, scenario_id) → (id, scenario_id) | 1 към 0..N |

Първоначалните данни съдържат 9 мисии с по 3 избора; броят 3 не се налага от външния ключ. Полетата state, adventure, answers и other_levels са JSONB, а не отделни таблици. Архивът пази 9 мисии; correct_count е 0–9; points = correct_count × 100. Текущите опити носят 0 или 100 точки.

## Използване на schema.sql

schema.sql съдържа таблици, ограничения, RLS, права и RPC функции и се генерира от версионираните миграции чрез node scripts/generate-schema.mjs. Изпълнява се само в НОВ празен Supabase проект, след което се добавя seed.sql. В текущата база миграциите вече са приложени — не изпълнявайте пълната схема повторно. Файлът не съдържа потребителски записи, пароли или тайни ключове.
