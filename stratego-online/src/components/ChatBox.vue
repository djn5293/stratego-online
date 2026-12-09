<script setup lang="ts">
  // import { useMeStore } from '@/stores/me';
  // import { storeToRefs } from 'pinia';
  import { deliverMessage, subscribeToRoom, type ChatMessage, type RoomDescriptor } from '@/services/chat';
import ChatMessageView from '@/components/ChatMessageView.vue';
import { errAsError } from '@/services/error';
import { onBeforeUnmount, ref, watch } from 'vue';
import '../assets/chat.css';

  const props = defineProps<
    {room: RoomDescriptor}
  >();

  const loading = ref(true);
  const error = ref<Error | null>(null);
  const draft = ref("");
  const messages = ref<ChatMessage[]>([]);
  let unsubscribe: (() => void) | undefined;

  function subscribeToCurrentRoom() {
    unsubscribe?.();
    messages.value = [];
    loading.value = true;
    error.value = null;

    unsubscribe = subscribeToRoom(props.room, (update) => {
      if (update.type === "history") {
        messages.value = update.messages;
        loading.value = false;
        return;
      }

      if (update.type === "message") {
        if (!messages.value.some((message) => message.id === update.message.id)) {
          console.log(messages.value);
          messages.value.unshift(update.message);
        }
        return;
      }

      error.value = errAsError(update.message, "Chat error");
      loading.value = false;
    });
  }

  function sendChatMessage() {
    const content = draft.value.trim();
    if (!content) return;

    if (!deliverMessage(props.room, content)) {
      error.value = new Error("Chat is not connected or this room has not been joined yet.");
      return;
    }

    draft.value = "";
    error.value = null;
  }


  watch(() => props.room.type === "lobby" ? "lobby" : `${props.room.type}:${props.room.id}`,
    subscribeToCurrentRoom,
    { immediate: true },
  );
  onBeforeUnmount(() => unsubscribe?.());
</script>
<template>
  <aside class="chatbox">
    <div class="sent-messages" aria-live="polite">
      <p v-if="loading">Loading messages...</p>
      <p v-else-if="messages.length === 0">No messages yet.</p>
      <ChatMessageView
        v-for="message in messages"
        :key="message.id"
        :sender="message.sender"
        :sent="message.sent"
      >
        {{ message.content }}
      </ChatMessageView>
      <p v-if="error" class="error" role="alert">{{ error.message }}</p>
    </div>
    <div class="input" @keydown.ctrl.enter.prevent="sendChatMessage">
      <textarea id="chat-input" v-model="draft" maxlength="128" placeholder="Type a message..."></textarea>
      <button id="send-btn" type="button" title="Send Message" :disabled="!draft.trim()" @click="sendChatMessage">Send</button>
    </div>
  </aside>
</template>
