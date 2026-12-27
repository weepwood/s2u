import { ref } from 'vue'
import { normalizeTarget } from '../domain/linkCodec.js'

export const COMMON_LINKS_STORAGE_KEY = 's2u_common_links_v1'
const STORAGE_KEY = COMMON_LINKS_STORAGE_KEY
const CORRUPT_BACKUP_PREFIX = 's2u_common_links_corrupt_backup_'
const VERSION = 1
const MAX_LINKS = 50
const MAX_NAME_LENGTH = 36
const MAX_TAGS = 5
const MAX_TAG_LENGTH = 18
const EXPORT_FORMAT = 's2u-common-links'
const IMPORT_LIMIT = 50
const MAX_ICON_DATA_LENGTH = 32768
const ICON_PATTERN = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/

export const DEFAULT_COMMON_LINKS = Object.freeze([
  { id: 'obsidian', name: 'Obsidian', target: 'obsidian://' },
  { id: 'vscode', name: 'Visual Studio Code', target: 'vscode://' },
  { id: 'weixin', name: '微信', target: 'weixin://' },
  { id: 'orpheus', name: '网易云音乐', target: 'orpheus://' },
])

function defaultItems() {
  return DEFAULT_COMMON_LINKS.map((item) => ({ ...item }))
}

// 自定义图标仅接受本地转换后的 PNG/JPEG/WebP data URL，不允许 SVG/远程地址。
function normalizeIcon(icon) {
  if (icon == null || icon === '') return ''
  if (typeof icon !== 'string' || icon.length > MAX_ICON_DATA_LENGTH || !ICON_PATTERN.test(icon)) {
    return null
  }
  return icon
}

export function normalizeTags(value) {
  if (value == null) return []
  if (!Array.isArray(value) || value.length > MAX_TAGS) return null
  const unique = new Set()
  const result = []
  for (const raw of value) {
    if (typeof raw !== 'string') return null
    const tag = raw.trim()
    if (!tag || tag.length > MAX_TAG_LENGTH || [...tag].some((char) => { const code = char.charCodeAt(0); return code < 32 || code === 127 })) return null
    const key = tag.toLowerCase()
    if (unique.has(key)) continue
    unique.add(key)
    result.push(tag)
  }
  return result
}

function withTags(item, tags) {
  return tags?.length ? { ...item, tags: [...tags] } : item
}

function withIcon(item, icon) {
  return icon ? { ...item, icon } : item
}

function normalizeItem(input) {
  if (!input || typeof input !== 'object') return null
  if (typeof input.id !== 'string' || input.id.length > 120 || !input.id) return null
  if (typeof input.name !== 'string') return null

  const name = input.name.trim()
  if (!name || name.length > MAX_NAME_LENGTH) return null

  const normalized = normalizeTarget(input.target)
  if (!normalized.ok) return null
  const icon = normalizeIcon(input.icon)
  if (icon === null) return null
  const tags = normalizeTags(input.tags)
  if (tags === null) return null
  return withTags(withIcon({ id: input.id, name, target: normalized.target }, icon), tags)
}

export function useCommonLinks(storage = globalThis.localStorage) {
  const links = ref(defaultItems())
  const storageError = ref('')
  let needsRecovery = false
  let damagedRaw = null
  let baseline = null

  function load() {
    let raw = null
    try {
      raw = storage.getItem(STORAGE_KEY)
      baseline = raw
      if (raw === null) {
        needsRecovery = false
        damagedRaw = null
        links.value = defaultItems()
        storageError.value = ''
        return
      }

      const payload = JSON.parse(raw)
      if (payload?.version !== VERSION || !Array.isArray(payload.items) || payload.items.length > MAX_LINKS) {
        throw new TypeError('常用链接存储格式不正确')
      }

      const seenIds = new Set()
      const seenTargets = new Set()
      const items = []
      for (const entry of payload.items) {
        const item = normalizeItem(entry)
        if (!item || seenIds.has(item.id) || seenTargets.has(item.target)) continue
        seenIds.add(item.id)
        seenTargets.add(item.target)
        items.push(item)
      }
      needsRecovery = false
      damagedRaw = null
      links.value = items
      storageError.value = items.length !== payload.items.length ? '部分无效常用链接已忽略' : ''
    } catch {
      needsRecovery = true
      damagedRaw = raw
      links.value = defaultItems()
      storageError.value = '常用链接读取失败，原始数据已保留；请确认恢复默认后再修改'
    }
  }

  function persist(items, { recover = false } = {}) {
    if (needsRecovery && !recover) {
      storageError.value = '原有收藏数据无法读取，请先选择“恢复默认应用”进行安全恢复'
      return false
    }

    try {
      // 损坏存储必须先成功备份原始字节，才能由用户主动执行恢复。
      if (needsRecovery) {
        if (damagedRaw === null) throw new Error('原始数据无法备份')
        const backupKey = CORRUPT_BACKUP_PREFIX + Date.now()
        storage.setItem(backupKey, damagedRaw)
      }
      const next = JSON.stringify({ version: VERSION, items })
      if (storage.getItem(STORAGE_KEY) !== baseline) {
        storageError.value = '其他页面已修改收藏，请刷新后再操作'
        return false
      }
      storage.setItem(STORAGE_KEY, next)
      baseline = next
      links.value = items
      needsRecovery = false
      damagedRaw = null
      storageError.value = ''
      return true
    } catch {
      storageError.value = '保存失败，列表未改变。请检查浏览器存储空间与权限'
      return false
    }
  }

  function save({ id = null, name, target, icon, tags }) {
    const normalized = normalizeTarget(target)
    if (!normalized.ok) throw new TypeError(normalized.error)
    const trimmedName = typeof name === 'string' ? name.trim() : ''
    if (!trimmedName || trimmedName.length > MAX_NAME_LENGTH) {
      throw new TypeError('名称需为 1–36 个字符')
    }
    if (links.value.some((item) => item.target === normalized.target && item.id !== id)) {
      throw new TypeError('该链接已存在于常用链接中')
    }

    const validatedIcon = icon === undefined ? undefined : normalizeIcon(icon)
    if (validatedIcon === null) throw new TypeError('图标只能使用大小受限的 PNG/JPEG/WebP 本地图片')
    const validatedTags = tags === undefined ? undefined : normalizeTags(tags)
    if (validatedTags === null) throw new TypeError('最多 5 个标签，每个 1–18 字且不能包含控制字符')

    if (id) {
      const original = links.value.find((item) => item.id === id)
      if (!original) throw new TypeError('要编辑的链接不存在')
      const nextIcon = validatedIcon === undefined ? original.icon : validatedIcon
      const nextTags = validatedTags === undefined ? original.tags : validatedTags
      return persist(links.value.map((item) => item.id === id
        ? withTags(withIcon({ id, name: trimmedName, target: normalized.target }, nextIcon), nextTags)
        : item))
    }

    if (links.value.length >= MAX_LINKS) throw new TypeError('常用链接最多保存 50 条')
    const newId = 'custom-' + (globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2))
    return persist([...links.value, withTags(withIcon({ id: newId, name: trimmedName, target: normalized.target }, validatedIcon), validatedTags)])
  }

  function move(id, offset) {
    if (offset !== -1 && offset !== 1) return false
    const current = links.value.findIndex((item) => item.id === id)
    const next = current + offset
    if (current < 0 || next < 0 || next >= links.value.length) return false
    const items = [...links.value]
    ;[items[current], items[next]] = [items[next], items[current]]
    return persist(items)
  }

  // 使用稳定 ID 重排，不接受来自拖放文本或外部页面的完整记录。
  function reorder(id, targetId, position = 'before') {
    if (id === targetId || !['before','after'].includes(position)) return false
    const from = links.value.findIndex(item => item.id === id)
    if (from < 0 || !links.value.some(item => item.id === targetId)) return false
    const items = [...links.value]
    const [item] = items.splice(from,1)
    const target = items.findIndex(entry => entry.id === targetId)
    items.splice(target + (position === 'after' ? 1 : 0),0,item)
    if (items.every((entry,index) => entry.id === links.value[index].id)) return false
    return persist(items)
  }

  function renameTag(previous, next = '') {
    if (typeof previous !== 'string' || !previous.trim()) return false
    if (typeof next !== 'string') throw new TypeError('标签无效')
    const key = previous.trim().toLowerCase()
    const renamed = next.trim()
    if (renamed && !normalizeTags([renamed])) throw new TypeError('标签需为 1–18 字且不能包含控制字符')
    let changed = false
    const items = links.value.map(item => {
      if (!(item.tags || []).some(tag => tag.toLowerCase() === key)) return item
      const tags = normalizeTags(item.tags.flatMap(tag => tag.toLowerCase() === key ? (renamed ? [renamed] : []) : [tag]))
      if (JSON.stringify(tags) === JSON.stringify(item.tags)) return item
      changed = true
      const updated = {...item}
      delete updated.tags
      return withTags(updated,tags)
    })
    return changed && persist(items)
  }

  function pin(id) {
    const index = links.value.findIndex((item) => item.id === id)
    if (index <= 0) return false

    const items = [...links.value]
    const [selected] = items.splice(index, 1)
    items.unshift(selected)
    // 复用原子化存储：quota、禁止写入或损坏数据时顺序保持不变。
    return persist(items)
  }

  function exportJSON() {
    return JSON.stringify({
      format: EXPORT_FORMAT,
      version: VERSION,
      exportedAt: new Date().toISOString(),
      items: links.value.map(({ id, name, target, icon, tags }) => withTags(withIcon({ id, name, target }, icon), tags)),
    }, null, 2)
  }

  function inspectImport(payload) {
    if (!payload || payload.format !== EXPORT_FORMAT || payload.version !== VERSION ||
        !Array.isArray(payload.items) || payload.items.length > IMPORT_LIMIT) {
      throw new TypeError('常用链接备份格式或版本不正确（最多 50 条）')
    }
    const seenIds = new Set()
    const seenTargets = new Set()
    const validated = payload.items.map((entry) => {
      const item = normalizeItem(entry)
      if (!item || seenIds.has(item.id) || seenTargets.has(item.target)) {
        throw new TypeError('备份包含无效、危险或重复的常用链接')
      }
      seenIds.add(item.id)
      seenTargets.add(item.target)
      return item
    })
    const targets = new Set(links.value.map((item) => item.target))
    const added = validated.filter((item) => !targets.has(item.target))
    if (links.value.length + added.length > MAX_LINKS) {
      throw new TypeError('导入后超过 50 条常用链接，请先删除部分收藏')
    }
    return { count: validated.length, added: added.length, duplicates: validated.length - added.length }
  }

  function saveMany(entries) {
    const items = entries.map((entry,index) => ({...entry,id:`batch-${index}`}))
    return importJSON({format:EXPORT_FORMAT,version:VERSION,items})
  }

  function importJSON(payload) {
    const summary = inspectImport(payload)
    if (!summary.added) return 0
    const targets = new Set(links.value.map((item) => item.target))
    const used = new Set(links.value.map((item) => item.id))
    const added = payload.items.filter((item) => !targets.has(normalizeTarget(item.target).target))
      .map((item) => {
        let id
        do {
          id = 'imported-' + (globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2))
        } while (used.has(id))
        used.add(id)
        return withTags(withIcon({ id, name: item.name.trim(), target: normalizeTarget(item.target).target }, normalizeIcon(item.icon)), normalizeTags(item.tags))
      })
    return persist([...links.value, ...added]) ? added.length : -1
  }

  function remove(id) {
    if (!links.value.some((item) => item.id === id)) return false
    return persist(links.value.filter((item) => item.id !== id))
  }

  function restoreDefaults() {
    return persist(defaultItems(), { recover: true })
  }

  function validateSync(payload) {
    if (payload?.format !== EXPORT_FORMAT || payload.version !== VERSION || !Array.isArray(payload.items) || payload.items.length > MAX_LINKS) throw new Error('云端收藏格式错误')
    const items = payload.items.map(normalizeItem)
    if (items.some(item => !item) || new Set(items.map(item => item.id)).size !== items.length || new Set(items.map(item => item.target)).size !== items.length) throw new Error('云端收藏包含无效或重复链接')
    return { format: EXPORT_FORMAT, version: VERSION, items }
  }
  function syncSnapshot(icons = false) {
    return { format: EXPORT_FORMAT, version: VERSION, items: links.value.map(item => {
      const { icon, ...rest } = item
      return icons && icon ? { ...rest, icon } : rest
    }) }
  }
  function applySync(payload, icons = false) {
    const { items } = validateSync(payload)
    const merged = icons ? items : items.map(item => {
      const rest = { ...item }
      delete rest.icon
      const previous = links.value.find(old => old.id === item.id && old.target === item.target)
      return previous?.icon ? { ...rest, icon: previous.icon } : rest
    })
    if (JSON.stringify(merged) === JSON.stringify(links.value)) return true
    // 先保存本机收藏，无法备份时不覆盖。
    storage.setItem('s2u_common_links_before_sync', exportJSON())
    if (!persist(merged)) throw new Error(storageError.value)
    return true
  }
  return { links, storageError, load, save, saveMany, move, reorder, renameTag, pin, remove, restoreDefaults, exportJSON, inspectImport, importJSON, validateSync, syncSnapshot, applySync }
}
