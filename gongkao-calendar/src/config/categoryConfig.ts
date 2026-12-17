import type { StudyCategory } from '../types/calendar'

export interface CategoryConfig {
  fullName: string
  shortName: string
  color: string
  paleColor: string
}

export const CATEGORY_CONFIG: Record<StudyCategory, CategoryConfig> = {
  'data-calculation-techniques': {
    fullName: '资料分析计算技巧', shortName: '计算技巧', color: '#3B82F6', paleColor: '#EFF6FF',
  },
  'quantitative-reasoning': {
    fullName: '数量关系背诵', shortName: '数量关系', color: '#F59E0B', paleColor: '#FFFBEB',
  },
  'logical-reasoning': {
    fullName: '逻辑推理', shortName: '逻辑推理', color: '#8B5CF6', paleColor: '#F5F3FF',
  },
  'data-analysis-formulas': {
    fullName: '资料分析公式', shortName: '资料公式', color: '#10B981', paleColor: '#ECFDF5',
  },
}
