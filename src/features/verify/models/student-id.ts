/** What the photo shows: a student ID card, or an admission letter until the card comes. */
export type IdKind = 'student_id' | 'admission_letter';

/** awaiting_file: the photo never arrived. open: with a moderator. */
export type IdCheckStatus =
  'awaiting_file' | 'open' | 'changes_requested' | 'approved' | 'rejected';

/** The student's latest photo check, as the API reports it. */
export interface IdCheck {
  id: string;
  kind: IdKind;
  status: IdCheckStatus;
  regNumber: string;
  submittedAt: Date | null;
  decidedAt: Date | null;
  /** Why a moderator asked for a clearer photo or rejected it (a reason key). */
  reason: string | null;
  /** A moderator's note to the student. */
  note: string | null;
}

/** What the student sends: the photo goes to storage, then to a moderator. */
export interface IdPhotoInput {
  kind: IdKind;
  regNumber: string;
  photo: File;
}

export const ID_KINDS: readonly { kind: IdKind; label: string; hint: string }[] = [
  { kind: 'student_id', label: 'Student ID card', hint: 'The card from your university.' },
  {
    kind: 'admission_letter',
    label: 'Admission letter',
    hint: 'Until your card comes. Add the card later to stay verified.',
  },
];

export const idKindLabel = (kind: IdKind): string =>
  kind === 'admission_letter' ? 'admission letter' : 'student ID';

/** Registration numbers, with the same rules as the API. */
export class RegNumber {
  static readonly MIN = 3;
  static readonly MAX = 40;
  private static readonly ALLOWED = /^[A-Za-z0-9/\- ]+$/;

  /** " 24/u/12345/ps " -> "24/U/12345/PS" (the API compares them this way too). */
  static normalise(raw: string): string {
    return raw.trim().replace(/\s+/g, ' ').toUpperCase();
  }

  /** null when it can be sent. */
  static fieldError(raw: string): string | null {
    const value = RegNumber.normalise(raw);
    if (!value) return 'Enter your registration number.';
    if (!RegNumber.ALLOWED.test(value)) {
      return 'Use only letters, numbers, slashes (/) and dashes (-).';
    }
    if (value.length < RegNumber.MIN || value.length > RegNumber.MAX) {
      return 'Enter the registration number as it is printed.';
    }
    return null;
  }
}

/** The photo rules: JPG or PNG, up to 10 MB. */
export class IdPhoto {
  static readonly MAX_BYTES = 10 * 1024 * 1024;
  static readonly ACCEPT = 'image/jpeg,image/png';

  /** "jpg" or "png", from the type or, when the browser gives none, the name. */
  static extension(file: Pick<File, 'name' | 'type'>): 'jpg' | 'png' | null {
    if (file.type === 'image/jpeg') return 'jpg';
    if (file.type === 'image/png') return 'png';
    if (file.type) return null;
    const ext = file.name.split('.').at(-1)?.toLowerCase();
    if (ext === 'jpg' || ext === 'jpeg') return 'jpg';
    if (ext === 'png') return 'png';
    return null;
  }

  /** A plain name, so the student's own file name is not stored. */
  static uploadName(file: Pick<File, 'name' | 'type'>): string {
    return `photo.${IdPhoto.extension(file) ?? 'jpg'}`;
  }

  /** null when it can be sent. */
  static fieldError(file: Pick<File, 'name' | 'type' | 'size'> | null): string | null {
    if (!file) return 'Add a photo.';
    if (!IdPhoto.extension(file)) return 'Use a JPG or PNG photo.';
    if (file.size > IdPhoto.MAX_BYTES) return 'The photo must be 10 MB or smaller.';
    return null;
  }
}

/** Turns a moderator's reason key into words for the student. TODO(content): owner to approve. */
export function idReasonMessage(reason: string | null): string | null {
  switch (reason) {
    case 'blurry':
      return 'The photo was blurry or cut off.';
    case 'details-mismatch':
      return 'The details you typed did not match the photo.';
    case 'expired':
      return 'The card has expired.';
    case 'not-student-document':
      return 'It was not a student ID or admission letter.';
    case 'reg-number-in-use':
      return 'The card is already used by another account.';
    default:
      return null;
  }
}

/** Makes a photo ready to send; returns it unchanged when it cannot help. */
export interface PhotoPrep {
  prepare(file: File): Promise<File>;
}

/**
 * Phone photos are often 4 to 8 MB. Large ones are scaled down to a JPEG
 * that is still sharp enough to read (2560 px on the long side), so they
 * send quickly on a slow connection. Small photos are left as they are.
 */
export class PhotoShrinker implements PhotoPrep {
  static readonly LONG_SIDE = 2560;
  static readonly SHRINK_ABOVE_BYTES = 2 * 1024 * 1024;
  static readonly QUALITY = 0.85;

  async prepare(file: File): Promise<File> {
    if (file.size <= PhotoShrinker.SHRINK_ABOVE_BYTES || !IdPhoto.extension(file)) return file;
    if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return file;
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const scale = Math.min(1, PhotoShrinker.LONG_SIDE / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext('2d');
      if (!context) return file;
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', PhotoShrinker.QUALITY),
      );
      if (!blob || blob.size >= file.size) return file;
      return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
    } catch {
      return file;
    }
  }
}
