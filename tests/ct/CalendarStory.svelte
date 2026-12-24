<script lang="ts">
  import { untrack } from 'svelte';
  import Calendar from '../../src/lib/components/Calendar.svelte';

  let {
    start = '2026-07',
    locale = 'en-US',
    width = undefined,
  }: {
    start?: string;
    locale?: string;
    /** The width of the box around the calendar, in pixels. */
    width?: number;
  } = $props();

  let month = $state(untrack(() => start));
  let ranges = $state<string[]>([]);

  const NAMES = [
    'Spring sale',
    'Trail shoes for long days',
    'Opening hours',
    'Returns',
    'Gift cards',
  ];
  const items = [
    ...NAMES.map((label, i) => ({ id: `a${i}`, label, date: '2026-07-15', href: `#a${i}` })),
    { id: 'b0', label: 'Summer hours', date: '2026-07-31', href: '#b0' },
    { id: 'c0', label: 'August letter', date: '2026-08-04', href: '#c0' },
    { id: 'd0', label: 'Closed', date: '2026-07-06' },
  ];
</script>

<div style={width === undefined ? undefined : `width:${width}px`}>
  <Calendar
    label="Pages by publish date"
    {items}
    {locale}
    bind:month
    onrangechange={(range) => ranges.push(`${range.start} to ${range.end}`)}
  />
</div>
<button type="button">After the calendar</button>
<p data-testid="month">{month}</p>
<p data-testid="ranges">{ranges.join(' | ')}</p>
