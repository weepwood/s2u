import test from 'node:test'
import assert from 'node:assert/strict'
import { useHistory, HISTORY_STORAGE_KEY as key } from '../src/composables/useHistory.js'

const first = 'https://a.example/', second = 'https://b.example/'
function fixture(raw) {
  const data = new Map(raw === undefined ? [] : [[key, raw]])
  const storage = { getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,v) }
  function open() { const h = useHistory(storage); h.load(); return h }
  return {data,storage,open}
}
for (const raw of ['{bad','null','{}','false','{"format":"s2u-history","version":99,"records":[]}', '[{"scheme":""}]']) {
  test(`损坏或不兼容历史禁止写入 ${raw}`, () => {
    const {open,data} = fixture(raw), h = open()
    assert.equal(h.blocked.value,true)
    assert.equal(h.add(first),false)
    assert.equal(h.clear(),false)
    assert.equal(h.save(),false)
    assert.throws(() => h.merge([]))
    assert.equal(data.get(key),raw)
  })
}
test('恢复前保存原文', () => {
  const {open,data} = fixture('{bad'), h = open()
  assert.ok(h.recover()); assert.ok([...data.values()].includes('{bad')); assert.ok(h.add(first))
})
test('备份失败保留原始记录', () => {
  const {open,storage,data} = fixture('{bad'), h = open()
  storage.setItem = () => { throw Error() }
  assert.equal(h.recover(),false); assert.equal(data.get(key),'{bad')
})
test('其他页已经恢复时拒绝重置', () => {
  const {open} = fixture('{bad'), a = open(), b = open()
  a.recover(); a.add(first); assert.equal(b.recover(),false); assert.equal(open().history.value.length,1)
})
test('两个实例依次新增', () => {
  const {open} = fixture(), a = open(), b = open()
  a.add(first); b.add(second); assert.equal(open().history.value.length,2)
})
test('旧实例不复活删除项', () => {
  const {open} = fixture(), a = open(); a.add(first); const b = open()
  a.remove(first); b.add(second); assert.equal(open().tombstones.value[0].scheme,first); assert.equal(open().history.value.length,1)
})
test('跨页计数累加', () => {
  const {open} = fixture(), a = open(), b = open()
  a.add(first); b.add(first); assert.equal(open().history.value[0].count,2)
})
test('过期清空不影响新增项', () => {
  const {open} = fixture(), a = open(), b = open(); a.add(first); assert.equal(b.clear(),false); assert.equal(open().history.value.length,1)
})
test('失效快照不能直接保存', () => {
  const {open} = fixture(), a = open(), b = open(); a.add(first); assert.equal(b.save(),false)
})
test('跨页同步合并保留新增', () => {
  const {open} = fixture(), a = open(), b = open(); a.add(first); b.merge([]); assert.equal(open().history.value.length,1)
})
test('恢复预览按真实合并规则统计且不写入', () => {
  const {open,data} = fixture(), h = open(); h.add(first)
  const original = data.get(key)
  const incoming = { ...h.snapshot(), records:[{scheme:second, recently:Date.now(), count:1}], tombstones:[{scheme:first, deletedAt:Date.now()}] }
  assert.deepEqual(h.previewMerge(incoming), {added:1,changed:0,removed:1})
  assert.equal(data.get(key),original)
})
test('读取受限时不进行恢复或写入', () => {
  const {open,storage,data} = fixture(); storage.getItem = () => { throw Error() }; const h = open()
  assert.equal(h.recover(),false); assert.equal(h.add(first),false); assert.equal(data.size,0)
})
