import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import App from '@/App';

const heading = 'Order book and matching engine';
const open = async (path: string) => {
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

describe('Order book page', () => {
  it('sweeps two levels, earliest order first', async () => {
    const user = await open('/algorithm/order-book');
    await user.click(opsList().getByRole('button', { name: /^Go to #7 buy 8 @ 102/ }));
    expect(note()).toHaveTextContent(/^Order #7 arrives: buy 8 at 102\. The best ask is 101/);
    await user.keyboard('{ArrowRight}');
    expect(note()).toHaveTextContent(/#1 came first there, ahead of #2/);
    expect(
      screen.getByRole('listitem', { name: 'Order 1 traded 3 and is used up' }),
    ).toBeInTheDocument();
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/#7 is filled\.$/);
    expect(
      within(screen.getByRole('list', { name: 'Trades' })).getAllByRole('listitem'),
    ).toHaveLength(3);
  });

  it('cancels from the middle of a queue', async () => {
    const user = await open('/algorithm/order-book');
    await user.click(screen.getByRole('radio', { name: 'Cancel in a queue' }));
    await user.click(opsList().getByRole('button', { name: /^Go to cancel #2/ }));
    expect(note()).toHaveTextContent(/^Cancel #2: it is a bid at 100, 2nd of 3 in that queue/);
  });

  it('adds a market order and drops what the book cannot fill', async () => {
    const user = await open('/algorithm/order-book');
    await user.click(form().getByRole('radio', { name: 'market' }));
    await user.click(form().getByRole('radio', { name: 'buy' }));
    await user.type(form().getByRole('textbox', { name: 'qty' }), '50');
    await user.click(form().getByRole('button', { name: 'Add' }));
    expect(note()).toHaveTextContent(/^Order #8 arrives: market buy 50/);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/a market order never rests, so the other 44 are dropped/);
  });

  it('asks for a price on a limit order', async () => {
    const user = await open('/algorithm/order-book');
    await user.type(form().getByRole('textbox', { name: 'qty' }), '5');
    await user.click(form().getByRole('button', { name: 'Add' }));
    expect(screen.getByText(/The price must be a whole number of ticks/)).toBeInTheDocument();
  });

  it('opens a shared order stream', async () => {
    await open('/algorithm/order-book?ops=sell.4.100_buy.10.101&step=99');
    expect(note()).toHaveTextContent(/The 6 left rest as a bid at 101/);
  });
});
