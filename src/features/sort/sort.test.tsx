import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import App from '@/App';

const open = async (path: string, heading: string) => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { level: 1, name: heading });
  return user;
};
const note = () => screen.getByTestId('note');
const bars = () =>
  within(screen.getByRole('list', { name: 'The array' }))
    .getAllByRole('listitem')
    .map((li) => li.getAttribute('aria-label'));
const valuesField = () => screen.getByRole('textbox', { name: 'Values, separated by commas' });

describe('binary search page', () => {
  it('finds the first 6 in the example, and says where a missing value would go', async () => {
    const user = await open('/algorithm/binary-search', 'Binary search');
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('a[3] = 6: this is the first 6 in the array');
    const target = screen.getByRole('textbox', { name: 'Target' });
    await user.clear(target);
    await user.type(target, '7');
    expect(note()).toHaveTextContent(/^We want the first index/);
    act(() => target.blur());
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('So 7 is not in the array. Index 6 is where it would go');
  });

  it('sorts typed values and says so', async () => {
    const user = await open('/algorithm/binary-search', 'Binary search');
    await user.clear(valuesField());
    await user.type(valuesField(), '9, 1, 5');
    expect(screen.getByText(/values are used in sorted order/)).toBeInTheDocument();
    expect(bars().slice(0, 3)).toEqual(['a[0] = 1', 'a[1] = 5', 'a[2] = 9']);
  });
});

describe('quicksort page', () => {
  it('steps through the partition and finishes sorted', async () => {
    const user = await open('/algorithm/quicksort', 'Quicksort');
    expect(note()).toHaveTextContent(
      /^quicksort\(a, 0, 9\) has 10 values. The pivot is the last one, 5/,
    );
    await user.keyboard('{ArrowRight}');
    expect(note()).toHaveTextContent(/^a\[0\] = 6 > 5, so it stays in the right part/);
    expect(screen.getByRole('region', { name: 'Call stack' })).toHaveTextContent('0..9');
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/^Sorted, with \d+ comparisons/);
    expect(bars()[0]).toBe('a[0] = 1, in its final place');
  });

  it('starts over on typed values and explains errors', async () => {
    const user = await open('/algorithm/quicksort', 'Quicksort');
    await user.keyboard('{ArrowRight}{ArrowRight}');
    await user.clear(valuesField());
    await user.type(valuesField(), '1, 2, 3, x');
    expect(screen.getByRole('alert')).toHaveTextContent('“x” is not a whole number');
    await user.type(valuesField(), '{Backspace}{Backspace}{Backspace}, 4');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(note()).toHaveTextContent(/^quicksort\(a, 0, 3\) has 4 values/);
    act(() => valuesField().blur());
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('That is the worst case: n(n − 1)/2 = 6 comparisons');
  });

  it('opens the array from the link and makes new ones from the presets', async () => {
    const user = await open('/algorithm/quicksort?a=5,3,8', 'Quicksort');
    expect(bars()).toEqual(['a[0] = 5', 'a[1] = 3', 'a[2] = 8, pivot']);
    expect(valuesField()).toHaveValue('5, 3, 8');
    await user.click(screen.getByRole('radio', { name: 'Reversed' }));
    const values = bars().map((b) => Number(b!.match(/= (−?\d+)/)![1].replace('−', '-')));
    expect(values).toEqual([...values].sort((x, y) => y - x));
  });

  it('says so when the link is damaged', async () => {
    await open('/algorithm/quicksort?a=5,abc', 'Quicksort');
    expect(screen.getByRole('alert')).toHaveTextContent("can't be read");
  });
});

describe('merge sort page', () => {
  it('fills aux and shows the calls', async () => {
    const user = await open('/algorithm/merge-sort', 'Merge sort');
    expect(note()).toHaveTextContent(/^merge_sort\(a, 0, 8\) gets 8 values/);
    const aux = () => within(screen.getByRole('region', { name: 'aux' }));
    while (!/goes to aux/.test(note().textContent ?? '')) await user.keyboard('{ArrowRight}');
    expect(note()).toHaveTextContent('27 goes to aux');
    expect(aux().getByRole('listitem', { name: 'aux[0] = 27' })).toBeInTheDocument();
    expect(
      screen.getByRole('listitem', { name: 'merge_sort(a, 0, 8), waiting for a call inside it' }),
    ).toBeInTheDocument();
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('Sorted, with');
  });
});

describe('heap sort page', () => {
  it('draws the same values as a tree', async () => {
    const user = await open('/algorithm/heap-sort', 'Heap sort');
    const tree = () => within(screen.getByRole('region', { name: 'The heap as a tree' }));
    expect(tree().getAllByRole('listitem')).toHaveLength(10);
    await user.keyboard('{ArrowRight}');
    expect(note()).toHaveTextContent(/^a\[4\] = 1 has one child, 6, and it is bigger/);
    expect(
      tree().getByRole('listitem', { name: 'a[4] = 1, being sifted down' }),
    ).toBeInTheDocument();
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('Sorted, with');
  });
});

describe('quickselect page', () => {
  it('finds the k-th largest, and k follows the field', async () => {
    const user = await open('/algorithm/quickselect', 'Quickselect: k-th largest');
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('The 4th largest value is 4');
    const k = screen.getByRole('textbox', { name: 'k' });
    await user.clear(k);
    await user.type(k, '1');
    act(() => k.blur());
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('The 1st largest value is 6');
    await user.clear(k);
    await user.type(k, '50');
    expect(screen.getByText('k must be a whole number from 1 to 9.')).toBeInTheDocument();
  });
});
