export const officeTimeZone = 'Asia/Jakarta'

const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: officeTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
})
const clockFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: officeTimeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const weekLabelFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: officeTimeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
})

export function wibDay(at = new Date()) {
  return dateFormatter.format(at)
}

export function offsetDay(date: string, days: number) {
  const value = new Date(date + 'T00:00:00Z')
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export function weekStart(day: string) {
  const weekday = new Date(day + 'T00:00:00Z').getUTCDay()
  return offsetDay(day, -((weekday + 6) % 7))
}

export function wibTimestamp(input: string) {
  return new Date(input + '+07:00').toISOString()
}

export function wibInput(timestamp: string) {
  const date = new Date(timestamp)
  return wibDay(date) + 'T' + clockFormatter.format(date)
}

export function dateLabel(day: string) {
  return weekLabelFormatter.format(new Date(day + 'T00:00:00+07:00'))
}
