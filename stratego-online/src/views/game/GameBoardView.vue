<script setup lang="ts">
import { ref } from "vue";
import '../../assets/game.css';
// import { useMeStore } from "@/stores/me";
// import { storeToRefs } from "pinia";

// Public piece shape supplied by the game view.
interface Piece {
  id: number;
  allegiance: number;
  value: number | null;
  posX: number;
  posY: number;
  held: boolean;
}

const props = defineProps<{
  pieces: Piece[];
  selectedPieceId: number | null;
  setupPhase: boolean;
  currentPlayerId: number | null;
  playerOneId: number;
}>();

// The board emits game commands instead of performing database operations itself.
const emit = defineEmits<{
  pieceClick: [pieceId: number];
  cellClick: [x: number, y: number];
  pieceMove: [pieceId: number, x: number, y: number];
  pieceHold: [pieceId: number];
}>();

const ROWS = 10;
const COLS = 10;
const CELL_SIZE = 50;
const BOARD_OFFSET = 50;
const HOLD_AREA = { left: 50, right: 550, top: 580, bottom: 780 };
// const meStore = useMeStore();
// const {me} = storeToRefs(meStore);

// Convert board coordinates into SVG pixel positions.
function cellX(x: number): number {
  return BOARD_OFFSET + x * CELL_SIZE;
}

function cellY(y: number): number {
  return BOARD_OFFSET + y * CELL_SIZE;
}

// Lake coordinates mirror the server-side obstacle layout.
const LAKES = new Set(["2,4", "3,4", "6,4", "7,4", "2,5", "3,5", "6,5", "7,5"]);

function isLake(x: number, y: number): boolean {
  return LAKES.has(`${x},${y}`);
}

const svgElement = ref<SVGSVGElement | null>(null);
const draggingPieceId = ref<number | null>(null);
const dragX = ref(0);
const dragY = ref(0);

// Map pointer coordinates through the SVG transform so dragging works when the SVG is scaled.
function pointerToSvg(event: PointerEvent): { x: number; y: number } {
  const svg = svgElement.value;
  if (!svg) return { x: 0, y: 0 };

  const matrix = svg.getScreenCTM();
  if (!matrix) return { x: 0, y: 0 };

  const point = new DOMPoint(event.clientX, event.clientY);
  const transformed = point.matrixTransform(matrix.inverse());
  return { x: transformed.x, y: transformed.y };
}

// Select a piece and begin tracking its pointer for drop collision detection.
function startDrag(event: PointerEvent, piece: Piece) {
  // console.log(piece.allegiance);
  event.stopPropagation();
  draggingPieceId.value = piece.id;
  const point = pointerToSvg(event);
  dragX.value = point.x;
  dragY.value = point.y;
  emit("pieceClick", piece.id);

  const svg = svgElement.value;
  svg?.setPointerCapture(event.pointerId);
}

// Follow the pointer while the piece is being dragged.
function moveDrag(event: PointerEvent) {
  if (draggingPieceId.value === null) return;
  const point = pointerToSvg(event);
  dragX.value = point.x;
  dragY.value = point.y;
}

// Convert the drop position into board coordinates and emit the move request.
function finishDrag(event: PointerEvent) {
  if (draggingPieceId.value === null) return;

  const point = pointerToSvg(event);
  const x = Math.floor((point.x - BOARD_OFFSET) / CELL_SIZE);
  const y = Math.floor((point.y - BOARD_OFFSET) / CELL_SIZE);

  if (
    props.setupPhase
    && point.x >= HOLD_AREA.left
    && point.x <= HOLD_AREA.right
    && point.y >= HOLD_AREA.top
    && point.y <= HOLD_AREA.bottom
  ) {
    const piece = props.pieces.find((item) => item.id === draggingPieceId.value);
    if (piece?.allegiance === props.currentPlayerId) emit("pieceHold", draggingPieceId.value);
  } else if (x >= 0 && x < COLS && y >= 0 && y < ROWS) {
    emit("pieceMove", draggingPieceId.value, x, y);
  }

  draggingPieceId.value = null;
}

// Support keyboard/accessibility-style click selection and movement.
function clickCell(x: number, y: number) {
  if (draggingPieceId.value !== null) return;
  emit("cellClick", x, y);
}
</script>

<template>
  <main>
    <svg
      ref="svgElement"
      class="game-board"
      :viewBox="setupPhase ? '0 0 600 800' : '0 0 600 600'"
      role="application"
      aria-label="10 by 10 Stratego board"
      @pointermove="moveDrag"
      @pointerup="finishDrag"
    >
      <!-- Board background and all ten-by-ten cells. -->
      <rect
        class="board"
        :x="BOARD_OFFSET"
        :y="BOARD_OFFSET"
        :width="COLS * CELL_SIZE"
        :height="ROWS * CELL_SIZE"
      />

      <template v-for="y in ROWS" :key="`row-${y}`">
        <rect
          v-for="x in COLS"
          :key="`cell-${x}-${y}`"
          :x="cellX(x - 1)"
          :y="cellY(y - 1)"
          :width="CELL_SIZE"
          :height="CELL_SIZE"
          :id="`space_${x - 1}_${y - 1}`"
          class="game-cell"
          :class="{ lake: isLake(x - 1, y - 1) }"
          @click="clickCell(x - 1, y - 1)"
          fill="white"
          stroke="black"
        />
      </template>

      <g v-if="setupPhase" class="piece-hold-area">
        <rect x="50" y="580" width="500" height="200" rx="4"
          fill="beige"
        />
        <text class="hold-label" x="65" y="605">Temporary holding area</text>
      </g>

      <!-- Render server-authoritative pieces at their board coordinates. -->
      <g
        v-for="piece in pieces.filter((item) => !item.held || (setupPhase && item.allegiance === currentPlayerId))"
        :key="piece.id"
        class="game-piece"
        :class="{
          selected: piece.id === selectedPieceId,
          playerOne: piece.allegiance === playerOneId,
          playerTwo: piece.allegiance !== playerOneId,
          dragging: piece.id === draggingPieceId,
          held: piece.held,
        }"
        :transform="piece.id === draggingPieceId
          ? `translate(${dragX}, ${dragY})`
          : piece.held
            ? `translate(${75 + (pieces.filter((item) => item.held && item.allegiance === currentPlayerId).findIndex((item) => item.id === piece.id) % 10) * 50}, ${635 + Math.floor(pieces.filter((item) => item.held && item.allegiance === currentPlayerId).findIndex((item) => item.id === piece.id) / 10) * 40})`
            : `translate(${cellX(piece.posX) + CELL_SIZE / 2}, ${cellY(piece.posY) + CELL_SIZE / 2})`"
        @pointerdown="startDrag($event, piece)"
      >
        <circle r="20"/>
        <text text-anchor="middle" dominant-baseline="central">{{ piece.value ?? "?" }}</text>
      </g>
    </svg>
  </main>
</template>
