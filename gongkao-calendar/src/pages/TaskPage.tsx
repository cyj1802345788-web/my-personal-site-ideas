import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { CATEGORY_CONFIG } from '../config/categoryConfig'
import { TaskPlaceholder } from '../components/TaskPlaceholder'
import { formatChineseDate, getWeekdayName, parseDateKey } from '../utils/dateUtils'
import { createCalendarTask } from '../utils/scheduleUtils'

export function TaskPage() {
  const { date: dateKey = '' } = useParams()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const date = parseDateKey(dateKey)
  const task = date ? createCalendarTask(date) : null
  const backQuery = new URLSearchParams()
  const year = searchParams.get('year')
  const month = searchParams.get('month')
  if (year) backQuery.set('year', year)
  if (month) backQuery.set('month', month)
  const backToCalendar = `/${backQuery.size ? `?${backQuery.toString()}` : ''}`
  const calculationRoute = `/calculation-techniques?returnTo=${encodeURIComponent(`${location.pathname}${location.search}`)}`
  const logicalReturnTo = `../公考背诵日历.html#${location.pathname}${location.search}`
  const logicalRoute = `./content/逻辑判断.html?returnTo=${encodeURIComponent(logicalReturnTo)}`
  const quantityReturnTo = `../公考背诵日历.html#${location.pathname}${location.search}`
  const quantityRoute = `./content/数量公式.html?returnTo=${encodeURIComponent(quantityReturnTo)}`

  if (!date || !task?.category) {
    return <main className="task-page page-shell"><Link className="back-link" to={backToCalendar}>返回日历</Link><section className="task-card"><h1>暂无背诵任务</h1><p>该日期不在当前学习计划范围内。</p></section></main>
  }

  const category = CATEGORY_CONFIG[task.category]
  return (
    <main className="task-page page-shell">
      <Link className="back-link" to={backToCalendar}>返回日历</Link>
      <article className="task-card">
        <p className="task-date">{formatChineseDate(date)} · {getWeekdayName(date)}</p>
        <p className="section-label">今日背诵模块</p>
        <h1>
          {task.category === 'data-calculation-techniques'
            ? <Link className="module-title-link" to={calculationRoute} style={{ color: category.color }}>{category.fullName}</Link>
            : task.category === 'logical-reasoning'
              ? <a className="module-title-link" href={logicalRoute} style={{ color: category.color }}>{category.fullName}</a>
              : task.category === 'quantitative-reasoning'
                ? <a className="module-title-link" href={quantityRoute} style={{ color: category.color }}>{category.fullName}</a>
              : <span style={{ color: category.color }}>{category.fullName}</span>}
        </h1>
      </article>
      {task.category === 'data-calculation-techniques'
        ? (
          <section className="training-entry-card">
            <h2>计算技巧</h2>
            <p>进入百分数与分数转换训练，支持随机排序、答案显示和错题统计。</p>
            <Link className="training-entry-link" to={calculationRoute}>进入计算技巧</Link>
          </section>
        )
        : task.category === 'logical-reasoning'
          ? (
            <section className="training-entry-card">
              <h2>逻辑推理</h2>
              <p>进入等价推出、两难推理、范畴推理、矛盾关系和真假命题训练。</p>
              <a className="training-entry-link logical" href={logicalRoute}>进入逻辑推理</a>
            </section>
          )
          : task.category === 'quantitative-reasoning'
            ? (
              <section className="training-entry-card">
                <h2>数量关系背诵</h2>
                <p>进入数量公式自测，支持随机排序、单题答案与分组答案显示。</p>
                <a className="training-entry-link" href={quantityRoute}>进入数量关系自测</a>
              </section>
            )
          : <TaskPlaceholder category={task.category} />}
    </main>
  )
}
