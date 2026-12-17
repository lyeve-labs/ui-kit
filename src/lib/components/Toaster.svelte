<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { toast, type Toast } from '../stores/toast.svelte';
  import { HIT_AREA } from '../internal/touch.js';
  import { statusTone, type StatusTone } from '../internal/tone.js';
  import ToneGlyph from '../internal/ToneGlyph.svelte';
  import * as motion from '../motion.js';
  import Button from './Button.svelte';

  const styles: Record<StatusTone, { bar: string; icon: string }> = {
    neutral: { bar: 'bg-muted', icon: 'text-muted' },
    brand: { bar: 'bg-brand', icon: 'text-brand' },
    success: { bar: 'bg-success', icon: 'text-success' },
    warn: { bar: 'bg-warn', icon: 'text-warn' },
    danger: { bar: 'bg-danger', icon: 'text-danger' },
  };

  /** A failure or a warning interrupts what a screen reader is saying. */
  const urgent = (t: Toast) => ['danger', 'warn'].includes(statusTone(t.tone));

  /**
   * A toast's clock stops while the pointer rests on it or focus is inside
   * it, and runs again once neither holds, so a reader who stopped to read
   * it or reached its button does not lose it under them (WCAG 2.2.1).
   */
  const holds = new Map<number, { pointer: boolean; focus: boolean }>();
  function hold(id: number, by: 'pointer' | 'focus', on: boolean) {
    const held = holds.get(id) ?? { pointer: false, focus: false };
    held[by] = on;
    if (held.pointer || held.focus) {
      holds.set(id, held);
      toast.pause(id);
    } else {
      holds.delete(id);
      toast.resume(id);
    }
  }

  // A Toaster that unmounts while a toast is held would leave that clock
  // paused in the store for good, so every held clock starts again.
  $effect(() => () => {
    for (const id of holds.keys()) toast.resume(id);
    holds.clear();
  });

  /**
   * Where focus was before it first entered each toast. Undo and Close remove
   * the button that has focus, and focus would fall to the page's start, so
   * it goes back to where the reader was.
   */
  const origins = new Map<number, HTMLElement | null>();
  function focusIn(id: number, event: FocusEvent) {
    if (!origins.has(id))
      origins.set(id, event.relatedTarget instanceof HTMLElement ? event.relatedTarget : null);
    hold(id, 'focus', true);
  }

  /**
   * Closes a toast from one of its buttons, with focus handed back when it was
   * inside. Its hold goes with it, because a box taken away from under the
   * pointer fires no pointerleave.
   */
  function close(id: number, event: MouseEvent, finish: () => void) {
    const box = (event.currentTarget as HTMLElement).closest('[data-toast]');
    const back = box?.contains(document.activeElement) ? origins.get(id) : null;
    origins.delete(id);
    holds.delete(id);
    finish();
    if (back?.isConnected) back.focus();
  }
</script>

{#snippet entry(t: Toast)}
  <div
    class="pointer-events-auto flex items-start gap-3 overflow-hidden rounded-lg border border-line
           bg-surface ps-0 pe-3 py-3 shadow-popover inset-shadow-highlight"
    role="presentation"
    data-toast
    onpointerenter={() => hold(t.id, 'pointer', true)}
    onpointerleave={() => hold(t.id, 'pointer', false)}
    onfocusin={(event) => focusIn(t.id, event)}
    onfocusout={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null))
        hold(t.id, 'focus', false);
    }}
  >
    <span class="w-1 self-stretch shrink-0 {styles[statusTone(t.tone)].bar}"></span>
    <ToneGlyph tone={statusTone(t.tone)} class={styles[statusTone(t.tone)].icon} />
    <p class="flex-1 text-sm text-fg leading-snug">{t.message}</p>
    {#if t.action}
      <Button
        variant="ghost"
        size="sm"
        class="-my-1 shrink-0"
        onclick={(event) => close(t.id, event, () => toast.act(t.id))}
      >
        {t.action.label}
      </Button>
    {/if}
    <button
      type="button"
      class="{HIT_AREA} shrink-0 rounded text-faint transition-colors hover:text-fg outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
      aria-label="Close"
      onclick={(event) => close(t.id, event, () => toast.dismiss(t.id))}
    >
      <X size={16} aria-hidden="true" />
    </button>
  </div>
{/snippet}

<!-- Two live regions, mounted for the life of the app and empty most of the
     time. A failure or a warning lands in the assertive one and interrupts,
     and everything else lands in the polite one and waits for a pause.
     Switching aria-live on one region as the tones come and go is announced
     unreliably, because a reader takes the politeness a region had when it
     first saw it. Marking each toast `role="status"` instead announced
     nothing: assistive technology watches an existing region for changes, and
     a region that arrives already holding its text is not a change. Neither
     region has a role: browsers expose a status role as a status bar, and
     Orca speaks nothing inserted into one. -->
<!-- The stack never leaves the window. Past its height it scrolls inside
     itself, and it runs in reverse, so a scrolled stack starts at its end and
     the newest toast stays nearest the corner. The padding gives the toasts'
     shadows room inside the box that clips them. Failures and warnings sit
     above the rest. -->
<div
  data-print="hide"
  class="pointer-events-none fixed bottom-0 end-0 z-toast box-content flex max-h-[calc(100dvh-2rem)] w-80 max-w-[calc(100vw-2rem)] flex-col-reverse overflow-y-auto p-4"
>
  <div class="flex flex-col gap-2 has-[>*]:mt-2" aria-live="polite" aria-atomic="false">
    {#each toast.items.filter((t) => !urgent(t)) as t (t.id)}
      <div transition:motion.toast|global animate:motion.reorder>{@render entry(t)}</div>
    {/each}
  </div>
  <div class="flex flex-col gap-2" aria-live="assertive" aria-atomic="false">
    {#each toast.items.filter(urgent) as t (t.id)}
      <div transition:motion.toast|global animate:motion.reorder>{@render entry(t)}</div>
    {/each}
  </div>
</div>
