<template>
  <button
    type="button"
    class="theme-toggle"
    :aria-label="darkMode ? '切换到浅色模式' : '切换到深色模式'"
    :title="darkMode ? '切换到浅色模式' : '切换到深色模式'"
    @click="$emit('toggle')"
  >
    <span class="icon-wrap" :class="{ dark: darkMode }" aria-hidden="true">
      <SunIcon v-if="darkMode" aria-hidden="true" :stroke-width="1.8" />
      <MoonIcon v-else aria-hidden="true" :stroke-width="1.8" />
    </span>
  </button>
</template>

<script setup>
import { Moon as MoonIcon, Sun as SunIcon } from '@lucide/vue'
defineProps({
  darkMode: {
    type: Boolean,
    required: true,
  },
})

defineEmits(['toggle'])
</script>

<style scoped>
.icon-wrap { display:grid; place-items:center; transition:color .18s ease; }
.icon-wrap.dark { color:var(--accent); }
</style>
