import type { MyPostStatus } from '../models/my-post';
import type { MyPostsProblem } from '../models/my-posts-source';

// TODO(content): the canvas has no write or My posts board yet; these words are placeholders.

/** What went wrong, in words a student reads. */
export const MY_POSTS_PROBLEMS: Record<MyPostsProblem, string> = {
  signed_out: 'Sign in again to keep going.',
  confirm_account: 'Confirm your email or phone number first, then you can write for Campus.',
  not_found: 'We could not find that post. It may have been deleted.',
  in_review: 'A moderator is checking this post. You can edit it again once they decide.',
  closed: 'This post was rejected or taken down, so it cannot be changed.',
  nothing_to_submit: 'There is nothing new to send. Edit the post first.',
  too_many_open: 'You have too many posts waiting. Finish or delete one first.',
  nothing_to_appeal: 'Only a rejected new post or a post taken down can be appealed.',
  appeal_not_open_yet: 'You can appeal 10 minutes after the decision. Try again soon.',
  already_appealed: 'You already appealed this decision. Each decision is answered once.',
  appeal_closed: 'Appeals are open for 30 days after the decision, and that time has passed.',
  too_many: 'That was a lot of saves. Wait a minute and try again.',
  invalid: 'Something in the post is too short or too long. Check each part and try again.',
  network: 'That did not go through. Check your connection and try again.',
};

/** The status tag on My posts. */
export const STATUS_LABELS: Record<MyPostStatus, { label: string; tone: string }> = {
  draft: { label: 'Draft', tone: 'tag-paper' },
  in_review: { label: 'With a moderator', tone: 'tag-note' },
  changes_requested: { label: 'Needs changes', tone: 'tag-tut' },
  live: { label: 'Live', tone: 'tag-daily' },
  rejected: { label: 'Not published', tone: 'tag-tut' },
  removed: { label: 'Taken down', tone: 'tag-tut' },
};

/** One line under each post on My posts. */
export const STATUS_HINTS: Record<MyPostStatus, string> = {
  draft: 'Only you can see it. Send it to a moderator when it is ready.',
  in_review: 'A moderator checks every post before other students see it.',
  changes_requested: 'A moderator asked for changes. Edit it and send it again.',
  live: 'Students at your university can read it.',
  rejected: 'A moderator decided not to publish it.',
  removed: 'Staff took it off the blog.',
};

/** Where an appeal stands, under the post on My posts. */
export const APPEAL_STATES: Record<'open' | 'reversed' | 'kept', string> = {
  open: 'Your appeal is with staff. They answer once, and their answer is final.',
  reversed: 'Your appeal was accepted, so the post is back on Campus.',
  kept: 'Your appeal was not accepted. The decision stands.',
};
