<script lang="ts">
  import FileIcon from '@lucide/svelte/icons/file';
  import { on } from 'svelte/events';
  import Button from './Button.svelte';
  import FieldLabel from '../internal/FieldLabel.svelte';
  import { assistField } from '../internal/assist.svelte.js';
  import FieldMessage from '../internal/FieldMessage.svelte';
  import { FIELD_WRAP, describedBy } from '../internal/field.js';
  import { acceptsFile, describeAccept, describeRefusal } from '../internal/accept.js';
  interface Props {
    id?: string;
    name?: string;
    /** The file types to offer, as the input's `accept` attribute. Listed under the prompt in plain words. */
    accept?: string;
    /** Takes more than one file. */
    multiple?: boolean;
    disabled?: boolean;
    error?: string;
    hint?: string;
    label?: string;
    class?: string;
    /** Runs with the chosen or dropped files, and with the emptied list once they are removed. */
    onchange?: (files: FileList | null) => void;
    /**
     * Keeps the value from an assistant: a FormAssist never reports it and
     * never fills it. Also marks the control `data-no-ai` for a browser agent.
     */
    noAI?: boolean;
  }

  let {
    id = undefined,
    name = undefined,
    accept = undefined,
    multiple = false,
    disabled = false,
    error = undefined,
    hint = undefined,
    label = undefined,
    class: cls = '',
    onchange = undefined,
    noAI = false,
  }: Props = $props();

  // Withheld by its kind: a file is described by its label alone and never filled.
  assistField({
    get name() {
      return name;
    },
    get label() {
      return label;
    },
    kind: 'file',
    get noAI() {
      return noAI;
    },
    get value() {
      return null;
    },
    set value(_) {},
  });

  // $props.id() and not the label, as every other field: without an id the
  // label pointed at nothing and the messages had no ids to be described by.
  const uid = $props.id();
  const fieldId = $derived(id ?? uid);

  let dragOver = $state(false);
  const types = $derived(describeAccept(accept ?? ''));

  let inputEl = $state<HTMLInputElement>();
  // The files on the input, kept here because a file input's selection is
  // not reactive and a caller may pass no onchange to draw it.
  let chosen = $state<File[]>([]);
  const names = $derived(chosen.map((file) => file.name).join(', '));
  // Why the last drop left files out. The caller's own error wins over it.
  let refused = $state('');
  const shownError = $derived(error || refused || undefined);

  // A form reset empties the input and fires no change event.
  $effect(() => {
    const form = inputEl?.form;
    if (!form) return;
    return on(form, 'reset', () => {
      chosen = [];
      refused = '';
    });
  });

  function handleChange(e: Event & { currentTarget: HTMLInputElement }) {
    chosen = [...(e.currentTarget.files ?? [])];
    refused = '';
    onchange?.(e.currentTarget.files);
  }

  // A drop has no picker to filter it, so the field keeps what the picker
  // would have offered: the accepted types, and one file unless it takes
  // several. The kept files go on the input, so a form that posts natively
  // sends them. A drop that keeps nothing leaves the earlier choice alone,
  // and the field says which files it left out.
  function handleDrop(e: DragEvent) {
    e.preventDefault();
    dragOver = false;
    if (disabled || !inputEl) return;
    const dropped = [...(e.dataTransfer?.files ?? [])];
    const kept = dropped.filter((file) => acceptsFile(accept ?? '', file));
    refused = describeRefusal(
      dropped.filter((file) => !kept.includes(file)).map((file) => file.name),
      accept ?? '',
    );
    if (kept.length === 0) return;
    const transfer = new DataTransfer();
    for (const file of multiple ? kept : kept.slice(0, 1)) transfer.items.add(file);
    inputEl.files = transfer.files;
    chosen = [...transfer.files];
    onchange?.(inputEl.files);
  }

  // The button leaves with the choice, so focus returns to the input rather
  // than falling to the page.
  function clear() {
    if (!inputEl) return;
    inputEl.value = '';
    chosen = [];
    refused = '';
    onchange?.(inputEl.files);
    inputEl.focus();
  }
</script>

<div data-field data-no-ai={noAI ? '' : undefined} class="{FIELD_WRAP} {cls}">
  {#if label}
    <FieldLabel for={fieldId} text={label} />
  {/if}

  <!-- The dashed border rests on line, the soft edge every field draws, and
       the prompt inside names the region. The
       hover is full-strength brand, because a focus-adjacent color dropped to
       half alpha reads as a weaker affordance for no reason a user can infer.
       The input is sr-only, so the ring the browser draws on it lands on a
       clipped 1px box nobody sees. The drop target shows focus on its own
       edge instead: the dashes close into a solid line in every state, and
       outside an error the line turns the focus color, as a field's does. A
       ring beside the dashes read as a second outline. -->
  <label
    class="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl
      border-2 border-dashed px-4 py-8 text-center transition-colors
      has-[input:focus-visible]:border-solid
      {shownError
      ? 'border-danger bg-danger/5 not-has-disabled:hover:bg-danger/8'
      : dragOver
        ? 'border-brand bg-brand/8'
        : 'border-line-field bg-surface-2/40 not-has-disabled:not-has-focus-visible:hover:border-brand not-has-disabled:hover:bg-brand/5 has-[input:focus-visible]:border-focus'}
      {disabled ? 'cursor-not-allowed opacity-50' : ''}"
    ondragover={(e) => {
      e.preventDefault();
      dragOver = true;
    }}
    ondragleave={() => (dragOver = false)}
    ondrop={handleDrop}
  >
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={shownError ? 'text-danger' : 'text-faint'}
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
    <div class="text-sm">
      <span class="{shownError ? 'text-danger' : 'text-brand'} font-medium">
        {multiple ? 'Choose files' : 'Choose a file'}
      </span>
      <span class="text-muted">{multiple ? ' or drop them here' : ' or drop it here'}</span>
      {#if types}<p class="mt-0.5 text-xs text-faint [overflow-wrap:anywhere]">{types}</p>{/if}
    </div>
    <input
      type="file"
      id={fieldId}
      {name}
      {accept}
      {multiple}
      {disabled}
      bind:this={inputEl}
      onchange={handleChange}
      aria-invalid={shownError ? 'true' : undefined}
      aria-describedby={describedBy(fieldId, shownError, hint)}
      class="sr-only"
    />
  </label>

  {#if chosen.length > 0}
    <div
      class="flex items-center gap-2 rounded-lg border border-line bg-surface-2/40 py-1 ps-3 pe-1 text-sm"
    >
      <FileIcon size={16} class="shrink-0 text-faint" aria-hidden="true" />
      <p class="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {#if chosen.length === 1}
          <span class="font-medium text-fg">{chosen[0].name}</span>
        {:else}
          <span class="font-medium text-fg">{chosen.length} files</span>
          <span class="text-muted">{names}</span>
        {/if}
      </p>
      <Button
        variant="ghost"
        size="sm"
        hint={false}
        aria-label={chosen.length === 1
          ? `Remove ${chosen[0].name}`
          : `Remove ${chosen.length} files`}
        {disabled}
        onclick={clear}
      >
        Remove
      </Button>
    </div>
  {/if}

  <FieldMessage base={fieldId} error={shownError} {hint} />
</div>
