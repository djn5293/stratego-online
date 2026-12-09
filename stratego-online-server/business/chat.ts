// import type { Pool } from "pg";
import type { Server } from "ws";
import { pool } from "../index.ts";
import type { RoomDescriptor, RoomKey, ServerMessage } from "./chatProtocols.ts";
import sanitizeString from "./sanitizer.ts";

/** Resolve a requested room to its server-owned key after checking access. */
export async function authorizeRoom(
	room: RoomDescriptor,
	playerId: number,
): Promise<RoomKey> {
	if (room.type === "lobby") return "lobby:global";

	if (room.type === "game") {
		const result = await pool.query<{ id: number }>(
			`SELECT "id" FROM "games"
			 WHERE "id" = $1 AND ("p1_id" = $2 OR "p2_id" = $2)`,
			[room.id, playerId],
		);
		if (!result.rows[0]) throw new Error("You are not a participant in this game.");
		return `game:${room.id}`;
	}

	if (room.id === playerId) throw new Error("You cannot open a direct room with yourself.");
	const player = await pool.query<{ id: number }>(
		`SELECT "id" FROM "players" WHERE "id" = $1`,
		[room.id],
	);
	if (!player.rows[0]) throw new Error("Player not found.");

	const firstPlayerId = Math.min(playerId, room.id);
	const secondPlayerId = Math.max(playerId, room.id);
	return `player:${firstPlayerId}:${secondPlayerId}`;
}

interface InsertedMessage {
    id: number;
	sender_id: number;
	sent: Date | string;
	content: string;
}

function toServerMessage(
    row: InsertedMessage,
    room: RoomKey,
): Extract<ServerMessage, { type: "msg" }> {
    return {
        type: "msg",
        id: row.id,
        room: room,
        sender: row.sender_id,
        sent: toSentAt(row.sent),
        content: row.content
    }
}

function toSentAt(value: Date | string): string {
	if (value instanceof Date) return value.toISOString();
	return `${value}T00:00:00.000Z`;
}

/** Persist a message in the table corresponding to its authorized room. */
export async function saveChatMessage(
	room: RoomDescriptor,
	roomKey: RoomKey,
	senderId: number,
	content: string,
): Promise<ServerMessage> {
    const cleanedContent = sanitizeString(content);
    if (!cleanedContent || cleanedContent.length > 128) {
        throw new Error("Messages must contain 1 to 128 characters.");
    }

    let result;
    if (room.type === "lobby") {
        result = await pool.query<InsertedMessage>(
            `INSERT INTO "lobby_messages" ("sender_id", "content")
                VALUES ($1, $2)
                RETURNING "id", "sender_id", "sent" AS "sent", "content"`,
            [senderId, cleanedContent],
        );
    } else if (room.type === "game") {
        result = await pool.query<InsertedMessage>(
            `INSERT INTO "game_messages" ("sender_id", "game_id", "content")
                VALUES ($1, $2, $3)
                RETURNING "id", "sender_id", "date_sent" AS "sent", "content"`,
            [senderId, room.id, cleanedContent],
        );
    } else if (room.type === "player"){
        result = await pool.query<InsertedMessage>(
            `INSERT INTO "direct_messages" ("sender_id", "recipient_id", "content")
                VALUES ($1, $2, $3)
                RETURNING "id", "sender_id", "date_sent" AS "sent", "content"`,
            [senderId, room.id, cleanedContent],
        );
    } else {
        throw new Error(`Room type does not exist`);
    }

    const savedMessage = result.rows[0];
    if (!savedMessage) throw new Error("Could not save chat message.");

    return {
        type: "msg",
        id: savedMessage.id,
        room: roomKey,
        sender: savedMessage.sender_id,
        sent: toSentAt(savedMessage.sent),
        content: savedMessage.content,
    } satisfies Extract<ServerMessage, { type: "msg" }>;
}

/**
 * Get all chat messages sent in a room.
 * @param room 
 * @param roomKey 
 * @returns 
 */
export async function getChatMessages(
    room: RoomDescriptor,
    roomKey: RoomKey,
	playerId: number,
): Promise<Extract<ServerMessage, { type: "msg" }>[]> {
    let result;

    if(room.type === "lobby"){
        result = await pool.query<InsertedMessage>(
            `
            WITH tmp_msgs AS (
            SELECT "id", "sender_id", "content", "sent"
            FROM "lobby_messages"
            ORDER BY "sent" DESC, "id" DESC
            LIMIT 100)
            SELECT *
            FROM tmp_msgs
            ORDER BY "sent" ASC, "id" ASC`
        )
    } else if (room.type === "game"){
        result = await pool.query<InsertedMessage>(
            `SELECT "id", "sender_id", "content", "date_sent" AS "sent"
            FROM "game_messages"
            WHERE "game_id" = $1
            ORDER BY "date_sent", "id"`,
        [room.id]);
    } else if (room.type === "player"){
        result = await pool.query<InsertedMessage>(
            `SELECT "id", "sender_id", "content", "date_sent" AS "sent"
            FROM "direct_messages"
            WHERE ("sender_id" = $1 AND "recipient_id" = $2)
               OR ("sender_id" = $2 AND "recipient_id" = $1)
            ORDER BY "date_sent", "id"`,
        [playerId, room.id]);
    } else {
        throw new Error(`Room type does not exist`);
    }

    const res = result.rows.reverse().map((row) => {return toServerMessage(row, roomKey)});

    return res;
}