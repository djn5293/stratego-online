import express from "express";
import {
  acceptInvite,
  getReceivedInvites,
  getSentInvites,
  rejectInvite,
  sendInvite,
} from "../business/invites.ts";
import { authenticatePlayer } from "./auth.ts";

const inviteRouter = express.Router();

/** Require an authenticated player and return its session player ID. */
// function requirePlayer(req: express.Request, res: express.Response): number | undefined {
//   const playerId = req.session.playerId;
//   if (!playerId) {
//     res.status(401).json({ error: "Not authenticated." });
//     return undefined;
//   }
//   return playerId;
// }

/** Parse a positive integer used in route parameters. */
function parseInteger(value: unknown): number | undefined {
  const parsed = typeof value === "string" ? Number(value) : value;
  if (typeof parsed !== "number" || !Number.isInteger(parsed) || parsed < 0) return undefined;
  return parsed;
}

// Send a challenge: POST /invites/:recipient/send
inviteRouter.post("/invites/:recipient/send", async (req, res, next) => {
  const senderId = authenticatePlayer(req, res);
  if (senderId === undefined) return;

  const recipientId = parseInteger(req.params.recipient);
  if (recipientId === undefined) {
    return res.status(400).json({ error: "A valid recipient ID is required." });
  }

  try {
    const invite = await sendInvite(senderId, recipientId);
    return res.status(201).json({ invite });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "You cannot invite yourself." ||
          error.message === "Both players must exist." ||
          error.message === "A pending invitation already exists between these players.") {
        const status = error.message === "Both players must exist." ? 404 : 409;
        return res.status(status).json({ error: error.message });
      }
    }
    return next(error);
  }
});

// List invitations received by the logged-in player.
// Use ?pending=true to return only pending, unexpired invitations.
inviteRouter.get("/invites/received", async (req, res, next) => {
  const recipientId = authenticatePlayer(req, res);
  if (recipientId === undefined) return;

  try {
    const pendingOnly = req.query.pending === "true";
    const invites = await getReceivedInvites(recipientId, pendingOnly);
    return res.json({ invites });
  } catch (error) {
    return next(error);
  }
});

// List invitations sent by the logged-in player.
// Use ?pending=true to return only pending, unexpired invitations.
inviteRouter.get("/invites/sent", async (req, res, next) => {
  const senderId = authenticatePlayer(req, res);
  if (senderId === undefined) return;

  try {
    const pendingOnly = req.query.pending === "true";
    const invites = await getSentInvites(senderId, pendingOnly);
    // console.log(invites);
    return res.json({ invites });
  } catch (error) {
    return next(error);
  }
});

// Accept a challenge: POST /invites/:invite/accept
inviteRouter.post("/invites/:invite/accept", async (req, res, next) => {
  const recipientId = authenticatePlayer(req, res);
  if (recipientId === undefined) return;

  const inviteId = parseInteger(req.params.invite);
  if (!inviteId) return res.status(400).json({ error: "A valid invitation ID is required." });

  try {
    const result = await acceptInvite(inviteId, recipientId);
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof Error) {
      const statuses = new Map<string, number>([
        ["Invitation not found.", 404],
        ["You are not the recipient of this invitation.", 403],
        ["Invitation has already been resolved.", 409],
        ["Invitation has expired.", 410],
      ]);
      const status = statuses.get(error.message);
      if (status) return res.status(status).json({ error: error.message });
    }
    return next(error);
  }
});

// Reject a challenge: PUT /invites/:invite/reject
inviteRouter.put("/invites/:invite/reject", async (req, res, next) => {
  const recipientId = authenticatePlayer(req, res);
  if (recipientId === undefined) return;

  const inviteId = parseInteger(req.params.invite);
  if (!inviteId) return res.status(400).json({ error: "A valid invitation ID is required." });

  try {
    const invite = await rejectInvite(inviteId, recipientId);
    return res.status(200).json({ invite });
  } catch (error) {
    if (error instanceof Error) {
      const statuses = new Map<string, number>([
        ["Invitation not found.", 404],
        ["You are not the recipient of this invitation.", 403],
        ["Invitation has already been resolved.", 409],
      ]);
      const status = statuses.get(error.message);
      if (status) return res.status(status).json({ error: error.message });
    }
    return next(error);
  }
});

export default inviteRouter;