import { encodeShareLink, extractShareTarget } from './linkCodec.js'

export function convertLines(input, base) {
  const links = [], invalid = []
  const lines = input.split(/\r?\n/)
  if (lines.filter(line => line.trim()).length > 100) return { links, invalid, overflow:true }
  lines.forEach((line, i) => {
    const raw = line.trim()
    if (!raw) return
    try { links.push(encodeShareLink(base, extractShareTarget(raw, base) || raw)) }
    catch { invalid.push(i + 1) }
  })
  return { links, invalid, overflow:false }
}
