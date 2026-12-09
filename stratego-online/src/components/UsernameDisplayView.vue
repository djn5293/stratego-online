<script setup lang="ts">
import { getPlayer } from '@/services/auth';
import { errAsError, translateErrMsg } from '@/services/error';
import { ref, onMounted } from 'vue';
/**
 * This is a helper component used to load the username of a provided id.
 * Used when I have to load the usernames of specific users in a v-for.
 */

const props = defineProps<
  {userId: number}
>();

interface Player {
  id: number,
  username: string
}

const user = ref<Player>();
const loading = ref(true);
const error = ref<Error | null>(null);

async function loadUser() {
  loading.value = true;
  error.value = null;

  try {
    const response = await getPlayer(props.userId);
    user.value = response.user;
  } catch (err) {
    error.value = errAsError(err, "Could not load username.")
  } finally {
    loading.value = false;
  }
}

onMounted(loadUser);
</script>
<template>
  <span v-if="loading">LOADING USERNAME</span>
  <span v-else-if="error" class="error">{{ translateErrMsg(error) }}</span>
  <span v-else-if="user && !loading">{{ user.username }}</span>
  <span v-else>Could not load username.</span>
</template>

