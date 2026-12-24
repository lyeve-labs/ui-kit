<script lang="ts">
  import AssistActions from '../internal/AssistActions.svelte';
  import { assistField } from '../internal/assist.svelte.js';
  import { ASSIST_TAG, ASSIST_WRAP, FIELD_HINT } from '../internal/field.js';
  import { HIT_AREA } from '../internal/touch.js';
  let {
    checked = $bindable(false),
    label,
    hint,
    disabled = false,
    size = 'md',
    id,
    name,
    noAI = false,
    class: cls = '',
    onchange,
  }: {
    checked?: boolean;
    /** The switch's visible label and accessible name. Always pass one. */
    label?: string;
    /** One sentence under the label on what turning it on does. */
    hint?: string;
    disabled?: boolean;
    size?: 'sm' | 'md';
    /** Lets a `<Label for=...>` outside the component target the switch. */
    id?: string;
    /** Posts `on` under this name while the switch is on, as a checkbox does. */
    name?: string;
    /**
     * Keeps the value from an assistant: a FormAssist never reports it and
     * never fills it. Also marks the control `data-no-ai` for a browser agent.
     */
    noAI?: boolean;
    class?: string;
    onchange?: (checked: boolean) => void;
  } = $props();

  let switchEl = $state<HTMLButtonElement | undefined>();

  const track: Record<'sm' | 'md', string> = {
    sm: 'w-8 h-4',
    md: 'w-10 h-5',
  };

  /*
   * The track carries a 1px border, so its padding box is 2px smaller than
   * the size class says. A 1px inset from that box puts the knob 2px inside
   * the outer edge, centered, with the same travel it had before the border.
   */
  const thumb: Record<'sm' | 'md', string> = {
    sm: 'w-3 h-3 top-px start-px',
    md: 'w-4 h-4 top-px start-px',
  };

  /*
   * The travel is mirrored by hand. `start-0.5` moves the resting knob to the
   * right-hand end of the track in a right-to-left page, and a positive
   * translate from there would carry it straight off the track. There is no
   * logical translate utility, so the sign is flipped instead.
   */
  const thumbOn: Record<'sm' | 'md', string> = {
    sm: 'translate-x-4 rtl:-translate-x-4',
    md: 'translate-x-5 rtl:-translate-x-5',
  };

  /*
   * Off, the track is surface-2 and so is the panel most forms sit on, so
   * without an edge only the knob showed. It rests on the edge a checkbox
   * and a radio draw (CHOICE_EDGE in choice.ts), line-strong at 60%, about
   * 2:1 on every ground, and firms to full line-strong under the pointer. A
   * field rests on line, because its label and its fill mark it, and an
   * empty switch track has neither. On, the border takes the fill's color so
   * the fill looks as it did and the track keeps one size.
   */
  const trackPaint = {
    on: 'border-brand bg-brand',
    suggested: 'border-violet bg-violet',
    off: 'border-line-strong/60 bg-surface-2 enabled:hover:border-line-strong',
  };

  const assist = assistField({
    get name() {
      return name;
    },
    get label() {
      return label;
    },
    get hint() {
      return hint;
    },
    kind: 'boolean',
    get noAI() {
      return noAI;
    },
    get value() {
      return checked;
    },
    set value(v) {
      checked = v as boolean;
    },
  });

  function handleClick() {
    if (disabled) return;
    checked = !checked;
    onchange?.(checked);
  }
</script>

<!-- The marker is on the label because the label is the whole control: the
     switch and its text are one field, and an overlay sizing itself to a form
     counts what it can see. -->
<label
  data-field
  data-no-ai={noAI ? '' : undefined}
  class="inline-flex items-start gap-2.5 cursor-pointer select-none {disabled
    ? 'opacity-50 cursor-not-allowed'
    : ''} {cls}{assist.pending ? ASSIST_WRAP : ''}"
>
  <button
    bind:this={switchEl}
    type="button"
    {id}
    role="switch"
    aria-checked={checked}
    aria-label={label ?? 'Toggle'}
    {disabled}
    onclick={handleClick}
    class="{HIT_AREA} shrink-0 rounded-full border transition-colors outline-none
      focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1
      focus-visible:ring-offset-ink mt-0.5
      {track[size]}
      {checked ? (assist.suggested ? trackPaint.suggested : trackPaint.on) : trackPaint.off}"
  >
    <!-- On, the knob sits on the brand or violet fill and takes the ink a
         primary button's label takes there. The text color read 2.31:1 on
         the light brand and 1.45:1 on the dark one. -->
    <span
      class="absolute rounded-full shadow transition-transform duration-base
        {thumb[size]}
        {checked ? `bg-ink ${thumbOn[size]}` : 'bg-fg translate-x-0'}"
    ></span>
  </button>
  {#if label || hint}
    <span class="flex flex-col gap-0.5">
      {#if label}
        <span class="text-sm text-fg">
          {label}{#if assist.pending}<span class={ASSIST_TAG} aria-hidden="true">
              Suggested
            </span>{/if}
        </span>
      {/if}
      {#if hint}
        <span class={FIELD_HINT}>{hint}</span>
      {/if}
    </span>
  {/if}{#if name && checked}<input type="hidden" {name} value="on" />{/if}
</label>{#if assist.pending}<AssistActions field={assist} focus={() => switchEl} />{/if}
