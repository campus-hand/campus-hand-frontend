import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AccountSourceContext } from '@/features/auth/components/account-context';
import { Account, type AccountSource } from '@/features/auth/models/account';
import type { PostReportSource, ReportResult } from '../models/post-report';
import { ReportPost } from './report-post';

const reader = new Account('id-1', 'Akello Grace', 'akello@example.com', true);

function renderReport(account: Account | null, result: ReportResult = { ok: true }) {
  const accounts: AccountSource = { current: async () => account };
  const source: PostReportSource = { report: vi.fn(async () => result) };
  render(
    <AccountSourceContext.Provider value={accounts}>
      <ReportPost slug="cheapest-lunch" source={source} />
    </AccountSourceContext.Provider>,
  );
  return source;
}

describe('ReportPost', () => {
  it('asks a signed-out reader to sign in, and comes back to the post', async () => {
    renderReport(null);
    expect(await screen.findByRole('link', { name: 'Sign in to report' })).toHaveAttribute(
      'href',
      '/login?returnTo=%2Fblog%2Fcheapest-lunch',
    );
  });

  it('sends a signed-in reader’s report under a blog rule', async () => {
    const user = userEvent.setup();
    const source = renderReport(reader);
    await user.click(await screen.findByRole('button', { name: 'Report a problem' }));
    const send = screen.getByRole('button', { name: 'Send report' });
    expect(send).toBeDisabled();

    await user.click(screen.getByRole('radio', { name: 'An ad or spam' }));
    await user.type(screen.getByLabelText('Anything to add (optional)'), 'Selling phones');
    await user.click(send);
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Thanks. A moderator will look at it.',
    );
    expect(source.report).toHaveBeenCalledWith('cheapest-lunch', 'spam', 'Selling phones');
  });

  it('needs a note for something else, and shows what went wrong', async () => {
    const user = userEvent.setup();
    const source = renderReport(reader, { ok: false, problem: 'not_found' });
    await user.click(await screen.findByRole('button', { name: 'Report a problem' }));
    await user.click(screen.getByRole('radio', { name: 'Something else' }));
    await user.click(screen.getByRole('button', { name: 'Send report' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Say what is wrong in a few words.');
    expect(source.report).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Say what is wrong'), 'Copied from another site');
    await user.click(screen.getByRole('button', { name: 'Send report' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This post is no longer on the blog.',
    );
  });

  it('closes again without sending', async () => {
    const user = userEvent.setup();
    renderReport(reader);
    await user.click(await screen.findByRole('button', { name: 'Report a problem' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Report a problem' })).toBeInTheDocument();
  });
});
