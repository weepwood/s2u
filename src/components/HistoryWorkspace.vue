<template>
  <div id="history-panel" class="history-view" role="tabpanel" aria-labelledby="history-tab">
    <section v-if="protection.blocked.value" role="alert" class="panel-stack">
      <h2>历史记录保护中</h2>
      <p>{{ protection.storageError.value }}</p>
      <BaseButton @click="protection.load()">重新读取</BaseButton>
      <template v-if="protection.canRecover.value">
        <BaseButton @click="protection.downloadRaw()">下载原始数据</BaseButton>
        <BaseButton @click="resetHistory(protection)">备份并重建历史</BaseButton>
      </template>
    </section>
    <HistoryPanel
v-else
      :history="history"
      :search-query="searchQuery"
      :common-links="commonLinks"
      :save-bookmark="saveBookmark"
      :manage-history="manageHistory"
      @update:search-query="$emit('update:searchQuery', $event)"
      @select="$emit('select', $event)"
      @delete="$emit('delete', $event)"
      @export="$emit('export')"
      @import-file="$emit('importFile', $event)"
    />
    <HistoryFooter
v-if="!protection.blocked.value"
      :show-settings="showSettings"
      @clear="$emit('clear')"
      @toggle-settings="$emit('toggleSettings', $event)"
    />
  </div>
</template>

<script setup>
import HistoryPanel from './HistoryPanel.vue'
import HistoryFooter from './HistoryFooter.vue'
import BaseButton from './ui/BaseButton.vue'

function resetHistory(store) {
  if (confirm('将先在本机备份原始数据，再重建空历史。建议先下载原始数据。确定继续？')) store.recover()
}

defineProps({
  history: { type: Array, required: true }, searchQuery: { type: String, required: true },
  showSettings: Boolean, commonLinks: { type: Array, required: true },
  saveBookmark: { type: Function, required: true },
  protection: { type: Object, required: true },
  manageHistory: { type: Function, required: true },
})
defineEmits([
  'update:searchQuery', 'select', 'delete', 'clear', 'export',
  'toggleSettings', 'importFile',
])
</script>
