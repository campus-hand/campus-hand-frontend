/**
 * Every internal link in one place, so pages that do not exist yet are easy
 * to find and wire up later. Unbuilt routes land on the "coming soon" page
 * (src/app/not-found.tsx).
 */
export class SiteRoutes {
  static readonly home = '/';
  static readonly signup = '/signup';
  static readonly verifyEmail = '/signup/verify';
  static readonly login = '/login';
  static readonly otherDevice = '/login/other-device';
  static readonly forgotPassword = '/forgot-password';
  static readonly resetPassword = '/forgot-password/reset';
  /** Fix a typo in an email that was never confirmed (signed in by SMS). */
  static readonly changeEmail = '/change-email';
  /** Pick (or change) your institution, programme, year and semester. */
  static readonly place = '/place';
  /**
   * The place picker right after confirming an email or phone: skipped when a
   * place is saved already, and it ends with "Verify now" or "Later".
   * `next` is where to go afterwards (a ReturnTo-safe path).
   */
  static placeAfterSignUp(next: string): string {
    const params = new URLSearchParams({ from: 'signup' });
    if (next !== SiteRoutes.appHome) params.set('returnTo', next);
    return `${SiteRoutes.place}?${params.toString()}`;
  }
  /** Verify you are a student (university email or student ID). */
  static readonly verifyStudent = '/verify';
  /** Verify with a student ID or admission letter photo (V3; "Coming soon" until built). */
  static readonly verifyStudentId = '/verify/student-id';
  static readonly courseUnits = '/course-units';
  /** The signed-in student's dashboard. */
  static readonly appHome = '/home';
  /** Campus assistant (Magezi chat for campus questions). */
  static readonly ask = '/ask';
  static readonly shelf = '/shelf';
  static readonly studyPlan = '/plan';
  static readonly notifications = '/notifications';
  /** The signed-in person's settings (Pro and card renewal for now). */
  static readonly settings = '/settings';
  /** Settings, scrolled to the Pro section. */
  static readonly settingsPro = '/settings#pro';
  static courseUnit(id: string): string {
    return `/course-units/${encodeURIComponent(id)}`;
  }
  /** The reader, opened at `page` (from 1) when given. */
  static reader(resourceId: string, page?: number): string {
    const path = `/read/${encodeURIComponent(resourceId)}`;
    return page && page > 1 ? `${path}?page=${page}` : path;
  }
  /** A saved quiz, to take. */
  static quiz(id: string): string {
    return `/quiz/${encodeURIComponent(id)}`;
  }
  /**
   * "Quiz me": the choice between a free practice quiz and new questions, for a
   * course unit and inside it a topic, a file (and page) or some words.
   */
  static quizStart(scope: {
    courseUnitId: string;
    courseUnitCode?: string;
    topicId?: string;
    resourceId?: string;
    pageNumber?: number;
    about?: string;
  }): string {
    const params = new URLSearchParams({ unit: scope.courseUnitId });
    if (scope.courseUnitCode) params.set('code', scope.courseUnitCode);
    if (scope.topicId) params.set('topic', scope.topicId);
    if (scope.resourceId) params.set('file', scope.resourceId);
    if (scope.pageNumber) params.set('page', String(scope.pageNumber));
    if (scope.about) params.set('about', scope.about.slice(0, 300));
    return `/quiz?${params.toString()}`;
  }
  static tutor(id: string): string {
    return `/tutors/${encodeURIComponent(id)}`;
  }
  static readonly pastPapers = '/past-papers';
  static readonly notes = '/notes';
  static readonly magezi = '/magezi';
  static readonly research = '/research';
  static readonly tutors = '/tutors';
  static readonly blog = '/blog';
  static blogPost(slug: string): string {
    return `/blog/${encodeURIComponent(slug)}`;
  }
  /** "?topic=fees" filters the campus blog. */
  static blogTopic(category: string): string {
    return `/blog?topic=${encodeURIComponent(category.toLowerCase())}`;
  }
  static readonly writePost = '/blog/write';
  /** The editor opened on one of the student's own posts. */
  static editPost(id: string): string {
    return `/blog/write?post=${encodeURIComponent(id)}`;
  }
  /** The student's own posts and where each one stands. */
  static readonly myPosts = '/blog/mine';
  static readonly help = '/help';
  static readonly upload = '/upload';
  /** Upload without an account. */
  static readonly uploadGuest = '/upload/guest';
  static readonly becomeTutor = '/tutors/apply';
  /** Requests you sent, requests to you and your tutor profile. */
  static readonly myTutoring = '/tutors/mine';
  static readonly lecturers = '/lecturers';
  static readonly invite = '/invite';
  /** Invite friends, opened from an invite link after signing up: offers to use that code. */
  static inviteWith(code: string): string {
    return `/invite?code=${encodeURIComponent(code)}`;
  }
  /** The invite link a student shares: the friend's welcome page. */
  static inviteLink(code: string): string {
    return `/i/${encodeURIComponent(code)}`;
  }
  /** Points and badges for shared uploads. */
  static readonly rewards = '/rewards';
  static readonly about = '/about';
  static readonly pro = '/pro';
  /** Pro with a plan chosen ("week", "month", "semester"). */
  static proPlan(plan: string): string {
    return `/pro?plan=${encodeURIComponent(plan)}`;
  }
  /** "Choose how to pay" for a plan. */
  static proPay(plan: string): string {
    return `/pro/pay?plan=${encodeURIComponent(plan)}`;
  }
  /** One way to pay ("mobile-money", "card", "bank") for a plan. */
  static proPayWith(method: string, plan: string): string {
    return `/pro/pay/${encodeURIComponent(method)}?plan=${encodeURIComponent(plan)}`;
  }
  /**
   * Where the payment partner sends a student back after paying. The API gives
   * Pesapal `/pro/confirming`, and Pesapal adds `OrderMerchantReference` (our
   * payment id) to it; the preview builds the same link.
   */
  static readonly proConfirming = '/pro/confirming';
  static proConfirmingFor(paymentId: string): string {
    return `/pro/confirming?OrderMerchantReference=${encodeURIComponent(paymentId)}`;
  }
  static readonly universities = '/universities';
  static readonly report = '/report';
  static readonly terms = '/terms';
  static readonly privacy = '/privacy';
}
