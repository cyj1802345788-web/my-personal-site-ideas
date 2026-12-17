import { useMemo } from 'react'
import { createLocalDate, getMondayIndex, compareCalendarDays } from '../utils/dateUtils'
import { createCalendarTask } from '../utils/scheduleUtils'
import { CalendarDayCard } from './CalendarDayCard'
import type { DateState } from './CalendarDayCard'
import type { StudyCategory } from '../types/calendar'

interface CalendarGridProps {
  year: number
  month: number
  today: Date
  onOpenTask: (date: string) => void
  onOpenCategory: (date: string, category: StudyCategory) => void
}

export function CalendarGrid({ year, month, today, onOpenTask, onOpenCategory }: CalendarGridProps) {
  const cells = useMemo(() => {
    const firstDay = createLocalDate(year, month - 1, 1)
    const daysInMonth = createLocalDate(year, month, 0).getDate()
    return Array.from({ length: getMondayIndex(firstDay) + daysInMonth }, (_, index) => {
      const day = index - getMondayIndex(firstDay) + 1
      if (day < 1) return null
      const date = createLocalDate(year, month - 1, day)
      const comparison = compareCalendarDays(date, today)
      const dateState: DateState = comparison < 0 ? 'past' : comparison === 0 ? 'today' : 'future'
      const task = createCalendarTask(date)
      return { day, task, dateState }
    })
  }, [year, month, today])

  return (
    <div className="calendar-grid" aria-label={`${year}年${month}月日历`}>
      {cells.map((cell, index) => cell ? (
        <CalendarDayCard
          key={cell.task.date}
          {...cell}
          onOpen={() => onOpenTask(cell.task.date)}
          onOpenCategory={(category) => onOpenCategory(cell.task.date, category)}
        />
      ) : <div className="calendar-blank" key={`blank-${index}`} aria-hidden="true" />)}
    </div>
  )
}
