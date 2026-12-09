<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { login, signUp } from "@/services/auth";
import { useMeStore } from "@/stores/me";
import { errAsError, translateErrMsg } from "@/services/error";


const router = useRouter();
const newUser = ref({ username: "", password: "", confirmation: "" });
// Browser-visible failures are represented as Error or null.
const error = ref<Error | null>(null);
const submitting = ref(false);

const meStore = useMeStore();


// Confirm the two passwords match before creating the account.
async function handleSubmit() {
  error.value = null;


  if (newUser.value.password !== newUser.value.confirmation) {
    error.value = new Error("Passwords do not match.");
    return;
  }


  submitting.value = true;
  try {
    const response = await signUp({
      username: newUser.value.username,
      password: newUser.value.password,
    });

    await login({username: response.username, password: newUser.value.password});
    meStore.setUser(response.user);
    // await router.push({ name: "login" });

    //return the route that initially required authentication
    const redirect = router.currentRoute.value.query.redirect;
    await router.push(typeof redirect === "string" ? redirect : { name: "invites" });
  } catch (err) {
    error.value = errAsError(err, "Signup failed.");
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main class="card">
    <h1>Sign Up</h1>
    <form class="form" @submit.prevent="handleSubmit">
      <label>
        Username
        <input v-model="newUser.username" name="username" type="text" required />
      </label>
      <label>
        Password
        <input v-model="newUser.password" name="password" type="password" required />
      </label>
      <label>
        Confirm password
        <input v-model="newUser.confirmation" name="password-confirm" type="password" required />
      </label>
      <p v-if="error" class="error">{{ translateErrMsg(error) }}</p>
      <button type="submit" :disabled="submitting">
        {{ submitting ? "Creating account..." : "Sign Up" }}
      </button>
    </form>
  </main>
</template>
