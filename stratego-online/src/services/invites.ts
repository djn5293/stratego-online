import api from "./api";

/** Send a challenge to a player. */
export async function sendInvite(recipientId: number) {
  const response = await api.post(`/invites/${recipientId}/send`);
  return response.data;
}

/** Load invitations received by the logged-in player. */
export async function getReceivedInvites(pendingOnly = false) {
  const response = await api.get("/invites/received", {
    params: pendingOnly ? { pending: "true" } : undefined,
  });
  return response.data;
}

/** Load invitations sent by the logged-in player. */
export async function getSentInvites(pendingOnly = false) {
  const response = await api.get("/invites/sent", {
    params: pendingOnly ? { pending: "true" } : undefined,
  });
  return response.data;
}

/** Accept an invitation and create a game. */
export async function acceptInvite(inviteId: number) {
  const response = await api.post(`/invites/${inviteId}/accept`);
  return response.data;
}

/** Reject an invitation. */
export async function rejectInvite(inviteId: number) {
  const response = await api.put(`/invites/${inviteId}/reject`);
  return response.data;
}
