<script setup lang="ts">
import UsernameDisplayView from './UsernameDisplayView.vue';
import "../assets/chat.css"

defineProps<{
  sender: number;
  sent: string;
}>();
</script>
<template>
  <div class="chat-message">
    <div class="chat-message-header">
      <h3>
        <username-display-view :user-id="sender"/>
      </h3>
      <time :datetime="sent">{{ new Date(sent).toLocaleString() }}</time>
    </div>
    <div>
      <p>
        <slot></slot>
      </p>
    </div>
  </div>
</template>
