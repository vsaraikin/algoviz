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

describe('sliding window page', () => {
  const heading = 'Sliding window';

  it('steps through the LeetCode example', async () => {
    const user = await open('/algorithm/sliding-window', heading);
    expect(screen.getByText(/LeetCode 3, Longest Substring/)).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(note()).toHaveTextContent(/^'a' is new, so the window grows to 'a'/);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/^Done: the answer is 3/);
  });

  it('restarts on a typed string and refuses spaces', async () => {
    const user = await open('/algorithm/sliding-window', heading);
    await user.keyboard('{End}');
    const field = screen.getByRole('textbox', { name: /String/ });
    await user.clear(field);
    await user.type(field, 'bbbbb');
    expect(note()).toHaveTextContent(/^The window starts empty/);
    await user.type(field, ' ');
    expect(screen.getByRole('alert')).toHaveTextContent('Leave out spaces');
    blur();
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent("Done: the answer is 1. 'b' is the first window that long");
  });

  it('opens a string from the address', async () => {
    const user = await open('/algorithm/sliding-window?s=abcd', heading);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent("Done: the answer is 4, from 'abcd'.");
  });
});

describe('two pointers page', () => {
  it('finds 49, then works on typed heights', async () => {
    const user = await open('/algorithm/two-pointers', 'Two pointers');
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('Done: the most water is 49, between bars 1 and 8.');
    const field = screen.getByRole('textbox', { name: /Heights/ });
    await user.clear(field);
    await user.type(field, '3, 0, 3');
    blur();
    expect(note()).toHaveTextContent(/^Start with the widest container/);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('Done: the most water is 6, between bars 0 and 2.');
  });

  it('says why the lower bar goes', async () => {
    const user = await open('/algorithm/two-pointers', 'Two pointers');
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(note()).toHaveTextContent(/^The left bar \(1\) is lower\. Any narrower container/);
  });
});

describe('monotonic stack page', () => {
  it('answers each day and leaves the last ones at 0', async () => {
    const user = await open('/algorithm/monotonic-stack', 'Monotonic stack');
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(
      'Done. Days 6, 7 never see a warmer day, so their answers stay 0.',
    );
    await user.click(screen.getByRole('radio', { name: 'Cooling' }));
    expect(note()).toHaveTextContent(/^The stack holds days/);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('Done. Day 5 never sees a warmer day');
  });
});

describe('N-Queens page', () => {
  it('jumps from solution to solution', async () => {
    const user = await open('/algorithm/n-queens', 'Backtracking: N-Queens');
    await user.click(screen.getByRole('button', { name: /Next solution/ }));
    expect(note()).toHaveTextContent(/: solution 1\./);
    blur();
    await user.keyboard('s');
    expect(note()).toHaveTextContent(/: solution 2\./);
    expect(screen.getByRole('button', { name: /Next solution/ })).toBeDisabled();
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('Done: 2 solutions for 4 queens on a 4×4 board.');
  });

  it('counts 92 on the 8×8 board', async () => {
    const user = await open('/algorithm/n-queens', 'Backtracking: N-Queens');
    await user.click(screen.getByRole('radio', { name: '8×8' }));
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent('Done: 92 solutions for 8 queens on a 8×8 board.');
  });
});
