import { CATEGORY_CONFIG } from '../config/categoryConfig'
import type { CalendarTask } from '../types/calendar'

export type DateState = 'past' | 'today' | 'future' | 'outside'

interface CalendarDayCardProps {
  day: number
  task: CalendarTask
  dateState: DateState
  onOpen: () => void
  onOpenCategory: (category: NonNullable<CalendarTask['category']>) => void
}

export function CalendarDayCard({ day, task, dateState, onOpen, onOpenCategory }: CalendarDayCardProps) {
  const isClickable = Boolean(task.route)
  const className = `day-card ${dateState} ${isClickable ? 'is-clickable' : ''}`

  const openFromKeyboard = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (isClickable && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      onOpen()
    }
  }

  return (
    <div
      className={className}
      style={undefined}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onClick={isClickable ? onOpen : undefined}
      onKeyDown={openFromKeyboard}
      aria-label={isClickable ? `${task.date}，每日两次背诵` : `${task.date}，计划范围外`}
    >
      <div className="day-topline">
        <span className="day-number">{day}</span>
        {dateState === 'today' && <span className="today-badge">今天</span>}
      </div>
      {task.sessions.map((session, sessionIndex) => (
        <div className="day-session" key={sessionIndex}>
          <div className="session-tasks">
            {session.map((categoryKey) => {
              const category = CATEGORY_CONFIG[categoryKey]
              const canOpenCategory = categoryKey === 'data-calculation-techniques' || categoryKey === 'quantitative-reasoning' || categoryKey === 'logical-reasoning'
              return canOpenCategory ? (
                <button
                  type="button"
                  className="task-tag task-tag-button"
                  key={categoryKey}
                  style={{ '--category-color': category.color, '--category-pale': category.paleColor } as React.CSSProperties}
                  onClick={(event) => { event.stopPropagation(); onOpenCategory(categoryKey) }}
                  onKeyDown={(event) => event.stopPropagation()}
                  aria-label={`打开${category.fullName}`}
                >
                  <span className="tag-full">{category.shortName}</span><span className="tag-mini">{category.miniName}</span>
                </button>
              ) : (
                <span className="task-tag" key={categoryKey}>
                  <span className="tag-full">{category.shortName}</span><span className="tag-mini">{category.miniName}</span>
                </span>
              )
            })}
          </div>
        </div>
      ))}
      {/* 学习完成状态将在后续版本显示于此处。 */}
    </div>
  )
}
