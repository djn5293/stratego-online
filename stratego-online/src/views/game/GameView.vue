<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { confirmSetup, forfeit, getGame, holdPiece, movePiece, placePiece } from "@/services/game";
import { useMeStore } from "@/stores/me";
import GameBoardView from "./GameBoardView.vue";
import UsernameDisplayView from "@/components/UsernameDisplayView.vue";
import '../../assets/game.css';
import { errAsError, translateErrMsg } from "@/services/error.ts";
import ChatBox from "@/components/ChatBox.vue";
// import { storeToRefs } from "pinia";
import type { RoomDescriptor } from "@/services/chat.ts";

// Piece data returned by the backend.
interface Piece {
  id: number;
  allegiance: number;
  value: number | null;
  posX: number;
  posY: number;
  held: boolean;
}

// Public game shape used by this view.
interface Game {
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
  pieces: Piece[];
}

const route = useRoute();
const game = ref<Game | null>(null);
const selectedPieceId = ref<number | null>(null);
const loading = ref(false);
// Error state is always an Error instance or null; unknown catch values are normalized.
const error = ref<Error | null>(null);
const forfeitPending = ref(false);
const meStore = useMeStore();
// const me = storeToRefs(meStore);
const chatRoom = ref<RoomDescriptor | null>(null)
let gamePollTimer: ReturnType<typeof setInterval> | undefined;

// The accepted invitation supplies this game ID through the route query.
const gameId = computed(() => Number(route.params.id));

// Load the board from the backend.
async function loadGame(): Promise<Game | null> {
  if (!Number.isInteger(gameId.value) || gameId.value < 0) return null;

  loading.value = true;
  error.value = null;

  try {
    const response = await getGame(gameId.value);
    game.value = response.game;

    if(game.value){
      chatRoom.value = {
        type: "game",
        id: game.value.id
      }
    }

    return response.game;
  } catch (err) {
    error.value = errAsError(err, "Could not load game.");
    return null;
  } finally {
    loading.value = false;
  }
}

function stopGamePolling() {
  if (gamePollTimer !== undefined) {
    clearInterval(gamePollTimer);
    gamePollTimer = undefined;
  }
}

async function refreshGame() {
  const requestedGameId = gameId.value;
  if (!Number.isInteger(requestedGameId) || requestedGameId < 0) return;

  try {
    const response = await getGame(requestedGameId);
    if (requestedGameId !== gameId.value) return;
    const refreshedGame = response.game as Game;
    game.value = refreshedGame;
    if (refreshedGame.gameOver) stopGamePolling();
  } catch {
    // Keep the current board visible during transient polling failures.
  }
}

// Find one piece occupying a board coordinate.
function pieceAt(x: number, y: number): Piece | undefined {
  return game.value?.pieces.find((piece) => piece.posX === x && piece.posY === y);
}

// First click selects a piece; the second click sends it to a destination.
async function selectOrMove(x: number, y: number) {
  const piece = pieceAt(x, y);

  if (selectedPieceId.value === null) {
    if (piece) selectedPieceId.value = piece.id;
    return;
  }

  if (piece?.id === selectedPieceId.value) {
    selectedPieceId.value = null;
    return;
  }

  try {
    error.value = null;
    await moveSelected(x, y);
  } catch (err) {
    error.value = errAsError(err, "Move failed.");
  }
}

// SVG piece clicks select exactly one piece by ID.
function selectPiece(pieceId: number) {
  selectedPieceId.value = pieceId;
}

// SVG cell clicks use the existing two-click move behavior.
async function selectOrMoveCell(x: number, y: number) {
  await selectOrMove(x, y);
}

// Drag-and-drop calls the same server-authoritative move endpoint.
async function moveDraggedPiece(pieceId: number, x: number, y: number) {
  selectedPieceId.value = pieceId;
  await moveTo(x, y);
}

async function holdDraggedPiece(pieceId: number) {
  try {
    error.value = null;
    const response = await holdPiece(gameId.value, pieceId);
    game.value = response.game;
    selectedPieceId.value = null;
  } catch (err) {
    error.value = errAsError(err, "Could not hold piece.");
  }
}

// Move the selected piece to a destination and refresh public game state.
async function moveTo(x: number, y: number) {
  await moveSelected(x, y);
}

// Setup uses free placement. Normal play still sends server-validated movement.
async function moveSelected(x: number, y: number) {
  if (selectedPieceId.value === null) return;

  try {
    error.value = null;
    const response = game.value?.phase === "setup"
      ? await placePiece(gameId.value, selectedPieceId.value, x, y)
      : await movePiece(gameId.value, selectedPieceId.value, x, y);


    game.value = response.game;
    selectedPieceId.value = null;
  } catch (err) {
    error.value = errAsError(err, "Move failed.");
  }
}

// Confirm setup only for the logged-in player. The backend starts the game after both confirm.
async function confirmPlacement() {
  try {
    error.value = null;
    const response = await confirmSetup(gameId.value);
    game.value = response.game;
  } catch (err) {
    error.value = errAsError(err, "Could not confirm setup.");
  }
}

async function forfeitCurrentGame() {
  if (!game.value || game.value.gameOver || forfeitPending.value) return;

  forfeitPending.value = true;
  error.value = null;
  try {
    const response = await forfeit(game.value.id);
    game.value = response.game;
    stopGamePolling();
  } catch (err) {
    error.value = errAsError(err, "Could not forfeit game.");
  } finally {
    forfeitPending.value = false;
  }
}

// Determine whether the setup confirm button belongs to the current player.
function currentPlayerReady(): boolean {
  if (!game.value || !meStore.me) return false;
  if (meStore.me.id === game.value.playerOneId) return game.value.playerOneReady;
  if (meStore.me.id === game.value.playerTwoId) return game.value.playerTwoReady;
  return false;
}

watch(() => route.params.id, async () => {
  stopGamePolling();
  game.value = null;
  const loadedGame = await loadGame();
  if (loadedGame && !loadedGame.gameOver) {
    gamePollTimer = setInterval(() => void refreshGame(), 2000);
  }
}, { immediate: true });

onBeforeUnmount(stopGamePolling);
</script>

<template>
  <main class="card game-card">
    <h1>
      Stratego
    </h1>

    <p v-if="loading">Loading game...</p>
    <p v-if="!gameId && !loading">Accept an invitation or open a game to begin.</p>
    <p v-if="error" class="error">{{ translateErrMsg(error)}}</p>

    <div v-if="game" class="game-status">
      <h2 class="commanders-display">
        <div>
          <div class="playerPlate playerOne"><UsernameDisplayView :user-id="game.playerOneId"/></div>
          <template v-if="game.phase === `setup`">
            <h3>{{ game.playerOneReady ? 'Ready' : 'Setting Up' }}</h3>
          </template>
        </div>
        <div>VS</div>
        <div>
          <div class="playerPlate playerTwo"><UsernameDisplayView :user-id="game.playerTwoId"/></div>
          <template v-if="game.phase === `setup`">
            <h3>{{ game.playerTwoReady ? 'Ready' : 'Setting Up' }}</h3>
          </template>
        </div>
      </h2>
      <h3 v-if="game.phase === 'setup' && !game.gameOver">Placement phase</h3>
      <template v-else-if="game.gameOver">
        <h3 v-if="game.victor === meStore.me?.id" class="victory-message">
          Congratulations, <UsernameDisplayView :user-id="game.victor" />! You won.
        </h3>
        <h3 v-else-if="game.victor !== null" class="victory-message">
          Game over. <UsernameDisplayView :user-id="game.victor" /> won.
        </h3>
        <h3 v-else class="victory-message">This game is over.</h3>
        <p>Victory condition: {{ game.victoryCondition ?? "Unknown" }}</p>
      </template>

    </div> <!--end of v-if=game-->

    <!-- Setup phase controls are shown only while a game is loaded. -->
    <div v-if="game?.phase === 'setup' && !game.gameOver" class="setup-controls">
      <button
        v-if="!currentPlayerReady() && !game.gameOver"
        type="button"
        @click="confirmPlacement"
        class="confirm-setup"
      >
        Confirm Setup
      </button>

      <p v-else>Placement confirmed. Waiting for the other player.</p>
    </div>

    <ChatBox v-if="game && chatRoom" :room="chatRoom"/>
    <h3 v-if="game && game.phase === 'playing'" class="turn-tracker">
      {{ game.currentPlayerId ===  meStore.me?.id ? "Your Turn" : "Opponent's Turn"}}
    </h3>

    <GameBoardView
      v-if="game"
      :pieces="game.pieces"
      :selected-piece-id="selectedPieceId"
      :setup-phase="game.phase === 'setup'"
      :current-player-id="meStore.me?.id ?? null"
      :player-one-id="game.playerOneId"
      @piece-click="selectPiece"
      @cell-click="selectOrMoveCell"
      @piece-move="moveDraggedPiece"
      @piece-hold="holdDraggedPiece"
    />

    <button @click="forfeitCurrentGame" v-if="game && !game.gameOver" :disabled="forfeitPending">
      {{ forfeitPending ? "Forfeiting..." : "Forfeit" }}
    </button>

  </main>
</template>
