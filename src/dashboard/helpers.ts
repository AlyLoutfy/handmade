export const cairo = 'Africa/Cairo'
const localTime = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: cairo,
})
const dateTime = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: cairo,
  hour12: true,
})
const pounds = new Intl.NumberFormat('en-EG', { maximumFractionDigits: 2 })

export const money = (value: number) => 'EGP ' + pounds.format(value)
export const when = (iso: string) => dateTime.format(new Date(iso))
export const cairoInput = (iso: string) => localTime.format(new Date(iso)).replace(' ', 'T')

// A datetime-local input has no offset. Resolve it using Cairo's offset on
// the selected day, independent of the seller's browser time zone.
export function workshopTime(input: string) {
  const target = Date.parse(input + ':00Z')
  let utc = target
  for (let i = 0; i < 3; i++) {
    const local = cairoInput(new Date(utc).toISOString())
    if (local === input) return new Date(utc).toISOString()
    utc += target - Date.parse(local + ':00Z')
  }
  throw new Error('This time falls inside a daylight saving change. Pick another start time.')
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : 'Please try again.'
}

export async function request<T = { ok: boolean }>(path: string, method = 'GET', body?: object): Promise<T> {
  const file = body instanceof Blob
  const response = await fetch('/api/' + path, {
    method,
    headers: body && !file ? { 'Content-Type': 'application/json' } : undefined,
    body: file ? body : JSON.stringify(body),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    throw new ApiError(data?.error || 'We couldn’t reach your workspace. Try again.', response.status)
  }
  return data as T
}
