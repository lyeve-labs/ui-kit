<script lang="ts">
  // A form whose submit the server refuses, either for a field it names or
  // as a whole, the way a page draws an action's answer.
  import Alert from '../../src/lib/components/Alert.svelte';
  import Button from '../../src/lib/components/Button.svelte';
  import Input from '../../src/lib/components/Input.svelte';
  import { focusRefusal } from '../../src/lib/utils/focus-refusal.js';

  type Answer = { error?: string; emailError?: string; at: number } | null;

  let { answers }: { answers: Answer[] } = $props();

  let form = $state<Answer>(null);
  let submits = $state(0);

  function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    form = answers[submits % answers.length];
    submits++;
  }
</script>

<form {onsubmit} {@attach focusRefusal(form)}>
  {#if form?.error}
    <Alert tone="danger">{form.error}</Alert>
  {/if}
  <Input label="Name" name="name" />
  <Input label="Email" name="email" error={form?.emailError} />
  <Button type="submit">Save</Button>
</form>
