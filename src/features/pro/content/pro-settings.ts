/** Copy for Settings › Pro and turning card renewal off (approved by the owner). */
export const proSettingsContent = {
  heading: 'Pro',
  loading: 'Loading your Pro…',
  proUntil: (date: string) => `You have Pro until ${date}.`,
  free: 'You’re on Free: 3 Magezi credits every 5 hours.',
  getPro: 'Get Pro',
  renewingTitle: 'Renews by card',
  renewingBody: (plans: string) =>
    `Your card renews ${plans} by itself. You get a reminder 2 days before each charge.`,
  turnOff: 'Turn off automatic renewal',
  confirmTitle: 'Turn off automatic renewal?',
  confirmBody: (until: string | null) =>
    until
      ? `Your card won’t be charged again. The Pro you’ve paid for stays until ${until}.`
      : 'Your card won’t be charged again. The Pro you’ve paid for stays.',
  confirmYes: 'Turn it off',
  confirmNo: 'Keep it on',
  turningOff: 'Turning it off…',
  stoppedTitle: 'Automatic renewal is off',
  stoppedBody: 'We’ve emailed you to confirm. If a charge was already on its way, we refund it.',
  notRenewing:
    'No card renews your Pro. Mobile Money and bank payments never renew by themselves; we remind you 2 days before Pro ends.',
  signedOut: 'Log in to see your Pro.',
  logIn: 'Log in',
  loadFailed: 'We couldn’t load your Pro. Check your connection and try again.',
  stopFailed: 'That didn’t go through. Check your connection and try again.',
  tryAgain: 'Try again',
} as const;
