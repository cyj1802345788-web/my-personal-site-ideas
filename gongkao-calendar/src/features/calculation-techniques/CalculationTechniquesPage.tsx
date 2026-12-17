import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PERCENT_QUESTIONS } from './data/questions'
import type { PercentQuestion } from './types'
import './calculationTechniques.css'

const WRONG_COUNT_KEY = 'percentTrainerWrongCountsFresh'

type ViewMode = 'all' | 'stats'

function getQuestionKey(question: PercentQuestion): string {
  return `${question.percent}=${question.answer}`
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1))
    ;[result[index], result[target]] = [result[target], result[index]]
  }
  return result
}

function splitRows<T>(items: T[], size: number): T[][] {
  const rows: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    rows.push(items.slice(index, index + size))
  }
  return rows
}

function loadWrongCounts(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(WRONG_COUNT_KEY) || '{}') as Record<string, number>
  } catch {
    return {}
  }
}

function Fraction({ value }: { value: string }) {
  const [numerator, denominator] = value.split('/')
  return (
    <span className="techniques-fraction">
      <span>{numerator}</span>
      <span className="techniques-fraction-line" />
      <span>{denominator}</span>
    </span>
  )
}

interface QuestionCardProps {
  question: PercentQuestion
  revealed: boolean
  markedWrong: boolean
  onToggleAnswer: () => void
  onToggleWrong: () => void
}

function QuestionCard({ question, revealed, markedWrong, onToggleAnswer, onToggleWrong }: QuestionCardProps) {
  return (
    <article className={`techniques-card ${markedWrong ? 'is-wrong' : ''}`}>
      <div className="techniques-prompt">
        <span>{question.percent}</span>
        <span>=</span>
        <button
          type="button"
          className={`techniques-answer-space ${revealed ? 'revealed' : ''}`}
          onClick={onToggleAnswer}
          aria-label={revealed ? `隐藏 ${question.percent} 的答案` : `显示 ${question.percent} 的答案`}
        >
          {revealed && <Fraction value={question.answer} />}
        </button>
      </div>
      <div className="techniques-hint">{revealed ? '' : '点空白看答案'}</div>
      <button type="button" className={`techniques-mark-button ${markedWrong ? 'marked' : ''}`} onClick={onToggleWrong}>
        {markedWrong ? '已标记错题' : '标记错题'}
      </button>
    </article>
  )
}

export function CalculationTechniquesPage() {
  const [searchParams] = useSearchParams()
  const requestedReturnTo = searchParams.get('returnTo')
  const returnTo = requestedReturnTo?.startsWith('/task/') ? requestedReturnTo : '/'
  const [mode, setMode] = useState<ViewMode>('all')
  const [currentList, setCurrentList] = useState(() => shuffle(PERCENT_QUESTIONS))
  const [revealedSet, setRevealedSet] = useState<Set<string>>(() => new Set())
  const [wrongSet, setWrongSet] = useState<Set<string>>(() => new Set())
  const [wrongCounts, setWrongCounts] = useState<Record<string, number>>(loadWrongCounts)

  useEffect(() => {
    try {
      localStorage.setItem(WRONG_COUNT_KEY, JSON.stringify(wrongCounts))
    } catch {
      // 某些浏览器可能限制本地文件存储，页面训练功能仍可正常使用。
    }
  }, [wrongCounts])

  const stats = useMemo(() => PERCENT_QUESTIONS
    .map((question) => ({ ...question, count: wrongCounts[getQuestionKey(question)] || 0 }))
    .filter((question) => question.count > 0)
    .sort((first, second) => second.count - first.count || first.percent.localeCompare(second.percent, 'zh-CN')), [wrongCounts])

  const totalMarked = Object.values(wrongCounts).reduce((sum, count) => sum + count, 0)

  const toggleAnswer = (key: string) => {
    setRevealedSet((current) => {
      const next = new Set(current)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })
  }

  const toggleWrong = (key: string) => {
    const isCurrentlyWrong = wrongSet.has(key)
    setWrongSet((current) => {
      const next = new Set(current)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })
    if (!isCurrentlyWrong) {
      setWrongCounts((current) => ({ ...current, [key]: (current[key] || 0) + 1 }))
    }
  }

  return (
    <main className="techniques-page">
      <header className="techniques-header">
        <div>
          <Link className="techniques-back-link" to={returnTo}>返回背诵任务</Link>
          <h1>计算技巧</h1>
          <p className="techniques-status">
            {mode === 'stats'
              ? `错题统计 · 累计标记 ${totalMarked} 次 · 当前错题 ${wrongSet.size} 题`
              : `全部题目 · 当前 ${currentList.length} 题 · 当前错题 ${wrongSet.size} 题`}
          </p>
        </div>
        <div className="techniques-toolbar">
          <button type="button" onClick={() => { setMode('all'); setCurrentList((current) => shuffle(current)) }}>重新随机</button>
          <button type="button" className={mode === 'all' ? 'active' : ''} onClick={() => { setMode('all'); setCurrentList([...PERCENT_QUESTIONS]) }}>全部题目</button>
          <button type="button" className={mode === 'stats' ? 'active' : ''} onClick={() => setMode('stats')}>错题统计</button>
        </div>
      </header>

      {mode === 'stats' ? (
        stats.length ? (
          <section className="techniques-stats-grid">
            {stats.map((question) => (
              <article className="techniques-stat-card" key={getQuestionKey(question)}>
                <div className="techniques-stat-percent">{question.percent}</div>
                <div className="techniques-stat-count">标记 {question.count} 次</div>
              </article>
            ))}
          </section>
        ) : <div className="techniques-empty">目前还没有错题统计。</div>
      ) : (
        <section className="techniques-list">
          {splitRows(currentList, 7).map((rowQuestions, rowIndex) => {
            const allRevealed = rowQuestions.every((question) => revealedSet.has(getQuestionKey(question)))
            return (
              <div className="techniques-row" key={rowIndex}>
                {rowQuestions.map((question) => {
                  const key = getQuestionKey(question)
                  return (
                    <QuestionCard
                      key={key}
                      question={question}
                      revealed={revealedSet.has(key)}
                      markedWrong={wrongSet.has(key)}
                      onToggleAnswer={() => toggleAnswer(key)}
                      onToggleWrong={() => toggleWrong(key)}
                    />
                  )
                })}
                <button
                  type="button"
                  className="techniques-row-reveal"
                  onClick={() => setRevealedSet((current) => {
                    const next = new Set(current)
                    rowQuestions.forEach((question) => {
                      const key = getQuestionKey(question)
                      allRevealed ? next.delete(key) : next.add(key)
                    })
                    return next
                  })}
                >
                  {allRevealed ? '隐藏全部' : '查看全部'}
                </button>
              </div>
            )
          })}
        </section>
      )}
    </main>
  )
}
