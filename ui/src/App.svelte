<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import { destroyEngine, initEngine } from "./lib/simplegame";
    import { destroyTourSession } from "./lib/tour/tour-session";
    import TourOverlay from "./lib/tour/tour-overlay.svelte";


  let canvas: HTMLCanvasElement;
  let debug: HTMLDivElement;

  onMount(() => {
    initEngine(canvas, debug);
  });

  onDestroy(() => {
    destroyTourSession();
    destroyEngine();
  });

</script>

<main style="width: 100%; height: 100%;">
  <div class="canvas" >
    <canvas bind:this={canvas} contentEditable="true" width={1000} height={1000} style="width: 100%; height: 100%;"></canvas>
    <TourOverlay {canvas} />
  </div>

  <div style="color: #fff; 1px solid #fff; margin: 1em; border: 1em;" bind:this={debug}>Debug text goes here</div>
</main>

<style>
  div.canvas {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }

</style>
