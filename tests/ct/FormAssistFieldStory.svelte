<script lang="ts">
  // One field in a FormAssist, chosen by kind, with a button that suggests a
  // value for it from inside the page, where the registry lives.
  import FormAssist from '../../src/lib/components/FormAssist.svelte';
  import Input from '../../src/lib/components/Input.svelte';
  import SegmentedControl from '../../src/lib/components/SegmentedControl.svelte';
  import ColorField from '../../src/lib/components/ColorField.svelte';
  import { assistForms } from '../../src/lib/internal/assist.svelte.js';

  interface Props {
    kind: 'input' | 'bare' | 'segments' | 'swatches';
  }

  let { kind }: Props = $props();

  let text = $state('');
  let pick = $state('a');
  let color = $state('red');
  const options = [
    { value: 'a', label: 'Small' },
    { value: 'b', label: 'Large' },
  ];
  const swatches = [
    { value: 'red', label: 'Red', color: '#c00' },
    { value: 'blue', label: 'Blue', color: '#00c' },
  ];
  const values = {
    input: 'release-key',
    bare: 'release-key',
    segments: 'b',
    swatches: 'blue',
  };
  const suggest = () => assistForms()[0]?.suggest({ field: values[kind] });
</script>

<form>
  <FormAssist label="Settings">
    {#if kind === 'input'}
      <Input name="field" label="Name" bind:value={text} />
    {:else if kind === 'bare'}
      <Input name="field" aria-label="Name" bind:value={text} />
    {:else if kind === 'segments'}
      <SegmentedControl name="field" label="Size" {options} bind:value={pick} />
    {:else}
      <ColorField name="field" label="Color" {swatches} bind:value={color} />
    {/if}
    <p data-testid="below">Below</p>
  </FormAssist>
</form>
<button type="button" onclick={suggest}>Suggest</button>
