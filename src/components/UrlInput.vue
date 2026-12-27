<template>
  <section class="url-input-panel panel-stack" aria-labelledby="create-link-title">
    <div class="section-heading panel-head">
      <div>
        <h2 id="create-link-title">输入目标地址</h2>
      </div>
      <span class="privacy-badge panel-meta" title="目标地址在本地生成；Ctrl / ⌘ + Enter 可复制">
        <LockKeyholeIcon aria-hidden="true" :stroke-width="1.8" />
        本地生成
      </span>
    </div>

    <div class="field-group">
      <label for="url" class="control-visually-hidden">网址或 URL Scheme</label>
      <div class="input-row panel-toolbar">
        <div class="input-wrap control-field" :class="{ error: urlError, filled: urlValue }">
          <span class="input-icon control-field__icon" aria-hidden="true">
            <Link2Icon aria-hidden="true" :stroke-width="1.8" />
          </span>
          <input
            id="url"
            ref="urlInput"
            v-model="urlValue"
            class="text-input control-field__input"
            placeholder="粘贴网址或 URL Scheme"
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
            <XIcon aria-hidden="true" :stroke-width="1.8" />
          </button>
        </div>

        <button
          type="button"
          class="copy-btn action-btn action-btn--primary"
          :class="{ copied: copyText === 'Copied!', failed: copyText === 'Failed' }"
          :disabled="!urlValue.trim()"
          @click="emitCopy"
        >
          <CopyIcon v-if="copyText !== 'Copied!'" aria-hidden="true" :stroke-width="1.8" />
          <CheckIcon v-else aria-hidden="true" :stroke-width="1.8" />
          <span aria-live="polite">{{ buttonLabel }}</span>
        </button>
      </div>

      <div class="starter-links">
        <div class="starter-actions" role="group" aria-label="快速填入示例地址">
          <button
            v-for="example in examples" :key="example.target" type="button" class="starter-chip"
            :aria-label="'填入' + example.name + '示例'" :aria-pressed="urlValue === example.target"
            @click="fillTarget(example.target)"
          >{{ example.name }}</button>
        </div>
        <button v-if="recentUrls.length" type="button" class="starter-chip disclosure" :aria-expanded="recentOpen" aria-controls="recent" @click="recentOpen = !recentOpen">最近复制</button>
      </div>
      <p v-if="urlError" id="url-error" class="field-message error-message" role="alert">
        <CircleAlertIcon aria-hidden="true" :stroke-width="1.8" />
        {{ urlError }}
      </p>
    </div>

    <div v-if="urlValue && !urlError && shareUrl" class="preview-card">
      <div class="preview-head">
        <div class="preview-title">
          <span class="preview-label">可以分享</span>
          <small class="target-details">{{ details }}</small>
        </div>
        <div class="preview-actions">
          <button type="button" class="preview-open preview-qr" aria-label="生成分享二维码" @click="$emit('qr', shareUrl)">
            <QrCodeIcon aria-hidden="true" :stroke-width="1.8" />
            二维码
          </button>
          <button type="button" class="preview-open preview-test" @click="$emit('goto', shareUrl)">
            <ArrowUpRightIcon aria-hidden="true" :stroke-width="1.8" />
            打开测试
          </button>
        </div>
      </div>
      <button type="button" class="preview-url" :title="'复制并打开：' + shareUrl" :aria-label="'复制并打开分享链接：' + shareUrl" @click="$emit('goto', shareUrl)">
        <span class="preview-link-icon" aria-hidden="true">
          <LinkIcon aria-hidden="true" :stroke-width="1.8" />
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
          <span class="recent-index" aria-hidden="true"><Link2Icon aria-hidden="true" :stroke-width="1.8" /></span>
          <span class="recent-url">{{ item.target }}</span>
          <ArrowUpRightIcon aria-hidden="true" :stroke-width="1.8" />
        </button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ArrowUpRight as ArrowUpRightIcon, Check as CheckIcon, CircleAlert as CircleAlertIcon, Copy as CopyIcon, Link as LinkIcon, Link2 as Link2Icon, LockKeyhole as LockKeyholeIcon, QrCode as QrCodeIcon, X as XIcon } from '@lucide/vue'
import { ref, computed, onMounted, nextTick } from 'vue'
import { extractShareTarget, getTargetOpenPolicy } from '../domain/linkCodec.js'
const examples = [
  { name: '网页', target: 'https://example.com' },
  { name: '网易云音乐', target: 'orpheus://' },
  { name: 'Obsidian', target: 'obsidian://open' },
  { name: 'VS Code', target: 'vscode://' },
  { name: '微信', target: 'weixin://' },
]
const recentOpen = ref(false)
function pasteLinks(event) {
  const text = event.clipboardData?.getData('text/plain')?.trim()
  if (!text) return
  if (/[\r\n]/.test(text)) {
    event.preventDefault()
    emitError('请一次粘贴一个链接')
    return
  }
  const field = event.target
  if (field.selectionStart !== 0 || field.selectionEnd !== field.value.length) return
  const target = extractShareTarget(text)
  if (target) { event.preventDefault(); fillTarget(target) }
}
const details = computed(() => {
  const policy = getTargetOpenPolicy(props.url)
  const apps = { 'obsidian:':'Obsidian', 'vscode:':'VS Code', 'weixin:':'微信', 'orpheus:':'网易云音乐', 'http:':'网页', 'https:':'网页', 'mailto:':'邮件', 'sms:':'短信', 'tel:':'电话' }
  return `${apps[policy.protocol] || '外部应用'} · ${policy.protocol} · ${props.shareUrl.length} 字符${policy.needsConfirmation ? ' · 未知协议，打开前需确认' : ''}`
})
const props = defineProps({
  url: { type: String, default: '' },
  urlList: { type: Array, default: () => [] },
  shareUrl: { type: String, default: '' },
  copyText: { type: String, default: 'Copy' },
  urlError: { type: String, default: '' },
})

const emit = defineEmits(['update:url', 'copy', 'goto', 'qr', 'update:urlError'])
const urlInput = ref(null)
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

function fillTarget(target) {
  emit('update:url', target)
  emitError('')
  nextTick(() => urlInput.value?.focus())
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
