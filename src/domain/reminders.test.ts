import { expect, test } from 'vitest'
import { makeTask } from '../../tests/make.ts'
import { describeRules, effectiveReminders } from './reminders.ts'
import type { Place, ReminderRule, Section, Settings } from './types.ts'

const rule = (minutes: number): ReminderRule[] => [{ type: 'before', minutes }]
const settings = { reminder_defaults: { semester: rule(1), other: rule(2) } } as Settings
const place = (kind: Place['kind'], reminders: ReminderRule[] | null = null) => ({ kind, reminders, name: 'P' }) as Place
const section = (reminders: ReminderRule[] | null) => ({ reminders, name: 'Biology 101' }) as Section

test('the closest setting wins', () => {
  const of = (...args: Parameters<typeof effectiveReminders>) => {
    const { rules, from } = effectiveReminders(...args)
    return [from, rules]
  }
  expect(of(makeTask({ reminders: rule(9) }), section(rule(8)), place('semester', rule(7)), settings)).toEqual(['task', rule(9)])
  expect(of(null, section(rule(8)), place('semester', rule(7)), settings)).toEqual(['class', rule(8)])
  expect(of(null, section(null), place('semester', rule(7)), settings)).toEqual(['list', rule(7)])
  expect(of(null, section(null), place('semester'), settings)).toEqual(['app', rule(1)])
  expect(of(null, null, place('list'), settings)).toEqual(['app', rule(2)])
  expect(of(null, section([]), place('semester'), settings)).toEqual(['class', []])
})

test('says rules in plain words', () => {
  expect(describeRules([])).toBe('None')
  expect(describeRules([{ type: 'evening_before', at: '18:00' }])).toBe('6:00 PM the evening before')
  expect(describeRules([{ type: 'evening_before', at: '18:00' }, { type: 'before', minutes: 60 }])).toBe('6:00 PM the evening before, and 1 hour before')
  expect(describeRules(rule(0))).toBe('When it\'s due')
  expect(describeRules(rule(30))).toBe('30 minutes before')
  expect(describeRules(rule(1440))).toBe('1 day before')
  expect(describeRules([{ type: 'at', at: '2027-03-05T08:00' }])).toBe('Mar 5, 2027, 8:00 AM')
})
