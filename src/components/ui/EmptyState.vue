<template>
  <div class="ui-empty-state" :class="{'ui-empty-state--compact':compact}" role="status" aria-live="polite">
    <span v-if="!compact" class="ui-empty-icon" aria-hidden="true">
      <SearchIcon v-if="kind==='search'" aria-hidden="true" :stroke-width="1.8" />
      <BookmarkIcon v-else-if="kind==='bookmark'" aria-hidden="true" :stroke-width="1.8" />
      <HistoryIcon v-else aria-hidden="true" :stroke-width="1.8" />
    </span>
    <strong>{{ title }}</strong>
    <p v-if="description">{{ description }}</p>
    <div v-if="$slots.actions" class="ui-empty-actions"><slot name="actions" /></div>
  </div>
</template>
<script setup>
import { Bookmark as BookmarkIcon, History as HistoryIcon, Search as SearchIcon } from '@lucide/vue'
defineProps({title:{type:String,required:true},description:{type:String,default:''},kind:{type:String,default:'history'},compact:Boolean})
</script>
<style scoped>
.ui-empty-state { min-width:0; box-sizing:border-box; display:grid; justify-items:center; align-content:center; gap:8px; text-align:center; padding:28px 16px; border-radius:14px; background:var(--surface-soft); overflow-wrap:anywhere; }
.ui-empty-icon { width:42px; height:42px; display:grid; place-items:center; border:1px solid var(--hairline); border-radius:var(--radius-control); background:var(--surface-elevated); color:var(--accent); }
.ui-empty-icon svg { width:22px; height:22px; }
.ui-empty-state strong { font-size:14px; line-height:1.5; font-weight:650; color:var(--card-text); }
.ui-empty-state p { margin:0; max-width:320px; color:var(--card-text-muted); font-size:12px; line-height:1.6; }
.ui-empty-actions { display:flex; justify-content:center; gap:8px; flex-wrap:wrap; margin-top:4px; }
.ui-empty-state--compact { padding:24px 12px; background:transparent; }
.ui-empty-state--compact strong { color:var(--card-text-muted); font-weight:400; font-size:13px; }
</style>
