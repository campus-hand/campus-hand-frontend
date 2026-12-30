import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PreviewQuizSource } from '../models/preview-quiz-source';
import type { QuizDefinition, QuizResult, QuizSource } from '../models/quiz';
import { QuizById } from './quiz-by-id';
import { QuizStart } from './quiz-start';

vi.mock('next/navigation', () => ({
  usePathname: () => '/quiz',
  useSearchParams: () => new URLSearchParams('unit=u1'),
}));

const UNIT = '0b9c6a52-4a0e-4bd6-9a52-1f5b0c3d2e10';

async function sample(): Promise<QuizDefinition> {
  const result = await new PreviewQuizSource().get('csc-2100-t4');
  if (!result.ok) throw new Error('no sample quiz');
  return { ...result.value, id: 'quiz-1', courseUnitId: UNIT };
}

/** A quiz API stand-in that records what it was asked. */
class FakeQuizzes implements QuizSource {
  readonly mode = 'api' as const;
  readonly choice = vi.fn<QuizSource['choice']>();
  readonly create = vi.fn<QuizSource['create']>();
  readonly get = vi.fn<QuizSource['get']>();
  readonly submit = vi.fn<QuizSource['submit']>(async () => ({
    ok: true,
    value: { score: 5, total: 5 },
  }));
  readonly rate = vi.fn<QuizSource['rate']>(async () => ({ ok: true, value: null }));
  readonly report = vi.fn<QuizSource['report']>(async () => ({ ok: true, value: null }));
}

const ok = <T,>(value: T): QuizResult<T> => ({ ok: true, value });

function start(quizzes: QuizSource) {
  return render(
    <QuizStart
      scope={{ courseUnitId: UNIT, courseUnitCode: 'CSC 2100', topicId: 't4' }}
      closeHref={`/course-units/${UNIT}`}
      closeLabel="CSC 2100"
      source={quizzes}
    />,
  );
}

/** Answers every question right, then opens the score. */
async function finish(user: ReturnType<typeof userEvent.setup>, quiz: QuizDefinition) {
  for (const [i, q] of quiz.questions.entries()) {
    const answers = within(screen.getByRole('list', { name: 'Answers' })).getAllByRole('button');
    await user.click(answers[q.correctIndex]);
    await user.click(
      screen.getByRole('button', {
        name: i === quiz.questions.length - 1 ? 'See your score' : 'Next question',
      }),
    );
  }
}

beforeEach(() => window.history.replaceState(null, '', '/quiz?unit=u1'));

describe('QuizStart', () => {
  it('offers the free practice quiz and new questions, and takes the practice quiz', async () => {
    const user = userEvent.setup();
    const quizzes = new FakeQuizzes();
    const quiz = await sample();
    quizzes.choice.mockResolvedValue(
      ok({ practice: { id: 'quiz-1', fromNotes: true }, notesMatch: true }),
    );
    quizzes.get.mockResolvedValue(ok(quiz));
    start(quizzes);

    expect(
      await screen.findByRole('heading', { name: 'Quiz me on this CSC 2100 topic' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /New questions.*1 credit/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Practice quiz.*Free/ }));

    expect(await screen.findByText('1 of 5')).toBeInTheDocument();
    expect(quizzes.get).toHaveBeenCalledWith('quiz-1');
    expect(quizzes.create).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/quiz/quiz-1');

    await finish(user, quiz);
    expect(screen.getByRole('heading', { name: 'You got 5 out of 5' })).toBeInTheDocument();
    expect(quizzes.submit).toHaveBeenCalledWith(
      'quiz-1',
      quiz.questions.map((q) => q.correctIndex),
    );
  });

  it('writes new questions for a credit', async () => {
    const user = userEvent.setup();
    const quizzes = new FakeQuizzes();
    quizzes.choice.mockResolvedValue(ok({ practice: null, notesMatch: true }));
    quizzes.create.mockResolvedValue(ok(await sample()));
    start(quizzes);

    await user.click(await screen.findByRole('button', { name: /New questions/ }));
    expect(await screen.findByText('1 of 5')).toBeInTheDocument();
    expect(quizzes.create).toHaveBeenCalledWith(
      { courseUnitId: UNIT, courseUnitCode: 'CSC 2100', topicId: 't4' },
      { general: false },
    );
  });

  it('offers general knowledge or upload when no notes match, and marks that quiz', async () => {
    const user = userEvent.setup();
    const quizzes = new FakeQuizzes();
    quizzes.choice.mockResolvedValue(ok({ practice: null, notesMatch: false }));
    quizzes.create.mockResolvedValue(ok({ ...(await sample()), fromNotes: false }));
    start(quizzes);

    expect(
      await screen.findByRole('heading', { name: 'No notes for this topic yet.' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Upload notes for this topic' })).toHaveAttribute(
      'href',
      '/upload',
    );
    await user.click(screen.getByRole('button', { name: /Quiz from general knowledge.*1 credit/ }));

    expect(await screen.findByText('1 of 5')).toBeInTheDocument();
    expect(quizzes.create).toHaveBeenCalledWith(expect.anything(), { general: true });
    expect(screen.getByText(/Not from your course unit’s notes/)).toBeInTheDocument();
  });

  it('shows the no-notes choices when writing finds no notes after all', async () => {
    const user = userEvent.setup();
    const quizzes = new FakeQuizzes();
    quizzes.choice.mockResolvedValue(ok({ practice: null, notesMatch: true }));
    quizzes.create.mockResolvedValue({ ok: false, problem: 'no_notes' });
    start(quizzes);

    await user.click(await screen.findByRole('button', { name: /New questions/ }));
    expect(
      await screen.findByRole('heading', { name: 'No notes for this topic yet.' }),
    ).toBeInTheDocument();
  });

  it('says when credits are used up, and when signed out', async () => {
    const user = userEvent.setup();
    const quizzes = new FakeQuizzes();
    quizzes.choice.mockResolvedValue(ok({ practice: null, notesMatch: true }));
    quizzes.create.mockResolvedValue({ ok: false, problem: 'out_of_credits' });
    start(quizzes);

    await user.click(await screen.findByRole('button', { name: /New questions/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('no credits left');
    expect(screen.getByRole('link', { name: 'Get more with Pro' })).toHaveAttribute('href', '/pro');
  });

  it('asks to log in when the choice is refused', async () => {
    const quizzes = new FakeQuizzes();
    quizzes.choice.mockResolvedValue({ ok: false, problem: 'signed_out' });
    start(quizzes);
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      expect.stringContaining('/login?returnTo='),
    );
  });

  it('tries again after a network problem', async () => {
    const user = userEvent.setup();
    const quizzes = new FakeQuizzes();
    quizzes.choice
      .mockResolvedValueOnce({ ok: false, problem: 'network' })
      .mockResolvedValueOnce(ok({ practice: null, notesMatch: true }));
    start(quizzes);
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: /New questions/ })).toBeInTheDocument();
  });
});

describe('QuizById', () => {
  it('rates and reports a finished quiz, and lists its sources', async () => {
    const user = userEvent.setup();
    const quizzes = new FakeQuizzes();
    const quiz = {
      ...(await sample()),
      citations: [{ title: 'Lecture 5', page: 3, resourceId: 'file-1' }],
    };
    quizzes.get.mockResolvedValue(ok(quiz));
    quizzes.report.mockResolvedValueOnce({ ok: false, problem: 'network' });
    render(<QuizById id="quiz-1" source={quizzes} />);

    expect(await screen.findByText('1 of 5')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Close the quiz and go back to CSC 2100/ }),
    ).toHaveAttribute('href', `/course-units/${UNIT}`);
    await finish(user, quiz);
    expect(screen.getByRole('link', { name: 'From Lecture 5, page 3' })).toHaveAttribute(
      'href',
      '/read/file-1?page=3',
    );

    await user.click(screen.getByRole('button', { name: 'No' }));
    expect(quizzes.rate).toHaveBeenCalledWith('quiz-1', false);
    expect(await screen.findByText(/Thanks, that helps/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'No' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Report a problem with this quiz' }));
    await user.click(screen.getByRole('radio', { name: 'A question is unclear' }));
    await user.type(screen.getByLabelText('Anything else (optional)'), 'Question 2');
    await user.click(screen.getByRole('button', { name: 'Send report' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not reach');
    await user.click(screen.getByRole('button', { name: 'Send report' }));
    expect(await screen.findByText(/A moderator will check this quiz/)).toBeInTheDocument();
    expect(quizzes.report).toHaveBeenLastCalledWith('quiz-1', 'unclear', 'Question 2');
  });

  it('says when its score was not saved, and when a quiz was already reported', async () => {
    const user = userEvent.setup();
    const quizzes = new FakeQuizzes();
    const quiz = await sample();
    quizzes.get.mockResolvedValue(ok(quiz));
    quizzes.submit.mockResolvedValue({ ok: false, problem: 'network' });
    quizzes.report.mockResolvedValue({ ok: false, problem: 'already_reported' });
    render(<QuizById id="quiz-1" source={quizzes} />);

    await screen.findByText('1 of 5');
    await finish(user, quiz);
    await waitFor(() => expect(screen.getByText(/couldn’t save your score/)).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Report a problem with this quiz' }));
    await user.click(screen.getByRole('button', { name: 'Send report' }));
    expect(await screen.findByText(/already reported this quiz/)).toBeInTheDocument();
  });

  it('says when the quiz is missing, and goes Home without a course unit', async () => {
    const quizzes = new FakeQuizzes();
    quizzes.get.mockResolvedValueOnce({ ok: false, problem: 'not_found' });
    const { unmount } = render(<QuizById id="nope" source={quizzes} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t find this quiz');
    unmount();

    quizzes.get.mockResolvedValueOnce(ok({ ...(await sample()), courseUnitId: null }));
    render(<QuizById id="quiz-1" source={quizzes} />);
    expect(await screen.findByRole('link', { name: /go back to Home/ })).toHaveAttribute(
      'href',
      '/home',
    );
  });
});
