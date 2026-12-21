import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import App from './App';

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
const playback = () => within(screen.getByRole('region', { name: 'Playback' }));

describe('Dijkstra page', () => {
  const heading = "Dijkstra's shortest path";

  it('is the default, and steps from the keyboard', async () => {
    const user = await open('/', heading);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/^Done: A → C → B → F → H costs 16/);
    await user.keyboard('{Home}{ArrowRight}');
    expect(note()).toHaveTextContent(/^Take A from the heap/);
  });

  it('shows the wrong answer on the negative edge example', async () => {
    const user = await open('/algorithm/dijkstra', heading);
    await user.click(screen.getByRole('radio', { name: 'Negative edge' }));
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/and it is wrong/);
  });

  it('starts over when a weight changes, and undo brings it back', async () => {
    const user = await open('/algorithm/dijkstra', heading);
    await user.keyboard('{ArrowRight}{ArrowRight}');
    screen.getByRole('button', { name: 'Edge A to B, weight 4' }).focus();
    await user.keyboard('{Enter}');
    const field = screen.getByRole('spinbutton', { name: 'Weight' });
    await user.clear(field);
    await user.type(field, '1');
    expect(screen.getByRole('button', { name: 'Edge A to B, weight 1' })).toBeInTheDocument();
    expect(note()).toHaveTextContent(/^We know one distance/);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'Edge A to B, weight 4' })).toBeInTheDocument();
  });

  it('forgets a half-made connection when its node goes away', async () => {
    const user = await open('/algorithm/dijkstra', heading);
    await user.keyboard('e');
    act(() => screen.getByRole('button', { name: /^Node H/ }).focus());
    await user.keyboard('{Enter}');
    await user.click(screen.getByRole('radio', { name: 'Negative edge' }));
    expect(screen.queryByRole('button', { name: /^Node H/ })).not.toBeInTheDocument();
    expect(note()).toHaveTextContent(/^We know one distance/);
  });

  it('makes another graph when Random is pressed again', async () => {
    const user = await open('/algorithm/dijkstra', heading);
    const edges = () =>
      screen
        .getAllByRole('button', { name: /^Edge/ })
        .map((e) => e.ariaLabel ?? e.getAttribute('aria-label'));
    await user.click(screen.getByRole('radio', { name: 'Random' }));
    const first = edges();
    await user.click(screen.getByRole('radio', { name: 'Random' }));
    expect(edges()).not.toEqual(first);
  });

  it('writes the weight in use back into the field', async () => {
    const user = await open('/algorithm/dijkstra', heading);
    act(() => screen.getByRole('button', { name: 'Edge A to B, weight 4' }).focus());
    await user.keyboard('{Enter}');
    const field = screen.getByRole('spinbutton', { name: 'Weight' });
    await user.clear(field);
    await user.type(field, '150');
    await user.tab();
    expect(field).toHaveValue(99);
  });

  it('says so when a link is damaged', async () => {
    await open('/algorithm/dijkstra?g=nonsense', heading);
    expect(screen.getByRole('alert')).toHaveTextContent('damaged');
  });
});

describe('keyboard and screen readers', () => {
  const heading = "Dijkstra's shortest path";
  const status = () => screen.getByRole('status', { name: 'Current step' });

  it('adds a node without a mouse', async () => {
    const user = await open('/algorithm/dijkstra', heading);
    await user.keyboard('n');
    await user.click(screen.getByRole('button', { name: 'Add in a free spot' }));
    expect(screen.getByRole('button', { name: /^Node I/ })).toBeInTheDocument();
  });

  it('turns letter keys off, but keeps the arrows', async () => {
    const user = await open('/algorithm/dijkstra', heading);
    const box = screen.getByRole('checkbox', { name: 'Letter and number keys' });
    await user.click(box);
    act(() => box.blur());
    await user.keyboard('n{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Move' })).toHaveAttribute('aria-pressed', 'true');
    expect(note()).toHaveTextContent(/^Take A from the heap/);
    await user.click(box);
  });

  it('stays quiet while playing, and offers a replay at the end', async () => {
    const user = await open('/algorithm/dijkstra', heading);
    await user.click(playback().getByRole('button', { name: 'Play' }));
    expect(status()).toBeEmptyDOMElement();
    await user.click(playback().getByRole('button', { name: 'Pause' }));
    expect(status()).toHaveTextContent('Take A from the heap');
    act(() => (document.activeElement as HTMLElement).blur());
    await user.keyboard('{End}');
    await user.click(playback().getByRole('button', { name: 'Replay' }));
    expect(note()).toHaveTextContent(/^We know one distance/);
  });
});

describe('queue pages', () => {
  it('runs a thread by click and by number key', async () => {
    const user = await open('/algorithm/spsc-queue', 'SPSC queue');
    await user.click(screen.getByRole('button', { name: /^P1/ }));
    expect(note()).toHaveTextContent(/^P1 reads tail = 0/);
    await user.keyboard('2');
    expect(note()).toHaveTextContent(/^C1 reads head = 0/);
  });

  it('proves the correct queue and finds the bug in a broken one', async () => {
    const user = await open('/algorithm/mpmc-queue', 'MPMC queue');
    await user.click(screen.getByRole('button', { name: 'Try every schedule' }));
    expect(screen.getByRole('status', { name: 'Check result' })).toHaveTextContent(
      'none came out twice',
    );
    await user.click(screen.getByRole('radio', { name: 'No CAS' }));
    await user.click(screen.getByRole('button', { name: 'Try every schedule' }));
    expect(screen.getByRole('status', { name: 'Check result' })).toHaveTextContent('Found a bug');
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/gone for good|comes out twice|returns garbage/);
  });

  it('copies the step on screen, not the address that lags behind', async () => {
    const user = await open('/algorithm/spsc-queue?s=000', 'SPSC queue');
    await user.keyboard('1');
    await user.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(await navigator.clipboard.readText()).toMatch(/\?s=0000$/);
  });

  it('opens a shared schedule at its last step', async () => {
    await open('/algorithm/mpmc-queue?v=aba&s=00111111111100', 'MPMC queue');
    expect(note()).toHaveTextContent(/That item is gone for good/);
  });

  it('plays a loaded failure and stops on the bug by itself', async () => {
    const user = await open('/algorithm/spsc-queue?v=early-publish', 'SPSC queue');
    await user.click(screen.getByRole('button', { name: 'Load the failing example' }));
    vi.useFakeTimers();
    try {
      act(() => playback().getByRole('button', { name: 'Play' }).click());
      // One tick per act, so React renders between ticks as it does in a browser.
      for (let i = 0; i < 20; i++) act(() => vi.advanceTimersByTime(1100));
      expect(note()).toHaveTextContent(/It returns garbage/);
      expect(playback().getByRole('button', { name: 'Play' })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

it('offers a way back from an unknown address', async () => {
  await open('/algorithm/nope', 'There is no such algorithm here');
  expect(screen.getByRole('link', { name: 'start with Dijkstra' })).toBeInTheDocument();
});
