import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import App from '@/App';
import { SEQLOCK } from '@/engine/concurrency/seqlock';
import { newRun, parseSchedule, runReducer, scheduleOf } from './run';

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
const verdict = () => screen.getByRole('status', { name: 'Check result' });

describe('seqlock page', () => {
  it('runs the writer and a reader by click and by number key', async () => {
    const user = await open('/algorithm/seqlock', 'Seqlock');
    expect(note()).toHaveTextContent(/^seq is 0/);
    await user.keyboard('2');
    expect(note()).toHaveTextContent(/^R1 reads seq = 0. It is even/);
    await user.click(screen.getByRole('button', { name: /Run next:Make seq odd/ }));
    expect(note()).toHaveTextContent(/^W sets seq to 1/);
    expect(screen.getByRole('region', { name: 'Shared memory' })).toHaveTextContent('odd');
  });

  it('proves the correct version and finds the torn read in a broken one', async () => {
    const user = await open('/algorithm/seqlock', 'Seqlock');
    await user.click(screen.getByRole('button', { name: 'Try every schedule' }));
    expect(verdict()).toHaveTextContent('No reader returned a pair the writer never stored');
    await user.click(screen.getByRole('radio', { name: 'No recheck' }));
    expect(note()).toHaveTextContent(/^seq is 0/);
    await user.click(screen.getByRole('button', { name: 'Try every schedule' }));
    expect(verdict()).toHaveTextContent('Found a bug');
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/torn read/);
  });

  it('opens a shared failing schedule at its last step', async () => {
    await open('/algorithm/seqlock?v=one-bump&s=10111', 'Seqlock');
    expect(note()).toHaveTextContent(/returns x = 1, y = 0/);
    expect(screen.getByRole('region', { name: 'Pairs returned' })).toHaveTextContent('torn');
  });

  it('copies the step on screen', async () => {
    const user = await open('/algorithm/seqlock?s=12', 'Seqlock');
    await user.keyboard('1');
    await user.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(await navigator.clipboard.readText()).toMatch(/\?s=120$/);
  });
});

describe('Treiber stack page', () => {
  it('shows the ABA failure from its example', async () => {
    const user = await open('/algorithm/treiber-stack?v=aba', 'Treiber stack');
    await user.click(screen.getByRole('button', { name: 'Load the failing example' }));
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/This is the ABA problem/);
    expect(
      within(screen.getByRole('region', { name: 'The stack' })).getByRole('img', {
        name: /^Node B, free/,
      }),
    ).toHaveAccessibleName(/breaks the stack/);
  });

  it('proves the tagged version, and the old CAS fails there', async () => {
    const user = await open('/algorithm/treiber-stack?s=00111111111110', 'Treiber stack');
    expect(note()).toHaveTextContent(/^CAS fails: T1 expected head = A, tag 0/);
    await user.click(screen.getByRole('button', { name: 'Try every schedule' }));
    expect(verdict()).toHaveTextContent('every item was either in the stack or popped');
  });

  it('starts over when the version changes', async () => {
    const user = await open('/algorithm/treiber-stack?s=0011', 'Treiber stack');
    await user.click(screen.getByRole('radio', { name: 'Plain pointer (ABA)' }));
    expect(note()).toHaveTextContent(/^The stack is A → B → C/);
    await user.keyboard('1');
    expect(note()).toHaveTextContent(/^T1 reads head = A\./);
  });
});

describe('run', () => {
  const v = SEQLOCK.variants[0];

  it('drops the old future when a thread is chosen in the past', () => {
    let run = newRun(v, [0, 0, 1, 1], 'end');
    run = runReducer(run, { type: 'seek', index: 1 });
    run = runReducer(run, { type: 'thread', thread: 2 });
    expect(scheduleOf(run)).toBe('02');
  });

  it('refuses threads that do not exist', () => {
    expect(parseSchedule('012', 3)).toEqual([0, 1, 2]);
    expect(parseSchedule('0123', 3)).toEqual([]);
    expect(parseSchedule('x1', 3)).toEqual([]);
    expect(parseSchedule(null, 3)).toEqual([]);
  });
});
