<script lang="ts">
  /**
   * One measured number with its label.
   *
   * Two apps each declared a local Stat snippet for the same job and the two
   * were visually unrelated: one a bordered card with a mono value, the other a
   * bare div at body size. `size`, `tone` and `mono` are what let both of them
   * use this one instead.
   */
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import type { StatusTone } from '../internal/tone.js';
  import { CARD_PAD, CARD_SURFACE } from '../internal/layout.js';

  type Trend = 'up' | 'down' | 'flat';
  type Accent = 'brand' | 'violet' | 'success' | 'neutral';
  type Size = 'sm' | 'md';

  interface Props {
    label: string;
    value: string | number;
    /** A line under the value, such as the period it covers. */
    sub?: string;
    /** The direction of `change`, which picks its arrow and color. */
    trend?: Trend;
    /** The difference from the previous period, in the caller's words, such as "+12%". */
    change?: string;
    /**
     * No longer drawn. Accepted so a caller that still passes it keeps
     * compiling. A value's color says what the value means, so it comes from
     * `tone` alone.
     */
    accent?: Accent;
    /** `sm` for a dense row of figures, `md` for a card of its own. */
    size?: Size;
    /**
     * The status the figure reports, which colors the value. Without it the
     * value is in the text color.
     */
    tone?: StatusTone;
    /**
     * The monospaced family, for a value read character by character, such
     * as an id.
     *
     * Every value already draws in tabular figures. A proportional 1 is
     * narrower than a proportional 0, so a counter that ticks would change
     * width on nearly every update and shove whatever sits beside it
     * sideways. The body family keeps a figure's separators where a reader
     * expects them, which the mono comma does not.
     */
    mono?: boolean;
    class?: string;
  }

  let {
    label,
    value,
    sub = undefined,
    trend = undefined,
    change = undefined,
    size = 'md',
    tone = undefined,
    mono = false,
    class: klass = '',
  }: Props = $props();

  const tones: Record<StatusTone, string> = {
    neutral: 'text-fg',
    brand: 'text-brand',
    success: 'text-success',
    warn: 'text-warn',
    danger: 'text-danger',
  };

  const values: Record<Size, string> = {
    sm: 'mt-1 text-lg font-semibold tracking-tight tabular-nums',
    md: 'mt-2 text-2xl font-bold tracking-tight tabular-nums',
  };

  const valueColor = $derived(tones[tone ?? 'neutral']);

  const trendColor = { up: 'text-success', down: 'text-danger', flat: 'text-muted' } as const;
  const trendIcon = { up: ArrowUp, down: ArrowDown, flat: ArrowRight } as const;
  /** The arrow is drawn, so its direction is said in words for a screen reader. */
  const trendWord = { up: 'Up', down: 'Down', flat: 'Unchanged' } as const;
</script>

<!-- No band along the top edge. A strip inside the border was trimmed by the
     rounded corners into a slanted cut, and no other card wears one. -->
<div class="{CARD_SURFACE} {CARD_PAD[size]} {klass}">
  <p class="text-xs font-medium uppercase tracking-wide text-faint">{label}</p>
  <p class="{values[size]} {valueColor} {mono ? 'font-mono' : ''}">{value}</p>
  <div class="mt-1 flex items-center gap-2">
    {#if trend && change}
      {@const Icon = trendIcon[trend]}
      <span class="inline-flex items-center gap-0.5 text-xs font-medium {trendColor[trend]}">
        <Icon size={12} aria-hidden="true" /><span class="sr-only">{trendWord[trend]}</span>
        {change}
      </span>
    {/if}
    {#if sub}<span class="text-xs text-muted">{sub}</span>{/if}
  </div>
</div>
