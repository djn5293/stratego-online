<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import {
  acceptInvite,
  getReceivedInvites,
  getSentInvites,
  rejectInvite,
} from "@/services/invites";
// import { getPlayer } from "@/services/auth";
import UsernameDisplayView from "@/components/UsernameDisplayView.vue";
import { errAsError, translateErrMsg } from "@/services/error";

interface Invite {
  id: number;
  senderId: number;
  recipientId: number;
  status: "pending" | "accepted" | "rejected";
}

const router = useRouter();
const received = ref<Invite[]>([]);
const sent = ref<Invite[]>([]);
const loading = ref(true);
// Error state is always an Error instance or null.
const error = ref<Error | null>(null);

// Load both directions of the invitation relationship on one page.
async function loadInvites() {
  loading.value = true;
  error.value = null;

  try {
    // Invites addressed to this account.
    const receivedResponse = await getReceivedInvites(true);
    // Invitations created by this account.
    const sentResponse = await getSentInvites(true);
    received.value = receivedResponse.invites ?? [];
    sent.value = sentResponse.invites ?? [];
    console.log(sent.value);
  } catch (err) {
    error.value = errAsError(err, "Could not load invitations.");
  } finally {
    loading.value = false;
  }
}

async function accept(inviteId: number) {
  try {
    const response = await acceptInvite(inviteId);
    await loadInvites();
    const gameId = response.game?.id;
    if (gameId) await router.push({ name: `game`, params: { id: String(gameId) } });
  } catch (err) {
    error.value = errAsError(err, "Could not accept invitation.");
  }
}

async function reject(inviteId: number) {
  try {
    await rejectInvite(inviteId);
    await loadInvites();
  } catch (err) {
    error.value = errAsError(err, "Could not reject invitation.");
  }
}

onMounted(loadInvites);
</script>

<template>
  <main>
    <h1>Invitations</h1>
    <h2 v-if="loading">Loading invitations...</h2>
    <p v-if="error" class="error">{{ translateErrMsg(error) }}</p>

    <section v-if="!loading">
      <h2>Received</h2>
      <table class="received-invite-list">
        <tr v-for="invite in received" :key="invite.id" class="invite-row">
          <strong>
            From player
            <UsernameDisplayView :user-id="invite.senderId"></UsernameDisplayView>
          </strong>
          <td>
            <button type="button" @click="accept(invite.id)" class="accept-btn">Accept</button>
          </td>
          <td>
            <button type="button" @click="reject(invite.id)" class="reject-btn">Reject</button>
          </td>
        </tr>
      </table>
      <p v-if="received.length === 0">No pending invitations.</p>

      <h2>Sent</h2>
      <table class="sent-invite-list">
        <tr v-for="invite in sent" :key="invite.id" class="invite-row">
          <td><strong>To player {{ invite.recipientId }}</strong></td>
          <td><UsernameDisplayView :user-id="invite.recipientId"></UsernameDisplayView></td>
          <td><span>Pending</span></td>
        </tr>
      </table>
      <p v-if="sent.length === 0">No pending sent invitations.</p>
    </section>
  </main>
</template>
