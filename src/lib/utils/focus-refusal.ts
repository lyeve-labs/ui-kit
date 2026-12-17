import { tick } from 'svelte';
import type { Attachment } from 'svelte/attachments';

/** A control a person can focus, for a field that marks its wrapper invalid rather than its control. */
const CONTROL =
  'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/**
 * Moves focus to what refused a submit, so a keyboard or screen reader user
 * hears the answer instead of staying on the button below it.
 *
 * Attach it to the form, or to the element holding the form and its
 * refusal, with the refusal as its argument. Pass the refusal itself, never
 * SvelteKit's whole `form`, which holds a success's data too. Written inline,
 * the argument reads `form`, so each new result runs the attachment again,
 * even when the words repeat:
 *
 *     <form method="POST" use:enhance {@attach focusRefusal(form?.error)}>
 *
 * Nothing moves while the argument is empty. Otherwise focus goes to the
 * first field marked `aria-invalid="true"`, in page order, because fixing it
 * is the next step and the kit's fields read their error as the field's
 * description. A field that marks its wrapper rather than its control gives
 * focus to the first control inside it. A closed details around the field
 * opens first. With no invalid field, or one that still cannot take focus,
 * such as a field in a hidden tab panel, focus goes to the refusal itself:
 * the first element marked `data-refusal`, or else the first `role="alert"`,
 * such as a danger `Alert` or `FormMessage`. A message that takes no focus of
 * its own gets `tabindex="-1"`, so a screen reader reads it out from where
 * focus lands.
 *
 * It waits a tick, so a refusal drawn in the same update as the new value is
 * in the page by the time it looks.
 */
export function focusRefusal(refused: unknown): Attachment<HTMLElement> {
  return (node) => {
    if (!refused) return;
    let attached = true;
    void tick().then(() => {
      if (attached) focusFirstRefusal(node);
    });
    return () => {
      attached = false;
    };
  };
}

function focusFirstRefusal(node: HTMLElement): void {
  const invalid = node.querySelector<HTMLElement>('[aria-invalid="true"]');
  const field = invalid?.matches(CONTROL) ? invalid : invalid?.querySelector<HTMLElement>(CONTROL);
  if (field) {
    // A field folded inside a closed details, such as an AccordionItem, takes
    // no focus until its details opens.
    for (
      let fold = field.closest('details');
      fold;
      fold = fold.parentElement?.closest('details') ?? null
    ) {
      fold.open = true;
    }
    field.focus();
    // A field still out of reach, such as one in a hidden tab panel, leaves
    // the refusal to say what went wrong.
    if (document.activeElement === field) return;
  }

  const message =
    node.querySelector<HTMLElement>('[data-refusal]') ??
    node.querySelector<HTMLElement>('[role="alert"]');
  if (!message) return;
  if (!message.hasAttribute('tabindex')) {
    message.tabIndex = -1;
    // A message is no control, so it draws no focus ring.
    message.classList.add('outline-none');
  }
  message.focus();
}
