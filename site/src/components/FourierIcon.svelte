<script>
  import { iconLayers, pathData } from '../fourier-art.js';
  let { name, size = 30, colour = 'currentColor' } = $props();
  const layers = $derived(iconLayers[name] || []);
</script>

<svg class="fourier-icon" width={size} height={size} viewBox="-34 -34 68 68" aria-hidden="true">
  {#each layers as layer, index}
    <path d={pathData(layer.source, { closed: layer.closed, harmonics: 14, samples: 72, mutate: .65, seed: 31 + index })}
      fill={layer.fill ? colour : 'none'} stroke="#fffdf5" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" />
    <path d={pathData(layer.source, { closed: layer.closed, harmonics: 14, samples: 72, mutate: .65, seed: 31 + index })}
      fill={layer.fill ? colour : 'none'} stroke={colour} stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
  {/each}
</svg>

<style>
  .fourier-icon { display: block; flex: 0 0 auto; overflow: visible; }
</style>
