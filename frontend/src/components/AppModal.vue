<script setup>
defineProps({
  title: { type: String, required: true },
  small: { type: Boolean, default: false }
});
defineEmits(['close']);
</script>

<template>
  <Teleport to="body">
    <div class="modal" @click.self="$emit('close')">
      <div class="modal-box" :class="{ sm: small }">
        <div class="modal-head">
          <strong>{{ title }}</strong>
          <button class="x" type="button" aria-label="关闭" @click="$emit('close')">×</button>
        </div>
        <div class="modal-body">
          <slot />
        </div>
      </div>
    </div>
  </Teleport>
</template>
