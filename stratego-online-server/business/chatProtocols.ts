export type RoomKey = 
    | "lobby:global"
    | `game:${number}`
    | `player:${number}:${number}`;

export type RoomDescriptor =
    | { type: "lobby" }
    | { type: "game"; id: number }
    | { type: "player"; id: number };

export type ClientMessage = 
    | {type: "join"; room: RoomDescriptor}
    | {type: "msg"; room: RoomDescriptor; content: string};

export type ServerMessage = 
    | {type: "welcome"; clientId: string}
    | {type: "joined"; room: RoomKey; descriptor: RoomDescriptor}
    | {type: "history"; room: RoomKey; messages: Extract<ServerMessage, {type: "msg"}>[]}
    | {type: "msg"; id: number; room: RoomKey; sender: number; sent: string; content: string}
    | {type: "error"; message: string}

/**
 * Determines if a value passed in is a RoomDescriptor
 * @param value 
 * @returns 
 */
function isRoomDescriptor(value: unknown): value is RoomDescriptor {
    if (typeof value !== "object" || value === null || !("type" in value)) return false;

    const room = value as Record<string, unknown>;
    if (room.type === "lobby") return true;
    if (room.type !== "game" && room.type !== "player") return false;
    return typeof room.id === "number"
        && Number.isSafeInteger(room.id)
        && (room.type === "game" ? room.id >= 0 : room.id > 0);
}

/**
 * Determines if a value passed in is a client message.
 */
export function isClientMessage(value: unknown): value is ClientMessage {
    if (typeof value !== "object" || value === null || !("type" in value)) return false;

    const message = value as Record<string, unknown>;
    if (message.type === "join") return isRoomDescriptor(message.room);
    if (message.type !== "msg" || !isRoomDescriptor(message.room)) return false;

    return typeof message.content === "string"
        && message.content.trim().length > 0
        && message.content.length <= 128;
}