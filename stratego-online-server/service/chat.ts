// import type { Pool } from "pg";
import { WebSocket } from "ws";
import type { RoomDescriptor, RoomKey, ServerMessage } from "../business/chatProtocols.ts";
import { authorizeRoom, getChatMessages, saveChatMessage } from "../business/chat.ts";

export interface ChatClientState {
  id: string;
  playerId: number;
  rooms: Set<RoomKey>;
  isAlive: boolean;
}

export type ChatRoomRegistry = Map<RoomKey, Set<WebSocket>>;

/** Authorize and register one socket as a member of a requested room. */
export async function joinRoom(
  rooms: ChatRoomRegistry,
  socket: WebSocket,
  state: ChatClientState,
  descriptor: RoomDescriptor,
): Promise<RoomKey> {
  const roomKey = await authorizeRoom(descriptor, state.playerId);
  let members = rooms.get(roomKey);
  if (!members) {
    members = new Set<WebSocket>();
    rooms.set(roomKey, members);
  }

  members.add(socket);
  state.rooms.add(roomKey);
  return roomKey;
}

/** Remove a disconnected socket from all rooms it previously joined. */
export function leaveAllRooms(
  rooms: ChatRoomRegistry,
  socket: WebSocket,
  state: ChatClientState,
): void {
  for (const roomKey of state.rooms) {
    const members = rooms.get(roomKey);
    members?.delete(socket);
    if (members?.size === 0) rooms.delete(roomKey);
  }
  state.rooms.clear();
}

/** Persist an authorized room message and broadcast it to current room members. */
export async function sendClientMessage(
  rooms: ChatRoomRegistry,
  socket: WebSocket,
  state: ChatClientState,
  room: RoomDescriptor,
  content: string,
): Promise<void> {
  const roomKey = await authorizeRoom(room, state.playerId);
  if (!state.rooms.has(roomKey)) {
    throw new Error("Join the room before sending messages.");
  }

  const savedMessage = await saveChatMessage(room, roomKey, state.playerId, content);
  for (const recipient of rooms.get(roomKey) ?? []) {
    if (recipient.readyState === WebSocket.OPEN) {
      recipient.send(JSON.stringify(savedMessage));
    }
  }
}

export async function getMessages(
    rooms: ChatRoomRegistry,
    state: ChatClientState,
    room: RoomDescriptor,
): Promise<Extract<ServerMessage, { type: "msg" }>[]> {
    const roomKey = await authorizeRoom(room, state.playerId);
    if(!state.rooms.has(roomKey)){
        throw new Error("You cannot read messages from rooms you are not a part of.");
    }

    const messages = await getChatMessages(room, roomKey, state.playerId);
    return messages;
}