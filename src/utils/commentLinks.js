/**
 * 评论正文纯文本 URL 自动识别（仅允许 http / https，绝不匹配 javascript: / data:）。
 *
 * 将一段纯文本切分为 `{ type: 'text', text }` 与 `{ type: 'link', text, href }`：
 * - 自动剥离网址末尾误吞的中英文标点（例如 `https://syzgwiki.top。` 或 `(https://syzgwiki.top)`）；
 * - 保留成对括号（例如维基百科 URL 中的 `(game)`），仅剥离不成对的右括号。
 */

const URL_RE = /https?:\/\/[^\s<>"'`\u3000]+/g

const ALWAYS_STRIP_TRAILING_RE = /[.,!?;:'"，。！？；：、）〕｝》」】〉”’…~]+$/

function stripTrailingPunctuation(rawUrl) {
  let url = rawUrl
  while (url.length > 0) {
    const stripped = url.replace(ALWAYS_STRIP_TRAILING_RE, '')
    if (stripped !== url) {
      url = stripped
      continue
    }
    const last = url[url.length - 1]
    if (last === ')' || last === ']' || last === '}') {
      const open = last === ')' ? '(' : last === ']' ? '[' : '{'
      const openCount = url.split(open).length - 1
      const closeCount = url.split(last).length - 1
      if (closeCount > openCount) {
        url = url.slice(0, -1)
        continue
      }
    }
    break
  }
  return url
}

function isValidHttpUrl(candidate) {
  try {
    const parsed = new URL(candidate)
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname)
  } catch {
    return false
  }
}

/**
 * @param {string} text
 * @returns {Array<{ type: 'text', text: string } | { type: 'link', text: string, href: string }>}
 */
export function splitTextWithLinks(text) {
  const src = String(text ?? '')
  if (!src) return []

  const segments = []
  let lastIndex = 0
  URL_RE.lastIndex = 0

  let match
  while ((match = URL_RE.exec(src)) !== null) {
    const raw = match[0]
    const clean = stripTrailingPunctuation(raw)
    if (!clean || !isValidHttpUrl(clean)) continue

    if (match.index > lastIndex) {
      segments.push({ type: 'text', text: src.slice(lastIndex, match.index) })
    }
    segments.push({ type: 'link', text: clean, href: clean })
    lastIndex = match.index + clean.length
    URL_RE.lastIndex = lastIndex
  }

  if (lastIndex < src.length) {
    segments.push({ type: 'text', text: src.slice(lastIndex) })
  }

  return segments.length ? segments : [{ type: 'text', text: src }]
}
