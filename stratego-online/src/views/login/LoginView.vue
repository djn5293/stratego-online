<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { login } from "@/services/auth";
import { useMeStore } from "@/stores/me";
// import { AxiosError } from "axios";
import { errAsError, translateErrMsg } from "@/services/error";

const router = useRouter();
const user = ref({ username: "", password: "" });
const error = ref<Error | null>(null);
const submitting = ref(false);

const meStore = useMeStore();

// Submit credentials and establish the server-side session.
async function handleSubmit() {
  submitting.value = true;
  error.value = null;

  try {
    const response = await login(user.value);
    meStore.setUser(response.user);

    // Return to the route that originally required authentication.
    const redirect = router.currentRoute.value.query.redirect;
    await router.push(typeof redirect === "string" ? redirect : { name: "invites" });
  } catch (err) {
    // console.log(typeof err);
    error.value = errAsError(err, "Encountered an issue while logging in")
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main class="card">
    <h1>Login</h1>
    <form class="form" @submit.prevent="handleSubmit">
      <label>
        Username
        <input v-model="user.username" name="username" type="text" required />
      </label>
      <label>
        Password
        <input v-model="user.password" name="password" type="password" required />
      </label>
      <p v-if="error" class="error">{{ translateErrMsg(error) }}</p>
      <button type="submit" :disabled="submitting">
        {{ submitting ? "Logging in..." : "Login" }}
      </button>
      <RouterLink :to="{ name: 'signup' }">Create an account</RouterLink>
    </form>
  </main>
</template>
