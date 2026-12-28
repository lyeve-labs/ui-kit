<script lang="ts">
  import Checkbox from '../../src/lib/components/Checkbox.svelte';
  import ColorField from '../../src/lib/components/ColorField.svelte';
  import SegmentedControl from '../../src/lib/components/SegmentedControl.svelte';
  import Select from '../../src/lib/components/Select.svelte';

  interface Props {
    readonly?: boolean;
    /** The callbacks a control fires when its value changes. */
    onmove?: (name: string) => void;
  }

  let { readonly = true, onmove = undefined }: Props = $props();

  const plans = [
    { value: 'free', label: 'Free' },
    { value: 'team', label: 'Team' },
    { value: 'scale', label: 'Scale' },
  ];
  const swatches = [
    { value: 'brand', label: 'Brand', color: '#2F6FEB' },
    { value: 'accent', label: 'Accent', color: '#F59E0B' },
  ];
  const links = [
    { value: 'week', label: 'Week', href: '#week' },
    { value: 'month', label: 'Month', href: '#month' },
  ];

  let plan = $state<string | null>('team');
  let hex = $state('#2F6FEB');
  let swatch = $state('brand');
  let mode = $state('team');
  let remember = $state(true);
</script>

<!-- Enter in a read-only text field still submits its form, which would leave the page. -->
<form class="flex w-80 flex-col gap-4 p-4" onsubmit={(e) => e.preventDefault()}>
  <button type="button">Before</button>
  <Select
    label="Plan"
    name="plan"
    options={plans}
    bind:value={plan}
    {readonly}
    onvaluechange={() => onmove?.('plan')}
  />
  <ColorField label="Hex" name="hex" bind:value={hex} {readonly} />
  <ColorField label="Swatch" name="swatch" {swatches} bind:value={swatch} {readonly} />
  <SegmentedControl
    label="Mode"
    name="mode"
    options={plans}
    bind:value={mode}
    {readonly}
    onchange={() => onmove?.('mode')}
  />
  <SegmentedControl label="Range" options={links} value="week" {readonly} />
  <Checkbox
    label="Remember"
    name="remember"
    value="yes"
    bind:checked={remember}
    {readonly}
    onchange={() => onmove?.('remember')}
  />
  <Checkbox
    label="Some"
    variant="card"
    indeterminate
    {readonly}
    onchange={() => onmove?.('some')}
  />
  <button type="button">After</button>
  <button type="reset">Reset</button>
</form>
