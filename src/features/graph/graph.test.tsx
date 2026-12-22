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

describe('BFS page', () => {
  const heading = 'Breadth-first search';

  it('steps through the levels and finds the fewest edges', async () => {
    const user = await open('/algorithm/bfs', heading);
    await user.keyboard('{ArrowRight}');
    expect(note()).toHaveTextContent(/^Take A from the queue/);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/^Done: A → B → E → I → K takes 4 edges/);
    expect(screen.queryByRole('spinbutton', { name: 'Weight' })).not.toBeInTheDocument();
  });

  it('starts over when an edge goes away', async () => {
    const user = await open('/algorithm/bfs', heading);
    await user.keyboard('{End}');
    act(() => screen.getByRole('button', { name: 'Edge I to K' }).focus());
    await user.keyboard('{Enter}');
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(note()).toHaveTextContent(/^A is 0 edges from itself/);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/A → C → G → J → K takes 4 edges/);
  });

  it('says when there is no route', async () => {
    const user = await open('/algorithm/bfs', heading);
    await user.click(screen.getByRole('radio', { name: 'No route' }));
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/F was never found/);
  });
});

describe('DFS page', () => {
  const heading = 'Depth-first search';

  it('finds the back edge of a loop', async () => {
    const user = await open('/algorithm/dfs', heading);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/It found 1 back edge, so there is a loop/);
    expect(
      screen.getByRole('button', { name: /^Node E, found \/ done 5\/2, done/ }),
    ).toBeInTheDocument();
  });

  it('switches its code for two-way edges', async () => {
    const user = await open('/algorithm/dfs', heading);
    await user.click(screen.getByRole('radio', { name: 'Two-way edges' }));
    expect(screen.getByRole('region', { name: 'Depth-first search in Python' })).toHaveTextContent(
      'v != parent',
    );
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(note()).toHaveTextContent(/^A is where B came from/);
  });

  it('opens a shared link at the step it names', async () => {
    await open('/algorithm/dfs?step=7', heading);
    expect(note()).toHaveTextContent(/E → B is a back edge/);
  });
});

describe('A* page', () => {
  const heading = 'A* search';

  it('compares itself with Dijkstra', async () => {
    const user = await open('/algorithm/a-star', heading);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/A\* closed 6 nodes; Dijkstra closes 16/);
  });

  it('is honest when h can overestimate', async () => {
    const user = await open('/algorithm/a-star', heading);
    await user.click(screen.getByRole('radio', { name: 'Negative edge' }));
    expect(note()).toHaveTextContent(/h can overestimate now/);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/A\* says 16, and it is wrong/);
  });
});

describe('Bellman-Ford page', () => {
  const heading = 'Bellman-Ford';

  it('gets the negative edge right', async () => {
    const user = await open('/algorithm/bellman-ford', heading);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/^Done: A → B → C → D costs 2/);
  });

  it('finds and shows a negative loop', async () => {
    const user = await open('/algorithm/bellman-ford', heading);
    await user.click(screen.getByRole('radio', { name: 'Negative loop' }));
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/adds up to −1/);
    expect(
      screen.getByRole('button', { name: /^Node D, .*on a negative loop/ }),
    ).toBeInTheDocument();
  });
});

describe('topological sort page', () => {
  const heading = "Topological sort (Kahn's algorithm)";

  it('orders a plan and reports a loop', async () => {
    const user = await open('/algorithm/topological-sort', heading);
    expect(screen.getByText('Edges are one-way here')).toBeInTheDocument();
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/^Done: A, B, C, D, E, F, G/);
    await user.click(screen.getByRole('radio', { name: 'Loop' }));
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/C → D → F → C/);
  });

  it('turns an edge around to break the loop', async () => {
    const user = await open('/algorithm/topological-sort', heading);
    await user.click(screen.getByRole('radio', { name: 'Loop' }));
    act(() => screen.getByRole('button', { name: 'Edge F to C' }).focus());
    await user.keyboard('{Enter}');
    await user.click(screen.getByRole('button', { name: 'Turn around' }));
    expect(screen.getByRole('button', { name: 'Edge C to F' })).toBeInTheDocument();
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/^Done:/);
  });

  it('reads two-way edges in a link as one-way', async () => {
    const user = await open(
      '/algorithm/topological-sort?g=u|A,100,100;B,300,100;C,500,100|AB1;BC1',
      heading,
    );
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/^Done: A, B, C/);
  });
});

describe('Kruskal page', () => {
  const heading = "Kruskal's minimum spanning tree";

  it('builds the cheapest tree and a forest', async () => {
    const user = await open('/algorithm/kruskal', heading);
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/^Done: 7 edges, total weight 19/);
    await user.click(screen.getByRole('radio', { name: 'Two pieces' }));
    await user.keyboard('{End}');
    expect(note()).toHaveTextContent(/2 pieces/);
  });

  it('lets any node go, since it has no start or finish', async () => {
    const user = await open('/algorithm/kruskal', heading);
    act(() => screen.getByRole('button', { name: /^Node A/ }).focus());
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('button', { name: /Start here/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.queryByRole('button', { name: /^Node A/ })).not.toBeInTheDocument();
    expect(note()).toHaveTextContent(/^Sort the edges/);
  });
});
