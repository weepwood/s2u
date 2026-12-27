import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractShareTarget, encodeShareLink } from '../src/domain/linkCodec.js'
import { useCommonLinks } from '../src/composables/useCommonLinks.js'
import { indexTags, filterBookmarks } from '../src/domain/bookmarkView.js'
test('标签计数忽略大小写，支持多关键词组合筛选', () => {
  const items = [{name:'A',target:'example.org',tags:['Work']},{name:'B',target:'example.com',tags:['work']}]
  assert.equal(indexTags(items).count('WORK'),2)
  assert.deepEqual(filterBookmarks(items,'org work','WORK'),[items[0]])
})
const base = 'https://s2u.example/tools'
const link = encodeShareLink(base,'obsidian://open?file=笔记%20a+b')
test('分享反解保留 Unicode、百分号和加号', () => assert.equal(extractShareTarget(link,base),'obsidian://open?file=笔记%20a+b'))
test('旧版分享链接可反解', () => assert.equal(extractShareTarget(base+'/#weixin://open',base),'weixin://open'))
test('其他域名、路径和端口的锚点保持原样', () => {
  for (const value of ['https://s2u.example.net/tools','https://s2u.example/tools/x','https://s2u.example:8080/tools']) assert.equal(extractShareTarget(link.replace(base,value),base),'')
})
test('收藏一次写入、重复不写、过期页面不覆盖', () => {
  let raw = null, writes = 0
  const storage = {getItem:()=>raw,setItem:(_,v)=>{raw=v;writes++}}
  const a=useCommonLinks(storage), b=useCommonLinks(storage); a.load(); b.load()
  const items=[{name:'A',target:'https://a.example/'},{name:'B',target:'https://b.example/'}]
  assert.equal(a.saveMany(items),2); assert.equal(a.saveMany(items),0); assert.equal(b.saveMany(items),-1); assert.equal(writes,1)
})
