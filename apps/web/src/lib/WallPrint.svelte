<script lang="ts">
  import { renderPostcardCanvas, type PostcardComposition } from '@bravecat/core/postcards'
  import { webPostcardCanvas } from './platform/ports'

  let { composition }: { composition: PostcardComposition } = $props()
  let print: HTMLCanvasElement
  let fallback = $state<'scene' | 'paper' | null>(null)

  $effect(() => {
    const abort = new AbortController()
    fallback = null
    void renderPostcardCanvas(print, composition, '', webPostcardCanvas, abort.signal, 'wall')
      .catch(() => { if (!abort.signal.aborted) fallback = 'scene' })
    return () => abort.abort()
  })
</script>

{#if fallback === 'scene'}
  <img src={composition.scene.src} alt="" onerror={() => fallback = 'paper'} />
{/if}
<canvas hidden={fallback !== null} class="display-postcard-art" aria-hidden="true" bind:this={print}></canvas>

<style>
  canvas.display-postcard-art {
    width: 100%;
    height: 100%;
    transform-origin: center;
    transform: skewY(var(--display-content-skew-y, 0deg));
    object-fit: fill;
  }
  canvas[hidden] { display: none; }
</style>
