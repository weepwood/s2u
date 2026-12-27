<template>
  <BaseDialog ref="dialog" class="editor-dialog batch-dialog" aria-labelledby="batch-title" @close="$emit('close')">
    <section class="batch-body">
      <header><h3 id="batch-title">批量转换</h3><BaseButton @click="dialog?.close()">关闭</BaseButton></header>
      <label for="batch-source">每行一个网址或应用链接，最多 100 条</label>
      <textarea id="batch-source" v-model="input" rows="5" spellcheck="false" placeholder="example.com&#10;obsidian://open" />
      <span role="status">{{ result.overflow ? '超出 100 条，请分批处理' : `已生成 ${result.links.length} 条` }}<template v-if="result.invalid.length"> · 第 {{ result.invalid.join('、') }} 行无效，已跳过</template></span>
      <textarea v-if="output" aria-label="批量转换结果" readonly rows="4" :value="output" @focus="$event.target.select()" />
      <small>仅在本机转换，不打开应用、不写入历史。请核对链接中的私人信息。</small>
      <BaseButton variant="primary" :disabled="!output || busy" @click="copyAll">{{ status || '复制全部有效链接' }}</BaseButton>
    </section>
  </BaseDialog>
</template>
<script setup>
import {computed,ref,watch} from 'vue'
import BaseButton from './ui/BaseButton.vue'
import BaseDialog from './ui/BaseDialog.vue'
import { convertLines } from '../domain/batchLinks.js'
import { getAppBaseUrl } from '../domain/linkCodec.js'
import { writeClipboardText } from '../composables/useClipboard.js'
const props = defineProps({initial:{type:String,default:''}})
defineEmits(['close'])
const input = ref(props.initial), dialog = ref(null), status = ref(''), busy = ref(false)
const result = computed(() => convertLines(input.value, getAppBaseUrl()))
const output = computed(() => result.value.links.join('\n'))
watch(input, () => { status.value = '' })
async function copyAll() {
  const text = output.value
  busy.value = true
  try { await writeClipboardText(text); if (text === output.value) status.value = '已复制' }
  catch { if (text === output.value) status.value = '复制失败，请手动复制' }
  finally { busy.value = false }
}
</script>
<style scoped>
.batch-dialog { width:min(500px,calc(100vw - 24px)); max-height:calc(100dvh - 32px); overflow:auto; box-sizing:border-box; }
.batch-body { display:grid; grid-template-columns:minmax(0,1fr); gap:12px; padding:16px; font-size:14px; overflow-wrap:anywhere; }
header {display:flex;align-items:center;justify-content:space-between}
h3 {margin:0}
textarea {resize:vertical;padding:12px;border:1px solid var(--hairline);border-radius:var(--radius-control);background:var(--surface-soft);color:var(--card-text);font:inherit;line-height:1.5;min-width:0}
small {color:var(--card-text-muted);line-height:1.5}
</style>
