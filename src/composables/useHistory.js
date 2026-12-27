import { ref } from 'vue'

export const HISTORY_STORAGE_KEY = 'scheme_history'
const STORAGE_KEY = HISTORY_STORAGE_KEY
const HISTORY_FORMAT = 's2u-history'
const HISTORY_VERSION = 2
const MAX_HISTORY_ITEMS = 500
const MAX_TOMBSTONES = 1000
const MAX_PAYLOAD_RECORDS = 10000
const MAX_PAYLOAD_TOMBSTONES = 20000
const MAX_SCHEME_LENGTH = 4096
const MAX_FUTURE_SKEW_MS = 24 * 60 * 60 * 1000
const TOMBSTONE_RETENTION_MS = 90 * 24 * 60 * 60 * 1000

export function useHistory(storage = globalThis.localStorage) {
  const history = ref([])
  const tombstones = ref([])
  const searchQuery = ref('')
  const storageError = ref('')

  const blocked = ref(false)
  const canRecover = ref(false)
  let baseline = null

  function load() {
    let raw
    try {
      raw = storage.getItem(STORAGE_KEY)
      const stored = raw === null ? [] : JSON.parse(raw)
      const summary = inspectImport(stored)
      if (summary.invalid || summary.tombstones !== (stored.tombstones?.length ?? 0)) throw Error()
      const normalized = normalizePayload(stored)
      applyMergedState(normalized.records, normalized.tombstones)
      baseline = raw
      blocked.value = canRecover.value = false
      storageError.value = ''
      return true
    } catch {
      blocked.value = true
      canRecover.value = typeof raw === 'string'
      baseline = raw
      storageError.value = canRecover.value ? '历史数据损坏或版本不兼容，已暂停写入与同步' : '无法读取历史，请检查浏览器存储权限'
      return false
    }
  }

  function refresh(strict = false) {
    try {
      if (storage.getItem(STORAGE_KEY) === baseline) return !blocked.value
    } catch { return load() }
    if (!load()) return false
    if (strict) storageError.value = '历史已在其他页面更改，请核对后重试'
    return !strict
  }

  function recover() {
    if (!canRecover.value) return false
    try {
      if (storage.getItem(STORAGE_KEY) !== baseline) { load(); return false }
      storage.setItem('s2u_history_corrupt_' + Date.now(), baseline)
      if (storage.getItem(STORAGE_KEY) !== baseline) { load(); return false }
      storage.setItem(STORAGE_KEY, '[]')
      return load()
    } catch {
      storageError.value = '备份或恢复失败，已停止写入，请先下载原始数据'
      return false
    }
  }

  function save() {
    if (blocked.value) return false
    try {
      const next = JSON.stringify(snapshot())
      if (storage.getItem(STORAGE_KEY) !== baseline) {
        storageError.value = '历史已在其他页面更改，请刷新后重试'
        return false
      }
      storage.setItem(STORAGE_KEY, next)
      baseline = next
      storageError.value = ''
      return true
    } catch {
      storageError.value = '本地存储空间不足或不可用，最新修改可能没有保存'
      return false
    }
  }

  // 同步本地存储失败时将历史及删除标记一并回滚，防止只更新内存的假成功。
  function mutateAndSave(update, strict = false) {
    if (!refresh(strict)) return false
    const previousHistory = history.value.map((item) => ({ ...item }))
    const previousTombstones = tombstones.value.map((item) => ({ ...item }))
    try {
      update()
      if (save()) return true
    } catch (error) {
      history.value = previousHistory
      tombstones.value = previousTombstones
      throw error
    }
    history.value = previousHistory
    tombstones.value = previousTombstones
    return false
  }

  function add(scheme) {
    const normalizedScheme = normalizeScheme(scheme)
    if (!normalizedScheme) return false

    return mutateAndSave(() => {
      const time = Date.now()
      const idx = history.value.findIndex((item) => item.scheme === normalizedScheme)

      if (idx === -1) {
        history.value.push({
          scheme: normalizedScheme,
          count: 1,
          recently: time,
          updatedAt: time,
        })
      } else {
        const current = history.value[idx]
        history.value[idx] = {
          ...current,
          count: current.count + 1,
          recently: time,
          updatedAt: time,
        }
      }
      tombstones.value = tombstones.value.filter((item) => item.scheme !== normalizedScheme)
      history.value = sortByTime(history.value).slice(0, MAX_HISTORY_ITEMS)
    })
  }

  function remove(scheme) {
    const normalizedScheme = normalizeScheme(scheme)
    if (!normalizedScheme || !history.value.some((item) => item.scheme === normalizedScheme)) {
      return false
    }

    return removeMany([normalizedScheme])
  }

  function removeMany(schemes) {
    const selected = new Set(schemes)
    return mutateAndSave(() => {
      const deletedAt = Date.now()
      const removed = history.value.filter(item => selected.has(item.scheme))
      history.value = history.value.filter(item => !selected.has(item.scheme))
      tombstones.value = [...removed.map(item => ({ scheme:item.scheme, deletedAt:Math.max(deletedAt,item.updatedAt) })), ...tombstones.value]
        .sort((a,b) => b.deletedAt - a.deletedAt).slice(0, MAX_TOMBSTONES)
    }, true)
  }

  function clear() {
    return removeMany(history.value.map(item => item.scheme))
  }

  function merge(remoteData) {
    validateExternalPayload(remoteData)
    const before = new Set(history.value.map((item) => item.scheme))
    const incoming = normalizePayload(remoteData)

    const saved = mutateAndSave(() => {
      applyMergedState(
        [...history.value, ...incoming.records],
        [...tombstones.value, ...incoming.tombstones],
      )
    })
    if (!saved) {
      // 此错误会传递给 Gist 同步流程：绝不能继续 PATCH 远端内容。
      throw new Error(storageError.value || '本地历史记录无法保存，同步已中止')
    }

    return history.value.reduce(
      (count, item) => count + (before.has(item.scheme) ? 0 : 1),
      0,
    )
  }

  function mergeImport(imported) {
    return merge(imported)
  }

  function inspectImport(imported) {
    const rawRecords = validateExternalPayload(imported)
    const normalized = normalizePayload(imported)
    return {
      total: rawRecords.length,
      valid: normalized.records.length,
      invalid: Math.max(0, rawRecords.length - normalized.records.length),
      tombstones: normalized.tombstones.length,
    }
  }

  function snapshot() {
    return {
      format: HISTORY_FORMAT,
      version: HISTORY_VERSION,
      updatedAt: Date.now(),
      records: history.value.map((item) => ({ ...item })),
      tombstones: tombstones.value.map((item) => ({ ...item })),
    }
  }

  function exportJSON() {
    if (refresh()) download(JSON.stringify(snapshot(), null, 2))
  }

  function download(data, filename) {
    const blob = new Blob([data], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = filename || `scheme-history-${new Date().toISOString().slice(0, 10)}.json`
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    link.remove()

    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function filtered() {
    const query = searchQuery.value.trim().toLowerCase()
    if (!query) return history.value
    return history.value.filter((item) => item.scheme.toLowerCase().includes(query))
  }

  function applyMergedState(records, deletedRecords) {
    const result = mergedState(records, deletedRecords)
    history.value = result.records
    tombstones.value = result.tombstones
  }

  function mergedState(records, deletedRecords) {
    const recordMap = new Map()
    const tombstoneMap = new Map()

    for (const record of normalizeHistory(records)) {
      const existing = recordMap.get(record.scheme)
      if (!existing) {
        recordMap.set(record.scheme, record)
        continue
      }

      recordMap.set(record.scheme, {
        scheme: record.scheme,
        count: Math.max(existing.count, record.count),
        recently: Math.max(existing.recently, record.recently),
        updatedAt: Math.max(existing.updatedAt, record.updatedAt),
      })
    }

    for (const tombstone of normalizeTombstones(deletedRecords)) {
      const existing = tombstoneMap.get(tombstone.scheme)
      if (!existing || tombstone.deletedAt > existing.deletedAt) {
        tombstoneMap.set(tombstone.scheme, tombstone)
      }
    }

    for (const [scheme, record] of recordMap) {
      const tombstone = tombstoneMap.get(scheme)
      if (!tombstone) continue

      if (tombstone.deletedAt >= record.updatedAt) {
        recordMap.delete(scheme)
      } else {
        tombstoneMap.delete(scheme)
      }
    }

    const cutoff = Date.now() - TOMBSTONE_RETENTION_MS
    return {
      records: sortByTime([...recordMap.values()]).slice(0, MAX_HISTORY_ITEMS),
      tombstones: [...tombstoneMap.values()]
        .filter((item) => item.deletedAt >= cutoff)
        .sort((a, b) => b.deletedAt - a.deletedAt)
        .slice(0, MAX_TOMBSTONES),
    }
  }

  function previewMerge(incoming) {
    const before = new Map(history.value.map(item => [item.scheme,item]))
    const other = normalizePayload(incoming)
    const result = mergedState([...history.value,...other.records], [...tombstones.value,...other.tombstones])
    let added = 0, changed = 0
    for (const item of result.records) {
      const previous = before.get(item.scheme)
      if (!previous) added++
      else if (previous.count !== item.count || previous.updatedAt !== item.updatedAt || previous.recently !== item.recently) changed++
      before.delete(item.scheme)
    }
    return { added, changed, removed:before.size }
  }

  return {
    blocked, canRecover, refresh, recover, removeMany, previewMerge,
    downloadRaw: () => { if (canRecover.value) download(baseline, 's2u-history-original.txt') },
    history,
    tombstones,
    searchQuery,
    storageError,
    load,
    save,
    add,
    remove,
    clear,
    merge,
    mergeImport,
    inspectImport,
    snapshot,
    exportJSON,
    filtered,
  }
}

function validateExternalPayload(input) {
  if (Array.isArray(input)) {
    if (input.length > MAX_PAYLOAD_RECORDS) {
      throw new TypeError(`记录数量不能超过 ${MAX_PAYLOAD_RECORDS} 条`)
    }
    return input
  }

  if (!input || typeof input !== 'object') {
    throw new TypeError('不支持的历史记录文件格式')
  }

  // 保留旧版 { items: [...] } 格式，但不接受缺少版本信息的 records 对象。
  const isLegacyItems = input.format == null && input.version == null && Array.isArray(input.items)
  if (!isLegacyItems) {
    if (input.format !== HISTORY_FORMAT) {
      throw new TypeError('不是 Scheme to URL 的历史记录文件')
    }
    if (!Number.isInteger(input.version) || input.version < 1) {
      throw new TypeError('历史记录文件缺少有效版本号')
    }
    if (input.version > HISTORY_VERSION) {
      throw new TypeError('历史记录文件版本过新，请升级应用后重试')
    }
    if (!Array.isArray(input.records)) {
      throw new TypeError('历史记录文件缺少 records 数组')
    }
  }

  const records = isLegacyItems ? input.items : input.records
  if (records.length > MAX_PAYLOAD_RECORDS) {
    throw new TypeError(`记录数量不能超过 ${MAX_PAYLOAD_RECORDS} 条`)
  }

  if (input.tombstones != null && !Array.isArray(input.tombstones)) {
    throw new TypeError('历史记录文件的 tombstones 必须为数组')
  }
  if ((input.tombstones?.length ?? 0) > MAX_PAYLOAD_TOMBSTONES) {
    throw new TypeError(`删除标记数量不能超过 ${MAX_PAYLOAD_TOMBSTONES} 条`)
  }

  return records
}

function normalizePayload(input) {
  if (Array.isArray(input)) {
    if (input.length > MAX_PAYLOAD_RECORDS) {
      throw new TypeError(`记录数量不能超过 ${MAX_PAYLOAD_RECORDS} 条`)
    }
    return { records: normalizeHistory(input), tombstones: [] }
  }

  if (!input || typeof input !== 'object') {
    return { records: [], tombstones: [] }
  }

  const records = Array.isArray(input.records)
    ? input.records
    : Array.isArray(input.items)
      ? input.items
      : []
  const tombstones = Array.isArray(input.tombstones) ? input.tombstones : []

  if (records.length > MAX_PAYLOAD_RECORDS) {
    throw new TypeError(`记录数量不能超过 ${MAX_PAYLOAD_RECORDS} 条`)
  }
  if (tombstones.length > MAX_PAYLOAD_TOMBSTONES) {
    throw new TypeError(`删除标记数量不能超过 ${MAX_PAYLOAD_TOMBSTONES} 条`)
  }

  return {
    records: normalizeHistory(records),
    tombstones: normalizeTombstones(tombstones),
  }
}

function normalizeHistory(items) {
  if (!Array.isArray(items)) return []

  const map = new Map()
  for (const item of items) {
    const normalized = normalizeHistoryItem(item)
    if (!normalized) continue

    const existing = map.get(normalized.scheme)
    if (!existing) {
      map.set(normalized.scheme, normalized)
      continue
    }

    map.set(normalized.scheme, {
      scheme: normalized.scheme,
      count: Math.max(existing.count, normalized.count),
      recently: Math.max(existing.recently, normalized.recently),
      updatedAt: Math.max(existing.updatedAt, normalized.updatedAt),
    })
  }

  // 不在这里裁剪到 MAX_HISTORY_ITEMS：必须先应用 tombstone，再做容量限制。
  return sortByTime([...map.values()])
}

function normalizeHistoryItem(item) {
  if (!item || typeof item !== 'object') return null

  const scheme = normalizeScheme(item.scheme)
  if (!scheme) return null

  const now = Date.now()
  const count = Number(item.count)
  const recently = Number(item.recently)
  const updatedAt = Number(item.updatedAt)

  // 明显超前的时间戳不能用于覆盖删除标记，否则可能让已删除记录复活。
  if (
    (Number.isFinite(recently) && recently > now + MAX_FUTURE_SKEW_MS) ||
    (Number.isFinite(updatedAt) && updatedAt > now + MAX_FUTURE_SKEW_MS)
  ) {
    return null
  }

  const safeRecently = Number.isFinite(recently) && recently > 0 ? recently : now
  const safeUpdatedAt = Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : safeRecently

  return {
    scheme,
    count: Number.isFinite(count)
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.trunc(count)))
      : 1,
    recently: safeRecently,
    updatedAt: safeUpdatedAt,
  }
}

function normalizeTombstones(items) {
  if (!Array.isArray(items)) return []

  const map = new Map()
  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const scheme = normalizeScheme(item.scheme)
    const deletedAt = Number(item.deletedAt)
    if (
      !scheme ||
      !Number.isFinite(deletedAt) ||
      deletedAt <= 0 ||
      deletedAt > Date.now() + MAX_FUTURE_SKEW_MS
    ) continue

    const existing = map.get(scheme)
    if (!existing || deletedAt > existing.deletedAt) {
      map.set(scheme, { scheme, deletedAt })
    }
  }

  return [...map.values()]
}

function normalizeScheme(value) {
  if (typeof value !== 'string') return ''
  const scheme = value.trim()
  if (!scheme || scheme.length > MAX_SCHEME_LENGTH) return ''
  return scheme
}

function sortByTime(items) {
  return [...items].sort((a, b) => b.recently - a.recently)
}
