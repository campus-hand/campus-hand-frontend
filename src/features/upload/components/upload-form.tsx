'use client';

import {
  BookOpen,
  CircleCheck,
  CircleHelp,
  Ellipsis,
  FileText,
  KeyRound,
  ListChecks,
  Lock,
  type LucideIcon,
  NotebookTabs,
  PencilLine,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useAccount } from '@/features/auth/components/account-context';
import { TextField } from '@/features/auth/components/fields';
import { useBotChecking } from '@/features/auth/components/use-bot-checking';
import { ReturnTo } from '@/features/auth/models/return-to';
import type { CatalogueSource } from '@/features/catalogue/models/catalogue';
import { createCatalogueSource } from '@/features/catalogue/models/create-catalogue-source';
import { SiteRoutes } from '@/lib/routes';
import { SharedBy } from '@/lib/shared-by';
import { cn } from '@/lib/utils';
import { createUploadSource } from '../models/create-upload-source';
import { EMPTY_PLACEMENT, type Placement } from '../models/placement';
import {
  type BookChoice,
  EMPTY_BOOK,
  EXAM_SITTINGS,
  examYears,
  fileProblem,
  isReadingListEntry,
  type SendProblem,
  TRACKING_NOTE,
  UPLOAD_KINDS,
  type UploadErrors,
  type UploadKind,
  type UploaderMode,
  type UploadNameCard,
  type UploadSource,
  type UploadValues,
  validateUpload,
} from '../models/upload';
import { BookChoicePicker, BookDetailsForm, ReadingListCard } from './book-listing';
import { FilePicker } from './file-picker';
import { ShowMyName } from './show-my-name';
import { FieldError, SelectField } from './form-bits';
import { WhereItBelongs } from './where-it-belongs';

const KIND_ICON: Record<UploadKind, LucideIcon> = {
  lecture: BookOpen,
  daily: PencilLine,
  paper: FileText,
  tutorial: CircleHelp,
  book: NotebookTabs,
  other: Ellipsis,
};

/** Order of fields for focusing the first problem. */
const FIELD_ORDER = [
  'file',
  'institution',
  'programme',
  'year',
  'semester',
  'courseUnit',
  'kind',
  'examYear',
  'examSitting',
  'bookTitle',
  'bookAuthors',
  'bookEdition',
  'bookIsbn',
  'bookPlaces',
  'title',
  'description',
  'guestContact',
  'rights',
];

/** Why sending stopped, in words. ("invalid" marks the fields instead.) */
export const SEND_PROBLEM: Record<Exclude<SendProblem, 'invalid'>, string> = {
  bot_check:
    'We could not check that you are not a robot. Tick the box if one shows, then send again.',
  signed_out: 'You have been logged out. Log in again, then send it.',
  uploads_off: 'Uploads are switched off for a moment. Try again later.',
  storage: 'The file did not reach us. Check your connection and send again.',
  file_mismatch:
    'The file is not the type its name says, or only part of it arrived. Choose it again and send.',
  expired: 'Sending took too long. Send it again.',
  too_many: 'That is a lot of uploads in one minute. Wait a minute, then send again.',
  network: 'We could not reach Campus Hand. Check your connection and send again.',
};

function initialValues(placement: Placement): UploadValues {
  return {
    file: null,
    placement,
    kind: null,
    title: '',
    description: '',
    examYear: '',
    examSitting: '',
    bookChoice: 'list',
    book: EMPTY_BOOK,
    guestName: '',
    guestContact: '',
    rightsConfirmed: false,
    showName: false,
  };
}

/** The upload form, for signed-in students ("member") or anyone without an account ("guest"). */
export function UploadForm({
  mode,
  profile,
  currentYear,
  catalogue: catalogueProp,
  source,
}: {
  mode: UploaderMode;
  /** The signed-in student's own picks; null for guests. */
  profile: Placement | null;
  currentYear: number;
  catalogue?: CatalogueSource;
  source?: UploadSource;
}) {
  const catalogue = useMemo(() => catalogueProp ?? createCatalogueSource(), [catalogueProp]);
  const [uploadSource] = useState<UploadSource>(() => source ?? createUploadSource());
  const checking = useBotChecking(uploadSource.botCheck, mode === 'guest');
  const [values, setValues] = useState<UploadValues>(() =>
    initialValues(profile ?? EMPTY_PLACEMENT),
  );
  const [progress, setProgress] = useState<number | null>(null);
  const [errors, setErrors] = useState<UploadErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [state, setState] = useState<'editing' | 'sending' | 'sent'>('editing');
  const [reference, setReference] = useState('');
  const [claimCode, setClaimCode] = useState<string | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const fileBlob = useRef<File | null>(null);
  const account = useAccount();
  const [nameCard, setNameCard] = useState<UploadNameCard | null>(null);

  // Signed-in students: how their name would show, and the box as they last left it.
  useEffect(() => {
    if (mode !== 'member') return;
    let live = true;
    void (async () => {
      const card = await uploadSource.nameCard();
      if (!live || !card) return;
      setNameCard(card);
      setValues((v) => ({ ...v, showName: card.showName }));
    })();
    return () => {
      live = false;
    };
  }, [mode, uploadSource]);

  const listing = isReadingListEntry(values);
  const update = (patch: Partial<UploadValues>) => setValues((v) => ({ ...v, ...patch }));

  function chooseFile(file: File) {
    const chosen = { name: file.name, sizeBytes: file.size, type: file.type };
    fileBlob.current = file;
    update({ file: chosen });
    setProgress(null);
    setErrors((e) => ({ ...e, file: fileProblem(chosen) ?? undefined }));
  }

  function removeFile() {
    fileBlob.current = null;
    update({ file: null });
    setProgress(null);
  }

  function showErrors(found: UploadErrors): boolean {
    setErrors(found);
    const first = FIELD_ORDER.find((f) => found[f]);
    if (!first) return false;
    summaryRef.current?.focus();
    document.getElementById(first)?.focus({ preventScroll: false });
    return true;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setProblem(null);
    if (showErrors(validateUpload(values, mode))) return;
    setState('sending');
    const result = await uploadSource.send(
      values,
      mode,
      listing ? null : fileBlob.current,
      setProgress,
    );
    if (result.ok) {
      setReference(result.reference);
      setClaimCode(result.claimCode);
      setState('sent');
      return;
    }
    setState('editing');
    setProgress(null);
    if (result.problem === 'invalid' && result.fieldErrors && showErrors(result.fieldErrors)) {
      return;
    }
    setProblem(result.problem === 'invalid' ? SEND_PROBLEM.network : SEND_PROBLEM[result.problem]);
    summaryRef.current?.focus();
  }

  function startAgain() {
    fileBlob.current = null;
    // The next upload starts with the same "Show my name" choice.
    setValues({ ...initialValues(values.placement), showName: values.showName });
    setProgress(null);
    setErrors({});
    setProblem(null);
    setState('editing');
  }

  // Through the API, the signed-in upload page needs a session; visitors use the guest page.
  if (mode === 'member' && uploadSource.mode === 'api' && account === null) {
    return (
      <section className="panel flex flex-col items-start gap-4 p-6 sm:p-8">
        <h2 className="display text-[36px]">Log in to upload</h2>
        <p className="text-[17px]">
          Log in so your uploads show under Your uploads. No account? You can still share without
          one.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href={ReturnTo.append(SiteRoutes.login, SiteRoutes.upload)} className="btn btn-sun">
            Log in
          </Link>
          <Link href={SiteRoutes.uploadGuest} className="btn btn-line">
            Share without an account
          </Link>
        </div>
      </section>
    );
  }

  if (state === 'sent') {
    return (
      <section role="status" className="panel flex flex-col items-start gap-4 p-6 sm:p-8">
        <CircleCheck className="text-green-text size-12" aria-hidden="true" />
        <h2 ref={(el) => el?.focus()} tabIndex={-1} className="display text-[40px] outline-none">
          {listing ? 'Added to the reading list' : 'Sent for review'}
        </h2>
        <p className="text-[17px]">
          {listing
            ? 'A moderator checks the details, then students doing this course unit will see the book on its reading list.'
            : 'A moderator checks every upload, usually within a day. We will tell you when it is live.'}
        </p>
        <p className="text-ink-2 text-[15px]">Reference: {reference}</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-sun" onClick={startAgain}>
            Upload another
          </button>
          <Link
            href={mode === 'member' ? SiteRoutes.appHome : SiteRoutes.home}
            className="btn btn-line"
          >
            {mode === 'member' ? 'Back to Home' : 'Back to Campus Hand'}
          </Link>
        </div>
        {mode === 'guest' && claimCode ? (
          <div className="bg-sunken flex w-full flex-col gap-2 rounded-[18px] p-5 shadow-[inset_0_0_0_2px_var(--edge)]">
            <p className="flex items-center gap-2 text-[16px] font-bold">
              <KeyRound className="size-5" aria-hidden="true" />
              Your claim code
            </p>
            <p className="display text-[40px] tracking-[0.08em]" translate="no">
              {claimCode}
            </p>
            <p className="text-[15.5px]">
              Write it down. Sign up on this phone or computer and your uploads move into your
              account by themselves. On another device, enter the code under Your uploads after you
              sign up.
            </p>
            <Link href={SiteRoutes.signup} className="btn btn-sun mt-1 self-start">
              Sign up free
            </Link>
          </div>
        ) : null}
      </section>
    );
  }

  const errorCount = Object.values(errors).filter(Boolean).length;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-7">
      <div ref={summaryRef} tabIndex={-1} className="outline-none">
        {errorCount > 0 ? (
          <p role="alert" className="notice notice-error">
            {errorCount === 1 ? 'One thing needs fixing' : `${errorCount} things need fixing`}{' '}
            before this can be sent. They are marked below.
          </p>
        ) : problem ? (
          <p role="alert" className="notice notice-error">
            {problem}
          </p>
        ) : null}
      </div>

      {!listing ? (
        <FilePicker
          file={values.file}
          progress={progress}
          onChoose={chooseFile}
          onRemove={removeFile}
          error={errors.file}
        />
      ) : null}

      <WhereItBelongs
        mode={mode}
        placement={values.placement}
        onChange={(placement) => update({ placement })}
        profile={profile}
        catalogue={catalogue}
        errors={errors}
      />

      <fieldset
        id="kind"
        tabIndex={-1}
        aria-describedby={errors.kind ? 'kind-error' : undefined}
        className="flex flex-col gap-3"
      >
        <legend className="mb-3 text-[17px] font-bold">What is it?</legend>
        <div className="grid grid-cols-3 gap-2.5 lg:grid-cols-6">
          {UPLOAD_KINDS.map((k) => {
            const Icon = KIND_ICON[k.value];
            const selected = values.kind === k.value;
            return (
              <label
                key={k.value}
                className={cn(
                  'flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[16px] px-2 text-center text-[15.5px] font-bold',
                  selected
                    ? 'bg-daily-bg text-daily-fg shadow-[inset_0_0_0_2.5px_var(--green)]'
                    : 'bg-surface hover:bg-sunken shadow-[inset_0_0_0_2px_var(--edge)]',
                  'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)]',
                )}
              >
                <input
                  type="radio"
                  name="kind"
                  value={k.value}
                  checked={selected}
                  onChange={() => update({ kind: k.value })}
                  className="sr-only"
                />
                <Icon className="size-6" aria-hidden="true" />
                {k.label}
              </label>
            );
          })}
        </div>
        {errors.kind ? <FieldError id="kind-error">{errors.kind}</FieldError> : null}
      </fieldset>

      {values.kind === 'paper' ? (
        <div className="flex flex-col gap-5">
          <p className="notice notice-error flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 size-5 flex-none" aria-hidden="true" />
            Only papers from exams already sat. Leaked or “predicted” papers are removed.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField
              id="examYear"
              label="Exam year"
              value={values.examYear}
              onChange={(v) => update({ examYear: v })}
              options={examYears(currentYear).map((y) => ({ value: String(y), label: String(y) }))}
              placeholder="Choose the year"
              error={errors.examYear}
            />
            <SelectField
              id="examSitting"
              label="Exam"
              value={values.examSitting}
              onChange={(v) => update({ examSitting: v })}
              options={EXAM_SITTINGS.map((s) => ({ value: s, label: s }))}
              placeholder="Choose the exam"
              error={errors.examSitting}
            />
          </div>
        </div>
      ) : null}

      {values.kind === 'book' ? (
        <BookChoicePicker
          value={values.bookChoice}
          onChange={(c: BookChoice) => update({ bookChoice: c })}
        />
      ) : null}

      {listing ? (
        <>
          <BookDetailsForm
            book={values.book}
            onChange={(book) => update({ book })}
            errors={errors}
          />
          <section aria-labelledby="preview-h" className="flex flex-col gap-3">
            <h2 id="preview-h" className="text-[17px] font-bold">
              How students will see it
            </h2>
            <ReadingListCard book={values.book} />
          </section>
        </>
      ) : (
        <>
          <TextField
            id="title"
            label="Title"
            placeholder="AVL rotations, worked examples"
            value={values.title}
            onChange={(e) => update({ title: e.target.value })}
            error={errors.title}
          />
          <div className="flex flex-col gap-2.5">
            <label htmlFor="description" className="text-[16px] font-bold">
              Short description <span className="text-ink-2 font-normal">(optional)</span>
            </label>
            <div className="field field-area" data-invalid={errors.description ? '' : undefined}>
              <textarea
                id="description"
                value={values.description}
                maxLength={500}
                onChange={(e) => update({ description: e.target.value })}
                aria-describedby={errors.description ? 'description-error' : undefined}
              />
            </div>
            {errors.description ? (
              <FieldError id="description-error">{errors.description}</FieldError>
            ) : null}
          </div>
        </>
      )}

      {mode === 'member' && !listing ? (
        <p className="bg-daily-bg text-daily-fg flex items-start gap-3 rounded-[18px] p-4 text-[15.5px] shadow-[inset_0_0_0_2px_var(--green)]">
          <ListChecks className="mt-0.5 size-5 flex-none" aria-hidden="true" />
          <span>{TRACKING_NOTE}</span>
        </p>
      ) : null}

      {mode === 'guest' ? (
        <section aria-labelledby="credit-h" className="flex flex-col gap-4">
          <h2 id="credit-h" className="text-[17px] font-bold">
            Get credit and updates <span className="text-ink-2 font-normal">(optional)</span>
          </h2>
          <TextField
            id="guestName"
            label="Your name"
            // TODO(content): visitors are never named on uploads; this hint says what the name is for.
            placeholder="So we know who to thank"
            autoComplete="name"
            value={values.guestName}
            onChange={(e) => update({ guestName: e.target.value })}
          />
          <TextField
            id="guestContact"
            label="Phone or email"
            placeholder="We tell you when it is live"
            value={values.guestContact}
            onChange={(e) => update({ guestContact: e.target.value })}
            error={errors.guestContact}
          />
          <p className="text-ink-2 text-[14.5px]">
            We use it only to tell you about this upload. We delete it once you claim the upload, or
            60 days after a moderator checks it.
          </p>
        </section>
      ) : null}

      {!listing ? (
        <div className="flex flex-col gap-2">
          <label className="flex cursor-pointer items-start gap-3 text-[16.5px]">
            <input
              id="rights"
              type="checkbox"
              checked={values.rightsConfirmed}
              onChange={(e) => update({ rightsConfirmed: e.target.checked })}
              aria-invalid={errors.rights ? true : undefined}
              aria-describedby={errors.rights ? 'rights-error' : undefined}
              className="accent-cobalt mt-0.5 size-6 flex-none"
            />
            {mode === 'guest'
              ? 'I have the right to share this file.'
              : 'These are my own notes, or I have permission to share them.'}
          </label>
          {errors.rights ? <FieldError id="rights-error">{errors.rights}</FieldError> : null}
        </div>
      ) : null}

      {mode === 'member' ? (
        <ShowMyName
          checked={values.showName}
          onChange={(showName) => update({ showName })}
          shownAs={nameCard ? SharedBy.describe(nameCard) : null}
        />
      ) : null}

      {/* Cloudflare shows its "not a robot" box here when it wants a visitor to tick it. */}
      {mode === 'guest' ? <div id="bot-check" /> : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
        <button
          type="submit"
          className="btn btn-cobalt sm:flex-none"
          disabled={state === 'sending' || checking}
          aria-busy={state === 'sending' || checking || undefined}
        >
          {state === 'sending'
            ? 'Sending…'
            : checking
              ? 'Checking…'
              : listing
                ? 'Add to the reading list'
                : 'Send for review'}
        </button>
        <p className="text-ink-2 flex items-start gap-2 text-[15px]">
          <Lock className="mt-0.5 size-4 flex-none" aria-hidden="true" />A moderator checks every
          {mode === 'guest' ? ' upload' : ' student upload'}, usually within a day. We will tell you
          when it is live.
        </p>
      </div>
      {mode === 'guest' ? (
        <p className="text-ink-2 text-center text-[15px]">
          Want to track your uploads?{' '}
          <Link href={SiteRoutes.signup} className="text-link font-bold underline">
            Sign up free
          </Link>
          . What you share from this device moves into your account.
        </p>
      ) : null}
    </form>
  );
}
