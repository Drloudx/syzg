-- ============================================================
-- 第 14 步迁移：评论举报（2026-12-13）
--
-- 应用：
--   npx wrangler d1 execute myrzg-comments --local  --file=./scripts/sql/2026-12-13-comment-reports.sql
--   npx wrangler d1 execute myrzg-comments --remote --file=./scripts/sql/2026-12-13-comment-reports.sql
--
-- 设计要点：
--   - 不改动 comments 表结构，与既有评论列表/发表/楼中楼完全解耦；
--   - (comment_id, reporter_id) 唯一索引防止同一用户对同一条评论重复刷举报；
--   - status: 0 待处理 / 1 已处理（隐藏或转待审） / 2 已忽略；
--   - 全部使用 IF NOT EXISTS，重复执行幂等、零报错。
-- ============================================================

CREATE TABLE IF NOT EXISTS comment_reports (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  comment_id  INTEGER NOT NULL,
  reporter_id INTEGER NOT NULL,
  reason      TEXT    NOT NULL,
  detail      TEXT    DEFAULT NULL,
  status      INTEGER NOT NULL DEFAULT 0, -- 0 待处理 / 1 已处理 / 2 已忽略
  created_at  INTEGER NOT NULL,
  handled_at  INTEGER DEFAULT NULL,
  handled_by  INTEGER DEFAULT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_comment_reports_unique
  ON comment_reports(comment_id, reporter_id);

CREATE INDEX IF NOT EXISTS idx_comment_reports_status_id
  ON comment_reports(status, id DESC);

CREATE INDEX IF NOT EXISTS idx_comment_reports_comment
  ON comment_reports(comment_id);
