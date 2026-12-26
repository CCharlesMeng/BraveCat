<script lang="ts">
  import { ATLAS_MAP_SRC, ATLAS_REGIONS, atlasRegionOf, type Footprints } from '@bravecat/core/footprints'

  let { progress, onOpen }: { progress: Footprints, onOpen: (id: string) => void } = $props()

  const regions = $derived(ATLAS_REGIONS.map(region => {
    const places = progress.places.filter(place => atlasRegionOf(place.id) === region.id)
      .sort((a, b) => Number(b.visited) - Number(a.visited))
    return { ...region, places, visited: places.filter(place => place.visited).length }
  }))

  let selected = $state<string>()
  let expanded = $state<string>()
  const active = $derived(regions.find(region => region.id === selected)
    ?? regions.find(region => region.visited > 0) ?? regions[0])
</script>

{#snippet paw()}
  <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
    <ellipse cx="7.6" cy="5.3" rx="2.4" ry="3.6" transform="rotate(-12 8 6)"/>
    <ellipse cx="16.3" cy="5.3" rx="2.4" ry="3.6" transform="rotate(12 16 6)"/>
    <ellipse cx="3.4" cy="11.4" rx="2.1" ry="3" transform="rotate(-27 3 12)"/>
    <ellipse cx="20.6" cy="11.4" rx="2.1" ry="3" transform="rotate(27 21 12)"/>
    <path d="M4.7 18.2C4.7 15.6 8.8 10.1 12 10.1s7.3 5.5 7.3 8.1c0 4.4-4.4 2.2-7.3 2.2s-7.3 2.2-7.3-2.2Z"/>
  </svg>
{/snippet}

<div class="footprints">
  <div class="totals">
    <span>{@render paw()}走过 <b>{progress.visited}</b> / {progress.places.length} 地</span>
    <span>相遇 <b>{progress.collected}</b> / {progress.total} 封</span>
  </div>

  <div class="map" role="group" aria-label="足迹地图">
    <img src={ATLAS_MAP_SRC} alt="" />
    {#each regions as region (region.id)}
      <button
        type="button"
        class="region"
        style:left={region.x + '%'}
        style:top={region.y + '%'}
        aria-pressed={active.id === region.id}
        aria-label={`${region.name}，已到访 ${region.visited}/${region.places.length} 处`}
        onclick={() => { selected = region.id; expanded = undefined }}
      >
        <span>{region.name}</span>
        {#if region.visited > 0}<i>{@render paw()}</i>{/if}
      </button>
    {/each}
  </div>
  <div class="guide">
    {#if progress.visited}
      {@render paw()}这里有咪的脚印
    {:else}
      等咪寄回第一封信，地图上就有脚印啦。
    {/if}
  </div>

  <div class="region-title" aria-live="polite">
    <strong>{active.id === 'stories' ? '故事里的风景' : active.name}</strong>
    <span>已到访 {active.visited} / {active.places.length} 处</span>
  </div>
  <ul class="places">
    {#each active.places as place (place.id)}
      <li>
        <button
          type="button"
          class="place"
          aria-label={`${place.name}，已收集 ${place.collected}/${place.total} 封来信`}
          disabled={!place.visited}
          aria-expanded={place.visited ? expanded === place.id : undefined}
          onclick={() => expanded = expanded === place.id ? undefined : place.id}
        >
          <span class="mark">
            {#if place.visited}{@render paw()}{:else}<i></i>{/if}
          </span>
          <span>{place.name}</span>
          <span class="count">{place.collected} / {place.total} 封</span>
          {#if place.visited}<span class="arrow" aria-hidden="true"></span>{/if}
        </button>
        {#if expanded === place.id && place.cardIds.length > 0}
          <div class="letters">
            {#each place.cardIds as cardId, index (cardId)}
              <button
                type="button"
                aria-label={`查看${place.name}的第 ${index + 1} 封来信，${place.cardLabels[index]}`}
                class:surprise={progress.surpriseIds.has(cardId)}
                onclick={() => onOpen(cardId)}
              >
                <svg viewBox="0 0 24 18" width="19" height="15" aria-hidden="true">
                  <rect x="1" y="1" width="22" height="16" rx="2" fill="#fff8e3" />
                  <path d="M2 3L12 11L22 3M2 16L9 9M22 16L15 9" fill="none"/>
                  {#if progress.surpriseIds.has(cardId)}<circle cx="12" cy="10" r="2.7" fill="currentColor"/>{/if}
                </svg>
                {place.cardLabels[index]}
              </button>
            {/each}
          </div>
        {/if}
      </li>
    {/each}
  </ul>
</div>

<style>
  .footprints {
    --rust: #99593f;
    --moss: #506946;
    --rule: 1px solid rgb(102 96 67 / 19%);
    font-variant-numeric: tabular-nums;
    color: #56523e;
  }
  button {
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }
  .totals, .totals span, .guide, .region-title, .letters button {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .totals, .region-title {
    justify-content: space-between;
    font-size: .81rem;
    flex-wrap: wrap;
  }
  .totals { margin-bottom: 9px; }
  .totals b { font-size: 1.15rem; color: var(--moss); }
  .totals svg, .guide svg, .mark { color: var(--rust); transform: rotate(-14deg); }
  .map {
    position: relative;
    aspect-ratio: 2;
    border: 1px solid rgb(100 111 83 / 32%);
    border-radius: 13px;
    background-color: #e0eadc;
    container-type: inline-size;
  }
  .map img {
    display: block;
    width: 100%;
    border-radius: inherit;
  }
  .region {
    position: absolute;
    transform: translate(-50%, -50%);
    width: 20%;
    height: 24%;
    display: grid;
    place-items: center;
    border-radius: 50%;
  }
  .region span {
    padding: 4px clamp(4px, 2cqw, 9px);
    border: 1px solid rgb(123 117 78 / 40%);
    background: rgb(255 250 233 / 95%);
    border-radius: 11px 14px 10px 12px;
    font-size: clamp(.71rem, 3.6cqw, .86rem);
    font-weight: 600;
    white-space: nowrap;
    line-height: 1.15;
    box-shadow: 0 2px 3px rgb(103 96 68 / 13%);
  }
  .region[aria-pressed="true"] span {
    color: #fff9e7;
    background: var(--moss);
    border-color: #4a6746;
  }
  .region i {
    position: absolute;
    top: 50%;
    left: 50%;
    margin-top: -21px;
    margin-left: 13px;
    transform: rotate(15deg);
    color: #fff8df;
    background: #a96346;
    padding: 2px;
    display: grid;
    border-radius: 50%;
  }
  .region i svg, .guide svg { width: 13px; height: 13px; }
  .guide {
    color: #766d55;
    justify-content: center;
    margin: 8px 0 15px;
    font-size: .75rem;
  }
  .region-title {
    padding-bottom: 7px;
    color: var(--moss);
    border-bottom: var(--rule);
  }
  .region-title strong { font-size: 1rem; letter-spacing: .07em; }
  .places { list-style: none; margin: 0; padding: 0; }
  .places li { border-bottom: var(--rule); }
  .place {
    width: 100%;
    display: grid;
    min-height: 45px;
    grid-template-columns: 20px 1fr auto 9px;
    gap: 8px;
    align-items: center;
    text-align: left;
    font-size: .9rem;
    line-height: 1.5;
  }
  .place:disabled { cursor: default; color: #79735f; }
  .place[aria-expanded="true"] { color: var(--moss); font-weight: 600; }
  .count { font-size: .79rem; }
  .mark { display: grid; place-items: center; }
  .mark i { width: 9px; height: 9px; border: 1px dashed #9a9076; border-radius: 50%; }
  .arrow {
    width: 6px;
    height: 6px;
    border-bottom: 1px solid;
    border-right: 1px solid;
    transform: rotate(45deg);
  }
  .place[aria-expanded="true"] .arrow { transform: rotate(225deg); }
  .letters {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    padding: 0 0 12px 26px;
  }
  .letters button {
    color: var(--moss);
    background: rgb(255 252 243 / 58%);
    border: 1px solid rgb(102 96 67 / 20%);
    font-size: .78rem;
    min-height: 36px;
    padding: 4px 8px;
    border-radius: 7px;
  }
  .letters svg { stroke: currentColor; stroke-width: 1.4; }
  .letters .surprise { color: var(--rust); background: #fae8d4; }
  @media (hover: hover) {
    .region:hover span, .letters button:hover { box-shadow: 0 0 0 2px rgb(104 124 79 / 40%); }
    .place:enabled:hover { color: var(--rust); }
  }
</style>
