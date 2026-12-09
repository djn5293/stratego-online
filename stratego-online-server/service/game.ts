import express from "express";
import { confirmSetup, forfeitGame, getGame, getPlayersGames, getTurn, holdPiece, movePiece, newGame, placePiece } from "../business/game.ts";
import { authenticatePlayer } from "./auth.ts";

const gameRouter = express.Router();

/** Parse an integer route or body value and reject malformed values. */
function parseInteger(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value)) return undefined;
  return value;
}

// Create a game and populate all 40 pieces for each player.
gameRouter.post("/new_game", async (req, res, next) => {
  const playerOneId = authenticatePlayer(req, res);
  if (!playerOneId) return;

  const playerTwoId = parseInteger(req.body.playerTwoId);
  if (!playerTwoId) {
    return res.status(400).json({ error: "A valid playerTwoId is required." });
  }

  try {
    const game = await newGame(playerOneId, playerTwoId);
    return res.status(201).json({ game });
  } catch (error) {
    return next(error);
  }
});

// Return the board and both players' pieces to an authenticated participant.
gameRouter.get("/game/:id", async (req, res, next) => {
  const playerId = authenticatePlayer(req, res);
  if (playerId === undefined) return;

  const gameId = parseInteger(Number(req.params.id));
  if (gameId === undefined) return res.status(400).json({ error: "Invalid game ID." });

  try {
    const game = await getGame(gameId, playerId);
    if (game.playerOneId !== playerId && game.playerTwoId !== playerId) {
      return res.status(403).json({ error: "You are not a participant in this game." });
    }
    return res.json({ game });
  } catch (error) {
    if (error instanceof Error && error.message === "Game not found.") {
      return res.status(404).json({ error: error.message });
    }
    if (error instanceof Error && error.message === "You are not a participant in this game.") {
      return res.status(403).json({ error: error.message });
    }
    return next(error);
  }
});

// Get the player whose turn it is and whether the game is over.
gameRouter.get("/game/:id/turn", async (req, res, next) => {
  const playerId = authenticatePlayer(req, res);
  if (playerId === undefined) return;

  const gameId = parseInteger(Number(req.params.id));
  if (gameId === undefined) return res.status(400).json({ error: "Invalid game ID." });

  try {
    const game = await getGame(gameId, playerId);
    if (game.playerOneId !== playerId && game.playerTwoId !== playerId) {
      return res.status(403).json({ error: "You are not a participant in this game." });
    }

    const turn = await getTurn(gameId);
    return res.json(turn);
  } catch (error) {
    if (error instanceof Error && error.message === "Game not found.") {
      return res.status(404).json({ error: error.message });
    }
    if (error instanceof Error && error.message === "You are not a participant in this game.") {
      return res.status(403).json({ error: error.message });
    }
    return next(error);
  }
});

// Freely place one own-side piece during setup: PUT /game/:id/:piece/place
// Body format: { "posX": 3, "posY": 7 }
gameRouter.put("/game/:id/:piece/place", async (req, res, next) => {
  const playerId = authenticatePlayer(req, res);
  if (playerId === undefined) return;

  const gameId = parseInteger(Number(req.params.id));
  const pieceId = parseInteger(Number(req.params.piece));
  const posX = parseInteger(req.body.posX);
  const posY = parseInteger(req.body.posY);

  if (gameId === undefined || !pieceId || posX === undefined || posY === undefined) {
    return res.status(400).json({ error: "Game ID, piece ID, posX, and posY are required integers." });
  }

  try {
    const game = await placePiece(gameId, playerId, pieceId, posX, posY);
    return res.json({ game });
  } catch (error) {
    if (error instanceof Error) return res.status(400).json({ error: error.message });
    return next(error);
  }
});

// Temporarily move one own piece off the board during setup.
gameRouter.put("/game/:id/:piece/hold", async (req, res, next) => {
  const playerId = authenticatePlayer(req, res);
  if (playerId === undefined) return;

  const gameId = parseInteger(Number(req.params.id));
  const pieceId = parseInteger(Number(req.params.piece));
  if (gameId === undefined || !pieceId) return res.status(400).json({ error: "Game ID and piece ID are required integers." });

  try {
    const game = await holdPiece(gameId, playerId, pieceId);
    return res.json({ game });
  } catch (error) {
    if (error instanceof Error) return res.status(400).json({ error: error.message });
    return next(error);
  }
});

// Confirm that a player has finished placement: POST /game/:id/confirm
// Normal movement becomes available only after both participants confirm.
gameRouter.post("/game/:id/confirm", async (req, res, next) => {
  const playerId = authenticatePlayer(req, res);
  if (playerId === undefined) return;

  const gameId = parseInteger(Number(req.params.id));
  if (gameId === undefined) return res.status(400).json({ error: "A valid game ID is required." });

  try {
    const game = await confirmSetup(gameId, playerId);
    return res.json({ game });
  } catch (error) {
    if (error instanceof Error) return res.status(400).json({ error: error.message });
    return next(error);
  }
});

// Move or attack with one piece: PUT /game/:id/:piece/move
// Body format: { "posX": 3, "posY": 5 }
gameRouter.put("/game/:id/:piece/move", async (req, res, next) => {
  const playerId = authenticatePlayer(req, res);
  if (playerId === undefined) return;

  const gameId = parseInteger(Number(req.params.id));
  const pieceId = parseInteger(Number(req.params.piece));
  const posX = parseInteger(req.body.posX);
  const posY = parseInteger(req.body.posY);

  if (gameId === undefined || !pieceId || posX === undefined || posY === undefined) {
    return res.status(400).json({ error: "Game ID, piece ID, posX, and posY are required integers." });
  }

  try {
    const game = await movePiece(gameId, playerId, pieceId, posX, posY);
    return res.json({ game });
  } catch (error) {
    if (error instanceof Error) {
      const badMoveMessages = new Set([
        "Game not found.",
        "Game is over.",
        "It is not your turn.",
        "Piece not found.",
        "You can only move your own piece.",
        "This piece cannot move.",
        "Invalid destination.",
        "Move is outside the board.",
        "Pieces cannot enter a lake.",
        "Pieces move in a straight line.",
        "This piece can only move one space.",
        "Pieces cannot move through or onto lakes.",
        "Pieces cannot move through occupied spaces.",
        "You cannot capture your own piece.",
        "Occupied piece not found.",
      ]);

      if (badMoveMessages.has(error.message)) {
        const status = error.message === "Game not found." || error.message === "Piece not found."
          ? 404
          : 400;
        return res.status(status).json({ error: error.message });
      }
    }
    return next(error);
  }
});

//Get all games a player is a part of.
gameRouter.get("/my-games", async (req, res, next) => {
  const playerId = authenticatePlayer(req, res);
  
  if (playerId === undefined){
    return res.status(401).json({error: "Not authenticated"});
  }

  try {
    const games = await getPlayersGames(playerId);
    // console.log(games);
    return res.status(200).json({games});
  } catch (error) {
    return next(error);
  }
})

//forfeit a game
gameRouter.put("/game/:id/forfeit", async (req, res, next) => {
  const playerId = authenticatePlayer(req, res);
  if (playerId === undefined) return;

  const gameId = parseInteger(Number(req.params.id));
  if (gameId === undefined) return res.status(400).json({ error: "Invalid game ID." });

  try {
    const game = await forfeitGame(gameId, playerId);
    return res.status(200).json({game});
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "Game not found.") return res.status(404).json({ error: error.message });
      if (error.message === "You are not a participant in this game.") {
        return res.status(403).json({ error: error.message });
      }
      if (error.message === "Game is over.") return res.status(400).json({ error: error.message });
    }
    return next(error);
  }
})

export default gameRouter;