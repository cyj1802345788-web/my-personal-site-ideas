import type { StudyCategory } from '../types/calendar'

export interface CategoryConfig {
  fullName: string
  shortName: string
  /** 手机窄屏上显示的两字简称 */
  miniName: string
  color: string
  paleColor: string
}

export const CATEGORY_CONFIG: Record<StudyCategory, CategoryConfig> = {
  'data-calculation-techniques': {
    fullName: '资料分析计算技巧', shortName: '计算技巧', miniName: '计算', color: '#3B82F6', paleColor: '#EFF6FF',
  },
  'quantitative-reasoning': {
    fullName: '数量关系背诵', shortName: '数量关系', miniName: '数量', color: '#F59E0B', paleColor: '#FFFBEB',
  },
  'logical-reasoning': {
    fullName: '逻辑推理', shortName: '逻辑推理', miniName: '逻辑', color: '#8B5CF6', paleColor: '#F5F3FF',
  },
  'data-analysis-formulas': {
    fullName: '资料分析公式', shortName: '资料公式', miniName: '资料', color: '#10B981', paleColor: '#ECFDF5',
  },
}
