import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarGrid } from '../components/CalendarGrid'
import { CalendarHeader } from '../components/CalendarHeader'
import { WeekHeader } from '../components/WeekHeader'
import { getTodayUtc8 } from '../utils/dateUtils'

function readCalendarParams(params: URLSearchParams, today: Date) {
  const queryYear = Number(params.get('year'))
  const queryMonth = Number(params.get('month'))
  return {
    year: Number.isInteger(queryYear) && queryYear >= 2025 && queryYear <= 2030 ? queryYear : today.getFullYear(),
    month: Number.isInteger(queryMonth) && queryMonth >= 1 && queryMonth <= 12 ? queryMonth : today.getMonth() + 1,
  }
}

export function CalendarPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [today, setToday] = useState(getTodayUtc8)
  const { year, month } = readCalendarParams(searchParams, today)

  // 以短周期检查东八区自然日变化，页面跨越东八区零点时会自动刷新状态。
  useEffect(() => {
    const timer = window.setInterval(() => {
      const nextToday = getTodayUtc8()
      if (nextToday.getTime() !== today.getTime()) setToday(nextToday)
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [today])

  const changeMonth = (nextYear: number, nextMonth: number) => {
    const normalized = new Date(nextYear, nextMonth - 1, 1)
    setSearchParams({ year: String(normalized.getFullYear()), month: String(normalized.getMonth() + 1) })
  }

  const isCurrentMonth = year === today.getFullYear() && month === today.getMonth() + 1
  return (
    <main className="calendar-page page-shell">
      <CalendarHeader
        year={year} month={month} showToday={!isCurrentMonth}
        onPrevious={() => changeMonth(year, month - 1)} onNext={() => changeMonth(year, month + 1)}
        onYearChange={(nextYear) => changeMonth(nextYear, month)} onMonthChange={(nextMonth) => changeMonth(year, nextMonth)}
        onToday={() => changeMonth(today.getFullYear(), today.getMonth() + 1)}
      />
      <WeekHeader />
      <CalendarGrid
        year={year}
        month={month}
        today={today}
        onOpenTask={(date) => navigate(`/task/${date}?year=${year}&month=${month}`)}
        onOpenCategory={(date, category) => {
          const taskRoute = `/task/${date}?year=${year}&month=${month}`
          if (category === 'data-calculation-techniques') {
            navigate(`/calculation-techniques?returnTo=${encodeURIComponent(taskRoute)}`)
          }
          if (category === 'logical-reasoning') {
            const returnTo = `../公考背诵日历.html#${taskRoute}`
            window.location.href = `./content/逻辑判断.html?returnTo=${encodeURIComponent(returnTo)}`
          }
          if (category === 'quantitative-reasoning') {
            const returnTo = `../公考背诵日历.html#${taskRoute}`
            window.location.href = `./content/数量公式.html?returnTo=${encodeURIComponent(returnTo)}`
          }
        }}
      />
    </main>
  )
}
