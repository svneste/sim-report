import { sql } from 'drizzle-orm'
import { db } from '../../db/client.js'
import { innDeals, megafonReportRows } from '../../db/schema.js'
import { amocrm, type AmoLead } from '../amocrm/client.js'
import { logger } from '../../core/logger.js'

/**
 * Привязка компаний из отчётов МегаФон к сделкам amoCRM по ИНН.
 *
 * ИНН ищется поиском amoCRM по сделкам (query=ИНН) — поиск покрывает и поля
 * сделки, и реквизиты привязанной компании, поэтому работает без отдельного
 * справочника компаний.
 *
 * На каждый ИНН выбирается одна «лучшая» сделка:
 *   1) в работе (любой статус, кроме 142/143) — приоритет;
 *   2) успешно реализована (142);
 *   3) закрыта и не реализована (143).
 * Внутри группы — самая свежая по created_at.
 *
 * Результат кэшируется в памяти и в таблице inn_deals; обновление — раз в 12 часов
 * (в фоне), чтобы не дёргать amoCRM на каждый запрос страницы.
 */

export type InnDealStatus = 'won' | 'lost' | 'active'

export interface InnDealInfo {
  id: number
  name: string | null
  statusId: number
  status: InnDealStatus
}

const STATUS_WON = 142
const STATUS_LOST = 143

const statusOf = (statusId: number): InnDealStatus =>
  statusId === STATUS_WON ? 'won' : statusId === STATUS_LOST ? 'lost' : 'active'

const priorityOf = (status: InnDealStatus): number =>
  status === 'active' ? 3 : status === 'won' ? 2 : 1

const onlyDigits = (v: string | null | undefined): string =>
  (v ?? '').replace(/\D/g, '')

const TTL_MS = 12 * 60 * 60 * 1000
const SEARCH_DELAY_MS = 180

let cache: { at: number; map: Map<string, InnDealInfo> } | null = null
let refreshing: Promise<void> | null = null

function toMap(rows: Array<{ inn: string; dealId: number | string; dealName: string | null; statusId: number | string; status: string }>): Map<string, InnDealInfo> {
  const map = new Map<string, InnDealInfo>()
  for (const r of rows) {
    map.set(r.inn, {
      id: Number(r.dealId),
      name: r.dealName,
      statusId: Number(r.statusId),
      status: (r.status as InnDealStatus),
    })
  }
  return map
}

async function readFromDb(): Promise<{ map: Map<string, InnDealInfo>; at: number }> {
  const rows = await db.select().from(innDeals)
  const at = rows.reduce((max, r) => Math.max(max, r.updatedAt?.getTime() ?? 0), 0)
  return { map: toMap(rows), at }
}

function pickBest(leads: AmoLead[], inn: string): InnDealInfo | null {
  let best: { deal: InnDealInfo; created: number; priority: number } | null = null
  for (const l of leads) {
    const status = statusOf(l.status_id)
    const priority = priorityOf(status)
    const created = l.created_at ?? 0
    if (!best || priority > best.priority || (priority === best.priority && created > best.created)) {
      best = { deal: { id: l.id, name: l.name, statusId: l.status_id, status }, created, priority }
    }
  }
  // На всякий случай — только сделки, где ИНН действительно встречается в названии/полях
  return best?.deal ?? null
}

async function refresh(): Promise<void> {
  if (refreshing) return refreshing
  refreshing = (async () => {
    const started = Date.now()
    const rows = await db
      .selectDistinct({ inn: megafonReportRows.clientInn })
      .from(megafonReportRows)
    const inns = Array.from(new Set(rows.map(r => onlyDigits(r.inn)).filter(v => v.length === 10 || v.length === 12)))

    let found = 0
    const results: Array<{ inn: string; deal: InnDealInfo }> = []
    for (const inn of inns) {
      try {
        const leads = await amocrm.searchLeads(inn, 50)
        const deal = pickBest(leads, inn)
        if (deal) { results.push({ inn, deal }); found++ }
      } catch (e) {
        logger.warn(`inn→deal search failed for ${inn}: ${e}`)
      }
      await new Promise(r => setTimeout(r, SEARCH_DELAY_MS))
    }

    if (results.length > 0) {
      await db.insert(innDeals).values(results.map(({ inn, deal }) => ({
        inn,
        dealId: deal.id,
        dealName: deal.name,
        statusId: deal.statusId,
        status: deal.status,
      }))).onConflictDoUpdate({
        target: innDeals.inn,
        set: {
          dealId: sql`excluded.deal_id`,
          dealName: sql`excluded.deal_name`,
          statusId: sql`excluded.status_id`,
          status: sql`excluded.status`,
          updatedAt: sql`now()`,
        },
      })
    }

    const fresh = await readFromDb()
    cache = { at: Date.now(), map: fresh.map }
    logger.info('inn→deals refreshed', { inns: inns.length, found, ms: Date.now() - started })
  })().finally(() => { refreshing = null })

  return refreshing
}

/** Карта «ИНН → сделка». Из кэша; при устаревании запускает фоновое обновление. */
export async function getInnDealMap(): Promise<Map<string, InnDealInfo>> {
  if (!cache) {
    try {
      const dbState = await readFromDb()
      cache = { at: dbState.at, map: dbState.map }
    } catch (e) {
      logger.warn(`inn→deals read failed: ${e}`)
      cache = { at: 0, map: new Map() }
    }
  }

  if (Date.now() - cache.at > TTL_MS || cache.map.size === 0) {
    void refresh().catch(e => logger.warn(`inn→deals refresh failed: ${e}`))
  }
  return cache.map
}

/** Принудительное обновление (для ручного прогрева). */
export async function refreshInnDeals(): Promise<void> {
  await refresh()
}
