<script lang="ts">
  /**
   * The accept and reject buttons on a field holding a suggestion.
   *
   * They sit in the label row rather than over it, so under a finger they grow
   * to the control height and push the row open instead of covering the
   * control below. Once a button acts it leaves the page, so focus moves to
   * the field it decided rather than falling back to the document.
   */
  import Check from '@lucide/svelte/icons/check';
  import X from '@lucide/svelte/icons/x';
  import { tick } from 'svelte';
  import type { AssistField } from './assist.svelte.js';
  import { TOUCH_GROW } from './touch.js';

  interface Props {
    field: AssistField;
    /**
     * The element that takes focus once a button acts. Without it, the first
     * control in the field around the buttons does.
     */
    focus?: () => HTMLElement | null | undefined;
  }

  let { field, focus = undefined }: Props = $props();

  const button =
    `${TOUCH_GROW} flex size-6.75 items-center justify-center rounded-md text-muted ` +
    'outline-none transition-colors hover:bg-surface-2 hover:text-fg ' +
    'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus';

  async function act(event: MouseEvent, run: () => void) {
    const wrap = (event.currentTarget as HTMLElement).closest('[data-field], [role="group"]');
    run();
    await tick();
    const target =
      focus?.() ??
      wrap?.querySelector<HTMLElement>(
        'input:not([type="hidden"]):not([disabled]), textarea, button:not([disabled]), [tabindex="0"]',
      );
    target?.focus();
  }
</script>

<!-- The buttons are 27px in a 20px label line. Pulled in by 4px above and
     below they take no more room than the line, so the control under the
     label stays put when a suggestion arrives and when it is decided. Under a
     finger they grow to the control height, which a field's label line in a
     FormAssist already holds. -->
<span class="ms-auto -my-1 flex shrink-0 items-center gap-0.5 coarse:my-0">
  <button
    type="button"
    aria-label="Accept the suggestion for {field.label}"
    class={button}
    onclick={(e) => act(e, () => field.accept())}
  >
    <Check size={14} aria-hidden="true" />
  </button>
  <button
    type="button"
    aria-label="Reject the suggestion for {field.label}"
    class={button}
    onclick={(e) => act(e, () => field.reject())}
  >
    <X size={14} aria-hidden="true" />
  </button>
</span>
