<template>
  <section class="url-input-panel panel-stack" aria-labelledby="create-link-title">
    <div class="section-heading panel-head">
      <div>
        <h2 id="create-link-title">输入目标地址</h2>
      </div>
      <span class="privacy-badge panel-meta" title="目标地址在本地生成；Ctrl / ⌘ + Enter 可复制">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M7 10V8a5 5 0 0 1 10 0v2m-9 0h8a2 2 0 0 1 2 2v7H6v-7a2 2 0 0 1 2-2Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
        </svg>
        本地生成
      </span>
    </div>

    <div class="field-group">
      <label for="url" class="control-visually-hidden">网址或 URL Scheme</label>
      <div class="input-row panel-toolbar">
        <div class="input-wrap control-field" :class="{ error: urlError, filled: urlValue }">
          <span class="input-icon control-field__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M8.5 15.5 15.5 8.5M7 10H5.75A3.75 3.75 0 0 0 2 13.75v2.5A3.75 3.75 0 0 0 5.75 20h2.5A3.75 3.75 0 0 0 12 16.25V15m0-6V7.75A3.75 3.75 0 0 1 15.75 4h2.5A3.75 3.75 0 0 1 22 7.75v2.5A3.75 3.75 0 0 1 18.25 14H17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
            </svg>
          </span>
          <input
            id="url"
            ref="urlInput"
            v-model="urlValue"
            class="text-input control-field__input"
            placeholder="weixin://open 或 example.com"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            :aria-invalid="Boolean(urlError)"
            :aria-describedby="urlError ? 'url-error' : undefined"
            @paste="pasteLinks"
            @keydown.enter.exact="handleEnter"
            @input="emitError('')"
          />
          <button
            v-if="urlValue"
            type="button"
            class="input-clear control-field__clear"
            aria-label="清空输入"
            @click="clearInput"
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="m7 7 10 10M17 7 7 17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
            </svg>
          </button>
        </div>

        <button
          type="button"
          class="copy-btn action-btn action-btn--primary"
          :class="{ copied: copyText === 'Copied!', failed: copyText === 'Failed' }"
          :disabled="!urlValue.trim()"
          @click="emitCopy"
        >
          <svg v-if="copyText !== 'Copied!'" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="8" y="8" width="11" height="11" rx="2" stroke="currentColor" stroke-width="1.7"/>
            <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" stroke="currentColor" stroke-width="1.7"/>
          </svg>
          <svg v-else viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="m5 12 4 4L19 6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span aria-live="polite">{{ buttonLabel }}</span>
        </button>
      </div>

      <div class="starter-links">
        <button type="button" class="starter-chip disclosure" :aria-expanded="examplesOpen" aria-controls="examples" @click="examplesOpen = !examplesOpen">示例</button>
        <button type="button" class="starter-chip" aria-haspopup="dialog" @click="templateOpen = true">链接模板</button>
        <button type="button" class="starter-chip" aria-haspopup="dialog" @click="batch = ''">批量转换</button>
        <button v-if="recentUrls.length" type="button" class="starter-chip disclosure" :aria-expanded="recentOpen" aria-controls="recent" @click="recentOpen = !recentOpen">最近复制</button>
      </div>
      <div v-show="examplesOpen" id="examples" class="starter-actions" role="group" aria-label="快速填入示例地址">
          <button
            v-for="example in starterExamples"
            :key="example.name"
            type="button"
            class="starter-chip"
            :class="{ selected: urlValue === example.target }"
            :aria-label="'填入' + example.name + '示例'"
            :aria-pressed="urlValue === example.target"
            @click="fillExample(example.target)"
          >
            <span class="starter-symbol" aria-hidden="true">{{ example.symbol }}</span>
            {{ example.name }}
          </button>
      </div>
      <component :is="BatchLinks" v-if="batch !== null" :initial="batch" @close="batch = null" />
      <p v-if="urlError" id="url-error" class="field-message error-message" role="alert">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.7"/>
          <path d="M12 7.5v5M12 16.5h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
        {{ urlError }}
      </p>
    </div>

    <component :is="LinkTemplateDialog" v-if="templateOpen" @close="templateOpen = false" @apply="applyTemplate" />

    <div v-if="urlValue && !urlError && shareUrl" class="preview-card">
      <div class="preview-head">
        <div class="preview-title">
          <span class="preview-label">可以分享</span>
          <small class="target-details">{{ details }}</small>
        </div>
        <div class="preview-actions">
          <button type="button" class="preview-open preview-qr" aria-label="生成分享二维码" @click="$emit('qr', shareUrl)">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M3.5 3.5h6v6h-6zM14.5 3.5h6v6h-6zM3.5 14.5h6v6h-6zM14.5 14.5h2v2h-2zM19 14.5h1.5V16H19zM14.5 19H16v1.5h-1.5zM18 18h2.5v2.5H18z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
            </svg>
            二维码
          </button>
          <button type="button" class="preview-open preview-test" @click="$emit('goto', shareUrl)">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M8 16 16 8M9 8h7v7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            打开测试
          </button>
        </div>
      </div>
      <button type="button" class="preview-url" :title="'复制并打开：' + shareUrl" :aria-label="'复制并打开分享链接：' + shareUrl" @click="$emit('goto', shareUrl)">
        <span class="preview-link-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M9 15l6-6M8 16l-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 8a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-1 1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
          </svg>
        </span>
        <span class="preview-url-text">{{ safeDecode(shareUrl) }}</span>
      </button>
    </div>

    <div v-if="recentUrls.length" v-show="recentOpen" id="recent" class="recent-section">
      <div class="recent-head">
        <div>
          <h3>最近复制</h3>
        </div>
        <span title="点击记录会复制并打开分享链接">{{ recentUrls.length }} 条 · 复制并打开</span>
      </div>

      <div class="recent-list">
        <button
          v-for="item in recentUrls"
          :key="item.target"
          type="button"
          class="recent-item"
          :title="item.target"
          :aria-label="'复制并打开分享链接：' + item.target"
          @click="$emit('goto', item.shareUrl)"
        >
          <span class="recent-index" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M9 15l6-6M8 16l-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 8a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-1 1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></span>
          <span class="recent-url">{{ item.target }}</span>
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M8 16 16 8M9 8h7v7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import { createAsyncView } from '../composables/useAsyncView.js'

import { extractShareTarget, getTargetOpenPolicy } from '../domain/linkCodec.js'
const examplesOpen = ref(false), recentOpen = ref(false)
const templateOpen=ref(false)
const batch = ref(null)
const { view: BatchLinks } = createAsyncView(
  () => import('./BatchLinks.vue'), { label:'批量转换', cancel:() => { batch.value = null } },
)
function pasteLinks(event) {
  const text = event.clipboardData?.getData('text/plain')?.trim()
  if (!text) return
  if (text.includes('\n')) { event.preventDefault(); batch.value = text; return }
  const field = event.target
  if (field.selectionStart !== 0 || field.selectionEnd !== field.value.length) return
  const target = extractShareTarget(text)
  if (target) { event.preventDefault(); fillExample(target) }
}
const details = computed(() => {
  const policy = getTargetOpenPolicy(props.url)
  const apps = { 'obsidian:':'Obsidian', 'vscode:':'VS Code', 'weixin:':'微信', 'orpheus:':'网易云音乐', 'http:':'网页', 'https:':'网页', 'mailto:':'邮件', 'sms:':'短信', 'tel:':'电话' }
  return `${apps[policy.protocol] || '外部应用'} · ${policy.protocol} · ${props.shareUrl.length} 字符${policy.needsConfirmation ? ' · 未知协议，打开前需确认' : ''}`
})
const { view: LinkTemplateDialog } = createAsyncView(
  () => import('./LinkTemplateDialog.vue'), { label: '链接模板', cancel: () => { templateOpen.value = false } },
)

const props = defineProps({
  url: { type: String, default: '' },
  urlList: { type: Array, default: () => [] },
  shareUrl: { type: String, default: '' },
  copyText: { type: String, default: 'Copy' },
  urlError: { type: String, default: '' },
})

const emit = defineEmits(['update:url', 'copy', 'goto', 'qr', 'update:urlError'])
const urlInput = ref(null)
const starterExamples = Object.freeze([
  { name: '网页', symbol: '↗', target: 'https://example.com' },
  { name: 'Obsidian', symbol: '◇', target: 'obsidian://open' },
  { name: 'VS Code', symbol: '⌘', target: 'vscode://' },
  { name: '微信', symbol: '✳', target: 'weixin://' },
])

const urlValue = computed({
  get: () => props.url,
  set: (value) => emit('update:url', value),
})

const recentUrls = computed(() => props.urlList.slice(0, 6))

const buttonLabel = computed(() => {
  if (props.copyText === 'Copied!') return '已复制'
  if (props.copyText === 'Failed') return '复制失败'
  return '复制链接'
})

function emitError(message) {
  emit('update:urlError', message)
}

function emitCopy() {
  emit('copy')
}

function handleEnter(event) {
  if (event.isComposing) return
  emitCopy()
}

function fillExample(target) {
  // 示例只填入输入框，不会自动打开应用、写入历史或触发外部请求。
  emit('update:url', target)
  emitError('')
  nextTick(() => urlInput.value?.focus())
}

function applyTemplate(target) {
  templateOpen.value=false
  fillExample(target)
}

function clearInput() {
  emit('update:url', '')
  emitError('')
  nextTick(() => urlInput.value?.focus())
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

onMounted(() => {
  if (window.matchMedia('(pointer: fine)').matches) {
    urlInput.value?.focus()
  }
})
</script>

<style scoped src="../styles/url-input.css"></style>
