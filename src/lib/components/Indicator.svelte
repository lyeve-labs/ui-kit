<script lang="ts">
  import type { AccentTone } from '../internal/tone.js';
  type Size = 'xs' | 'sm' | 'md' | 'lg';

  interface Props {
    tone?: AccentTone;
    /** Adds a ring that pulses outward, for a live or running state. */
    pulse?: boolean;
    size?: Size;
    /**
     * The status the dot stands for, in words. A screen reader reads it, so
     * the status never rests on color alone. Without it the dot is
     * decoration, hidden from assistive technology, and the text beside it
     * has to say the status.
     */
    label?: string;
    /** Shows the label as text beside the dot rather than to a screen reader only. */
    showLabel?: boolean;
    class?: string;
  }

  let {
    tone = 'success',
    pulse = false,
    size = 'sm',
    label = undefined,
    showLabel = false,
    class: cls = '',
  }: Props = $props();

  const tones: Record<AccentTone, string> = {
    brand: 'bg-brand',
    success: 'bg-success',
    warn: 'bg-warn',
    danger: 'bg-danger',
    neutral: 'bg-muted',
    violet: 'bg-violet',
  };

  const sizes: Record<Size, string> = {
    xs: 'w-1.5 h-1.5',
    sm: 'w-2 h-2',
    md: 'w-2.5 h-2.5',
    lg: 'w-3.5 h-3.5',
  };
</script>

<span class="inline-flex items-center gap-1.5 {cls}" aria-hidden={label ? undefined : 'true'}>
  <span class="relative inline-flex" aria-hidden="true">
    {#if pulse}
      <span
        class="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 {tones[
          tone
        ]}"
      ></span>
    {/if}
    <span class="relative inline-flex rounded-full {sizes[size]} {tones[tone]}"></span>
  </span>
  {#if label}
    <span class={showLabel ? 'text-sm text-fg' : 'sr-only'}>{label}</span>
  {/if}
</span>
