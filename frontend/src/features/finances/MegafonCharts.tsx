import { useMemo, type ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useTheme } from '../../shared/theme/useTheme'
import type { MegafonReport } from './api/megafon'

// ===================== Форматирование =====================

const MONTH_SHORT = [
  '', 'янв', 'фев', 'мар', 'апр', 'май', 'июн',
  'июл', 'авг', 'сен', 'окт', 'ноя', 'дек',
]

const MONTH_FULL = [
  '', 'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
]

const shortPeriod = (p: number) => `${MONTH_SHORT[p % 100] ?? p % 100}'${String(Math.floor(p / 100)).slice(2)}`
const fullPeriod  = (p: number) => `${MONTH_FULL[p % 100] ?? p % 100} ${Math.floor(p / 100)}`

const fmtRubExact = (v: number) =>
  `${v.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} \u20BD`
const fmtCompact = (v: number) => {
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} млн`
  if (Math.abs(v) >= 1_000) return `${Math.round(v / 1_000).toLocaleString('ru-RU')} тыс.`
  return v.toLocaleString('ru-RU', { maximumFractionDigits: 0 })
}
const fmtAxis = (v: number) => {
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (Math.abs(v) >= 1_000) return `${Math.round(v / 1_000)}K`
  return String(v)
}
const fmtPct = (v: number) => `${v.toLocaleString('ru-RU', { maximumFractionDigits: 1 })}%`

// Палитра сегментов — спокойные цвета, различимые в тёмной теме
const SEGMENT_COLORS = [
  '#6366f1', // indigo
  '#10b981', // emerald
  '#f59e0b', // amber
  '#0ea5e9', // sky
  '#ec4899', // pink
  '#8b5cf6', // violet
  '#14b8a6', // teal
  '#f43f5e', // rose
]

const COLOR_CHARGES = '#6366f1'
const COLOR_REWARD  = '#10b981'

// ===================== Обёртка карточки =====================

function ChartCard({ title, subtitle, right, children, className = '' }: {
  title: string
  subtitle?: string
  right?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`flex flex-col border border-zinc-200 dark:border-zinc-800/80 rounded-2xl bg-gradient-to-b from-white to-zinc-50/60 dark:from-zinc-900 dark:to-zinc-950/40 shadow-sm overflow-hidden ${className}`}>
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-1">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">{title}</h2>
          {subtitle && <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">{subtitle}</p>}
        </div>
        {right}
      </div>
      {children}
    </div>
  )
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
      <span className="inline-block w-2.5 h-2.5 rounded-[3px]" style={{ background: color }} />
      {label}
    </span>
  )
}

// ===================== 1. Динамика начислений и вознаграждения =====================

interface DynamicsPoint {
  label: string
  full: string
  charges: number
  reward: number
  rate: number | null
}

export function MegafonDynamicsChart({ rows }: { rows: MegafonReport['byPeriod'] }) {
  const { theme } = useTheme()
  const isDark = theme === 'dark'

  const data: DynamicsPoint[] = useMemo(
    () => rows.slice(-18).map(r => ({
      label:   shortPeriod(r.period),
      full:    fullPeriod(r.period),
      charges: r.chargesMonth / 100,
      reward:  r.rewardMonth / 100,
      rate:    r.chargesMonth > 0 ? (r.rewardMonth / r.chargesMonth) * 100 : null,
    })),
    [rows],
  )

  const colorAxis = isDark ? '#71717a' : '#a1a1aa'
  const colorGrid = isDark ? '#27272a' : '#f0f0f1'

  const avgRate = useMemo(() => {
    const charges = data.reduce((s, r) => s + r.charges, 0)
    const reward = data.reduce((s, r) => s + r.reward, 0)
    return charges > 0 ? (reward / charges) * 100 : 0
  }, [data])

  if (data.length === 0) return null

  return (
    <ChartCard
      title="Начисления и вознаграждение по месяцам"
      subtitle="Вся история загруженных отчётов, ₽ без НДС"
      right={
        <div className="flex items-center gap-3 pt-1">
          <LegendDot color={COLOR_CHARGES} label="Начисления" />
          <LegendDot color={COLOR_REWARD} label="Вознаграждение" />
        </div>
      }
    >
      <div className="px-2 pb-3" style={{ height: 280 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 16, right: 16, left: 4, bottom: 0 }}>
            <CartesianGrid stroke={colorGrid} strokeDasharray="4 5" vertical={false} />

            <XAxis
              dataKey="label"
              interval={0}
              tick={{ fill: colorAxis, fontSize: 10 }}
              tickMargin={10}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fill: colorAxis, fontSize: 11 }}
              tickMargin={8}
              tickLine={false}
              axisLine={false}
              width={48}
              tickFormatter={fmtAxis}
            />

            <Tooltip
              cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }}
              content={<DynamicsTooltip isDark={isDark} />}
            />

            <Bar
              dataKey="charges"
              name="Начисления"
              fill={COLOR_CHARGES}
              fillOpacity={isDark ? 0.72 : 0.85}
              radius={[3, 3, 0, 0]}
              maxBarSize={26}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="reward"
              name="Вознаграждение"
              stroke={COLOR_REWARD}
              strokeWidth={2.2}
              strokeLinecap="round"
              dot={{ r: 2.5, fill: COLOR_REWARD, strokeWidth: 0 }}
              activeDot={{ r: 4.5, stroke: isDark ? '#0a0a0a' : '#fff', strokeWidth: 2, fill: COLOR_REWARD }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="px-5 pb-4 -mt-1">
        <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
          Средняя ставка вознаграждения за период — <span className="font-medium text-zinc-500 dark:text-zinc-400">{fmtPct(avgRate)}</span>
        </span>
      </div>
    </ChartCard>
  )
}

function DynamicsTooltip({ active, payload, isDark }: {
  active?: boolean
  payload?: Array<{ payload?: DynamicsPoint }>
  isDark: boolean
}) {
  if (!active || !payload || payload.length === 0) return null
  const row = payload[0]?.payload
  if (!row) return null

  return (
    <div
      style={{
        background: isDark ? 'rgba(24,24,27,0.96)' : 'rgba(255,255,255,0.98)',
        border: `1px solid ${isDark ? '#3f3f46' : '#e4e4e7'}`,
        borderRadius: 12,
        padding: '10px 12px',
        boxShadow: isDark ? '0 8px 24px rgba(0,0,0,0.5)' : '0 8px 24px rgba(0,0,0,0.10)',
        minWidth: 210,
      }}
    >
      <div style={{ color: isDark ? '#a1a1aa' : '#71717a', fontSize: 11, fontWeight: 600, marginBottom: 8 }}>
        {row.full}
      </div>
      {[
        { color: COLOR_CHARGES, label: 'Начисления', value: row.charges },
        { color: COLOR_REWARD,  label: 'Вознаграждение', value: row.reward },
      ].map(it => (
        <div key={it.label} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: it.color, flexShrink: 0 }} />
          <span style={{ color: isDark ? '#d4d4d8' : '#52525b', fontSize: 12, flex: 1 }}>{it.label}</span>
          <span style={{ color: isDark ? '#fafafa' : '#18181b', fontSize: 12.5, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
            {fmtRubExact(it.value)}
          </span>
        </div>
      ))}
      {row.rate != null && (
        <div style={{ display: 'flex', gap: 8, marginTop: 6, paddingTop: 6, borderTop: `1px solid ${isDark ? '#27272a' : '#f4f4f5'}` }}>
          <span style={{ color: isDark ? '#71717a' : '#a1a1aa', fontSize: 11 }}>Ставка</span>
          <span style={{ marginLeft: 'auto', color: isDark ? '#d4d4d8' : '#52525b', fontSize: 11.5, fontWeight: 600 }}>{fmtPct(row.rate)}</span>
        </div>
      )}
    </div>
  )
}

// ===================== 1b. Подключения и отключения номеров =====================

interface FlowPoint {
  label: string
  full: string
  added: number
  lostNeg: number
  lostAbs: number
  lostRemoved: number
  net: number
}

const COLOR_ADDED = '#10b981'
const COLOR_LOST  = '#ef4444'
const COLOR_NET   = '#6366f1'

export function MegafonFlowChart({ rows }: { rows: MegafonReport['byPeriod'] }) {
  const { theme } = useTheme()
  const isDark = theme === 'dark'

  const data: FlowPoint[] = useMemo(
    () => rows.map(r => {
      const added = r.added ?? 0
      const lost = r.lost ?? 0
      return {
        label:       shortPeriod(r.period),
        full:        fullPeriod(r.period),
        added,
        lostNeg:     -lost,
        lostAbs:     lost,
        lostRemoved: r.lostRemoved ?? 0,
        net:         added - lost,
      }
    }),
    [rows],
  )

  const colorAxis = isDark ? '#71717a' : '#a1a1aa'
  const colorGrid = isDark ? '#27272a' : '#f0f0f1'

  const totals = useMemo(() => {
    const added   = data.reduce((s, r) => s + r.added, 0)
    const lost    = data.reduce((s, r) => s + r.lostAbs, 0)
    const removed = data.reduce((s, r) => s + r.lostRemoved, 0)
    return { added, lost, removed, net: added - lost }
  }, [data])

  if (data.length === 0) return null

  return (
    <ChartCard
      title="Платящие номера: приход и отток"
      subtitle="Номера, у которых впервые появились начисления, и те, у которых начисления прекратились (в т.ч. удалённые из выгрузки)"
      right={
        <div className="flex items-center gap-3 pt-1">
          <LegendDot color={COLOR_ADDED} label="Начали платить" />
          <LegendDot color={COLOR_LOST}  label="Перестали платить" />
          <LegendDot color={COLOR_NET}   label="Изменение базы" />
        </div>
      }
    >
      <div className="px-2 pt-1 pb-2" style={{ height: 290 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 14, right: 16, left: 4, bottom: 0 }} stackOffset="sign">
            <CartesianGrid stroke={colorGrid} strokeDasharray="4 5" vertical={false} />
            <XAxis
              dataKey="label"
              interval={0}
              tick={{ fill: colorAxis, fontSize: 10 }}
              tickMargin={10}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fill: colorAxis, fontSize: 11 }}
              tickMargin={8}
              tickLine={false}
              axisLine={false}
              width={46}
              allowDecimals={false}
              tickFormatter={(v: number) => (v < 0 ? `\u2212${Math.abs(v).toLocaleString('ru-RU')}` : v.toLocaleString('ru-RU'))}
            />
            <ReferenceLine y={0} stroke={isDark ? '#3f3f46' : '#d4d4d8'} />

            <Tooltip
              cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }}
              content={<FlowTooltip isDark={isDark} />}
            />

            <Bar
              dataKey="added"
              stackId="flow"
              name="Начали платить"
              fill={COLOR_ADDED}
              fillOpacity={isDark ? 0.8 : 0.9}
              radius={[3, 3, 0, 0]}
              maxBarSize={28}
              isAnimationActive={false}
            />
            <Bar
              dataKey="lostNeg"
              stackId="flow"
              name="Перестали платить"
              fill={COLOR_LOST}
              fillOpacity={isDark ? 0.75 : 0.85}
              radius={[0, 0, 3, 3]}
              maxBarSize={28}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="net"
              name="Изменение базы"
              stroke={COLOR_NET}
              strokeWidth={2}
              strokeLinecap="round"
              dot={{ r: 2.5, fill: COLOR_NET, strokeWidth: 0 }}
              activeDot={{ r: 4.5, stroke: isDark ? '#0a0a0a' : '#fff', strokeWidth: 2, fill: COLOR_NET }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="px-5 pb-4 -mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-400 dark:text-zinc-500">
        <span>За всё время: начали платить <b className="font-semibold text-emerald-600 dark:text-emerald-400">+{totals.added.toLocaleString('ru-RU')}</b></span>
        <span>перестали <b className="font-semibold text-red-500 dark:text-red-400">{'\u2212'}{totals.lost.toLocaleString('ru-RU')}</b>
          <span className="text-zinc-400/70 dark:text-zinc-500/70"> (из них удалено из выгрузки {totals.removed.toLocaleString('ru-RU')})</span></span>
        <span>итог <b className="font-semibold text-zinc-500 dark:text-zinc-400">{totals.net >= 0 ? '+' : '\u2212'}{Math.abs(totals.net).toLocaleString('ru-RU')}</b></span>
      </div>
    </ChartCard>
  )
}

function FlowTooltip({ active, payload, isDark }: {
  active?: boolean
  payload?: Array<{ payload?: FlowPoint }>
  isDark: boolean
}) {
  if (!active || !payload || payload.length === 0) return null
  const row = payload[0]?.payload
  if (!row) return null

  return (
    <div
      style={{
        background: isDark ? 'rgba(24,24,27,0.96)' : 'rgba(255,255,255,0.98)',
        border: `1px solid ${isDark ? '#3f3f46' : '#e4e4e7'}`,
        borderRadius: 12,
        padding: '10px 12px',
        boxShadow: isDark ? '0 8px 24px rgba(0,0,0,0.5)' : '0 8px 24px rgba(0,0,0,0.10)',
        minWidth: 200,
      }}
    >
      <div style={{ color: isDark ? '#a1a1aa' : '#71717a', fontSize: 11, fontWeight: 600, marginBottom: 8 }}>
        {row.full}
      </div>
      {[
        { color: COLOR_ADDED, label: 'Начали платить', value: `+${row.added.toLocaleString('ru-RU')}` },
        { color: COLOR_LOST,  label: 'Перестали платить', value: `\u2212${row.lostAbs.toLocaleString('ru-RU')}` },
      ].map(it => (
        <div key={it.label} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: it.color, flexShrink: 0 }} />
          <span style={{ color: isDark ? '#d4d4d8' : '#52525b', fontSize: 12, flex: 1 }}>{it.label}</span>
          <span style={{ color: isDark ? '#fafafa' : '#18181b', fontSize: 12.5, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{it.value}</span>
        </div>
      ))}
      {row.lostRemoved > 0 && (
        <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
          <span style={{ color: isDark ? '#a1a1aa' : '#a1a1aa', fontSize: 10.5 }}>из них удалено из выгрузки</span>
          <span style={{ marginLeft: 'auto', color: isDark ? '#a1a1aa' : '#71717a', fontSize: 10.5 }}>\u2212{row.lostRemoved.toLocaleString('ru-RU')}</span>
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 6, paddingTop: 6, borderTop: `1px solid ${isDark ? '#27272a' : '#f4f4f5'}` }}>
        <span style={{ color: isDark ? '#71717a' : '#a1a1aa', fontSize: 11 }}>Изменение базы</span>
        <span style={{ marginLeft: 'auto', color: row.net >= 0 ? '#10b981' : '#ef4444', fontSize: 11.5, fontWeight: 700 }}>
          {row.net >= 0 ? '+' : '\u2212'}{Math.abs(row.net).toLocaleString('ru-RU')}
        </span>
      </div>
    </div>
  )
}

// ===================== 2. Структура вознаграждения по сегментам =====================

interface SegmentSlice {
  name: string
  reward: number
  charges: number
  share: number
  rate: number | null
  color: string
}

export function MegafonSegmentDonut({ rows, periodLabel }: {
  rows: MegafonReport['bySegment']
  periodLabel: string
}) {
  const { theme } = useTheme()
  const isDark = theme === 'dark'

  const slices: SegmentSlice[] = useMemo(() => {
    const total = rows.reduce((s, r) => s + r.rewardMonth, 0)
    return rows
      .filter(r => r.rewardMonth > 0)
      .sort((a, b) => b.rewardMonth - a.rewardMonth)
      .map((r, i) => ({
        name:    r.segment ?? 'Не указан',
        reward:  r.rewardMonth / 100,
        charges: r.chargesMonth / 100,
        share:   total > 0 ? (r.rewardMonth / total) * 100 : 0,
        rate:    r.chargesMonth > 0 ? (r.rewardMonth / r.chargesMonth) * 100 : null,
        color:   SEGMENT_COLORS[i % SEGMENT_COLORS.length],
      }))
  }, [rows])

  const totalReward = slices.reduce((s, x) => s + x.reward, 0)

  if (slices.length === 0) return null

  return (
    <ChartCard title="Структура вознаграждения" subtitle={periodLabel}>
      <div className="flex-1 flex flex-col sm:flex-row items-center justify-center gap-2 px-3 pb-4">
        <div className="relative shrink-0" style={{ width: 210, height: 210 }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={slices}
                dataKey="reward"
                nameKey="name"
                innerRadius="64%"
                outerRadius="92%"
                paddingAngle={2}
                stroke="none"
                isAnimationActive={false}
              >
                {slices.map(s => <Cell key={s.name} fill={s.color} />)}
              </Pie>
              <Tooltip content={<DonutTooltip isDark={isDark} />} />
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-[10px] uppercase tracking-wide text-zinc-400 dark:text-zinc-500">Итого</span>
            <span className="text-[15px] font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">{fmtCompact(totalReward)}</span>
            <span className="text-[10px] text-zinc-400 dark:text-zinc-500">&#8381;</span>
          </div>
        </div>

        <ul className="flex-1 min-w-0 w-full space-y-1.5">
          {slices.map(s => (
            <li key={s.name} className="flex items-center gap-2 text-[12px]">
              <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ background: s.color }} />
              <span className="truncate text-zinc-600 dark:text-zinc-300">{s.name}</span>
              <span className="ml-auto shrink-0 font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">{fmtCompact(s.reward)}</span>
              <span className="w-11 shrink-0 text-right text-zinc-400 dark:text-zinc-500 tabular-nums">{fmtPct(s.share)}</span>
            </li>
          ))}
        </ul>
      </div>
    </ChartCard>
  )
}

function DonutTooltip({ active, payload, isDark }: {
  active?: boolean
  payload?: Array<{ payload?: SegmentSlice }>
  isDark: boolean
}) {
  if (!active || !payload || payload.length === 0) return null
  const s = payload[0]?.payload
  if (!s) return null

  return (
    <div
      style={{
        background: isDark ? 'rgba(24,24,27,0.96)' : 'rgba(255,255,255,0.98)',
        border: `1px solid ${isDark ? '#3f3f46' : '#e4e4e7'}`,
        borderRadius: 10,
        padding: '8px 10px',
        fontSize: 12,
        color: isDark ? '#e4e4e7' : '#18181b',
      }}
    >
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{s.name}</div>
      <div>{fmtRubExact(s.reward)} · {fmtPct(s.share)}</div>
      {s.rate != null && (
        <div style={{ color: isDark ? '#a1a1aa' : '#71717a', marginTop: 2 }}>ставка {fmtPct(s.rate)}</div>
      )}
    </div>
  )
}

// ===================== 3. Топ контрагентов по вознаграждению =====================

interface AgentBar {
  label: string
  full: string
  reward: number
  charges: number
  rate: string | null
}

const TOP_AGENTS = 8

/** Короткое имя контрагента: у всех длинный общий префикс «Нестерович С. В. ИП»,
 *  поэтому для подписи берём город/направление из скобок + хвост после них:
 *  «Нестерович С. В. ИП (Агент-Москва-B2B) accept» → «Москва-B2B accept». */
const shortenAgent = (name: string, max = 26) => {
  if (name.startsWith('Прочие')) return name
  const m = name.match(/\(([^)]+)\)\s*(.*)$/)
  let short = name
  if (m) {
    const inside = m[1].replace(/^Агент-?/i, '').trim()
    const tail = m[2].trim()
    short = [inside, tail].filter(Boolean).join(' ') || name
  }
  return short.length > max ? `${short.slice(0, max - 1)}…` : short
}

export function MegafonAgentsChart({ rows, periodLabel }: {
  rows: MegafonReport['byAgent']
  periodLabel: string
}) {
  const { theme } = useTheme()
  const isDark = theme === 'dark'

  const data: AgentBar[] = useMemo(() => {
    const sorted = [...rows].sort((a, b) => b.rewardMonth - a.rewardMonth)
    const top = sorted.slice(0, TOP_AGENTS)
    const rest = sorted.slice(TOP_AGENTS)
    const bars: AgentBar[] = top.map(r => ({
      label:   shortenAgent(r.agent),
      full:    r.agent,
      reward:  r.rewardMonth / 100,
      charges: r.chargesMonth / 100,
      rate:    r.rewardRates,
    }))
    if (rest.length > 0) {
      const reward = rest.reduce((s, r) => s + r.rewardMonth, 0) / 100
      const charges = rest.reduce((s, r) => s + r.chargesMonth, 0) / 100
      bars.push({
        label:   `Прочие (${rest.length})`,
        full:    `Прочие контрагенты — ${rest.length}`,
        reward,
        charges,
        rate:    charges > 0 ? `${((reward / charges) * 100).toFixed(1)}` : null,
      })
    }
    return bars
  }, [rows])

  const colorAxis = isDark ? '#71717a' : '#a1a1aa'

  if (data.length === 0) return null

  return (
    <ChartCard
      title="Топ контрагентов по вознаграждению"
      subtitle={periodLabel}
      right={<span className="text-[11px] text-zinc-400 dark:text-zinc-500 pt-1">топ {Math.min(TOP_AGENTS, rows.length)}</span>}
    >
      <div className="px-2 pb-3" style={{ height: Math.max(180, data.length * 36 + 24) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 86, left: 4, bottom: 0 }}
          >
            <CartesianGrid stroke={isDark ? '#27272a' : '#f0f0f1'} strokeDasharray="4 5" horizontal={false} />
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="label"
              width={180}
              tickLine={false}
              axisLine={false}
              tick={(props: { x?: string | number; y?: string | number; payload?: { value?: string | number } }) => {
                const { x = 0, y = 0, payload } = props
                return (
                  <text x={x} y={y} dy={3.5} textAnchor="end" fill={colorAxis} fontSize={10.5}>
                    {shortenAgent(String(payload?.value ?? ''), 26)}
                  </text>
                )
              }}
            />
            <Tooltip
              cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }}
              content={<AgentTooltip isDark={isDark} />}
            />
            <Bar
              dataKey="reward"
              fill={COLOR_REWARD}
              fillOpacity={isDark ? 0.8 : 0.9}
              radius={[0, 4, 4, 0]}
              maxBarSize={18}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="reward"
                position="right"
                formatter={(v: unknown) => `${fmtCompact(Number(v))} \u20BD`}
                style={{ fill: isDark ? '#a1a1aa' : '#71717a', fontSize: 10.5, fontVariantNumeric: 'tabular-nums' }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}

function AgentTooltip({ active, payload, isDark }: {
  active?: boolean
  payload?: Array<{ payload?: AgentBar }>
  isDark: boolean
}) {
  if (!active || !payload || payload.length === 0) return null
  const row = payload[0]?.payload
  if (!row) return null

  return (
    <div
      style={{
        background: isDark ? 'rgba(24,24,27,0.96)' : 'rgba(255,255,255,0.98)',
        border: `1px solid ${isDark ? '#3f3f46' : '#e4e4e7'}`,
        borderRadius: 12,
        padding: '10px 12px',
        boxShadow: isDark ? '0 8px 24px rgba(0,0,0,0.5)' : '0 8px 24px rgba(0,0,0,0.10)',
        maxWidth: 320,
      }}
    >
      <div style={{ color: isDark ? '#fafafa' : '#18181b', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
        {row.full}
      </div>
      <div style={{ display: 'flex', gap: 12, color: isDark ? '#d4d4d8' : '#52525b', fontSize: 12 }}>
        <span>Вознаграждение <b style={{ color: isDark ? '#fafafa' : '#18181b' }}>{fmtRubExact(row.reward)}</b></span>
      </div>
      <div style={{ display: 'flex', gap: 12, color: isDark ? '#a1a1aa' : '#71717a', fontSize: 11.5, marginTop: 4 }}>
        <span>Начисления {fmtRubExact(row.charges)}</span>
        {row.rate && <span>· ставка {row.rate}%</span>}
      </div>
    </div>
  )
}
