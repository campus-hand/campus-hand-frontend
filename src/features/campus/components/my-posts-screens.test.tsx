import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountSourceContext } from '@/features/auth/components/account-context';
import { Account, type AccountSource } from '@/features/auth/models/account';
import { MyPost, MyPostDetail, type PostContent } from '../models/my-post';
import { type MyPostsSource, PreviewMyPostsSource } from '../models/my-posts-source';
import { MyPostsScreen } from './my-posts-screen';
import { PostEditor } from './post-editor';

const router = { push: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const writer = new Account('u1', 'Akello Grace', 'akello@example.com', true);

const content: PostContent = {
  category: 'Food',
  title: 'Cheap lunch near Wandegeya',
  summary: 'Where to eat well for under UGX 5,000 a plate.',
  body: [
    { kind: 'p', text: 'Start at the market.' },
    { kind: 'steps', items: ['Walk down', 'Eat'] },
  ],
};

function myPost(id: string, over: unknown[] = []): MyPost {
  const args: ConstructorParameters<typeof MyPost> = [
    id,
    `slug-${id}`,
    `Post ${id}`,
    'Food',
    null,
    { number: 1, status: 'draft', reason: null, note: null },
    null,
    null,
    '2026-12-01T10:00:00Z',
  ];
  over.forEach((value, i) => {
    if (value !== undefined) (args as unknown[])[i] = value;
  });
  return new MyPost(...args);
}

function withAccount(account: Account | null, ui: ReactNode) {
  const accounts: AccountSource = { current: async () => account };
  return render(
    <AccountSourceContext.Provider value={accounts}>{ui}</AccountSourceContext.Provider>,
  );
}

beforeEach(() => router.push.mockReset());

describe('PostEditor', () => {
  it('asks a signed-out visitor to sign in and come back', async () => {
    withAccount(
      null,
      <PostEditor institutionSlug="makerere" source={new PreviewMyPostsSource()} />,
    );
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login?returnTo=%2Fblog%2Fwrite',
    );
  });

  it('checks the fields, then sends a new post to a moderator', async () => {
    const user = userEvent.setup();
    const source = new PreviewMyPostsSource();
    const create = vi.spyOn(source, 'create');
    withAccount(writer, <PostEditor institutionSlug="makerere" source={source} />);

    await user.click(await screen.findByRole('button', { name: 'Send to a moderator' }));
    expect(screen.getByText(/Give it a title/)).toBeInTheDocument();
    expect(screen.getByText(/Sum it up/)).toBeInTheDocument();
    expect(screen.getByText('Write at least one paragraph.')).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText('Topic'), 'Fees');
    await user.type(screen.getByLabelText('Title'), 'Paying for a retake');
    expect(screen.queryByText(/Give it a title/)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Summary'), 'How to pay without queueing twice.');
    await user.type(screen.getByLabelText('Paragraph 1'), 'Go to the bank first.');

    await user.click(screen.getByRole('button', { name: /Steps/ }));
    await user.type(screen.getByLabelText('Steps 2, step 1'), 'Get a slip');
    await user.click(screen.getByRole('button', { name: 'Add a step' }));
    await user.type(screen.getByLabelText('Steps 2, step 2'), 'Pay');
    await user.click(screen.getByRole('button', { name: 'Remove step 2' }));
    await user.click(screen.getByRole('button', { name: 'Move Steps 2 up' }));
    await user.click(screen.getByRole('button', { name: /Tip/ }));
    await user.click(screen.getByRole('button', { name: 'Move Tip 3 down' }));
    await user.click(screen.getByRole('button', { name: 'Remove Tip 3' }));

    await user.click(screen.getByRole('button', { name: 'Send to a moderator' }));
    expect(create).toHaveBeenCalledWith(
      'makerere',
      {
        category: 'Fees',
        title: 'Paying for a retake',
        summary: 'How to pay without queueing twice.',
        body: [
          { kind: 'steps', items: ['Get a slip'] },
          { kind: 'p', text: 'Go to the bank first.' },
        ],
      },
      true,
    );
    expect(router.push).toHaveBeenCalledWith('/blog/mine');
  });

  it('opens one of the student’s posts and saves it as a draft', async () => {
    const user = userEvent.setup();
    const livePost = myPost('p1', [undefined, undefined, undefined, undefined, '2026-12-02']);
    const source = new PreviewMyPostsSource([new MyPostDetail(livePost, content)]);
    const update = vi.spyOn(source, 'update');
    withAccount(writer, <PostEditor institutionSlug="makerere" postId="p1" source={source} />);

    expect(await screen.findByDisplayValue('Cheap lunch near Wandegeya')).toBeInTheDocument();
    expect(screen.getByText(/stays as it is on Campus/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(update).toHaveBeenCalledWith('p1', content, false);
    expect(router.push).toHaveBeenCalledWith('/blog/mine');
  });

  it('says why a post cannot be opened', async () => {
    const checking = myPost('p1', [
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { number: 1, status: 'in_review', reason: null, note: null },
    ]);
    const source = new PreviewMyPostsSource([new MyPostDetail(checking, content)]);
    withAccount(writer, <PostEditor institutionSlug="makerere" postId="p1" source={source} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/moderator is checking/);
    withAccount(writer, <PostEditor institutionSlug="makerere" postId="gone" source={source} />);
    expect(await screen.findByText(/could not find that post/)).toBeInTheDocument();
  });

  it('shows the API’s problem and stays on the page', async () => {
    const user = userEvent.setup();
    const source = new PreviewMyPostsSource([new MyPostDetail(myPost('p1'), content)]);
    vi.spyOn(source, 'update').mockResolvedValue({ ok: false, problem: 'confirm_account' });
    withAccount(writer, <PostEditor institutionSlug="makerere" postId="p1" source={source} />);
    await user.click(await screen.findByRole('button', { name: 'Send to a moderator' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Confirm your email or phone/);
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('MyPostsScreen', () => {
  it('asks a signed-out visitor to sign in', async () => {
    withAccount(null, <MyPostsScreen source={new PreviewMyPostsSource()} />);
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login?returnTo=%2Fblog%2Fmine',
    );
  });

  it('invites a first post when there are none', async () => {
    withAccount(writer, <MyPostsScreen source={new PreviewMyPostsSource()} />);
    expect(await screen.findByRole('link', { name: 'Write a post' })).toHaveAttribute(
      'href',
      '/blog/write',
    );
  });

  it('shows each status, the moderator’s words and the right actions', async () => {
    const changes = myPost('c', [
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { number: 2, status: 'changes_requested', reason: 'unclear', note: 'Add prices' },
    ]);
    const removed = myPost('r', [
      undefined,
      undefined,
      undefined,
      undefined,
      '2026-12-02',
      null,
      null,
      { reason: 'personal-data', note: null },
    ]);
    const live = myPost('l', [undefined, undefined, undefined, undefined, '2026-12-02', null]);
    const source = new PreviewMyPostsSource(
      [changes, removed, live].map((p) => new MyPostDetail(p, content)),
    );
    withAccount(writer, <MyPostsScreen source={source} />);

    const c = await screen.findByRole('article', { name: 'Post c' });
    expect(within(c).getByText('Needs changes')).toBeInTheDocument();
    expect(within(c).getByText(/hard to read/)).toBeInTheDocument();
    expect(within(c).getByText('“Add prices”')).toBeInTheDocument();
    expect(within(c).getByRole('link', { name: 'Edit' })).toHaveAttribute(
      'href',
      '/blog/write?post=c',
    );

    const r = screen.getByRole('article', { name: 'Post r' });
    expect(within(r).getByText('Taken down')).toBeInTheDocument();
    expect(within(r).getByText(/personal details/)).toBeInTheDocument();
    expect(within(r).queryByRole('button')).not.toBeInTheDocument();
    expect(within(r).queryByRole('link')).not.toBeInTheDocument();

    const l = screen.getByRole('article', { name: 'Post l' });
    expect(within(l).getByRole('link', { name: 'Post l' })).toHaveAttribute('href', '/blog/slug-l');
    expect(within(l).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('sends a draft, deletes one and discards live changes', async () => {
    const user = userEvent.setup();
    const draft = myPost('d');
    const other = myPost('o');
    const edited = myPost('e', [undefined, undefined, undefined, undefined, '2026-12-02']);
    const source = new PreviewMyPostsSource(
      [draft, other, edited].map((p) => new MyPostDetail(p, content)),
    );
    withAccount(writer, <MyPostsScreen source={source} />);

    const d = await screen.findByRole('article', { name: 'Post d' });
    await user.click(within(d).getByRole('button', { name: 'Send to a moderator' }));
    expect(await within(d).findByText('With a moderator')).toBeInTheDocument();

    const o = screen.getByRole('article', { name: 'Post o' });
    await user.click(within(o).getByRole('button', { name: 'Delete' }));
    await user.click(within(o).getByRole('button', { name: 'Keep it' }));
    await user.click(within(o).getByRole('button', { name: 'Delete' }));
    await user.click(within(o).getByRole('button', { name: 'Yes, delete it' }));
    expect(screen.queryByRole('article', { name: 'Post o' })).not.toBeInTheDocument();

    const e = screen.getByRole('article', { name: 'Post e' });
    expect(within(e).getByText('Unsent changes')).toBeInTheDocument();
    await user.click(within(e).getByRole('button', { name: 'Discard changes' }));
    await user.click(within(e).getByRole('button', { name: 'Yes, discard them' }));
    expect(await within(e).findByText('Live')).toBeInTheDocument();
    expect(within(e).queryByText('Unsent changes')).not.toBeInTheDocument();
  });

  it('shows a failed action and a failed load', async () => {
    const user = userEvent.setup();
    const source = new PreviewMyPostsSource([new MyPostDetail(myPost('d'), content)]);
    vi.spyOn(source, 'submit').mockResolvedValue({ ok: false, problem: 'too_many' });
    withAccount(writer, <MyPostsScreen source={source} />);
    await user.click(await screen.findByRole('button', { name: 'Send to a moderator' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Wait a minute/);

    const broken = {
      list: async () => ({ ok: false, problem: 'network' }),
    } as unknown as MyPostsSource;
    withAccount(writer, <MyPostsScreen source={broken} />);
    expect(await screen.findByText(/Check your connection/)).toBeInTheDocument();
  });
});
