import { MonthSelector } from './MonthSelector'

interface CalendarHeaderProps {
  year: number
  month: number
  showToday: boolean
  onPrevious: () => void
  onNext: () => void
  onYearChange: (year: number) => void
  onMonthChange: (month: number) => void
  onToday: () => void
}

export function CalendarHeader(props: CalendarHeaderProps) {
  return (
    <header className="calendar-header">
      <div>
        <h1>公考背诵日历</h1>
        <p>每日交替背诵：数量关系与计算技巧，或逻辑推理与资料公式</p>
      </div>
      <div className="calendar-controls" aria-label="日历控制">
        <button type="button" className="icon-button" onClick={props.onPrevious} aria-label="上个月">‹</button>
        <MonthSelector year={props.year} month={props.month} onYearChange={props.onYearChange} onMonthChange={props.onMonthChange} />
        <button type="button" className="icon-button" onClick={props.onNext} aria-label="下个月">›</button>
        {props.showToday && <button type="button" className="today-button" onClick={props.onToday}>回到今天</button>}
      </div>
    </header>
  )
}
