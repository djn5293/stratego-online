<script setup lang="ts">
import { onMounted, ref } from "vue";
import { getPlayers } from "@/services/auth";
import { sendInvite } from "@/services/invites";
import { errAsError, translateErrMsg } from "@/services/error";

interface PublicPlayer {
  id: number;
  username: string;
}

const players = ref<PublicPlayer[]>([]);
const loading = ref(true);
const message = ref("");
// Error state is always an Error instance or null.
const error = ref<Error | null>(null);

// Load all public player records so the user can choose a recipient.
async function loadPlayers() {
  loading.value = true;
  error.value = null;

  try {
    const response = await getPlayers();
    players.value = response.players ?? [];
  } catch (err) {
    error.value = errAsError(err, "Could not load players.");
  } finally {
    loading.value = false;
  }
}

// Send a challenge to the selected recipient.
async function invitePlayer(recipientId: number) {
  message.value = "";
  error.value = null;

  try {
    await sendInvite(recipientId);
    message.value = "Invitation sent.";
  } catch (err) {
    error.value = errAsError(err, "Could not send invitation.");
  }
}

onMounted(loadPlayers);
</script>

<template>
  <main class="card">
    <h1>Invite a Player</h1>

    <p v-if="loading">Loading players...</p>
    <p v-if="message" class="success">{{ message }}</p>
    <p v-if="error" class="error">{{ translateErrMsg(error) }}</p>

    <table v-if="!loading" class="item-list">
      <tr v-for="player in players" :key="player.id" class="item-row">
        <td><strong>{{ player.username }}</strong></td>
        <td><button type="button" @click="invitePlayer(player.id)">Invite</button></td>
      </tr>
    </table>

    <p v-if="!loading && players.length === 0">No other players are available.</p>
  </main>
</template>
