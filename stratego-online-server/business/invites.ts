import type { QueryResultRow } from "pg";
import { pool } from "../index.ts";
import { newGame, type PublicGame } from "./game.ts";

/** Database representation of an invitation. */
export interface InviteRow extends QueryResultRow {
  id: number;
  sender_id: number;
  recipient_id: number;
  creation_date: Date;
  expiration_date: Date;
  accepted: boolean | null;
}

/** Public invitation shape returned to the service layer. */
export interface PublicInvite {
  id: number;
  senderId: number;
  recipientId: number;
  creationDate: Date;
  expirationDate: Date;
  status: "pending" | "accepted" | "rejected";
}

/** Convert nullable database status to a client-friendly status. */
function toPublicInvite(row: InviteRow): PublicInvite {
  const status = row.accepted === null
    ? "pending"
    : row.accepted
      ? "accepted"
      : "rejected";

  return {
    id: row.id,
    senderId: row.sender_id,
    recipientId: row.recipient_id,
    creationDate: row.creation_date,
    expirationDate: row.expiration_date,
    status,
  };
}

export interface AcceptedInviteResult {
  invite: PublicInvite;
  game: PublicGame;
}

/**
 * Send a challenge invitation.
 * @param senderId - Logged-in player sending the invitation.
 * @param recipientId - Player who should receive the invitation.
 */
export async function sendInvite(senderId: number, recipientId: number): Promise<PublicInvite> {
  if (!Number.isInteger(senderId) || !Number.isInteger(recipientId)) {
    throw new Error("Invalid player ID.");
  }
  if (senderId === recipientId) {
    throw new Error("You cannot invite yourself.");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Verify that both players exist before creating a foreign-key reference.
    const players = await client.query<{ id: number }>(
      `SELECT "id" FROM "players" WHERE "id" = ANY($1::int[])`,
      [[senderId, recipientId]],
    );
    if (players.rowCount !== 2) {
      throw new Error("Both players must exist.");
    }

    // Do not allow duplicate pending challenges between the same two players.
    const existing = await client.query<{ id: number }>(
      `SELECT "id" FROM "invitations"
       WHERE "accepted" IS NULL
         AND "expiration_date" >= now()
         AND (("sender_id" = $1 AND "recipient_id" = $2)
           OR ("sender_id" = $2 AND "recipient_id" = $1))
       LIMIT 1`,
      [senderId, recipientId],
    );
    if (existing.rows[0]) {
      throw new Error("A pending invitation already exists between these players.");
    }

    // Invitations remain valid for seven days.
    const result = await client.query<InviteRow>(
      `INSERT INTO "invitations"
         ("sender_id", "recipient_id", "expiration_date", "accepted")
       VALUES ($1, $2, now() + interval '7 days', NULL)
       RETURNING "id", "sender_id", "recipient_id", "creation_date", "expiration_date", "accepted"`,
      [senderId, recipientId],
    );

    const invite = result.rows[0];
    if (!invite) throw new Error("Unable to create invitation.");

    await client.query("COMMIT");
    return toPublicInvite(invite);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Retrieve pending or all invitations received by a player. */
export async function getReceivedInvites(recipientId: number, pendingOnly = false): Promise<PublicInvite[]> {
  const statusFilter = pendingOnly
    ? `AND "accepted" IS NULL AND "expiration_date" >= now()`
    : "";

  const result = await pool.query<InviteRow>(
    `SELECT "id", "sender_id", "recipient_id", "creation_date", "expiration_date", "accepted"
     FROM "invitations"
     WHERE "recipient_id" = $1 ${statusFilter}
     ORDER BY "creation_date" DESC, "id" DESC`,
    [recipientId],
  );

  return result.rows.map(toPublicInvite);
}

/** Retrieve invitations that a player has sent. */
export async function getSentInvites(senderId: number, pendingOnly = false): Promise<PublicInvite[]> {
  const statusFilter = pendingOnly
    ? `AND "accepted" IS NULL AND "expiration_date" >= now()`
    : "";

  const result = await pool.query<InviteRow>(
    `SELECT "id", "sender_id", "recipient_id", "creation_date", "expiration_date", "accepted"
     FROM "invitations"
     WHERE "sender_id" = $1 ${statusFilter}
     ORDER BY "creation_date" DESC, "id" DESC`,
    [senderId],
  );

  const invites = result.rows.map(toPublicInvite);
  // console.log(invites);
  return invites;
}

/**
 * Accept an invitation owned by recipientId.
 * Acceptance marks the challenge and automatically creates the Stratego game.
 */
export async function acceptInvite(inviteId: number, recipientId: number): Promise<AcceptedInviteResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const result = await client.query<InviteRow>(
      `SELECT "id", "sender_id", "recipient_id", "creation_date", "expiration_date", "accepted"
       FROM "invitations"
       WHERE "id" = $1
       FOR UPDATE`,
      [inviteId],
    );
    const invite = result.rows[0];

    if (!invite) throw new Error("Invitation not found.");
    if (invite.recipient_id !== recipientId) throw new Error("You are not the recipient of this invitation.");
    if (invite.accepted !== null) throw new Error("Invitation has already been resolved.");
    if (new Date(invite.expiration_date).getTime() < Date.now()) {
      throw new Error("Invitation has expired.");
    }

    await client.query(
      `UPDATE "invitations" SET "accepted" = true WHERE "id" = $1`,
      [inviteId],
    );

    await client.query("COMMIT");

    // Create the game only after the invitation state has been committed.
    const game = await newGame(invite.sender_id, invite.recipient_id);
    return { invite: toPublicInvite({ ...invite, accepted: true }), game };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Reject an invitation owned by recipientId. */
export async function rejectInvite(inviteId: number, recipientId: number): Promise<PublicInvite> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const result = await client.query<InviteRow>(
      `SELECT "id", "sender_id", "recipient_id", "creation_date", "expiration_date", "accepted"
       FROM "invitations"
       WHERE "id" = $1
       FOR UPDATE`,
      [inviteId],
    );
    const invite = result.rows[0];

    if (!invite) throw new Error("Invitation not found.");
    if (invite.recipient_id !== recipientId) throw new Error("You are not the recipient of this invitation.");
    if (invite.accepted !== null) throw new Error("Invitation has already been resolved.");

    const updated = await client.query<InviteRow>(
      `UPDATE "invitations" SET "accepted" = false WHERE "id" = $1
       RETURNING "id", "sender_id", "recipient_id", "creation_date", "expiration_date", "accepted"`,
      [inviteId],
    );

    await client.query("COMMIT");

    const rejected = updated.rows[0];
    if (!rejected) throw new Error("Unable to reject invitation.");
    return toPublicInvite(rejected);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}