export type StudyCategory =
  | 'data-calculation-techniques'
  | 'quantitative-reasoning'
  | 'logical-reasoning'
  | 'data-analysis-formulas'

export interface CalendarTask {
  date: string
  category: StudyCategory | null
  sessions: StudyCategory[][]
  route: string | null
  status: 'pending' | 'completed' | 'missed'
  completedAt: string | null
  selectedKnowledgeIds: string[]
}
