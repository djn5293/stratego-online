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
    console.log("Player ID: ", props.userId);
    const response = await getPlayer(props.userId);
    // console.log(response);
    user.value = response.user;
    // console.log(user.value?.username);
  } catch (err) {
    error.value = errAsError(err, "Could not load username.")
  } finally {
    loading.value = false;
  }
}

function getUsername(){
  if(user.value){
    return user.value.username
  } else {
    return "Username could not be loaded."
  }
}

onMounted(loadUser);
// onUpdated(loadUser);
</script>
<template>
  <span v-if="loading">LOADING USERNAME</span>
  <span v-else-if="error" class="error">{{ translateErrMsg(error) }}</span>
  <span v-else-if="!loading">{{ getUsername() }}</span>
  <!-- <span>{{ user?.username }}</span> -->
</template>

