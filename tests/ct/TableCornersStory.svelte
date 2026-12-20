<script lang="ts">
  // One table that ends on its body and one that ends on a footer, so the
  // corner rounding can be read on the last body row of each.
  import Table from '../../src/lib/components/Table.svelte';
</script>

<div class="flex flex-col gap-6 bg-ink p-6">
  <Table label="Without a footer">
    <thead>
      <tr><th>Item</th><th>Amount</th></tr>
    </thead>
    <tbody>
      <tr><td>Pro plan</td><td>$15.00</td></tr>
      <tr data-testid="plain-last"><td>GraphQL API</td><td>$8.00</td></tr>
    </tbody>
  </Table>

  <Table label="With a footer">
    <thead>
      <tr><th>Item</th><th>Amount</th></tr>
    </thead>
    <tbody>
      <tr><td>Pro plan</td><td>$15.00</td></tr>
      <tr data-testid="footed-last"><td>GraphQL API</td><td>$8.00</td></tr>
    </tbody>
    <tfoot>
      <tr><th scope="row">Total paid</th><td>$23.00</td></tr>
    </tfoot>
  </Table>
</div>
