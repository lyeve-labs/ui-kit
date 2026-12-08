<script lang="ts">
  import Progress from './Progress.svelte';
  import { cn } from '../utils/cn.js';

  /**
   * A bar across the top of the window while a navigation is in flight.
   * Without it, a slow page reads as a dead link and is clicked again.
   *
   * The kit loads no router, so the caller says when a navigation runs, from
   * SvelteKit's `navigating.to` or its own router's state.
   */
  interface Props {
    /** True while a navigation is in flight. */
    active: boolean;
    /** The progress bar's accessible name. */
    label?: string;
    /** Classes for the frame, such as a `top-*` that clears a fixed header. */
    class?: string;
  }

  let { active, label = 'Loading the page', class: cls = '' }: Props = $props();

  // A navigation that resolves in a moment needs no announcement, and a bar
  // that flashes on every click is worse than no bar.
  const APPEAR_AFTER = 180;

  let visible = $state(false);
  // The bar stays mounted through its fade out, and only then goes, so its
  // loop does not run behind an invisible frame.
  let mounted = $state(false);

  $effect(() => {
    if (!active) {
      visible = false;
      return;
    }
    const timer = setTimeout(() => {
      visible = mounted = true;
    }, APPEAR_AFTER);
    return () => clearTimeout(timer);
  });

  // Visibility flips at the end of the fade, so its transitionend is the one
  // that means the frame is gone. A fade in reversed halfway cancels while the
  // frame is still on screen, and a frame hidden mid fade out (printing, or a
  // class that hides it at some width) cancels with no end to follow, so both
  // events come here. The fade in's own end can arrive while the fade out
  // plays, so the computed visibility decides rather than the event.
  function settled(e: TransitionEvent) {
    const frame = e.currentTarget as HTMLElement;
    if (
      e.target === frame &&
      e.propertyName === 'visibility' &&
      !visible &&
      getComputedStyle(frame).visibility === 'hidden'
    ) {
      mounted = false;
    }
  }
</script>

<!-- The frame stays mounted and fades in CSS. A page swap runs every preset
     exit in no time for the frame the new page lands in, which is the frame
     this bar leaves, so a preset would snap it shut. The progress bar carries
     its name and is not a live region, because announcing every navigation
     would interrupt the page it reports on. The label row is for sight and is
     hidden here, where a word would cover the page. -->
<div
  class={cn(
    'fixed inset-x-0 top-0 z-toast transition-[opacity,visibility]',
    visible ? 'duration-base ease-enter' : 'invisible opacity-0 duration-fast ease-exit',
    cls,
  )}
  data-print="hide"
  data-testid="route-progress"
  ontransitionend={settled}
  ontransitioncancel={settled}
>
  {#if mounted}
    <Progress indeterminate size="xs" {label} class="[&>:not([role=progressbar])]:sr-only" />
  {/if}
</div>
