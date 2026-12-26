import type { MageziProblem } from '../models/magezi';

/**
 * Magezi words with no design yet. TODO(content): owner to approve.
 * The 18+ line and the training switch follow the AI consent and terms
 * decisions (Nov 2026); their wording version lives on the API.
 */
export const mageziCopy = {
  welcome: {
    title: 'Before you ask Magezi',
    body: 'Magezi is an AI study helper. It can be wrong, so check its answers against your notes and lecturers.',
    adult: 'While Magezi runs on Google Gemini, it is only for students who are 18 or older.',
    confirm: 'I’m 18 or older, start',
    saving: 'Saving…',
  },
  training: {
    label: 'Help improve Campus Hand’s AI',
    body: 'We use your questions and ratings, without your name, to make Magezi better. Turn this off any time in Settings.',
  },
  gates: {
    loading: 'Opening Magezi…',
    signedOut: 'Log in to ask Magezi.',
    login: 'Log in',
    confirmAccount: 'Confirm your email or phone number to ask Magezi.',
    confirm: 'Confirm now',
    off: 'Magezi is resting right now. Please try again later.',
    error: 'We could not reach Campus Hand. Check your connection and try again.',
    retry: 'Try again',
  },
  usedUp: {
    freeTitle: (perRefill: number) =>
      `Your ${perRefill} free credit${perRefill === 1 ? ' is' : 's are'} used up`,
    freeBody: 'They refill every 5 hours. Pro gives you a monthly pool of credits.',
    proTitle: 'Your credits are used up for now',
    proBody:
      'Free credits refill every 5 hours, and your Pro pool starts again with your next Pro block.',
    getPro: 'Get more with Pro',
  },
  problems: {
    signed_out: 'You have been logged out. Log in again, then ask once more.',
    confirm_account: 'Confirm your email or phone number to ask Magezi.',
    confirm_adult: 'Confirm you are 18 or older to ask Magezi.',
    out_of_credits: 'You have no credits left for now.',
    off: 'Magezi is resting right now. Please try again later.',
    not_found: 'Magezi can’t answer about this file or course unit yet.',
    too_many: 'That was a lot of questions at once. Wait a minute, then try again.',
    unavailable: 'Magezi could not answer just now. Your credit was given back, so try again.',
    network: 'We could not reach Campus Hand. Check your connection and try again.',
  } satisfies Record<MageziProblem, string>,
  answer: {
    sources: 'Where this answer came from',
    from: (title: string, page?: number) => `From ${title}${page ? `, page ${page}` : ''}`,
    /** Owner decision (Dec 2026): a general answer is marked, not refused. */
    notFromNotes: 'Not from your course unit’s notes, check it with your lecturer.',
  },
  credits: {
    title: 'Magezi credits',
    loading: 'Checking your credits…',
    unknown: 'We couldn’t load your credits just now.',
    ask: 'Ask Magezi',
  },
  settings: {
    title: 'Privacy',
    saved: 'Saved',
    failed: 'We could not save that. Check your connection and try again.',
    signedOut: 'Log in again, then try once more.',
    loginSuffix: 'to change this setting.',
  },
} as const;
