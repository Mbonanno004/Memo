import { expect, test } from 'vitest'
import { parseQuickAdd, splitLines } from './quickAdd.ts'

const now = new Date(2027, 0, 20, 10, 0) // Wednesday morning on this device

test.each([
  ['Quiz 2 Fri 5pm', 'Quiz 2', '2027-01-22', '17:00'],
  ['Exam 1/28 11:59pm', 'Exam', '2027-01-28', '23:59'],
  ['Quiz 1/28', 'Quiz', '2027-01-28', null],
  ['Essay due Jan 30', 'Essay', '2027-01-30', null],
  ['Lab report sat', 'Lab report', '2027-01-23', null],
  ['Problem set tonight', 'Problem set', '2027-01-20', null],
  ['Call home tomorrow', 'Call home', '2027-01-21', null],
  ['Meet at 5', 'Meet', '2027-01-20', '17:00'],
  ['Meet at 9', 'Meet', '2027-01-21', '09:00'],
  ['Study in 2 hours', 'Study', '2027-01-20', '12:00'],
  ['Read pages 3-5', 'Read pages 3-5', null, null],
  ['March through chapter 2', 'March through chapter 2', null, null],
  ['Watch the sun video', 'Watch the sun video', null, null],
  ['SAT prep', 'SAT prep', null, null],
  ['Friday', 'Friday', null, null],
  ['Due Friday', 'Due Friday', null, null],
  ['  Plain task ', 'Plain task', null, null],
])('%s', (text, title, due_date, due_time) => {
  expect(parseQuickAdd(text, now)).toMatchObject({ title, due_date, due_time })
})

test('says which words it picked up', () => {
  expect(parseQuickAdd('Quiz 2 Fri 5pm', now).matched).toBe('Fri 5pm')
  expect(parseQuickAdd('SAT prep', now).matched).toBeNull()
})

test('splits pasted lines and drops list marks', () => {
  expect(splitLines('- Read ch 1\n\n* Quiz 1\r\n• Lab\n1. Essay\n2) Draft\n  3 problems ')).toEqual([
    'Read ch 1',
    'Quiz 1',
    'Lab',
    'Essay',
    'Draft',
    '3 problems',
  ])
})
