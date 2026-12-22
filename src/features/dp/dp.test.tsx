import { act, render, screen } from '@testing-library/react';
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
const blur = () => act(() => (document.activeElement as HTMLElement | null)?.blur());

describe('edit distance page', () => {
  it('fills the table and reads the edits back', async () => {
    const user = await open('/algorithm/edit-distance', 'Edit distance');
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(note()).toHaveTextContent(/^'h' ≠ 'r', so take the cheapest/);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(
      "Done: 3 edits turn 'horse' into 'ros': replace 'h' with 'r', delete 'r', delete 'e'.",
    );
  });

  it('restarts when a word changes', async () => {
    const user = await open('/algorithm/edit-distance', 'Edit distance');
    await user.keyboard('{End}');
    const field = screen.getByRole('textbox', { name: /^To/ });
    await user.clear(field);
    await user.type(field, 'horse');
    blur();
    expect(note()).toHaveTextContent(/^dp\[i\]\[j\] will be the fewest edits/);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/same word, so 0 edits/);
  });
});

describe('knapsack page', () => {
  it('picks the items, and greedy fails where it should', async () => {
    const user = await open('/algorithm/knapsack', '0/1 knapsack');
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(
      'Done: take items 2 and 3. They weigh 7 of the 7 allowed and are worth 9.',
    );
    await user.click(screen.getByRole('radio', { name: 'Greedy fails' }));
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('Done: take items 2 and 3. They weigh 10 of the 10 allowed');
  });

  it('edits the items and the room', async () => {
    const user = await open('/algorithm/knapsack', '0/1 knapsack');
    await user.click(screen.getByRole('button', { name: 'Remove item 3' }));
    const room = screen.getByRole('textbox', { name: /Room/ });
    await user.clear(room);
    await user.type(room, '9');
    blur();
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(
      'Done: take items 1, 2 and 3. They weigh 9 of the 9 allowed and are worth 12.',
    );
    await user.clear(room);
    await user.type(room, '99');
    expect(screen.getByRole('alert')).toHaveTextContent('from 0 to 12');
  });
});

describe('coin change page', () => {
  it('makes 11 and reads the coins back', async () => {
    const user = await open('/algorithm/coin-change', 'Coin change');
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('Done: 11 = 1 + 5 + 5, 3 coins.');
  });

  it('says when the amount is impossible', async () => {
    const user = await open('/algorithm/coin-change?coins=2&amount=3', 'Coin change');
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(
      'dp[3] is still ∞: no mix of coins 2 adds up to 3. Return −1.',
    );
    await user.click(screen.getByRole('radio', { name: 'Greedy fails' }));
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('Done: 6 = 3 + 3, 2 coins.');
  });
});
