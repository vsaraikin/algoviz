import { render, screen, within } from '@testing-library/react';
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
const form = () => within(screen.getByRole('form', { name: 'Add an operation' }));
const opsList = () => within(screen.getByRole('list', { name: 'Operations' }));

describe('LRU cache page', () => {
  const heading = 'LRU cache';

  it('steps through the LeetCode example', async () => {
    const user = await open('/algorithm/lru-cache', heading);
    await user.keyboard('{ArrowRight}');
    expect(note()).toHaveTextContent(/^put\(1, 1\): 1 is new/);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/Return 4\.$/);
    expect(
      opsList().getByRole('button', { name: 'Go to get(2), returned -1' }),
    ).toBeInTheDocument();
  });

  it('opens an added operation at its first step, and restarts on a new capacity', async () => {
    const user = await open('/algorithm/lru-cache', heading);
    await user.click(form().getByRole('radio', { name: 'get' }));
    await user.type(form().getByRole('textbox', { name: 'key' }), '3');
    await user.click(form().getByRole('button', { name: 'Add' }));
    expect(note()).toHaveTextContent(/^get\(3\): the map points straight at the node of 3/);
    await user.click(screen.getByRole('button', { name: 'More capacity' }));
    expect(note()).toHaveTextContent(/^An empty cache with room for 3\./);
  });

  it('says what is wrong with a bad key, and removes an operation', async () => {
    const user = await open('/algorithm/lru-cache', heading);
    await user.type(form().getByRole('textbox', { name: 'key' }), 'abc');
    await user.click(form().getByRole('button', { name: 'Add' }));
    expect(screen.getByText(/The key must be a whole number from 0 to 99/)).toBeInTheDocument();
    await user.click(opsList().getByRole('button', { name: 'Remove put(1, 1)' }));
    expect(opsList().queryByRole('button', { name: /^Go to put\(1, 1\)/ })).not.toBeInTheDocument();
  });

  it('reads a shared link at the step it names', async () => {
    await open('/algorithm/lru-cache?c=1&ops=put.5.50_put.6.60&step=2', heading);
    expect(note()).toHaveTextContent(/cache is full\. Its only key, 5/);
  });

  it('warns about a damaged link', async () => {
    await open('/algorithm/lru-cache?ops=put.5', heading);
    expect(screen.getByRole('alert')).toHaveTextContent('damaged');
  });
});

describe('Trie page', () => {
  const heading = 'Trie';

  it('shows that a prefix is not a word', async () => {
    const user = await open('/algorithm/trie', heading);
    await user.click(opsList().getAllByRole('button', { name: /^Go to search\("app"\)/ })[0]);
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(note()).toHaveTextContent(/only the start of a longer stored word/);
  });

  it('adds a search that falls off the trie', async () => {
    const user = await open('/algorithm/trie', heading);
    await user.click(form().getByRole('radio', { name: 'search' }));
    await user.type(form().getByRole('textbox', { name: 'word' }), 'car');
    await user.click(form().getByRole('button', { name: 'Add' }));
    expect(note()).toHaveTextContent(/^search\("car"\): start at the root/);
    await user.keyboard('{ArrowRight}');
    expect(note()).toHaveTextContent(/The root has no edge for 'c'/);
  });

  it('refuses a word with other characters', async () => {
    const user = await open('/algorithm/trie', heading);
    await user.type(form().getByRole('textbox', { name: 'word' }), 'no way');
    await user.click(form().getByRole('button', { name: 'Add' }));
    expect(screen.getByText(/Use 1 to 8 letters from a to z/)).toBeInTheDocument();
  });
});

describe('Flat hash map page', () => {
  const heading = 'Open-addressing hash map';

  it('probes past collisions and stops at an empty slot', async () => {
    const user = await open('/algorithm/hash-map', heading);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/Slot 1 is empty, so 24 is not in the map/);
  });

  it('shows the home of a typed key, and moves a key back after erase', async () => {
    const user = await open('/algorithm/hash-map', heading);
    await user.click(form().getByRole('radio', { name: 'erase' }));
    await user.type(form().getByRole('textbox', { name: 'key' }), '8');
    expect(screen.getByText('hash(8) = 61883, home slot 3')).toBeInTheDocument();
    await user.click(form().getByRole('button', { name: 'Add' }));
    expect(note()).toHaveTextContent(/^erase\(8\): .* Slot 3 holds 8\. Take it out/);
    await user.keyboard('{ArrowRight}');
    expect(note()).toHaveTextContent(
      /^9 in slot 4 has home 3, which is not after the gap in slot 3/,
    );
  });

  it('grows when it gets too full', async () => {
    const user = await open('/algorithm/hash-map', heading);
    await user.click(screen.getByRole('radio', { name: 'Grow' }));
    await user.keyboard('{End}');
    expect(screen.getByRole('region', { name: 'Cache line 1, slots 8 to 15' })).toBeInTheDocument();
  });
});
