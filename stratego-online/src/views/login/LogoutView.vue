<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { logout } from "@/services/auth";
import { useMeStore } from "@/stores/me";
import { errAsError, translateErrMsg } from "@/services/error";

const router = useRouter();
// Browser-visible failures are represented as Error or null.
const error = ref<Error | null>(null);
const submitting = ref(false);
const meStore = useMeStore();

// Call the backend first, then return to login after the session is destroyed.
async function handleLogout() {
  submitting.value = true;
  error.value = null;

  try {
    await logout();
    // Remove stale username/session state before navigating to login.
    meStore.clear();
    await router.push({ name: "login" });
  } catch (err) {
    error.value = errAsError(err, "Logout failed.");
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main class="card">
    <h1>Log Out</h1>
    <p>Are you sure you want to log out?</p>
    <p v-if="error" class="error">{{ translateErrMsg(error) }}</p>
    <form class="form" @submit.prevent="handleLogout">
      <button type="submit" :disabled="submitting">
        {{ submitting ? "Logging out..." : "Log Out" }}
      </button>
      <RouterLink :to="{ name: 'home' }">Cancel</RouterLink>
    </form>
  </main>
</template>
