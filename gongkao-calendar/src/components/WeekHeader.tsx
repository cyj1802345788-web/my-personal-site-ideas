import { WEEKDAY_NAMES } from '../utils/dateUtils'

export function WeekHeader() {
  return (
    <div className="week-header" aria-label="星期">
      {WEEKDAY_NAMES.map((day) => <div key={day}>{day}</div>)}
    </div>
  )
}
