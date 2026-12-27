<template>
  <div class="control-field ui-search-field">
    <span class="control-field__icon" aria-hidden="true">
      <SearchIcon aria-hidden="true" :stroke-width="1.8" />
    </span>
    <input ref="field" v-model="value" class="control-field__input" :type="inputType" :aria-label="label" :placeholder="placeholder" autocomplete="off" />
    <button v-if="modelValue" type="button" class="control-field__clear" :class="{ 'search-clear': inputType === 'text' }" :aria-label="clearLabel" @click="clear">
      <XIcon aria-hidden="true" :stroke-width="1.8" />
    </button>
  </div>
</template>
<script setup>
import { Search as SearchIcon, X as XIcon } from '@lucide/vue'
import { ref, computed, nextTick } from 'vue'
const props=defineProps({modelValue:{type:String,default:''},inputType:{type:String,default:'text'},label:{type:String,required:true},placeholder:{type:String,default:''},clearLabel:{type:String,default:'清除搜索'}})
const emit=defineEmits(['update:modelValue'])
const field=ref(null)
const value=computed({get:()=>props.modelValue,set:next=>emit('update:modelValue',next)})
function clear(){emit('update:modelValue','');nextTick(()=>field.value?.focus({preventScroll:true}))}
</script>
