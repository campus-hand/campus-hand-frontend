import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AccountSourceContext } from '@/features/auth/components/account-context';
import { Account, type AccountSource } from '@/features/auth/models/account';
import { MyPost, MyPostDetail, type PostAppeal } from '../models/my-post';
import { PreviewMyPostsSource } from '../models/my-posts-source';
import { MyPostsScreen } from './my-posts-screen';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const writer = new Account('u1', 'Akello Grace', 'akello@example.com', true);
const content = {
  category: 'Fees' as const,
  title: 'Paying for a retake',
  summary: 'Which bank, which slip and which office.',
  body: [{ kind: 'p' as const, text: 'Get the slip first.' }],
};

function takenDown(id: string, appeal: PostAppeal): MyPost {
  return new MyPost(
    id,
    `slug-${id}`,
    `Post ${id}`,
    'Fees',
    '2026-12-02',
    null,
    null,
    { reason: 'misleading', note: 'Fees are old' },
    '2026-12-01',
    appeal,
  );
}

function show(...posts: MyPost[]) {
  const source = new PreviewMyPostsSource(posts.map((p) => new MyPostDetail(p, content)));
  const accounts: AccountSource = { current: async () => writer };
  render(
    <AccountSourceContext.Provider value={accounts}>
      <MyPostsScreen source={source} />
    </AccountSourceContext.Provider>,
  );
  return source;
}

describe('Appeals on My posts', () => {
  it('lets the author appeal once, with a reason', async () => {
    const user = userEvent.setup();
    const source = show(takenDown('a', { canAppeal: true, appeal: null }));
    const appeal = vi.spyOn(source, 'appeal');
    const row = await screen.findByRole('article', { name: 'Post a' });

    await user.click(within(row).getByRole('button', { name: 'Appeal this decision' }));
    await user.click(within(row).getByRole('button', { name: 'Cancel' }));
    await user.click(within(row).getByRole('button', { name: 'Appeal this decision' }));
    await user.type(within(row).getByLabelText('Why is the decision wrong?'), 'Too short');
    await user.click(within(row).getByRole('button', { name: 'Send appeal' }));
    expect(within(row).getByRole('alert')).toHaveTextContent(/at least 10 characters/);
    expect(appeal).not.toHaveBeenCalled();

    await user.type(
      within(row).getByLabelText('Why is the decision wrong?'),
      ': the fees are new.',
    );
    await user.click(within(row).getByRole('button', { name: 'Send appeal' }));
    expect(appeal).toHaveBeenCalledWith('a', 'Too short: the fees are new.');
    expect(await within(row).findByText(/Your appeal is with staff/)).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: /Appeal/ })).not.toBeInTheDocument();
  });

  it('shows the API’s refusal and keeps the form', async () => {
    const user = userEvent.setup();
    const source = show(takenDown('a', { canAppeal: true, appeal: null }));
    vi.spyOn(source, 'appeal').mockResolvedValue({ ok: false, problem: 'appeal_not_open_yet' });
    const row = await screen.findByRole('article', { name: 'Post a' });
    await user.click(within(row).getByRole('button', { name: 'Appeal this decision' }));
    await user.type(
      within(row).getByLabelText('Why is the decision wrong?'),
      'The fees are this year’s.',
    );
    await user.click(within(row).getByRole('button', { name: 'Send appeal' }));
    expect(await within(row).findByRole('alert')).toHaveTextContent(/10 minutes after/);
    expect(within(row).getByRole('button', { name: 'Send appeal' })).toBeEnabled();
  });

  it('shows staff’s answer', async () => {
    show(
      takenDown('k', { canAppeal: false, appeal: { status: 'kept', note: 'Still out of date' } }),
      takenDown('n', { canAppeal: false, appeal: null }),
    );
    const kept = await screen.findByRole('article', { name: 'Post k' });
    expect(within(kept).getByText(/not accepted/)).toBeInTheDocument();
    expect(within(kept).getByText('“Still out of date”')).toBeInTheDocument();
    const none = screen.getByRole('article', { name: 'Post n' });
    expect(within(none).queryByRole('status')).not.toBeInTheDocument();
    expect(within(none).queryByRole('button')).not.toBeInTheDocument();
  });
});
