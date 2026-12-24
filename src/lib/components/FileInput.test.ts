import { fireEvent, render } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import FileInput from './FileInput.svelte';

/** The bare divider token, which must never identify a control on its own. */

/** The dashed drop target, which is the first label only when there is no field label. */
function dropzone(container: HTMLElement): HTMLElement {
  const labels = [...container.querySelectorAll<HTMLElement>('label')];
  return labels[labels.length - 1];
}

function input(container: HTMLElement): HTMLInputElement {
  return container.querySelector('input[type="file"]') as HTMLInputElement;
}

/** Sets what the picker returned, which jsdom has no dialog to fill. */
function choose(el: HTMLInputElement, files: File[]): void {
  Object.defineProperty(el, 'files', { configurable: true, value: files });
}

describe('FileInput', () => {
  it('shows focus on the drop target as one solid edge, since the input itself is sr-only', () => {
    // A ring beside the dashed border read as a second outline.
    const { container } = render(FileInput, { props: { id: 'f', label: 'Logo' } });
    const input = container.querySelector('input[type="file"]');
    expect(input?.classList).toContain('sr-only');
    const target = input?.closest('label');
    expect(target?.classList).toContain('has-[input:focus-visible]:border-solid');
    expect(target?.classList).toContain('has-[input:focus-visible]:border-focus');
    expect([...(target?.classList ?? [])].filter((c) => c.includes('ring'))).toEqual([]);
  });

  it('renders the upload prompt', () => {
    const { getByText } = render(FileInput, { props: {} });
    expect(getByText('Choose a file')).toBeTruthy();
  });

  it('renders a label and the accepted types', () => {
    const { getByText } = render(FileInput, {
      props: { label: 'Avatar', accept: 'image/png' },
    });
    expect(getByText('Avatar')).toBeTruthy();
    expect(getByText('PNG')).toBeTruthy();
  });

  it('names the accepted types in a short line and hands the browser the raw list', () => {
    const accept =
      '.csv,.json,.xlsx,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const { container, getByText, queryByText } = render(FileInput, { props: { accept } });
    expect(getByText('CSV, JSON, or XLSX')).toBeTruthy();
    expect(queryByText(accept)).toBeNull();
    expect(input(container).getAttribute('accept')).toBe(accept);
  });

  it('wraps a type it cannot shorten inside the drop target', () => {
    const accept = 'application/vnd.example.a-long-vendor-type-with-no-short-name';
    const { getByText } = render(FileInput, { props: { accept } });
    expect(getByText(accept).className).toContain('[overflow-wrap:anywhere]');
  });

  it('forwards the file input type and accept to the input', () => {
    const { container } = render(FileInput, { props: { accept: '.pdf', multiple: true } });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input.getAttribute('accept')).toBe('.pdf');
    expect(input.multiple).toBe(true);
  });

  it('fires onchange when the file input changes', async () => {
    const onchange = vi.fn();
    const { container } = render(FileInput, { props: { onchange } });
    await fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement);
    expect(onchange).toHaveBeenCalledOnce();
  });

  it('shows the name of the file chosen in the picker', async () => {
    const { container, getByText } = render(FileInput, { props: { label: 'Definition' } });
    choose(input(container), [new File(['{}'], 'orders-with-customer.json')]);
    await fireEvent.change(input(container));
    expect(getByText('orders-with-customer.json')).toBeTruthy();
  });

  it('counts the files when the field takes several', async () => {
    const { container, getByText } = render(FileInput, { props: { multiple: true } });
    choose(input(container), [new File(['a'], 'a.csv'), new File(['b'], 'b.csv')]);
    await fireEvent.change(input(container));
    expect(getByText('2 files')).toBeTruthy();
    expect(getByText('a.csv, b.csv')).toBeTruthy();
  });

  it('clears the choice from a button and hands the caller the empty input', async () => {
    const onchange = vi.fn();
    const { container, getByRole, queryByText } = render(FileInput, { props: { onchange } });
    choose(input(container), [new File(['{}'], 'flow.json')]);
    await fireEvent.change(input(container));
    const remove = getByRole('button', { name: 'Remove flow.json' });
    expect(remove.tagName).toBe('BUTTON');
    expect(remove.getAttribute('type')).toBe('button');
    await fireEvent.click(remove);
    expect(queryByText('flow.json')).toBeNull();
    expect(onchange).toHaveBeenLastCalledWith(input(container).files);
    expect(document.activeElement).toBe(input(container));
  });

  it('shows nothing chosen before a choice', () => {
    const { queryByRole } = render(FileInput, { props: {} });
    expect(queryByRole('button')).toBeNull();
  });

  it('shows an error message with danger styling', () => {
    const { container, getByText } = render(FileInput, { props: { error: 'Too big' } });
    expect(getByText('Too big').className).toContain('text-danger');
    expect(container.querySelector('svg')?.getAttribute('class')).toContain('text-danger');
  });

  it('disables the file input when disabled=true', () => {
    const { container } = render(FileInput, { props: { disabled: true } });
    expect((container.querySelector('input[type="file"]') as HTMLInputElement).disabled).toBe(true);
  });

  it('shows hint text when no error', () => {
    const { getByText } = render(FileInput, { props: { hint: 'Max 5MB' } });
    const hint = getByText('Max 5MB');
    expect(hint.className).toContain('text-faint');
  });

  it('shows error instead of hint when both are set', () => {
    const { getByText, queryByText } = render(FileInput, {
      props: { error: 'Too big', hint: 'Max 5MB' },
    });
    expect(getByText('Too big')).toBeTruthy();
    expect(queryByText('Max 5MB')).toBeNull();
  });

  it('shows drag-over styling when dragging over the drop zone', async () => {
    const { container } = render(FileInput, { props: {} });
    const label = dropzone(container);

    const classBefore = label.className;
    expect(classBefore.split(/\s+/)).toContain('border-line-field');
    expect(classBefore).not.toContain('bg-brand/8');

    await fireEvent.dragOver(label);
    const classDuring = label.className;
    expect(classDuring).toContain('bg-brand/8');
    expect(classDuring).toContain('border-brand');

    await fireEvent.dragLeave(label);
    const classAfter = label.className;
    expect(classAfter).not.toContain('bg-brand/8');
    expect(classAfter.split(/\s+/)).toContain('border-line-field');
  });

  it('rests the dropzone on the edge every field draws', () => {
    const { container } = render(FileInput, { props: {} });
    const tokens = dropzone(container).className.split(/\s+/);
    expect(tokens).toContain('border-line-field');
    expect(tokens).not.toContain('border-line-strong');
  });

  it('hovers to full-strength brand, never a focus color at reduced alpha', () => {
    // border-brand/50 read as a weaker affordance for no reason a user could
    // infer, and half-alpha brand does not clear the 3:1 boundary floor.
    const { container } = render(FileInput, { props: {} });
    const cls = dropzone(container).className;
    expect(cls).toContain('hover:border-brand');
    expect(cls).not.toMatch(/border-brand\//);
  });

  it('keeps the dropzone border stated once per state', () => {
    // Error, drag-over and rest are one ternary, so no two border colors can
    // land on the element at once and resolve by emitted order.
    const { container } = render(FileInput, { props: { error: 'Too big' } });
    const cls = dropzone(container).className;
    expect(cls).toContain('border-danger');
    expect(cls.split(/\s+/)).not.toContain('border-line-field');
  });

  it('points aria-describedby at whichever message is on screen', () => {
    const withError = render(FileInput, { props: { id: 'doc', error: 'Too big' } });
    expect(input(withError.container).getAttribute('aria-describedby')).toBe('doc-error');
    expect(input(withError.container).getAttribute('aria-invalid')).toBe('true');

    const withHint = render(FileInput, { props: { id: 'doc2', hint: 'Max 5MB' } });
    expect(input(withHint.container).getAttribute('aria-describedby')).toBe('doc2-hint');
    expect(input(withHint.container).getAttribute('aria-invalid')).toBeNull();
  });

  it('names one duration for the color transition it declares', () => {
    const { container } = render(FileInput, { props: {} });
    expect(dropzone(container).className).toMatch(/transition-colors(?!\s+duration-)/);
  });

  it('changes nothing on a drop that carries no file', async () => {
    // A drag of text or a link carries no file. The picker never reports an
    // empty choice, so neither does a drop.
    const onchange = vi.fn();
    const { container, queryByRole } = render(FileInput, { props: { onchange } });
    const label = dropzone(container);

    await fireEvent.dragOver(label);
    expect(label.className).toContain('bg-brand/8');
    await fireEvent.drop(label);
    expect(onchange).not.toHaveBeenCalled();
    expect(queryByRole('button')).toBeNull();
    expect(label.className).not.toContain('bg-brand/8');
  });

  it('does not fire onchange on drop when disabled', async () => {
    const onchange = vi.fn();
    const { container } = render(FileInput, { props: { disabled: true, onchange } });
    const label = dropzone(container);

    // Dragover still shows visual feedback but drop does nothing
    await fireEvent.dragOver(label);
    // Disabled has cursor-not-allowed and opacity-50 class
    expect(label.className).toContain('cursor-not-allowed');

    await fireEvent.drop(label);
    // onchange should not be called because disabled check
    expect(onchange).not.toHaveBeenCalled();
  });

  it('names its input and describes it by the hint without an id of its own', () => {
    const { getByLabelText, getByText } = render(FileInput, {
      props: { label: 'Logo', hint: 'PNG up to 1 MB' },
    });
    const input = getByLabelText('Logo') as HTMLInputElement;
    expect(input.type).toBe('file');
    expect(input.getAttribute('aria-describedby')).toBe(getByText('PNG up to 1 MB').id);
  });
});
