export const tagKey = value => String(value || '').toLowerCase()

export function indexTags(items) {
  const tags = new Map()
  for (const item of items) {
    for (const name of item.tags || []) {
      const key = tagKey(name)
      if (!tags.has(key)) tags.set(key, { name, count:0 })
      tags.get(key).count++
    }
  }
  return {
    names: Array.from(tags.values(), tag => tag.name).sort((a,b) => a.localeCompare(b,'zh')),
    count: tag => tags.get(tagKey(tag))?.count || 0,
  }
}

export function filterBookmarks(items, search, selectedTag) {
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const key = tagKey(selectedTag)
  return items.filter(item => {
    if (key && !item.tags?.some(tag => tagKey(tag) === key)) return false
    if (!terms.length) return true
    const text = [item.name,item.target,...(item.tags || [])].join(' ').toLowerCase()
    return terms.every(term => text.includes(term))
  })
}
