<script setup lang="ts">
import ChatBox from '@/components/ChatBox.vue';
import type { RoomDescriptor } from '@/services/chat';
import { errAsError } from '@/services/error';
// import { useMeStore } from '@/stores/me';
// import { storeToRefs } from 'pinia';
import { onMounted, ref } from 'vue';

// import TheWelcome from '../components/TheWelcome.vue'

const loading = ref(true);
const error = ref<Error | null>(null);
const chatRoom = ref<RoomDescriptor | null>(null);
// const me = storeToRefs(useMeStore())


async function loadHome() {
  loading.value = true;
  error.value = null;
  try {
    chatRoom.value ={ type: "lobby"}
  } catch (err){
    error.value = errAsError(err, "Could not load the chatroom.")
  } finally {
    loading.value = false;
  }
}

onMounted(loadHome);

</script>

<template>
  <main>
    <p v-if="loading">
      Loading
    </p>
    <ChatBox :room="chatRoom" v-else-if="chatRoom"/>
  </main>
</template>
