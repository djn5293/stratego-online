import type { Pool, PoolClient, QueryResultRow } from "pg";
import { pool } from "../index.ts";

// A 10-by-10 Stratego board with two 4x10 starting zones and two lake regions.
export const BOARD_WIDTH = 10;
export const BOARD_HEIGHT = 10;

// Rank values: Bomb and Flag are immobile; larger ranks defeat smaller ranks.
export const PIECE_RANKS = {
  FLAG: 0,
  SPY: 1,
  SCOUT: 2,
  MINER: 3,
  SERGEANT: 4,
  LIEUTENANT: 5,
  CAPTAIN: 6,
  MAJOR: 7,
  COLONEL: 8,
  GENERAL: 9,
  MARSHAL: 10,
  BOMB: 11,
} as const;

export interface GameRow extends QueryResultRow {
  id: number;
  p1_id: number;
  p2_id: number;
  creation_date: Date;
  gameover: Date | null;
  p1_turn: boolean;
  p1_ready: boolean;
  p2_ready: boolean;
  victor: number | null;
  victory_condition: string | null;
}

export interface PieceRow extends QueryResultRow {
  id: number;
  game_id: number;
  allegiance: number;
  value: number;
  posX: number;
  posY: number;
  held: boolean;
}

export interface PublicPiece extends Omit<PieceRow, "value"> {
  value: number | null;
}

export interface PublicGame {
  id: number;
  creationDate: string;
  playerOneId: number;
  playerTwoId: number;
  gameOver: boolean;
  phase: "setup" | "playing";
  playerOneReady: boolean;
  playerTwoReady: boolean;
  currentPlayerId: number;
  victor: number | null;
  victoryCondition: string | null;
  pieces: PublicPiece[];
}

/**
 * 
 * @param row 
 * @param pieces 
 * @returns 
 */
function toPublicGame(row: GameRow, pieces?: PublicPiece[] | null | undefined): PublicGame {
  //convert from null to a boolean
  const status = row.gameover != null;
  const phase = row.p1_ready && row.p2_ready ? "playing" : "setup";
  const currentTurn = row.p1_turn ? row.p1_id : row.p2_id;
  return {
  id: row.id,
  creationDate: row.creation_date.toISOString(),
  playerOneId: row.p1_id,
  playerTwoId: row.p2_id,
  gameOver: status,
  phase: phase,
  playerOneReady: row.p1_ready,
  playerTwoReady: row.p2_ready,
  currentPlayerId: currentTurn,
  victor: row.victor,
  victoryCondition: row.victory_condition,
  pieces: pieces ? pieces : []
  }
}//toPublicGame

const LAKES = new Set(["2,4", "3,4", "6,4", "7,4", "2,5", "3,5", "6,5", "7,5"]);

function isLake(x: number, y: number): boolean {
  return LAKES.has(`${x},${y}`);
} //isLake

/**
 * Creates an array of all material a player begins with
 * @returns 
 */
function createMaterialArray(): number[] {
  return [
    PIECE_RANKS.FLAG,
    ...Array(6).fill(PIECE_RANKS.BOMB), //grant 6 bombs
    PIECE_RANKS.SPY, //grant 1 spy
    ...Array(8).fill(PIECE_RANKS.SCOUT), //8 scouts
    ...Array(5).fill(PIECE_RANKS.MINER), //5 miners
    ...Array(4).fill(PIECE_RANKS.SERGEANT), //4 sergeants
    ...Array(4).fill(PIECE_RANKS.LIEUTENANT), //4 lieutenants
    ...Array(4).fill(PIECE_RANKS.CAPTAIN), //4 captains
    ...Array(3).fill(PIECE_RANKS.MAJOR), //3 majors
    ...Array(2).fill(PIECE_RANKS.COLONEL), //2 colonels
    PIECE_RANKS.GENERAL, //1 general
    PIECE_RANKS.MARSHAL, //1 marshal
  ];
} //ranksForOnePlayer

// Pool and PoolClient share the query interface used by read operations.
/**
 * 
 * @param gameId - id of the game to get
 * @param client - 
 * @returns 
 */
async function getGameRow(
  gameId: number,
  client: Pool | PoolClient = pool,
  forUpdate = false,
): Promise<GameRow | undefined> {
  const result = await client.query<GameRow>(
    `SELECT "id", "p1_id", "p2_id", "creation_date", "gameover", "p1_turn", "p1_ready", "p2_ready", "victor", "victory_condition"
     FROM "games" WHERE "id" = $1${forUpdate ? " FOR UPDATE" : ""}`,
    [gameId],
  );
  return result.rows[0];
}//getGameRow

export async function newGame(playerOneId: number, playerTwoId: number): Promise<PublicGame> {
  if (!Number.isInteger(playerOneId) || !Number.isInteger(playerTwoId)) {
    throw new Error("Invalid player IDs.");
  }
  if (playerOneId === playerTwoId) {
    throw new Error("A player cannot play against themselves.");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const players = await client.query<{ id: number }>(
      `SELECT "id" FROM "players" WHERE "id" = ANY($1::int[])`,
      [[playerOneId, playerTwoId]],
    );
    if (players.rowCount !== 2) throw new Error("Both players must exist.");

    const gameResult = await client.query<GameRow>(
      `INSERT INTO "games" ("p1_id", "p2_id")
       VALUES ($1, $2)
      RETURNING "id", "p1_id", "p2_id", "creation_date", "gameover", "p1_turn", "p1_ready", "p2_ready", "victor", "victory_condition"`,
      [playerOneId, playerTwoId],
    );
    const game = gameResult.rows[0];
    if (!game) throw new Error("Unable to create game.");

    const material = createMaterialArray();
    const pieces: PieceRow[] = [];

    for (let index = 0; index < material.length; index++) {
      const x = index % BOARD_WIDTH;
      const p1Y = 6 + Math.floor(index / BOARD_WIDTH);
      const p2Y = 3 - Math.floor(index / BOARD_WIDTH);

      //grant p1 the necessary material
      const p1Result = await client.query<PieceRow>(
        `INSERT INTO "pieces" ("game_id", "allegiance", "value", "posX", "posY")
         VALUES ($1, $2, $3, $4, $5)
         RETURNING "id", "game_id", "allegiance", "value", "posX", "posY", "held"`,
        [game.id, playerOneId, material[index], x, p1Y],
      );
      //grant p2 the necessary material
      const p2Result = await client.query<PieceRow>(
        `INSERT INTO "pieces" ("game_id", "allegiance", "value", "posX", "posY")
         VALUES ($1, $2, $3, $4, $5)
         RETURNING "id", "game_id", "allegiance", "value", "posX", "posY", "held"`,
        [game.id, playerTwoId, material[index], x, p2Y],
      );

      if (p1Result.rows[0]) pieces.push(p1Result.rows[0]);
      if (p2Result.rows[0]) pieces.push(p2Result.rows[0]);
    }

    await client.query("COMMIT");
    return {
      id: game.id,
      creationDate: game.creation_date.toISOString(),
      playerOneId: game.p1_id,
      playerTwoId: game.p2_id,
      gameOver: false,
      phase: "setup",
      playerOneReady: false,
      playerTwoReady: false,
      currentPlayerId: game.p1_turn ? game.p1_id : game.p2_id,
      victor: null,
      victoryCondition: null,
      pieces: pieces.map((piece) => ({
        ...piece,
        value: piece.allegiance === playerOneId ? piece.value : null,
      })),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
} //newGame

/**
 * Gets information about a game
 * @param gameId - id of the game to get information about
 * @returns 
 */
export async function getGame(
  gameId: number,
  viewerId: number,
  client: Pool | PoolClient = pool,
): Promise<PublicGame> {
  const game = await getGameRow(gameId, client);
  if (!game) throw new Error("Game not found.");
  if (viewerId !== game.p1_id && viewerId !== game.p2_id) {
    throw new Error("You are not a participant in this game.");
  }

  const pieces = await getGamePieces(gameId, viewerId, client);
  return {
    id: game.id,
    creationDate: game.creation_date.toISOString(),
    playerOneId: game.p1_id,
    playerTwoId: game.p2_id,
    gameOver: game.gameover !== null,
    phase: game.p1_ready && game.p2_ready ? "playing" : "setup",
    playerOneReady: game.p1_ready,
    playerTwoReady: game.p2_ready,
    currentPlayerId: game.p1_turn ? game.p1_id : game.p2_id,
    victor: game.victor,
    victoryCondition: game.victory_condition,
    pieces,
  };
} //getGame

/**
 * Get all the pieces within the game.
 * @param gameId 
 * @returns 
 */
export async function getGamePieces(
  gameId: number,
  viewerId: number,
  client: Pool | PoolClient = pool,
): Promise<PublicPiece[]> {
  const result = await client.query<PublicPiece>(
    `SELECT "id", "game_id", "allegiance",
            CASE WHEN "allegiance" = $2 THEN "value" ELSE NULL END AS "value",
            "posX", "posY", "held"
     FROM "pieces" WHERE "game_id" = $1
     ORDER BY "id"`,
    [gameId, viewerId],
  );
  return result.rows;
}//getGamePieces

export async function getMyGamePieces(gameId:number, playerId:number): Promise<PieceRow[]> {
    const result = await pool.query<PieceRow>(
    `SELECT "id", "game_id", "allegiance", "value", "posX", "posY", "held"
        FROM "pieces" WHERE "game_id" = $1 AND "allegiance" = $2
        ORDER BY "id"`,
        [gameId, playerId]
    );
    return result.rows;
}//getMyGamePieces

export async function getTheirGamePieces(gameId:number, playerId:number) {
    
}//getTheirGamePieces

/**
 * Figure out if the current turn matches.
 * @param gameId 
 * @returns 
 */
export async function getTurn(gameId: number): Promise<{ currentPlayerId: number; gameOver: boolean }> {
  const game = await getGameRow(gameId);
  if (!game) throw new Error("Game not found.");
  return {
    currentPlayerId: game.p1_turn ? game.p1_id : game.p2_id,
    gameOver: game.gameover !== null,
  };
}//getTurn

/**
 * Moves a specified piece to the x and y coordinates specified.
 * @param gameId - id of the game to focus on
 * @param playerId - player trying to move the piece
 * @param pieceId - piece that is trying to be moved
 * @param toX - x-coordinate of the location to move to
 * @param toY - y-coordinate of the location to move to.
 * @returns 
 */
export async function movePiece(
  gameId: number,
  playerId: number,
  pieceId: number,
  toX: number,
  toY: number,
): Promise<PublicGame> {
  if (!Number.isInteger(toX) || !Number.isInteger(toY)) throw new Error("Invalid destination.");
  if (toX < 0 || toX >= BOARD_WIDTH || toY < 0 || toY >= BOARD_HEIGHT) {
    throw new Error("Move is outside the board.");
  }
  if (isLake(toX, toY)) throw new Error("Pieces cannot enter a lake.");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    //get the game
    const gameResult = await client.query<GameRow>(
      `SELECT "id", "p1_id", "p2_id", "creation_date", "gameover", "p1_turn", "p1_ready", "p2_ready", "victor", "victory_condition"
       FROM "games" WHERE "id" = $1 FOR UPDATE`,
      [gameId],
    );
    
    const game = gameResult.rows[0];
    if (!game) throw new Error("Game not found.");
    if (game.gameover !== null) throw new Error("Game is over.");
    if (!game.p1_ready || !game.p2_ready) throw new Error("Game is still in setup.");

    //figure out whose turn it is
    const currentPlayerId = game.p1_turn ? game.p1_id : game.p2_id;
    if (playerId !== currentPlayerId) throw new Error("It is not your turn.");

    //get the piece
    const pieceResult = await client.query<PieceRow>(
      `SELECT "id", "game_id", "allegiance", "value", "posX", "posY", "held"
       FROM "pieces" WHERE "id" = $1 AND "game_id" = $2 FOR UPDATE`,
      [pieceId, gameId],
    );
    const piece = pieceResult.rows[0];
    if (!piece) throw new Error("Piece not found.");
    if (piece.allegiance !== playerId) throw new Error("You can only move your own piece.");

    if (piece.value === PIECE_RANKS.FLAG || piece.value === PIECE_RANKS.BOMB) {
      throw new Error("This piece cannot move.");
    }

    const deltaX = toX - piece.posX;
    const deltaY = toY - piece.posY;
    const distanceX = Math.abs(deltaX);
    const distanceY = Math.abs(deltaY);


    if ((distanceX === 0 && distanceY === 0) //if the piece didn't move
        || (distanceX !== 0 && distanceY !== 0) //if the piece moved on both axes
        ) {
      throw new Error("Pieces move in a straight line.");
    }

    //if the piece has a value of 2, it can move more than one space.
    const distance = Math.max(distanceX, distanceY);
    if (piece.value !== PIECE_RANKS.SCOUT && distance !== 1) {
      throw new Error("This piece can only move one space.");
    }

    const stepX = distanceX === 0 ? 0 : Math.sign(deltaX);
    const stepY = distanceY === 0 ? 0 : Math.sign(deltaY);
    let attackerSurvives = true;

    for (let step = 1; step <= distance; step++) {
      const x = piece.posX + stepX * step;
      const y = piece.posY + stepY * step;
      if (isLake(x, y)) throw new Error("Pieces cannot move through or onto lakes.");

      const occupant = await client.query<{ id: number }>(
        `SELECT "id" FROM "pieces"
         WHERE "game_id" = $1 AND "posX" = $2 AND "posY" = $3
         LIMIT 1`,
        [gameId, x, y],
      );

      if (occupant.rows[0]) {
        if (step !== distance) throw new Error("Pieces cannot move through occupied spaces.");

        const defenderResult = await client.query<PieceRow>(
          `SELECT "id", "game_id", "allegiance", "value", "posX", "posY", "held"
           FROM "pieces" WHERE "id" = $1 FOR UPDATE`,
          [occupant.rows[0].id],
        );
        const defender = defenderResult.rows[0];
        if (!defender) throw new Error("Occupied piece not found.");
        if (defender.allegiance === playerId) throw new Error("You cannot capture your own piece.");

        const combatResult = await resolveCombat(client, piece, defender);

        // A losing or tied attacker is deleted during combat. It must not receive
        // a destination position after it has been removed from the database.
        if (!combatResult.attackerSurvives) {
          attackerSurvives = false;
          break;
        }
      }
    }

    // Only a surviving attacker is moved to the destination square.
    if (attackerSurvives) {
      await client.query(
        `UPDATE "pieces" SET "posX" = $1, "posY" = $2 WHERE "id" = $3`,
        [toX, toY, piece.id],
      );
    }

    // Determine whether either player's flag remains on the board.
    // The game ends as soon as a flag is captured, even if the capturer is
    // the only player still holding a flag.
    const remainingFlags = await client.query<{ allegiance: number }>(
      `SELECT "allegiance" FROM "pieces"
       WHERE "game_id" = $1 AND "value" = $2`,
      [gameId, PIECE_RANKS.FLAG],
    );

    const hasPlayerOneFlag = remainingFlags.rows.some((row) => row.allegiance === game.p1_id);
    const hasPlayerTwoFlag = remainingFlags.rows.some((row) => row.allegiance === game.p2_id);
    const gameOver = !hasPlayerOneFlag || !hasPlayerTwoFlag;

    if (gameOver) {
      const victorId = hasPlayerOneFlag ? game.p1_id : game.p2_id;
      await endGame(gameId, victorId, "Flag", playerId, client);
    } else {
      // Alternate the turn only when the game remains active.
      //Additionally, it changes the turn the moment a piece has made a valid move
      await client.query(
        `UPDATE "games" SET "p1_turn" = $1 WHERE "id" = $2`,
        [!game.p1_turn, gameId],
      );
    }

    await client.query("COMMIT");
    return getGame(gameId, playerId);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
} //movePiece

async function resolveCombat(
  client: PoolClient,
  attacker: PieceRow,
  defender: PieceRow,
): Promise<{ attackerSurvives: boolean }> {
  let attackerWins = false;

  // Bombs are defeated only by Miners.
  if (defender.value === PIECE_RANKS.BOMB) {
    attackerWins = attacker.value === PIECE_RANKS.MINER;
  // The Spy uniquely defeats the Marshal.
  } else if (defender.value === PIECE_RANKS.MARSHAL) {
    attackerWins = attacker.value === PIECE_RANKS.SPY;
  // Capturing the Flag ends the game.
  } else if (defender.value === PIECE_RANKS.FLAG) {
    attackerWins = true;
  } else {
    // Otherwise, the higher rank wins. Equal ranks tie.
    attackerWins = attacker.value > defender.value;
  }

  if (attackerWins) {
    await client.query(`DELETE FROM "pieces" WHERE "id" = $1`, [defender.id]);
    return { attackerSurvives: true };
  }

  if (attacker.value === defender.value) {
    await client.query(`DELETE FROM "pieces" WHERE "id" = ANY($1::int[])`, [[attacker.id, defender.id]]);
  } else {
    await client.query(`DELETE FROM "pieces" WHERE "id" = $1`, [attacker.id]);
  }

  return { attackerSurvives: false };
} //resolveCombat

/**
 * Move a piece freely within a player's own setup zone without normal movement rules.
 * Placement is allowed only while the player has not confirmed readiness.
 */
export async function placePiece(
  gameId: number,
  playerId: number,
  pieceId: number,
  toX: number,
  toY: number,
): Promise<PublicGame> {
  if (!Number.isInteger(toX) || !Number.isInteger(toY)) throw new Error("Invalid destination.");
  if (toX < 0 || toX >= BOARD_WIDTH || toY < 0 || toY >= BOARD_HEIGHT) {
    throw new Error("Move is outside the board.");
  }
  if (isLake(toX, toY)) throw new Error("Pieces cannot be placed in a lake.");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const gameResult = await client.query<GameRow>(
      `SELECT "id", "p1_id", "p2_id", "creation_date", "gameover", "p1_turn", "p1_ready", "p2_ready", "victor", "victory_condition"
       FROM "games" WHERE "id" = $1 FOR UPDATE`,
      [gameId],
    );
    const game = gameResult.rows[0];
    if (!game) throw new Error("Game not found.");
    if (game.gameover !== null) throw new Error("Game is over.");

    const isPlayerOne = game.p1_id === playerId;
    const isPlayerTwo = game.p2_id === playerId;
    if (!isPlayerOne && !isPlayerTwo) throw new Error("You are not a participant in this game.");

    // Player one owns the bottom zone; player two owns the top zone.
    if (isPlayerOne && (toY < 6 || toY > 9)) throw new Error("Player one must place pieces on their own side.");
    if (isPlayerTwo && (toY < 0 || toY > 3)) throw new Error("Player two must place pieces on their own side.");

    const ready = isPlayerOne ? game.p1_ready : game.p2_ready;
    if (ready) throw new Error("You have already confirmed your setup.");

    const pieceResult = await client.query<PieceRow>(
      `SELECT "id", "game_id", "allegiance", "value", "posX", "posY", "held"
       FROM "pieces" WHERE "id" = $1 AND "game_id" = $2 FOR UPDATE`,
      [pieceId, gameId],
    );
    const piece = pieceResult.rows[0];
    if (!piece) throw new Error("Piece not found.");
    if (piece.allegiance !== playerId) throw new Error("You can only place your own pieces.");

    const occupant = await client.query<{ id: number }>(
      `SELECT "id" FROM "pieces"
       WHERE "game_id" = $1 AND "posX" = $2 AND "posY" = $3 AND "id" <> $4 AND "held" = false
       LIMIT 1`,
      [gameId, toX, toY, pieceId],
    );
    if (occupant.rows[0]) throw new Error("That setup square is occupied.");

    await client.query(
      `UPDATE "pieces" SET "posX" = $1, "posY" = $2, "held" = false WHERE "id" = $3`,
      [toX, toY, pieceId],
    );

    await client.query("COMMIT");
    return getGame(gameId, playerId);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Hold one own piece outside the board during setup. */
export async function holdPiece(gameId: number, playerId: number, pieceId: number): Promise<PublicGame> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const gameResult = await client.query<GameRow>(
      `SELECT "id", "p1_id", "p2_id", "creation_date", "gameover", "p1_turn", "p1_ready", "p2_ready", "victor", "victory_condition"
       FROM "games" WHERE "id" = $1 FOR UPDATE`,
      [gameId],
    );
    const game = gameResult.rows[0];
    if (!game) throw new Error("Game not found.");
    if (game.gameover !== null) throw new Error("Game is over.");

    const isPlayerOne = game.p1_id === playerId;
    const isPlayerTwo = game.p2_id === playerId;
    if (!isPlayerOne && !isPlayerTwo) throw new Error("You are not a participant in this game.");
    if (isPlayerOne ? game.p1_ready : game.p2_ready) throw new Error("You have already confirmed your setup.");

    const pieceResult = await client.query<PieceRow>(
      `SELECT "id", "game_id", "allegiance", "value", "posX", "posY", "held"
       FROM "pieces" WHERE "id" = $1 AND "game_id" = $2 FOR UPDATE`,
      [pieceId, gameId],
    );
    const piece = pieceResult.rows[0];
    if (!piece) throw new Error("Piece not found.");
    if (piece.allegiance !== playerId) throw new Error("You can only hold your own pieces.");

    await client.query(`UPDATE "pieces" SET "held" = true WHERE "id" = $1`, [pieceId]);
    await client.query("COMMIT");
    return getGame(gameId, playerId);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Confirm setup only after all 40 pieces occupy valid own-side squares. */
export async function confirmSetup(gameId: number, playerId: number): Promise<PublicGame> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const gameResult = await client.query<GameRow>(
      `SELECT "id", "p1_id", "p2_id", "creation_date", "gameover", "p1_turn", "p1_ready", "p2_ready", "victor", "victory_condition"
       FROM "games" WHERE "id" = $1 FOR UPDATE`,
      [gameId],
    );
    const game = gameResult.rows[0];
    if (!game) throw new Error("Game not found.");
    if (game.gameover !== null) throw new Error("Game is over.");

    const isPlayerOne = game.p1_id === playerId;
    const isPlayerTwo = game.p2_id === playerId;
    if (!isPlayerOne && !isPlayerTwo) throw new Error("You are not a participant in this game.");

    const pieces = await client.query<PieceRow>(
      `SELECT "id", "game_id", "allegiance", "value", "posX", "posY", "held"
       FROM "pieces" WHERE "game_id" = $1 AND "allegiance" = $2`,
      [gameId, playerId],
    );

    if (pieces.rowCount !== 40) throw new Error("Your army must contain all 40 pieces.");

    for (const piece of pieces.rows) {
      if (piece.held) throw new Error("Return all held pieces to the board before confirming setup.");
      if (isLake(piece.posX, piece.posY)) throw new Error("A piece cannot remain in a lake.");
      if (isPlayerOne && (piece.posY < 6 || piece.posY > 9)) {
        throw new Error("All pieces must remain on your own side.");
      }
      if (isPlayerTwo && (piece.posY < 0 || piece.posY > 3)) {
        throw new Error("All pieces must remain on your own side.");
      }
    }

    const occupiedSetupSquares = new Set<string>();
    for (const piece of pieces.rows) {
      const square = `${piece.posX},${piece.posY}`;
      if (occupiedSetupSquares.has(square)) throw new Error("Two pieces cannot occupy the same setup square.");
      occupiedSetupSquares.add(square);
    }

    const readyColumn = isPlayerOne ? '"p1_ready"' : '"p2_ready"';
    await client.query(`UPDATE "games" SET ${readyColumn} = true WHERE "id" = $1`, [gameId]);

    await client.query("COMMIT");
    return getGame(gameId, playerId);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get all games a player is involved in. Will only get games that have not yet been completed.
 * @param playerId 
 * @returns 
 */
export async function getPlayersGames(playerId:number): Promise<PublicGame[]> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const gamesResults = await client.query<GameRow>(
      `
      SELECT 
      "id", "p1_id", "p2_id", "creation_date", "gameover", "p1_turn", "p1_ready", "p2_ready", "victor", "victory_condition"
      FROM "games"
      WHERE ("p1_id" = $1 OR "p2_id" = $1) AND "gameover" IS NULL`,
      [playerId]
    );

    const games = gamesResults.rows.map((game) => {return toPublicGame(game)});
    // console.log(games)

    return games;
  } catch (error){
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}//getPlayersGames

/**
 * 
 * @param gameId 
 * @param reason 
 */
export async function endGame(
  gameId: number,
  victorId: number,
  reason: string = "Flag",
  viewerId: number = victorId,
  transactionClient?: PoolClient,
): Promise<PublicGame> {
  const ownsClient = transactionClient === undefined;
  const client = transactionClient ?? await pool.connect();
  try {
    if (ownsClient) await client.query("BEGIN");
    const game = await getGameRow(gameId, client, true);
    if (!game) throw new Error("Game not found.");
    if (game.gameover !== null) throw new Error("Game is over.");
    if (victorId !== game.p1_id && victorId !== game.p2_id) throw new Error("Victor must be a participant in the game.");
    if (viewerId !== game.p1_id && viewerId !== game.p2_id) throw new Error("You are not a participant in this game.");
    if (reason.length > 16) throw new Error("Victory condition must be 16 characters or fewer.");

    await client.query(
      `UPDATE "games" SET "gameover" = now(), "victor" = $1, "victory_condition" = $2 WHERE "id" = $3`,
      [victorId, reason, gameId],
    );
    if (ownsClient) await client.query("COMMIT");
    return await getGame(gameId, viewerId, client);
  } catch (error){
    if (ownsClient) await client.query("ROLLBACK");
    throw error;
  } finally {
    if (ownsClient) client.release();
  }
}//endGame

export async function forfeitGame(gameId:number, surrenderingPlayerId: number) {
  const game = await getGameRow(gameId);
  if (!game) throw new Error("Game not found.");
  if (game.gameover !== null) throw new Error("Game is over.");
  if (surrenderingPlayerId !== game.p1_id && surrenderingPlayerId !== game.p2_id) {
    throw new Error("You are not a participant in this game.");
  }

  const victorId = game.p1_id === surrenderingPlayerId ? game.p2_id : game.p1_id;
  return endGame(gameId, victorId, "Forfeit", surrenderingPlayerId);
}//forfeitGame