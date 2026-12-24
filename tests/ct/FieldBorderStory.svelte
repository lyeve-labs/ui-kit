<script lang="ts">
  // Every kind of field frame and choice, once on a card and once on the
  // page, so a resting edge can be read against both grounds.
  import Card from '../../src/lib/components/Card.svelte';
  import Checkbox from '../../src/lib/components/Checkbox.svelte';
  import CopyField from '../../src/lib/components/CopyField.svelte';
  import Input from '../../src/lib/components/Input.svelte';
  import MultiSelect from '../../src/lib/components/MultiSelect.svelte';
  import NumberInput from '../../src/lib/components/NumberInput.svelte';
  import Radio from '../../src/lib/components/Radio.svelte';
  import Select from '../../src/lib/components/Select.svelte';
  import Textarea from '../../src/lib/components/Textarea.svelte';
  import TimePicker from '../../src/lib/components/TimePicker.svelte';
  import Toggle from '../../src/lib/components/Toggle.svelte';

  const options = [
    { value: 'read', label: 'Read' },
    { value: 'write', label: 'Write' },
  ];
</script>

{#snippet fields(on: string)}
  <div data-testid="fields-{on}" class="grid gap-4 sm:grid-cols-2">
    <Input label="Name" placeholder="Ada Lovelace" />
    <Select label="Scope" {options} value="read" />
    <MultiSelect label="Scopes" {options} />
    <CopyField label="Key" value="lyv_live_7919" />
    <NumberInput label="Hours" value={1} />
    <TimePicker label="Starts" value="09:30" />
    <Textarea label="Note" />
    <div class="flex flex-wrap items-center gap-4">
      <Checkbox label="Notify" />
      <Radio name="plan-{on}" value="a" label="Monthly" />
      <Toggle label="Active" />
    </div>
  </div>
{/snippet}

<div class="min-h-screen bg-ink p-4 sm:p-6">
  <div class="mx-auto grid max-w-4xl gap-6">
    <Card>{@render fields('card')}</Card>
    {@render fields('page')}
  </div>
</div>
