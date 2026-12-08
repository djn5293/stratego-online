import api from "./api";

/** Get the current board and pieces. */
export async function getGame(gameId: number) {
  const response = await api.get(`/game/${gameId}`);
  return response.data;
}

/** Get whose turn it is. */
export async function getTurn(gameId: number) {
  const response = await api.get(`/game/${gameId}/turn`);
  return response.data;
}

/** Move or attack with a piece. */
export async function movePiece(gameId: number, pieceId: number, posX: number, posY: number) {
  const response = await api.put(`/game/${gameId}/${pieceId}/move`, { posX, posY });
  return response.data;
}

/** Place one piece freely within the player's setup zone. */
export async function placePiece(gameId: number, pieceId: number, posX: number, posY: number) {
  const response = await api.put(`/game/${gameId}/${pieceId}/place`, { posX, posY });
  return response.data;
}

/** Temporarily remove one piece from the board during setup. */
export async function holdPiece(gameId: number, pieceId: number) {
  const response = await api.put(`/game/${gameId}/${pieceId}/hold`);
  return response.data;
}

/** Confirm that this player has completed setup. */
export async function confirmSetup(gameId: number) {
  const response = await api.post(`/game/${gameId}/confirm`);
  return response.data;
}

/** Get all games you are currently in */
export async function getMyGames() {
  const response = await api.get("/my-games");
  return response.data;
}

/** Forfeit a game */
export async function forfeit(gameId: number) {
  const response = await api.put(`/game/${gameId}/forfeit`);
  return response.data;
}
