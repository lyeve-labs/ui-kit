<script lang="ts">
  import FieldMessage from '../internal/FieldMessage.svelte';
  import FieldLabel from '../internal/FieldLabel.svelte';
  import AssistActions from '../internal/AssistActions.svelte';
  import { assistField, suggestible } from '../internal/assist.svelte.js';
  import type { Component } from 'svelte';
  import { ASSIST_WRAP, FIELD_WRAP } from '../internal/field.js';
  import {
    CHOICE_DESCRIPTION,
    CHOICE_FOCUS,
    CHOICE_ICON_PX,
    CHOICE_INPUT,
    CHOICE_LABEL_STACK,
    CHOICE_MARK,
    choiceBox,
    choiceIcon,
    choiceLabel,
    choiceWrap,
    type ChoiceSize,
    type ChoiceVariant,
  } from '../internal/choice.js';

  interface Props {
    checked?: boolean;
    /** Partly checked. Announced as aria-checked="mixed". */
    indeterminate?: boolean;
    label?: string;
    /** Screen-reader-only label, for a checkbox in a table cell whose column header is the visible name. */
    labelHidden?: boolean;
    /** Secondary line under the label. */
    description?: string;
    hint?: string;
    error?: string;
    /** Drawn before the label. */
    icon?: Component<{ size?: number; class?: string }>;
    size?: ChoiceSize;
    /** 'card' draws a bordered option whose whole surface is the target. */
    variant?: ChoiceVariant;
    required?: boolean;
    disabled?: boolean;
    /**
     * Locks the value and leaves the control reachable: it keeps its place in
     * the Tab order, is announced as read-only and still submits its value.
     */
    readonly?: boolean;
    id?: string;
    name?: string;
    value?: string;
    class?: string;
    onchange?: (checked: boolean) => void;
    /**
     * Keeps the value from an assistant: a FormAssist never reports it and
     * never fills it. Also marks the control `data-no-ai` for a browser agent.
     */
    noAI?: boolean;
  }

  let {
    checked = $bindable(false),
    indeterminate = $bindable(false),
    label = undefined,
    labelHidden = false,
    description = undefined,
    hint = undefined,
    error = undefined,
    icon: Icon = undefined,
    size = 'md',
    variant = 'inline',
    required = false,
    disabled = false,
    readonly = false,
    id = undefined,
    name = undefined,
    value = undefined,
    class: cls = '',
    onchange = undefined,
    noAI = false,
  }: Props = $props();

  // Inside a CheckboxGroup this paints with the group and registers nothing.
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
    get required() {
      return required;
    },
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
  // Most boxes sit in no FormAssist. Their label is the plain span the shared
  // label draws there, without the component and the suggestion parts it
  // would watch, which a form of fifty boxes paid for on every box.
  const plainLabel = !suggestible(assist);

  // $props.id() and not a random string: a random id differs between the server
  // render and hydration, so every aria-describedby built from it points at an
  // element that does not exist on the client.
  const uid = $props.id();
  let inputEl = $state<HTMLInputElement | undefined>();
  const fieldId = $derived(id ?? uid);

  // Error, then hint, then description. A screen reader announces one message,
  // so the most urgent one has to win rather than the last one rendered.
  const messageId = $derived(
    error
      ? `${fieldId}-error`
      : hint
        ? `${fieldId}-hint`
        : description
          ? `${fieldId}-description`
          : undefined,
  );

  // A part-checked box is on, not a third color, so it paints the filled box
  // and tints the card exactly as a checked one does.
  const on = $derived(checked || indeterminate);
  /**
   * Both marks stay mounted and move opacity and scale on the fast rung, the
   * box's own clock, so choosing reads as the box filling in. A mark that
   * mounted in one frame popped into a box whose color was still easing over.
   * The scale is a transform, because Tailwind's `scale-*` sets the separate
   * `scale` property, which a transition on transform never moves. A path
   * scales from its view box's corner unless its origin is the center.
   */
  const MARK = 'origin-center transition-[opacity,transform]';
  const markClass = (shown: boolean) =>
    `${MARK} ${shown ? 'opacity-100 transform-none' : 'opacity-0 transform-[scale(0.5)]'}`;

  // A card fills its column. An inline option must not: stretched to the full
  // width of the field wrapper, the label swallows the empty space beside it
  // and a stray click far from the box toggles the value.
  const rootClass = $derived(variant === 'card' ? FIELD_WRAP : `${FIELD_WRAP} items-start`);

  /**
   * What bind:checked writes: a tick made before the page hydrated, a form
   * reset or a change. A read-only box takes none of them and puts the input
   * back. Its default moves too, because a reset the reader clicks reaches
   * here before the browser puts every input back to its default.
   */
  function take(next: boolean) {
    if (!readonly) checked = next;
    else if (inputEl) inputEl.defaultChecked = inputEl.checked = checked;
  }

  function handleChange(e: Event & { currentTarget: HTMLInputElement }) {
    if (readonly) return;
    // Disabled is enforced here as well as on the input. The native attribute
    // is what stops a real click, and it is the only thing that does, so a
    // change arriving any other way (a synthetic event, a script driving the
    // node) would still move the bound value with nothing on screen to say so.
    // bind:checked has already taken the input's new state, so a disabled box
    // puts the input and the value back.
    if (disabled) {
      e.currentTarget.checked = !e.currentTarget.checked;
      checked = e.currentTarget.checked;
      return;
    }
    // The DOM clears indeterminate on the first click. Leaving the prop set
    // would repaint the mixed bar over a box the user has just ticked.
    indeterminate = false;
    checked = e.currentTarget.checked;
    onchange?.(checked);
  }
</script>

<!-- A required box nobody can tick would block its form for good, so a
     read-only one drops the constraint, as the browser does for a read-only
     text field.

     bind:checked and not {checked}: a visitor can tick the box before the
     page hydrates. A one-way prop is written over the input when the page
     hydrates and clears that tick. The binding reads the input's live state
     instead, the same way the browser kept it. -->
{#snippet control()}
  <input
    bind:this={inputEl}
    type="checkbox"
    id={fieldId}
    {name}
    {value}
    required={required && !readonly}
    {disabled}
    bind:checked={() => checked, take}
    {indeterminate}
    aria-checked={indeterminate ? 'mixed' : undefined}
    aria-readonly={readonly ? 'true' : undefined}
    aria-invalid={error ? 'true' : undefined}
    aria-labelledby={label ? `${fieldId}-label` : undefined}
    aria-describedby={messageId}
    onclick={(e) => {
      // The browser ignores a readonly attribute on a checkbox. A canceled
      // click leaves it as it was, and Space arrives as a click too.
      if (readonly) e.preventDefault();
    }}
    onchange={handleChange}
    class="{CHOICE_INPUT}{readonly ? ' aria-readonly:cursor-default' : ''}"
  />
{/snippet}

{#snippet mark()}
  <span
    class="{choiceBox('checkbox', size, checked, indeterminate, assist.suggested, readonly)} mt-0.5"
  >
    <!-- Both marks are stroked paths on one 10 by 8 grid. A Unicode check
         lands at whatever weight the reader's font gives it, visibly lighter
         than every other icon in the kit, and the mixed bar has no glyph that
         is not a minus sign standing in for one. Both stay mounted, so a box
         that turns from mixed to checked crosses one mark over to the other
         in place. -->
    <svg width="10" height="8" viewBox="0 0 10 8" fill="none" aria-hidden="true">
      <path
        d={CHOICE_MARK.check}
        class={markClass(on && !indeterminate)}
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <path
        d={CHOICE_MARK.mixed}
        class={markClass(indeterminate)}
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </span>
{/snippet}

{#snippet body()}
  {#if label || description || Icon}
    <span class={CHOICE_LABEL_STACK}>
      {#if label || Icon}
        <span class="flex items-center gap-2">
          {#if Icon}
            <span class={choiceIcon(size)}><Icon size={CHOICE_ICON_PX[size]} /></span>
          {/if}
          <!-- Named by aria-labelledby rather than by the wrapping label, so
               the description below stays a description. Read as the label's
               own text it became part of the name, and the reader heard the
               whole paragraph before it reached the checked state. -->
          {#if label && plainLabel}
            <span
              id="{fieldId}-label"
              class={labelHidden ? `${choiceLabel(size)} sr-only` : choiceLabel(size)}
            >
              {label}{#if required}<span class="ms-0.5 text-danger" aria-hidden="true">
                  *
                </span>{/if}
            </span>
          {:else if label}
            <FieldLabel
              id="{fieldId}-label"
              text={label}
              {required}
              class={choiceLabel(size)}
              hidden={labelHidden}
              {assist}
            />
          {/if}
        </span>
      {/if}
      {#if description}
        <span id="{fieldId}-description" class={CHOICE_DESCRIPTION}>{description}</span>
      {/if}
    </span>
  {/if}
{/snippet}

<div
  data-field
  data-no-ai={noAI ? '' : undefined}
  class="{rootClass} {cls}{assist.pending ? ASSIST_WRAP : ''}"
>
  {#if variant === 'card'}
    <!-- The input covers the whole card, so the card surface is the element the
         peer ring can reach and the box inside it is not. That is deliberate:
         one control gets one focus indicator, and a ring on the box drawn
         inside a ring on the card reads as two separate things to focus. -->
    <label class="relative block">
      {@render control()}
      <span class="{choiceWrap('card', on, disabled, readonly)} {CHOICE_FOCUS}">
        {@render mark()}
        {@render body()}
      </span>
    </label>
  {:else}
    <label class={choiceWrap('inline', on, disabled, readonly)}>
      <span class="relative flex shrink-0 items-center justify-center">
        {@render control()}
        {@render mark()}
      </span>
      {@render body()}
    </label>
  {/if}{#if assist.pending}<AssistActions field={assist} focus={() => inputEl} />{/if}

  {#if error || hint}<FieldMessage base={fieldId} {error} {hint} />{/if}
</div>
