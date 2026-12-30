import { expect, test } from 'vitest'
import { addDays, dueInstant, endOfWeek, formatDue, todayIn } from './dates.ts'

const NY = 'America/New_York'

test('today depends on the time zone', () => {
  expect(todayIn(new Date('2027-01-21T03:00:00Z'), NY)).toBe('2027-01-20')
  expect(todayIn(new Date('2027-01-21T03:00:00Z'), 'UTC')).toBe('2027-01-21')
})

test('adds days across months, years, and clock changes', () => {
  expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
  expect(addDays('2027-03-13', 1)).toBe('2027-03-14')
  expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
})

test('finds the last day of the week', () => {
  expect(endOfWeek('2027-01-20', 1)).toBe('2027-01-24')
  expect(endOfWeek('2027-01-24', 1)).toBe('2027-01-24')
  expect(endOfWeek('2027-01-20', 0)).toBe('2027-01-23')
})

test('turns a timed due date into an instant', () => {
  const due = (due_date: string | null, due_time: string | null, due_tz: string | null = NY) =>
    dueInstant({ due_date, due_time, due_tz })?.toISOString()
  expect(due('2027-03-14', '17:00')).toBe('2027-03-14T21:00:00.000Z')
  expect(due('2027-01-20', '17:00')).toBe('2027-01-20T22:00:00.000Z')
  expect(due('2027-11-07', '12:00')).toBe('2027-11-07T17:00:00.000Z')
  expect(due('2027-01-20', null)).toBeUndefined()
  expect(due(null, null)).toBeUndefined()
})

test('writes due dates the way people say them', () => {
  const on = (due_date: string, due_time: string | null = null) =>
    formatDue({ due_date, due_time, due_tz: NY }, '2027-01-20')
  expect(on('2027-01-20')).toBe('Today')
  expect(on('2027-01-21')).toBe('Tomorrow')
  expect(on('2027-01-19')).toBe('Yesterday')
  expect(on('2027-01-29')).toBe('Fri, Jan 29')
  expect(on('2028-01-29')).toBe('Jan 29, 2028')
  expect(formatDue({ due_date: '2027-01-01', due_time: null, due_tz: null }, '2026-12-28')).toBe('Fri, Jan 1')
  expect(on('2027-01-29', '17:00')).toBe('Fri, Jan 29, 5:00 PM')
  expect(on('2027-01-20', '00:05')).toBe('Today, 12:05 AM')
  expect(formatDue({ due_date: null, due_time: null, due_tz: null }, '2027-01-20')).toBe('')
})
