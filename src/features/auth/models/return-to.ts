import { SiteRoutes } from '@/lib/routes';

const BASE = 'https://campushand.invalid';

/** Auth screens are never a destination after signing in. */
const AUTH_PATHS = [
  SiteRoutes.signup,
  SiteRoutes.login,
  SiteRoutes.forgotPassword,
  SiteRoutes.changeEmail,
];

/**
 * Where to send someone after they sign up or log in: the note or page that
 * asked them to. Only paths on this site are allowed, so a link like
 * /login?returnTo=https://evil.example cannot send students elsewhere.
 */
export class ReturnTo {
  static readonly PARAM = 'returnTo';
  /**
   * Where to go when nothing asked: the student's Home in the app, where a
   * person who confirmed by SMS sees the "Confirm your email" panel.
   */
  static readonly DEFAULT = SiteRoutes.appHome;

  static sanitise(value: string | null | undefined): string {
    if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
      return ReturnTo.DEFAULT;
    }
    let url: URL;
    try {
      url = new URL(value, BASE);
    } catch {
      return ReturnTo.DEFAULT;
    }
    if (url.origin !== BASE) return ReturnTo.DEFAULT;
    if (AUTH_PATHS.some((path) => url.pathname === path || url.pathname.startsWith(`${path}/`))) {
      return ReturnTo.DEFAULT;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  }

  /** Reads ?returnTo= from a location.search string. */
  static fromSearch(search: string): string {
    return ReturnTo.sanitise(new URLSearchParams(search).get(ReturnTo.PARAM));
  }

  /** Adds ?returnTo= to an auth link, leaving it off when it would just go to the default. */
  static append(path: string, returnTo: string): string {
    const safe = ReturnTo.sanitise(returnTo);
    if (safe === ReturnTo.DEFAULT) return path;
    return `${path}?${ReturnTo.PARAM}=${encodeURIComponent(safe)}`;
  }
}
