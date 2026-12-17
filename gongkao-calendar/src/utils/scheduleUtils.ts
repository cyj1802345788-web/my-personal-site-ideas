import type { CalendarTask, StudyCategory } from '../types/calendar'
import { compareCalendarDays, createLocalDate, differenceInCalendarDays, formatDateKey } from './dateUtils'

export const PLAN_START = createLocalDate(2026, 6, 23)
export const PLAN_END = createLocalDate(2027, 6, 20)

const DAILY_SESSIONS: StudyCategory[][] = [
  ['quantitative-reasoning', 'data-calculation-techniques'],
  ['logical-reasoning', 'data-analysis-formulas'],
]

export function isWithinPlan(date: Date): boolean {
  return compareCalendarDays(date, PLAN_START) >= 0 && compareCalendarDays(date, PLAN_END) <= 0
}

export function getCategoryForDate(date: Date): StudyCategory | null {
  if (!isWithinPlan(date)) return null
  return DAILY_SESSIONS[differenceInCalendarDays(PLAN_START, date) % DAILY_SESSIONS.length][0]
}

/** 日历组件只依赖该工厂函数，后续可在这里合并学习记录与知识点选择结果。 */
export function createCalendarTask(date: Date): CalendarTask {
  const category = getCategoryForDate(date)
  const sessionIndex = category ? differenceInCalendarDays(PLAN_START, date) % DAILY_SESSIONS.length : -1
  return {
    date: formatDateKey(date),
    category,
    sessions: sessionIndex >= 0 ? DAILY_SESSIONS[sessionIndex].map((categoryKey) => [categoryKey]) : [],
    route: category ? `/task/${formatDateKey(date)}` : null,
    status: 'pending',
    completedAt: null,
    selectedKnowledgeIds: [],
  }
}
