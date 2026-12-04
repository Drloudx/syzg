import assert from 'node:assert/strict'
import test from 'node:test'
import { buildAdminPaginationItems } from '../../src/composables/useAdminPagination.js'

test('desktop pagination matches delta=2 behavior', () => {
  assert.deepEqual(buildAdminPaginationItems(1, 1), [1])
  assert.deepEqual(buildAdminPaginationItems(3, 7), [1, 2, 3, 4, 5, 6, 7])
  assert.deepEqual(buildAdminPaginationItems(1, 88), [1, 2, 3, 4, 5, 6, '...', 88])
  assert.deepEqual(buildAdminPaginationItems(44, 88), [1, '...', 42, 43, 44, 45, 46, '...', 88])
  assert.deepEqual(buildAdminPaginationItems(88, 88), [1, '...', 83, 84, 85, 86, 87, 88])
})

test('compact pagination bounds slot count cleanly for narrow mobile viewports', () => {
  assert.deepEqual(buildAdminPaginationItems(1, 1, { compact: true }), [1])
  assert.deepEqual(buildAdminPaginationItems(2, 5, { compact: true }), [1, 2, 3, 4, 5])

  const page1 = buildAdminPaginationItems(1, 88, { compact: true })
  assert.deepEqual(page1, [1, 2, 3, '...', 88])
  assert.ok(page1.length <= 5)

  const page2 = buildAdminPaginationItems(2, 88, { compact: true })
  assert.deepEqual(page2, [1, 2, 3, '...', 88])
  assert.ok(page2.length <= 5)

  const page3 = buildAdminPaginationItems(3, 88, { compact: true })
  assert.deepEqual(page3, [1, 2, 3, 4, '...', 88])
  assert.ok(page3.length <= 7)

  const pageMid = buildAdminPaginationItems(44, 88, { compact: true })
  assert.deepEqual(pageMid, [1, '...', 43, 44, 45, '...', 88])
  assert.ok(pageMid.length <= 7)

  const pageNearEnd = buildAdminPaginationItems(86, 88, { compact: true })
  assert.deepEqual(pageNearEnd, [1, '...', 85, 86, 87, 88])
  assert.ok(pageNearEnd.length <= 7)

  const pageEnd = buildAdminPaginationItems(88, 88, { compact: true })
  assert.deepEqual(pageEnd, [1, '...', 86, 87, 88])
  assert.ok(pageEnd.length <= 5)
})
