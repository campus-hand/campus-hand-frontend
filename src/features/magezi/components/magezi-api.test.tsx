import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  MageziAllowance,
  type MageziAskResult,
  type MageziSaveResult,
  type MageziSource,
  type MageziStatus,
  type MageziStatusResult,
} from '../models/magezi';
import { AiPrivacySettings } from './ai-privacy-settings';
import { MageziChat } from './magezi-chat';

const free = (left: number, nextRefillAt: Date | null = null) =>
  new MageziAllowance({ left, perRefill: 3, nextRefillAt });

const ready: MageziStatus = {
  available: true,
  confirmedAccount: true,
  adultConfirmed: true,
  trainingConsent: true,
  allowance: free(3),
};

/** A Magezi API stand-in: answers in order, records what it was asked. */
class FakeMagezi implements MageziSource {
  readonly mode = 'api' as const;
  readonly status = vi.fn<() => Promise<MageziStatusResult>>();
  readonly ask = vi.fn<MageziSource['ask']>();
  readonly confirmAdult = vi.fn<() => Promise<MageziSaveResult>>(async () => ({ ok: true }));
  readonly setTrainingConsent = vi.fn<(v: boolean) => Promise<MageziSaveResult>>(async () => ({
    ok: true,
  }));

  constructor(status: MageziStatusResult, answers: MageziAskResult[] = []) {
    this.status.mockResolvedValue(status);
    for (const a of answers) this.ask.mockResolvedValueOnce(a);
  }
}

const answer = (text: string, left: number): MageziAskResult => ({
  ok: true,
  answer: { text, followUps: ['Give an example'] },
  allowance: free(left),
});

function chat(magezi: MageziSource, extra: Partial<Parameters<typeof MageziChat>[0]> = {}) {
  return render(
    <MageziChat
      scope="unit"
      courseUnitId="unit-1"
      courseUnitCode="CSC 2100"
      suggestions={['What is a stack?']}
      allowance={{ left: 3, perRefill: 3 }}
      source={magezi}
      {...extra}
    />,
  );
}

const box = () => screen.getByRole('textbox', { name: 'Your question for Magezi' });

describe('MageziChat on the API', () => {
  it('asks with the course unit id and shows the API’s credits', async () => {
    const user = userEvent.setup();
    const magezi = new FakeMagezi({ ok: true, status: { ...ready, allowance: free(2) } }, [
      answer('A **stack** is last in, first out.', 1),
    ]);
    chat(magezi);
    expect(await screen.findByText('2 of 3 free credits left')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'What is a stack?' }));
    const log = screen.getByRole('log', { name: 'Conversation with Magezi' });
    expect(await within(log).findByText('stack')).toBeInTheDocument();
    expect(magezi.ask).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: 'unit',
        courseUnitId: 'unit-1',
        question: 'What is a stack?',
      }),
    );
    expect(screen.getByText('1 of 3 free credits left')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Give an example' })).toBeInTheDocument();
  });

  it('offers a quiz on the course unit about the last question', async () => {
    const user = userEvent.setup();
    const magezi = new FakeMagezi({ ok: true, status: ready }, [
      answer('LIFO.', 2),
      answer('Ok.', 1),
    ]);
    const { unmount } = chat(magezi);
    await user.click(await screen.findByRole('button', { name: 'What is a stack?' }));
    expect(await screen.findByRole('link', { name: 'Quiz me on this' })).toHaveAttribute(
      'href',
      '/quiz?unit=unit-1&code=CSC+2100&about=What+is+a+stack%3F',
    );
    unmount();

    chat(magezi, { scope: 'page', resourceId: 'file-1', pageNumber: 4 });
    await user.click(await screen.findByRole('button', { name: 'What is a stack?' }));
    expect(await screen.findByRole('link', { name: 'Quiz me on this' })).toHaveAttribute(
      'href',
      '/quiz?unit=unit-1&code=CSC+2100&file=file-1&page=4&about=What+is+a+stack%3F',
    );
  });

  it('links each source to its page, and marks an answer that is not from the notes', async () => {
    const user = userEvent.setup();
    const FILE = '7b0c6b8e-0000-4000-8000-000000000001';
    const OTHER = '7b0c6b8e-0000-4000-8000-000000000002';
    const magezi = new FakeMagezi({ ok: true, status: ready }, [
      {
        ok: true,
        answer: {
          text: 'Insert **8** first.',
          followUps: [],
          citations: [
            { title: 'Past paper 2024', page: 2, resourceId: FILE },
            { title: 'Lecture 4: Trees', page: 7, resourceId: OTHER },
          ],
        },
        allowance: free(2),
      },
      {
        ok: true,
        answer: { text: 'A heap is a tree.', followUps: [], notFromNotes: true },
        allowance: free(1),
      },
    ]);
    const onOpenCitation = vi.fn((c: { resourceId?: string }) => c.resourceId === FILE);
    chat(magezi, { scope: 'page', resourceId: FILE, pageNumber: 3, onOpenCitation });
    expect(await screen.findByText('3 of 3 free credits left')).toBeInTheDocument();

    await user.type(box(), 'Explain question 2{Enter}');
    const log = screen.getByRole('log', { name: 'Conversation with Magezi' });
    const sources = await within(log).findByRole('list', { name: 'Where this answer came from' });
    expect(magezi.ask).toHaveBeenCalledWith(
      expect.objectContaining({ scope: 'page', resourceId: FILE, pageNumber: 3 }),
    );
    const here = within(sources).getByRole('link', { name: 'From Past paper 2024, page 2' });
    const there = within(sources).getByRole('link', { name: 'From Lecture 4: Trees, page 7' });
    expect(here).toHaveAttribute('href', `/read/${FILE}?page=2`);
    expect(there).toHaveAttribute('href', `/read/${OTHER}?page=7`);
    await user.click(here);
    expect(onOpenCitation).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
    expect(within(log).queryByText(/Not from your course unit’s notes/)).not.toBeInTheDocument();

    await user.type(box(), 'What is a heap?{Enter}');
    expect(
      await within(log).findByText(
        'Not from your course unit’s notes, check it with your lecturer.',
      ),
    ).toBeInTheDocument();
  });

  it('asks for 18+ first, saves a training opt-out, then asks the opening question', async () => {
    const user = userEvent.setup();
    const magezi = new FakeMagezi({ ok: true, status: { ...ready, adultConfirmed: false } }, [
      answer('Exams start in May.', 2),
    ]);
    chat(magezi, { initialQuestion: 'When do exams start?' });

    expect(
      await screen.findByRole('heading', { name: 'Before you ask Magezi' }),
    ).toBeInTheDocument();
    expect(box()).toBeDisabled();
    expect(magezi.ask).not.toHaveBeenCalled();

    const training = screen.getByRole('switch', { name: 'Help improve Campus Hand’s AI' });
    expect(training).toBeChecked();
    await user.click(training);
    await user.click(screen.getByRole('button', { name: 'I’m 18 or older, start' }));

    expect(magezi.setTrainingConsent).toHaveBeenCalledWith(false);
    expect(magezi.confirmAdult).toHaveBeenCalled();
    expect(await screen.findByText('Exams start in May.')).toBeInTheDocument();
    expect(box()).toBeEnabled();
  });

  it('keeps the 18+ step when saving fails', async () => {
    const user = userEvent.setup();
    const magezi = new FakeMagezi({ ok: true, status: { ...ready, adultConfirmed: false } });
    magezi.confirmAdult.mockResolvedValueOnce({ ok: false, problem: 'network' });
    chat(magezi);
    await user.click(await screen.findByRole('button', { name: 'I’m 18 or older, start' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not reach Campus Hand');
    expect(magezi.setTrainingConsent).not.toHaveBeenCalled();
  });

  it.each([
    [{ ok: false, problem: 'signed_out' } as const, 'Log in to ask Magezi.', 'Log in'],
    [
      { ok: true, status: { ...ready, confirmedAccount: false } } as const,
      'Confirm your email or phone number to ask Magezi.',
      'Confirm now',
    ],
  ])('shows the step before asking (%#)', async (status, text, link) => {
    chat(new FakeMagezi(status));
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: link })).toBeInTheDocument();
    expect(box()).toBeDisabled();
  });

  it('says when Magezi is off, and retries after a network problem', async () => {
    chat(new FakeMagezi({ ok: true, status: { ...ready, available: false } }));
    expect(await screen.findByText(/Magezi is resting/)).toBeInTheDocument();

    const user = userEvent.setup();
    const magezi = new FakeMagezi({ ok: false, problem: 'network' });
    chat(magezi);
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(magezi.status).toHaveBeenCalledTimes(2);
  });

  it('shows the used-up note with the refill time when credits run out', async () => {
    const user = userEvent.setup();
    const out = free(0, new Date('2026-12-18T12:00:00.000Z'));
    const magezi = new FakeMagezi({ ok: true, status: ready }, [
      { ok: false, problem: 'out_of_credits', allowance: out },
    ]);
    chat(magezi);
    await user.type(await screen.findByRole('textbox', { name: 'Your question for Magezi' }), 'Hi');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Your 3 free credits are used up')).toBeInTheDocument();
    expect(screen.getByText(/Next free credit at 3:00 pm\./)).toBeInTheDocument();
    expect(box()).toBeDisabled();
  });

  it('tells a Pro student their pool is used up, without an upgrade link', async () => {
    const pro = new MageziAllowance(
      { left: 0, perRefill: 3, nextRefillAt: null },
      { left: 0, total: 70, blockEndsAt: null },
    );
    chat(new FakeMagezi({ ok: true, status: { ...ready, allowance: pro } }));
    expect(await screen.findByText('Your credits are used up for now')).toBeInTheDocument();
    expect(screen.getByText('No credits left')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Get more with Pro' })).not.toBeInTheDocument();
  });

  it('explains other problems in the conversation and lets the student ask again', async () => {
    const user = userEvent.setup();
    const magezi = new FakeMagezi({ ok: true, status: ready }, [
      { ok: false, problem: 'unavailable', allowance: null },
      { ok: false, problem: 'confirm_adult', allowance: null },
    ]);
    chat(magezi);
    await user.type(await screen.findByRole('textbox', { name: 'Your question for Magezi' }), 'Hi');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your credit was given back');
    expect(screen.getByText('3 of 3 free credits left')).toBeInTheDocument();

    await user.type(box(), 'Again');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(
      await screen.findByRole('heading', { name: 'Before you ask Magezi' }),
    ).toBeInTheDocument();
  });

  it.each([
    ['signed_out', 'Log in to ask Magezi.'],
    ['confirm_account', 'Confirm your email or phone number to ask Magezi.'],
    ['off', 'Magezi is resting right now. Please try again later.'],
  ] as const)('moves to the right step when the API says %s', async (problem, text) => {
    const user = userEvent.setup();
    chat(new FakeMagezi({ ok: true, status: ready }, [{ ok: false, problem, allowance: null }]));
    await user.type(await screen.findByRole('textbox', { name: 'Your question for Magezi' }), 'Hi');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});

describe('AiPrivacySettings', () => {
  it('loads the switch and saves a change', async () => {
    const user = userEvent.setup();
    const magezi = new FakeMagezi({ ok: true, status: { ...ready, trainingConsent: false } });
    render(<AiPrivacySettings source={magezi} />);
    const toggle = await screen.findByRole('switch', { name: 'Help improve Campus Hand’s AI' });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    expect(magezi.setTrainingConsent).toHaveBeenCalledWith(true);
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(toggle).toBeChecked();
  });

  it('puts the switch back when saving fails', async () => {
    const user = userEvent.setup();
    const magezi = new FakeMagezi({ ok: true, status: ready });
    magezi.setTrainingConsent.mockResolvedValueOnce({ ok: false, problem: 'signed_out' });
    render(<AiPrivacySettings source={magezi} />);
    const toggle = await screen.findByRole('switch', { name: 'Help improve Campus Hand’s AI' });
    await user.click(toggle);
    expect(await screen.findByRole('alert')).toHaveTextContent('Log in again');
    expect(toggle).toBeChecked();
  });

  it('asks a signed-out student to log in, and reports a network problem', async () => {
    const { unmount } = render(
      <AiPrivacySettings source={new FakeMagezi({ ok: false, problem: 'signed_out' })} />,
    );
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login?returnTo=%2Fsettings',
    );
    unmount();
    render(<AiPrivacySettings source={new FakeMagezi({ ok: false, problem: 'network' })} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('could not reach Campus Hand');
  });
});
