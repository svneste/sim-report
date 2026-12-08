import {
  pgTable,
  bigint,
  text,
  timestamp,
  integer,
  jsonb,
  date,
  primaryKey,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core'

/**
 * Хранилище OAuth2-токенов amoCRM. Одна запись на аккаунт (subdomain).
 * Хранится отдельно, чтобы модуль amocrm не зависел от других таблиц.
 */
export const amocrmTokens = pgTable('amocrm_tokens', {
  subdomain:    text('subdomain').primaryKey(),
  accessToken:  text('access_token').notNull(),
  refreshToken: text('refresh_token').notNull(),
  expiresAt:    timestamp('expires_at', { withTimezone: true }).notNull(),
  updatedAt:    timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

/**
 * Привязка «ИНН клиента → сделка amoCRM» (последняя релевантная).
 * Заполняется фоновым процессом поиска сделок по ИНН; используется в
 * отчёте «Компании по месяцам», чтобы показать ссылку на сделку и её статус.
 */
export const innDeals = pgTable('inn_deals', {
  inn:       text('inn').primaryKey(),
  dealId:    bigint('deal_id', { mode: 'number' }).notNull(),
  dealName:  text('deal_name'),
  statusId:  integer('status_id').notNull(),
  status:    text('status').notNull(),          // 'won' | 'lost' | 'active'
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

/**
 * Сотрудники amoCRM (responsible_user_id у сделок).
 */
export const amocrmUsers = pgTable('amocrm_users', {
  id:        bigint('id', { mode: 'number' }).primaryKey(),
  name:      text('name').notNull(),
  email:     text('email'),
  avatarUrl: text('avatar_url'),
  isActive:  integer('is_active').default(1).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

/**
 * Сырые сделки amoCRM. Только то, что нужно для отчётов; raw — полный payload на будущее.
 */
export const amocrmDeals = pgTable('amocrm_deals', {
  id:                bigint('id', { mode: 'number' }).primaryKey(),
  pipelineId:        bigint('pipeline_id', { mode: 'number' }).notNull(),
  statusId:          bigint('status_id', { mode: 'number' }),
  responsibleUserId: bigint('responsible_user_id', { mode: 'number' }),
  name:              text('name'),
  createdAt:         timestamp('created_at', { withTimezone: true }),
  updatedAt:         timestamp('updated_at', { withTimezone: true }),
  raw:               jsonb('raw').notNull(),
  syncedAt:          timestamp('synced_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  pipelineIdx:    index('deals_pipeline_idx').on(t.pipelineId),
  responsibleIdx: index('deals_responsible_idx').on(t.responsibleUserId),
}))

/**
 * Денормализованная таблица регистраций сим-карт.
 * Один сотрудник + одна дата = одна запись (одна сделка соответствует одному оформлению).
 * Это вью-подобная таблица для быстрого построения отчёта;
 * sync-модуль перезаписывает её при импорте сделок.
 *
 * Если в будущем появится возможность нескольких регистраций в одной сделке —
 * меняем PK без правок отчётного модуля.
 */
export const simRegistrations = pgTable('sim_registrations', {
  dealId:            bigint('deal_id', { mode: 'number' }).notNull(),
  responsibleUserId: bigint('responsible_user_id', { mode: 'number' }).notNull(),
  registeredOn:      date('registered_on').notNull(),
  syncedAt:          timestamp('synced_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  pk:       primaryKey({ columns: [t.dealId] }),
  userIdx:  index('sim_user_idx').on(t.responsibleUserId),
  dateIdx:  index('sim_date_idx').on(t.registeredOn),
}))

/**
 * История переходов сделок между этапами воронки. Append-only лог,
 * заполняется из amoCRM events API (тип `lead_status_changed`).
 *
 * Зачем отдельно: в самой сделке amoCRM нет даты, когда она попала
 * на конкретный этап, есть только текущий status_id. Чтобы построить
 * график "сколько номеров включилось в день N", нам нужна дата
 * перехода на стадию "Договор отправлен" / "Успешно реализовано".
 *
 * id — это event id из amoCRM (строка), он и есть PK, что даёт
 * естественный апсёрт-by-id при повторном sync'е окна событий.
 */
export const leadStatusTransitions = pgTable('lead_status_transitions', {
  id:         text('id').primaryKey(),
  dealId:     bigint('deal_id',     { mode: 'number' }).notNull(),
  statusId:   bigint('status_id',   { mode: 'number' }).notNull(),
  pipelineId: bigint('pipeline_id', { mode: 'number' }).notNull(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
  syncedAt:   timestamp('synced_at',   { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  statusOccurredIdx: index('lst_status_occurred_idx').on(t.statusId, t.occurredAt),
  dealIdx:           index('lst_deal_idx').on(t.dealId),
}))

/**
 * Платежи из смарт-процесса Bitrix24 (entityTypeId 1032).
 * Синхронизируются через POST /api/payments/sync.
 */
export const payments = pgTable('payments', {
  id:        bigint('id', { mode: 'number' }).primaryKey(),
  amount:    integer('amount').notNull(),
  type:      text('type').notNull(),           // 'income' | 'expense'
  category:  text('category').notNull(),
  paymentDate: date('payment_date').notNull(),
  title:       text('title'),
  companyName: text('company_name'),
  raw:         jsonb('raw').notNull(),
  syncedAt:  timestamp('synced_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  typeIdx: index('payments_type_idx').on(t.type),
  dateIdx: index('payments_date_idx').on(t.paymentDate),
}))

/**
 * Строки из отчётов МегаФон (детальный отчёт по абонентам).
 * Загружаются через POST /api/megafon/upload.
 * PK = (period + subscriberId) — один абонент за период уникален.
 */
export const megafonReportRows = pgTable('megafon_report_rows', {
  id:              bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  period:          integer('period').notNull(),              // 202603
  agent:           text('agent').notNull(),                  // Контрагент
  contractId:      text('contract_id'),                      // ID из имени файла (pscs_id)
  clientName:      text('client_name'),                      // Наименование клиента
  clientInn:       text('client_inn'),                       // ИНН клиента
  segment:         text('segment'),                          // Сегмент абонента
  phoneActivation: text('phone_activation'),                 // Номер на момент активации
  phoneCurrent:    text('phone_current'),                    // Номер на конец месяца
  subscriberId:    text('subscriber_id'),                    // ИД абонента
  activationDate:  timestamp('activation_date', { withTimezone: true }),
  registrationDate: date('registration_date'),
  tariffActivation: text('tariff_activation'),               // ТП на дату активации
  tariffCurrent:   text('tariff_current'),                   // ТП на конец месяца
  pointOfSale:     text('point_of_sale'),                    // Точка продаж
  chargesTotal:    integer('charges_total'),                 // Начисления накопительно (копейки)
  chargesPrev:     integer('charges_prev'),                  // Начисления за предыдущие периоды
  chargesMonth:    integer('charges_month'),                 // Начисления за отчётный месяц
  rewardPrev:      integer('reward_prev'),                   // Вознаграждение за пред. периоды
  rewardRate:      integer('reward_rate'),                   // Ставка % (целое, напр. 15)
  rewardMonth:     integer('reward_month'),                  // Вознаграждение за месяц, начислено (копейки)
  rewardPayable:   integer('reward_payable'),                // К выплате (0, если не пройден порог по договору 3)
  uploadedAt:      timestamp('uploaded_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  periodIdx:  index('mfr_period_idx').on(t.period),
  agentIdx:   index('mfr_agent_idx').on(t.agent),
  segmentIdx: index('mfr_segment_idx').on(t.segment),
  subIdx:     index('mfr_sub_idx').on(t.period, t.subscriberId),
}))

/**
 * Метаданные загруженных файлов МегаФон.
 */
export const megafonUploads = pgTable('megafon_uploads', {
  id:          bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  filename:    text('filename').notNull(),
  period:      integer('period').notNull(),
  contractId:  text('contract_id'),
  rowCount:    integer('row_count').notNull(),
  uploadedAt:  timestamp('uploaded_at', { withTimezone: true }).defaultNow().notNull(),
})

/**
 * Сайты для аналитики Яндекс Метрики. Управляются через UI виджета
 * (вкладка «Аналитика сайтов»). Один OAuth-токен Яндекса (из config) даёт
 * доступ ко всем счётчикам — здесь храним только привязку счётчика к сайту
 * и опциональную привязку к amoCRM для подсчёта сделок.
 */
export const yandexSites = pgTable('yandex_sites', {
  id:                bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  name:              text('name').notNull(),                              // «МегаФон Корпоративный»
  counterId:         bigint('counter_id', { mode: 'number' }).notNull(),  // ID счётчика Метрики
  goalId:            bigint('goal_id', { mode: 'number' }),               // цель «заявка» в Метрике (nullable)
  domain:            text('domain'),                                      // megafon-corporate.ru — для matching сделок (nullable)
  amocrmPipelineId:  bigint('amocrm_pipeline_id', { mode: 'number' }),    // воронка для подсчёта сделок (nullable)
  amocrmPageFieldId: bigint('amocrm_page_field_id', { mode: 'number' }),  // кастом-поле сделки с URL/доменом (nullable)
  createdAt:         timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

/**
 * Ручные («человеческие») названия клиентов для групп страниц в «Аналитике сайтов».
 * Ключ группы — slug (первый сегмент пути, нормализованный), независим от периода.
 * Уникальность по (site_id, slug); удаление сайта чистит названия каскадом.
 */
export const yandexClientNames = pgTable('yandex_client_names', {
  id:          bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  siteId:      bigint('site_id', { mode: 'number' }).notNull().references(() => yandexSites.id, { onDelete: 'cascade' }),
  slug:        text('slug').notNull(),                                       // 'rzd', 'akron', '__other__', '/'
  name:        text('name'),                                                 // «РЖД» (nullable — может быть заполнена только дата)
  createdDate: date('created_date'),                                         // дата создания (ручная, YYYY-MM-DD)
  launchDate:  date('launch_date'),                                          // дата запуска (ручная, YYYY-MM-DD)
  updatedAt:   timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  siteSlugUniq: uniqueIndex('yandex_client_names_site_slug_uniq').on(t.siteId, t.slug),
}))

export type AmocrmUser     = typeof amocrmUsers.$inferSelect
export type AmocrmDeal     = typeof amocrmDeals.$inferSelect
export type SimRegistration = typeof simRegistrations.$inferSelect
export type LeadStatusTransition = typeof leadStatusTransitions.$inferSelect
export type YandexSite     = typeof yandexSites.$inferSelect
export type YandexClientName = typeof yandexClientNames.$inferSelect
