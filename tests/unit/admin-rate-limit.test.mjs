import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  checkAdminRateLimit,
  checkReportRateLimit,
  resetRatePruneThrottleForTest
} from '../../server/api/shared.js'

function createMockDb() {
  const counters = new Map()
  return {
    counters,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() {
              if (sql.includes('INSERT INTO rate_limits')) {
                const bucket = args[0]
                const next = (counters.get(bucket) || 0) + 1
                counters.set(bucket, next)
                return { counter: next }
              }
              return null
            },
            async run() {
              return { meta: { changes: 0 } }
            }
          }
        }
      }
    }
  }
}

const FIXED_TS = 1797166400

test('checkAdminRateLimit 对读 / 写请求分开计数并触发 429', async () => {
  resetRatePruneThrottleForTest()
  const db = createMockDb()
  const env = {
    DB: db,
    ADMIN_RATE_LIMIT_READ_PER_HOUR: '3',
    ADMIN_RATE_LIMIT_WRITE_PER_HOUR: '2'
  }

  assert.equal(await checkAdminRateLimit(env, 10, 'GET', FIXED_TS), null)
  assert.equal(await checkAdminRateLimit(env, 10, 'GET', FIXED_TS), null)
  assert.equal(await checkAdminRateLimit(env, 10, 'GET', FIXED_TS), null)
  const readBlocked = await checkAdminRateLimit(env, 10, 'GET', FIXED_TS)
  assert.equal(readBlocked?.status, 429)

  // 读桶打满不影响写桶
  assert.equal(await checkAdminRateLimit(env, 10, 'PATCH', FIXED_TS), null)
  assert.equal(await checkAdminRateLimit(env, 10, 'DELETE', FIXED_TS), null)
  const writeBlocked = await checkAdminRateLimit(env, 10, 'POST', FIXED_TS)
  assert.equal(writeBlocked?.status, 429)
})

test('checkReportRateLimit 按账号限流并在超限时返回 429', async () => {
  resetRatePruneThrottleForTest()
  const db = createMockDb()
  const env = { DB: db, REPORT_LIMIT_PER_HOUR: '2' }

  assert.equal(await checkReportRateLimit(env, 7, FIXED_TS), null)
  assert.equal(await checkReportRateLimit(env, 7, FIXED_TS), null)
  const blocked = await checkReportRateLimit(env, 7, FIXED_TS)
  assert.equal(blocked?.status, 429)

  // 其他账号不受影响
  assert.equal(await checkReportRateLimit(env, 8, FIXED_TS), null)
})
