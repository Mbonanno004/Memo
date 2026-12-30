import { expect, test } from 'vitest'
import { fitTitle, parseQuickAdd, splitLines } from './quickAdd.ts'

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
  ['Mar 3: Quiz on cells', 'Quiz on cells', '2027-03-03', null],
  ['2/3 - Lab report', 'Lab report', '2027-02-03', null],
  ['Essay: Friday', 'Essay', '2027-01-22', null],
  ['Quiz - Friday', 'Quiz', '2027-01-22', null],
  ['HW 4 (due 1/28)', 'HW 4', '2027-01-28', null],
  ['Quiz 1/28, bring pencils', 'Quiz, bring pencils', '2027-01-28', null],
  ['Read ch 2/3', 'Read ch 2/3', null, null],
  ['Read ch 2/3 by Friday', 'Read ch 2/3', '2027-01-22', null],
  ['Friday quiz ch 2/3', 'quiz ch 2/3', '2027-01-22', null],
  ['Finish 3/4 of essay', 'Finish 3/4 of essay', null, null],
  ['1 hour of reading', '1 hour of reading', null, null],
  ['Reading for Friday', 'Reading', '2027-01-22', null],
  ['Practice for 30 minutes', 'Practice for 30 minutes', null, null],
  ['Essay due Friday midnight', 'Essay', '2027-01-22', '23:59'],
  ['Essay due Friday at midnight', 'Essay', '2027-01-22', '23:59'],
  ['Essay due midnight', 'Essay', '2027-01-20', '23:59'],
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

test('what is too long for a title goes to the notes', () => {
  expect(fitTitle('Lab', 'Bring goggles')).toEqual({ title: 'Lab', notes: 'Bring goggles' })
  const long = 'a'.repeat(499) + '🧪' + 'b'.repeat(40)
  const { title, notes } = fitTitle(long, 'More')
  expect(title).toBe('a'.repeat(499))
  expect(notes).toBe('🧪' + 'b'.repeat(40) + '\nMore')
})
