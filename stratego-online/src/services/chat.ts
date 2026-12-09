import api from "./api";

export type RoomDescriptor =
    | { type: "lobby" }
    | { type: "game"; id: number }
    | { type: "player"; id: number };

export type RoomKey =
    | "lobby:global"
    | `game:${number}`
    | `player:${number}:${number}`;

export type ClientMessage =
    | {type: "join"; room: RoomDescriptor}
    | {type: "msg"; room: RoomDescriptor; content: string};

export type ServerMessage =
    | {type: "welcome"; clientId: string}
    | {type: "joined"; room: RoomKey; descriptor: RoomDescriptor}
    | {type: "history"; room: RoomKey; messages: ChatMessage[]}
    | {type: "msg"; id: number; room: RoomKey; sender: number; sent: string; content: string}
    | {type: "error"; message: string}

export interface ChatMessage {
  id: number;
  type: "msg";
  room: RoomKey;
  sender: number;
  sent: string;
  content: string;
}

export type RoomUpdate =
  | {type: "history"; messages: ChatMessage[]}
  | {type: "message"; message: ChatMessage}
  | {type: "error"; message: string};

let socket: WebSocket | null = null;
const joinedRooms = new Map<string, RoomDescriptor>();
const roomListeners = new Map<string, Set<(update: RoomUpdate) => void>>();
const roomKeyToIdentity = new Map<RoomKey, string>();

function roomIdentity(room: RoomDescriptor): string {
  return room.type === "lobby" ? "lobby" : `${room.type}:${room.id}`;
}

function sendJoin(room: RoomDescriptor, connection: WebSocket): void {
  if (connection.readyState === WebSocket.OPEN) {
      connection.send(JSON.stringify({ type: "join", room } satisfies ClientMessage));
  }
}

function sendMsg(room: RoomDescriptor, content: string, connection: WebSocket): boolean {
  if (connection.readyState !== WebSocket.OPEN) return false;
  connection.send(JSON.stringify({ type: "msg", room, content } satisfies ClientMessage));
  return true;
}

function dispatchServerMessage(message: ServerMessage): void {
  if (message.type === "joined") {
    roomKeyToIdentity.set(message.room, roomIdentity(message.descriptor));
    return;
  }

  if (message.type === "history") {
    const identity = roomKeyToIdentity.get(message.room);
    if (!identity) return;
    for (const listener of roomListeners.get(identity) ?? []) {
      listener({ type: "history", messages: message.messages });
    }
    return;
  }

  if (message.type === "msg") {
    const identity = roomKeyToIdentity.get(message.room);
    if (!identity) return;
    for (const listener of roomListeners.get(identity) ?? []) {
      listener({ type: "message", message });
    }
    return;
  }

  if (message.type === "error") {
    for (const listeners of roomListeners.values()) {
      for (const listener of listeners) listener({ type: "error", message: message.message });
    }
  }
}

function receiveMessage(event: MessageEvent<string>): void {
  try {
    dispatchServerMessage(JSON.parse(event.data) as ServerMessage);
  } catch {
    for (const listeners of roomListeners.values()) {
      for (const listener of listeners) {
        listener({ type: "error", message: "Received invalid data from chat server." });
      }
    }
  }
}

function chatSocketUrl(): URL {
  // api.defaults.baseURL may be a relative path such as "/api", which is not a valid
  // URL base. Resolve it against the page origin so it works for relative and absolute values.
  const base = new URL(api.defaults.baseURL ?? "/", window.location.origin);
  const url = new URL(`${base.pathname.replace(/\/$/, "")}/chat`, base.origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url;
}

/** Open the authenticated chat socket, reusing an existing open or connecting socket. */
export function connectChat(): WebSocket | null {
  if (typeof WebSocket === "undefined") return null;
  if (socket && (socket.readyState === WebSocket.CONNECTING || socket.readyState === WebSocket.OPEN)) {
      return socket;
  }

  const connection = new WebSocket(chatSocketUrl());
  socket = connection;
  connection.addEventListener("message", receiveMessage);
  connection.addEventListener("open", () => {
      if (socket !== connection) return;
      for (const room of joinedRooms.values()) sendJoin(room, connection);
  });
  connection.addEventListener("close", () => {
      if (socket === connection) socket = null;
  });
  return connection;
}

/** Close the current socket and clear the shared connection reference. */
export function disconnectChat(): void {
  const connection = socket;
  socket = null;
  joinedRooms.clear();
  roomListeners.clear();
  roomKeyToIdentity.clear();
  connection?.close(1000, "User session ended");
}

/** Request room membership, queueing it until the authenticated socket is open. */
export function joinRoom(room: RoomDescriptor): boolean {
  joinedRooms.set(roomIdentity(room), room);
  console.log("Room joined");
  const connection = socket ?? connectChat();
  if (!connection) return false;
  if (connection.readyState === WebSocket.OPEN) {
      sendJoin(room, connection);
      return true;
  }
  return connection.readyState === WebSocket.CONNECTING;
}

/** Subscribe to one room's history/live events and join it on the shared socket. */
export function subscribeToRoom(
  room: RoomDescriptor,
  listener: (update: RoomUpdate) => void,
): () => void {
  const identity = roomIdentity(room);
  let listeners = roomListeners.get(identity);
  if (!listeners) {
    listeners = new Set();
    roomListeners.set(identity, listeners);
  }
  listeners.add(listener);
  joinRoom(room);

  return () => {
    listeners?.delete(listener);
    if (listeners?.size === 0) {
      roomListeners.delete(identity);
      joinedRooms.delete(identity);
      for (const [roomKey, roomIdentityValue] of roomKeyToIdentity) {
        if (roomIdentityValue === identity) roomKeyToIdentity.delete(roomKey);
      }
    }
  };
}

/**
 * Request to send a message.
 * @param room
 * @param content
 * @returns
 */
export function deliverMessage(room: RoomDescriptor, content: string): boolean {
  const normalizedContent = content.trim();
  if (!normalizedContent || normalizedContent.length > 128) return false;
  if (!joinedRooms.has(roomIdentity(room))) return false;
  if (!socket) return false;

  return sendMsg(room, normalizedContent, socket);
}
