import { test } from 'node:test'
import assert from 'node:assert/strict'
import { APP_TIME_ZONE, MAX_UPLOAD_BYTES, archiveYear, documentCategories, isUploadSizeWithinLimit } from '../src/domain/policy.ts'

test('five document categories and independent number families', () => {
  assert.equal(documentCategories.length, 5)
  assert.equal(new Set(documentCategories.map(c => c.id)).size, 5)
  assert.equal(new Set(documentCategories.map(c => c.numberFamily)).size, 5)
  assert.deepEqual(documentCategories.filter(c => ['02', '03', '04'].includes(c.numberFamily)).map(c => c.numberFamily), ['02', '03', '04'])
})

test('50 MB decimal limit and invalid file sizes', () => {
  assert.equal(MAX_UPLOAD_BYTES, 50_000_000)
  assert.equal(isUploadSizeWithinLimit(49_999_999), true)
  assert.equal(isUploadSizeWithinLimit(50_000_000), true)
  assert.equal(isUploadSizeWithinLimit(50_000_001), false)
  for (const bytes of [0, -1, Infinity, NaN, 0.1]) assert.equal(isUploadSizeWithinLimit(bytes), false)
})

test('calendar year switches on January 1 WIB, not UTC', () => {
  assert.equal(APP_TIME_ZONE, 'Asia/Jakarta')
  assert.equal(archiveYear(new Date('2026-12-31T16:59:59.999Z')), 2026)
  assert.equal(archiveYear(new Date('2026-12-31T17:00:00Z')), 2027)
  assert.throws(() => archiveYear(new Date(NaN)), RangeError)
})
