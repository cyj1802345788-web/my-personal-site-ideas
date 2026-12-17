interface MonthSelectorProps {
  year: number
  month: number
  onYearChange: (year: number) => void
  onMonthChange: (month: number) => void
}

export function MonthSelector({ year, month, onYearChange, onMonthChange }: MonthSelectorProps) {
  const years = Array.from({ length: 6 }, (_, index) => 2025 + index)

  return (
    <div className="month-selector" aria-label="年月选择">
      <label className="visually-hidden" htmlFor="year-select">选择年份</label>
      <select id="year-select" value={year} onChange={(event) => onYearChange(Number(event.target.value))}>
        {years.map((item) => <option key={item} value={item}>{item}年</option>)}
      </select>
      <label className="visually-hidden" htmlFor="month-select">选择月份</label>
      <select id="month-select" value={month} onChange={(event) => onMonthChange(Number(event.target.value))}>
        {Array.from({ length: 12 }, (_, index) => index + 1).map((item) => <option key={item} value={item}>{item}月</option>)}
      </select>
    </div>
  )
}
