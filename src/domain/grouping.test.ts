import { expect, test } from 'vitest'
import { makeTask } from '../../tests/make.ts'
import { groupByDay, groupTasks } from './grouping.ts'

const NY = 'America/New_York'
const now = new Date('2027-01-20T15:00:00Z') // Wednesday, 10:00 in New York
const due = (due_date: string | null, due_time: string | null = null, title = '') =>
  makeTask({ due_date, due_time, due_tz: due_time ? NY : null, title })

const groupOf = (task: ReturnType<typeof makeTask>) => groupTasks([task], now, NY, 1).map((g) => g.name)

test('puts each task in one group', () => {
  expect(groupOf(due('2027-01-19'))).toEqual(['overdue'])
  expect(groupOf(due('2027-01-20'))).toEqual(['week'])
  expect(groupOf(due('2027-01-20', '09:00'))).toEqual(['overdue'])
  expect(groupOf(due('2027-01-20', '17:00'))).toEqual(['week'])
  expect(groupOf(due('2027-01-24'))).toEqual(['week'])
  expect(groupOf(due('2027-01-25'))).toEqual(['later'])
  expect(groupOf(due(null))).toEqual(['none'])
  expect(groupOf(makeTask({ due_date: '2027-01-01', completed_at: now.toISOString() }))).toEqual(['done'])
})

test('keeps groups in order and orders tasks inside them', () => {
  const tasks = [
    due(null, null, 'no date'),
    due('2027-01-22', null, 'fri'),
    due('2027-01-21', null, 'thu untimed'),
    due('2027-01-21', '18:00', 'thu late'),
    due('2027-01-21', '08:00', 'thu early'),
    due('2027-01-01', null, 'old'),
  ]
  expect(groupTasks(tasks, now, NY, 1).map((g) => [g.name, g.tasks.map((t) => t.title)])).toEqual([
    ['overdue', ['old']],
    ['week', ['thu early', 'thu late', 'thu untimed', 'fri']],
    ['none', ['no date']],
  ])
})

test('falls back to when tasks were added', () => {
  const b = makeTask({ title: 'second', created_at: '2027-01-02T00:00:00.000Z' })
  const a = makeTask({ title: 'first', created_at: '2027-01-01T00:00:00.000Z' })
  expect(groupTasks([b, a], now, NY, 1)[0].tasks.map((t) => t.title)).toEqual(['first', 'second'])
})

test('shows the latest finished task first', () => {
  const a = makeTask({ title: 'a', completed_at: '2027-01-18T00:00:00.000Z' })
  const b = makeTask({ title: 'b', completed_at: '2027-01-19T00:00:00.000Z' })
  expect(groupTasks([a, b], now, NY, 1)[0].tasks.map((t) => t.title)).toEqual(['b', 'a'])
})

test('groups open tasks by day', () => {
  const tasks = [
    due(null),
    due('2027-01-28'),
    due('2027-01-20'),
    due('2027-01-02'),
    makeTask({ due_date: '2027-01-20', completed_at: now.toISOString() }),
  ]
  expect(groupByDay(tasks, now, NY).map((g) => [g.day, g.tasks.length])).toEqual([
    ['overdue', 1],
    ['2027-01-20', 1],
    ['2027-01-28', 1],
    ['none', 1],
  ])
})
