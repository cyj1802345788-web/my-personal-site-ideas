export const WEEKDAY_NAMES = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日']

/** 使用本地年、月、日创建日期，避免 ISO/UTC 解析造成日期偏移。 */
export function createLocalDate(year: number, monthIndex: number, day: number): Date {
  return new Date(year, monthIndex, day)
}

const UTC8_OFFSET_MS = 8 * 60 * 60 * 1000

/** 返回东八区当前的自然日，不受系统时区影响；中国没有夏令时，可使用固定偏移。 */
export function getTodayUtc8(): Date {
  const shifted = new Date(Date.now() + UTC8_OFFSET_MS)
  return createLocalDate(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate())
}

export function formatDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseDateKey(value: string): Date | null {
  const matched = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!matched) return null
  const date = createLocalDate(Number(matched[1]), Number(matched[2]) - 1, Number(matched[3]))
  return formatDateKey(date) === value ? date : null
}

// 将本地自然日映射为稳定的序号；仅使用本地日期组成部分，不解析 UTC 日期字符串。
function daySerial(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
}

export function differenceInCalendarDays(from: Date, to: Date): number {
  return daySerial(to) - daySerial(from)
}

export function compareCalendarDays(first: Date, second: Date): number {
  return Math.sign(daySerial(first) - daySerial(second))
}

export function getMondayIndex(date: Date): number {
  return (date.getDay() + 6) % 7
}

export function formatChineseDate(date: Date): string {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`
}

export function getWeekdayName(date: Date): string {
  return WEEKDAY_NAMES[getMondayIndex(date)]
}
