'use client';

import { Camera, Clock, IdCard, ShieldCheck, X } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { ProgressBar } from '@/components/app/bits';
import { Notice, SubmitButton } from '@/features/auth/components/auth-ui';
import { TextField } from '@/features/auth/components/fields';
import { ReturnTo } from '@/features/auth/models/return-to';
import { SiteRoutes } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { createVerifySource } from '../models/create-verify-source';
import {
  type IdCheck,
  type IdKind,
  ID_KINDS,
  IdPhoto,
  idKindLabel,
  idReasonMessage,
  type PhotoPrep,
  PhotoShrinker,
  RegNumber,
} from '../models/student-id';
import {
  needsStudentId,
  type VerificationStatus,
  type VerifyProblem,
  type VerifyResult,
  type VerifySource,
  verifyProblemMessage,
} from '../models/verification';
import {
  dayLabel,
  Eyebrow,
  LoadErrorView,
  LoadingView,
  PickPlaceView,
  Shell,
  SignedOutView,
  useNext,
  VerifiedView,
} from './verify-parts';

type Failure = Extract<VerifyResult, { ok: false }>;
type Phase =
  | { kind: 'loading' }
  | { kind: 'signed_out' }
  | { kind: 'error' }
  | { kind: 'ready'; status: VerificationStatus };

const PHOTO_PROBLEMS: ReadonlySet<VerifyProblem> = new Set([
  'photo_type',
  'photo_too_large',
  'photo_refused',
]);
/** The screen is out of date: load the status again. */
const RELOAD_PROBLEMS: ReadonlySet<VerifyProblem> = new Set([
  'check_waiting',
  'already_verified',
  'place_required',
]);

const sizeLabel = (bytes: number): string =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/**
 * Verify with a photo of a student ID card or admission letter and the
 * registration number (AUTH-09). A moderator checks it; until then the screen
 * says it is waiting. A clearer photo or a new try follows a moderator's
 * answer, and a student verified by admission letter adds their card here.
 */
export function StudentIdScreen({
  source: sourceProp,
  prep: prepProp,
}: {
  source?: VerifySource;
  prep?: PhotoPrep;
}) {
  const next = useNext();
  const [source] = useState<VerifySource>(() => sourceProp ?? createVerifySource());
  const [prep] = useState<PhotoPrep>(() => prepProp ?? new PhotoShrinker());
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [round, setRound] = useState(0);
  const [kind, setKind] = useState<IdKind>('student_id');
  const [reg, setReg] = useState('');
  const [regError, setRegError] = useState<string>();
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string>();
  const [preparing, setPreparing] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  /** A local link to the chosen photo, so the student can see it is sharp. */
  const [preview, setPreview] = useState<string | null>(null);
  const previewUrl = useRef<string | null>(null);

  function showPhoto(file: File | null) {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current =
      file && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null;
    setPreview(previewUrl.current);
    setPhoto(file);
  }

  useEffect(() => {
    const urls = previewUrl;
    return () => {
      if (urls.current) URL.revokeObjectURL(urls.current);
    };
  }, []);

  useEffect(() => {
    let live = true;
    void source.status().then((result) => {
      if (!live) return;
      if (!result.ok) {
        setPhase({ kind: result.problem === 'signed_out' ? 'signed_out' : 'error' });
        return;
      }
      setPhase({ kind: 'ready', status: result.status });
      // After a moderator's answer, start from what was sent last time.
      const last = result.status.idCheck;
      if (last && (last.status === 'changes_requested' || last.status === 'rejected')) {
        setKind(last.kind);
        setReg((typed) => typed || last.regNumber);
      }
    });
    return () => {
      live = false;
    };
  }, [source, round]);

  const sending = progress !== null;

  async function choosePhoto(file: File) {
    setPhotoError(undefined);
    setPreparing(true);
    const ready = await prep.prepare(file);
    setPreparing(false);
    const error = IdPhoto.fieldError(ready);
    if (error) {
      showPhoto(null);
      setPhotoError(error);
      document.getElementById('id-photo')?.focus();
      return;
    }
    showPhoto(ready);
  }

  async function submit(event: FormEvent<HTMLFormElement>, status: VerificationStatus) {
    event.preventDefault();
    if (sending || preparing) return;
    const regProblem = RegNumber.fieldError(reg);
    const photoProblem = IdPhoto.fieldError(photo);
    setRegError(regProblem ?? undefined);
    setPhotoError(photoProblem ?? undefined);
    if (regProblem || photoProblem || !photo) {
      document.getElementById(regProblem ? 'id-reg' : 'id-photo')?.focus();
      return;
    }
    setFailure(null);
    setProgress(0);
    const result = await source.sendIdPhoto(
      {
        kind: needsStudentId(status) ? 'student_id' : kind,
        regNumber: RegNumber.normalise(reg),
        photo,
      },
      setProgress,
    );
    setProgress(null);
    if (result.ok) {
      setPhase({ kind: 'ready', status: result.status });
      showPhoto(null);
      window.scrollTo(0, 0);
      return;
    }
    if (result.problem === 'signed_out') {
      setPhase({ kind: 'signed_out' });
    } else if (result.problem === 'reg_number_in_use') {
      setRegError(verifyProblemMessage(result));
      document.getElementById('id-reg')?.focus();
    } else if (PHOTO_PROBLEMS.has(result.problem)) {
      showPhoto(null);
      setPhotoError(verifyProblemMessage(result));
      document.getElementById('id-photo')?.focus();
    } else {
      setFailure(result);
      if (RELOAD_PROBLEMS.has(result.problem)) setRound((n) => n + 1);
    }
  }

  const status = phase.kind === 'ready' ? phase.status : null;
  const here = ReturnTo.append(SiteRoutes.verifyStudentId, next);

  if (phase.kind === 'loading') return <LoadingView />;
  if (phase.kind === 'signed_out') return <SignedOutView here={here} />;
  if (phase.kind === 'error' || !status) {
    return <LoadErrorView onRetry={() => setRound((n) => n + 1)} />;
  }
  const upgrading = needsStudentId(status);
  if (status.verified && !upgrading) return <VerifiedView status={status} next={next} />;
  if (!status.institution) return <PickPlaceView here={here} />;
  if (status.idCheck?.status === 'open') {
    return <WaitingView check={status.idCheck} next={next} />;
  }

  const { institution } = status;
  const last = status.idCheck;
  const lapses = upgrading ? status.verified?.expiresAt : null;
  const asked = last?.status === 'changes_requested';

  return (
    <Shell>
      <Eyebrow />
      {/* TODO(content): the canvas has only a "Student ID card" tab; this screen follows it. */}
      <div>
        <h1 className="display text-[38px]">
          {upgrading
            ? 'Add your student ID'
            : asked
              ? 'Send a clearer photo'
              : 'Use your student ID'}
        </h1>
        <p className="text-mute mt-2 text-[16px]">
          {lapses ? (
            <>
              Your admission letter verifies you until <b>{dayLabel(lapses)}</b>. Send a photo of
              your student ID card before then to stay verified.
            </>
          ) : (
            `Send a photo of your student ID card or admission letter with your registration number. It shows you study at ${institution.name}.`
          )}
        </p>
      </div>

      {last && !upgrading ? <LastAnswer check={last} /> : null}

      <form
        noValidate
        onSubmit={(e) => void submit(e, status)}
        className="flex flex-col gap-5"
        aria-busy={sending || undefined}
      >
        {failure ? <Notice tone="error">{verifyProblemMessage(failure)}</Notice> : null}

        {upgrading ? null : (
          <fieldset className="flex flex-col gap-2.5" disabled={sending}>
            <legend className="mb-2.5 text-[16px] font-bold">What is in the photo?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {ID_KINDS.map((option) => (
                <label
                  key={option.kind}
                  className={cn(
                    'panel flex min-h-11 cursor-pointer items-start gap-3 p-4',
                    kind === option.kind && 'shadow-[inset_0_0_0_2px_var(--link)]',
                  )}
                >
                  <input
                    type="radio"
                    name="id-kind"
                    value={option.kind}
                    checked={kind === option.kind}
                    onChange={() => setKind(option.kind)}
                    className="mt-1 size-5 flex-none accent-[var(--link)]"
                  />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-[16px] font-bold">{option.label}</span>
                    <span className="text-ink-2 text-[14.5px]">{option.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <TextField
          id="id-reg"
          label="Registration number"
          icon={IdCard}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={RegNumber.MAX}
          value={reg}
          disabled={sending}
          onChange={(e) => setReg(e.target.value)}
          placeholder="24/U/12345/PS"
          hint="As printed on the card or letter."
          error={regError}
        />

        <PhotoField
          photo={photo}
          preview={preview}
          preparing={preparing}
          progress={progress}
          error={photoError}
          onChoose={(file) => void choosePhoto(file)}
          onRemove={() => {
            showPhoto(null);
            setPhotoError(undefined);
          }}
        />

        <p className="text-mute flex items-start gap-2 text-[14.5px]">
          <ShieldCheck className="mt-0.5 size-4 flex-none" aria-hidden="true" />
          Only Campus Hand staff see the photo, and we delete it once it is checked.
        </p>

        <SubmitButton
          pending={sending}
          pendingLabel={`Sending… ${Math.round((progress ?? 0) * 100)}%`}
          checking={preparing}
        >
          Send for checking
        </SubmitButton>
      </form>

      {institution.emailDomains.length > 0 && !upgrading ? (
        <p className="text-mute text-[15.5px]">
          Have a university email?{' '}
          <Link
            href={ReturnTo.append(SiteRoutes.verifyStudent, next)}
            className="text-link inline-flex min-h-11 items-center font-bold"
          >
            Use it instead, it is instant
          </Link>
        </p>
      ) : null}
    </Shell>
  );
}

/** A moderator's last answer, when it was not a yes. */
function LastAnswer({ check }: { check: IdCheck }) {
  if (check.status !== 'changes_requested' && check.status !== 'rejected') return null;
  const reason = idReasonMessage(check.reason);
  return (
    <Notice tone="info">
      <p className="font-bold">
        {check.status === 'changes_requested'
          ? 'A moderator could not check your last photo.'
          : `Your last photo of your ${idKindLabel(check.kind)} was not accepted.`}
      </p>
      {reason ? <p>{reason}</p> : null}
      {check.note ? <p>Moderator’s note: {check.note}</p> : null}
      <p>You can send a new photo below.</p>
    </Notice>
  );
}

function WaitingView({ check, next }: { check: IdCheck; next: string }) {
  return (
    <Shell>
      <Eyebrow />
      <span className="bg-sun text-on-sun grid size-14 place-items-center rounded-[16px] shadow-[inset_0_0_0_2px_var(--edge),3px_3px_0_var(--drop)]">
        <Clock className="size-7" aria-hidden="true" />
      </span>
      {/* TODO(content): waiting screen copy. */}
      <h1 className="display text-[38px]">A moderator is checking it</h1>
      <p className="text-ink-2 text-[16px]">
        We got the photo of your {idKindLabel(check.kind)}
        {check.submittedAt ? ` on ${dayLabel(check.submittedAt)}` : ''}. A moderator usually checks
        it within a day. You can keep browsing meanwhile, and come back here for the answer.
      </p>
      <dl className="panel flex flex-col gap-1 p-4 text-[15.5px]">
        <dt className="text-mute text-[14px] font-bold">Registration number</dt>
        <dd className="font-bold">{check.regNumber}</dd>
      </dl>
      <Link href={next} className="btn btn-sun w-full">
        Continue
      </Link>
    </Shell>
  );
}

/** Pick or take a photo; shows it once chosen so the student can see it is sharp. */
function PhotoField({
  photo,
  preview,
  preparing,
  progress,
  error,
  onChoose,
  onRemove,
}: {
  photo: File | null;
  /** A local link to the photo, or null when the browser cannot make one. */
  preview: string | null;
  preparing: boolean;
  progress: number | null;
  error?: string;
  onChoose: (file: File) => void;
  onRemove: () => void;
}) {
  const errorId = error ? 'id-photo-error' : undefined;
  const input = (
    <input
      id="id-photo"
      type="file"
      accept={IdPhoto.ACCEPT}
      className="sr-only"
      disabled={preparing || progress !== null}
      aria-invalid={error ? true : undefined}
      aria-describedby={[errorId, 'id-photo-hint'].filter(Boolean).join(' ')}
      onChange={(e) => {
        const chosen = e.target.files?.[0];
        if (chosen) onChoose(chosen);
        e.target.value = '';
      }}
    />
  );

  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[16px] font-bold">Photo</span>
      {photo ? (
        <div
          className={cn(
            'panel flex items-center gap-4 p-3',
            error && 'shadow-[inset_0_0_0_2px_var(--red-text)]',
          )}
        >
          {preview ? (
            // A local blob of the student's own photo: next/image cannot optimise it.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview}
              alt="Your photo"
              className="bg-sunken size-20 flex-none rounded-[10px] object-cover"
            />
          ) : (
            <span className="bg-sunken grid size-20 flex-none place-items-center rounded-[10px]">
              <Camera className="size-6" aria-hidden="true" />
            </span>
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="text-[15.5px] font-bold" aria-live="polite">
              {progress === null
                ? `Photo ready, ${sizeLabel(photo.size)}`
                : `Sending, ${Math.round(progress * 100)}%`}
            </p>
            {progress === null ? (
              <label
                htmlFor="id-photo"
                className="text-link inline-flex min-h-11 w-fit cursor-pointer items-center font-bold"
              >
                Change photo
              </label>
            ) : (
              <ProgressBar value={progress} label="Sending the photo" className="h-2" />
            )}
            {input}
          </div>
          <button
            type="button"
            onClick={onRemove}
            disabled={progress !== null}
            aria-label="Remove the photo"
            className="hover:bg-sunken flex size-11 flex-none items-center justify-center rounded-full disabled:opacity-40"
          >
            <X className="size-6" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          <label
            htmlFor="id-photo"
            className={cn(
              'panel hover:bg-sunken flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 border-dashed p-6 text-center',
              error && 'shadow-[inset_0_0_0_2px_var(--red-text)]',
            )}
          >
            <Camera className="size-7" aria-hidden="true" />
            <span className="text-[17px] font-bold">
              {preparing ? 'Getting the photo ready…' : 'Take or choose a photo'}
            </span>
          </label>
          {input}
        </>
      )}
      {error ? (
        <p id={errorId} className="text-red-text text-[15px] font-semibold">
          {error}
        </p>
      ) : null}
      <p id="id-photo-hint" className="text-mute text-[15px]">
        JPG or PNG, up to 10 MB. Your name and registration number must be sharp and not covered.
      </p>
    </div>
  );
}
