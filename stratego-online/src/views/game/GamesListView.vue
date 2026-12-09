<script setup lang="ts">
import UsernameDisplayView from '@/components/UsernameDisplayView.vue';
import { errAsError, translateErrMsg } from '@/services/error';
import { getMyGames } from '@/services/game';
import { useMeStore } from '@/stores/me';
import { storeToRefs } from 'pinia';
import { onMounted, ref } from 'vue';


  // Piece data returned by the backend.
interface Piece {
  id: number;
  allegiance: number;
  value: number | null;
  posX: number;
  posY: number;
  held: boolean;
}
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

  const games = ref<Game[]>([]);
  const loading = ref(true);
  const error = ref<Error | null>(null);

  const meStore = useMeStore();
  const {me} = storeToRefs(meStore);
  async function loadMyGames() {
    loading.value = true;
    error.value = null;

    try{
      const response = await getMyGames();
      games.value = response.games ?? [];
      // games.value?.forEach()
    } catch(err) {
      error.value = errAsError(err, "Could not load your games.")
    } finally {
      loading.value = false;
    }
  }

  onMounted(loadMyGames);
</script>
<template>
  <div v-if="loading">
    <h1>Loading...</h1>
  </div>
  <div v-if="error">
    {{ translateErrMsg(error)}}
  </div>
  <div v-if="games.length === 0 && !loading">
    <h2>No games. Invite someone to play!</h2>
  </div>
  <div v-else-if="!loading && games.length > 0">
    <ul>
      <li class="game-listing" v-for="game in games" :key="game.id">
        <h3 class="game-listing-players-header">
          <p>
            Player 1: <UsernameDisplayView :user-id="game.playerOneId"/>
          </p>
          <p>
          VS
          </p>
          <p>
          Player2: <UsernameDisplayView :user-id="game.playerTwoId"/>
          </p>
        </h3>
        <p>
          Started: {{ game.creationDate }}
        </p>
        <div v-if="game.phase === 'setup'">
          <p v-if="(me?.id === game.playerOneId && !game.playerOneReady) || (me?.id === game.playerTwoId && !game.playerTwoReady)">
            Waiting for you to be ready.
          </p>
          <p v-if="(me?.id !== game.playerOneId && !game.playerOneReady) || (me?.id !== game.playerTwoId && !game.playerTwoReady)">
            Waiting for opponent to be ready.
          </p>
        </div>
        <div v-else>
          <template v-if="me?.id === game.currentPlayerId">
            Your
          </template>
          <template v-else>
            Opponent's
          </template>
          turn.
        </div>
        <p>
          <!-- {{ game.id }} -->
          <RouterLink :to="{name: 'game', params: {id: game.id}}">Resume Game</RouterLink>
        </p>
      </li>
    </ul>
  </div>
</template>
