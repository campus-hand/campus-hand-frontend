import type { QuizProblem, QuizReportReason } from '../models/quiz';

/**
 * Quiz words with no design yet. TODO(content): owner to approve.
 * The two choices and the no-notes screen follow the owner's quiz decisions (Dec 2026).
 */
export const quizCopy = {
  start: {
    loading: 'Getting your quiz ready…',
    title: (on: string) => `Quiz me on ${on}`,
    practice: 'Practice quiz',
    practiceCost: 'Free',
    practiceBody: 'Five questions other students took for this topic.',
    fresh: 'New questions',
    freshCost: '1 credit',
    freshBody: 'Magezi writes five new questions from the notes.',
    writing: 'Magezi is writing your questions…',
  },
  noNotes: {
    title: 'No notes for this topic yet.',
    body: 'Magezi can quiz you from general knowledge, or you can share your notes so it can quiz everyone from them.',
    general: 'Quiz from general knowledge',
    generalCost: '1 credit',
    upload: 'Upload notes for this topic',
  },
  /** Owner decision (Dec 2026): a general quiz is marked, also when reused. */
  notFromNotes: 'Not from your course unit’s notes, check it with your lecturer.',
  sources: 'Where these questions came from',
  from: (title: string, page?: number) => `From ${title}${page ? `, page ${page}` : ''}`,
  rating: {
    question: 'Was this quiz helpful?',
    yes: 'Yes',
    no: 'No',
    thanks: 'Thanks, that helps us pick good quizzes.',
  },
  report: {
    open: 'Report a problem with this quiz',
    title: 'What’s wrong with this quiz?',
    note: 'Anything else (optional)',
    send: 'Send report',
    sending: 'Sending…',
    cancel: 'Cancel',
    sent: 'Thanks. A moderator will check this quiz, and it won’t be given as a practice quiz meanwhile.',
    reasons: {
      wrong_answer: 'A marked answer is wrong',
      unclear: 'A question is unclear',
      off_topic: 'It isn’t about this topic',
      abuse: 'It has rude or harmful words',
      other: 'Something else',
    } satisfies Record<QuizReportReason, string>,
  },
  notSaved: 'We couldn’t save your score just now.',
  problems: {
    signed_out: 'Log in to take a quiz.',
    confirm_account: 'Confirm your email or phone number to take a quiz.',
    confirm_adult:
      'Open Magezi once and confirm you are 18 or older, then come back for your quiz.',
    out_of_credits: 'You have no credits left for now. Free credits refill every 5 hours.',
    too_many: 'That was a lot of quizzes at once. Wait a minute, then try again.',
    no_notes: 'No notes for this topic yet.',
    not_found: 'We couldn’t find this quiz.',
    already_reported: 'You have already reported this quiz. A moderator will check it.',
    off: 'Magezi is resting right now. Please try again later.',
    unavailable:
      'Magezi couldn’t write your quiz just now. Your credit was given back, so try again.',
    network: 'We could not reach Campus Hand. Check your connection and try again.',
  } satisfies Record<QuizProblem, string>,
  retry: 'Try again',
  login: 'Log in',
  confirm: 'Confirm now',
  openMagezi: 'Open Magezi',
  getPro: 'Get more with Pro',
} as const;
