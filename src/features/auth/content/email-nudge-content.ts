/**
 * The "Confirm your email" nudge on app pages (owner's copy). Its own file so
 * app pages don't download every sign-in screen's copy; authContent.emailNudge
 * is the same object.
 */
export const emailNudgeContent = {
  title: 'Confirm your email',
  textBefore: 'So you can log in with',
  textAfter: ' and reset your password if you forget it.',
  confirm: 'Confirm email',
  later: 'Not now',
  wrongEmail: 'Wrong email?',
  changeIt: 'Change it',
} as const;
