import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaceSource } from '../models/place';
import { type PlaceStore, PreviewPlaceSource } from '../models/preview-place-source';
import { PlaceCard } from './place-card';
import { PlacePicker } from './place-picker';
import { PlaceSettings } from './place-settings';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

function memory(): PlaceStore {
  const items = new Map<string, string>();
  return { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => void items.set(k, v) };
}

async function savedSource(): Promise<PreviewPlaceSource> {
  const source = new PreviewPlaceSource(memory());
  const [institution] = await source.institutions();
  const [programme] = await source.programmes(institution.slug);
  await source.save({
    institutionId: institution.id,
    programmeId: programme.id,
    yearOfStudy: 1,
    semester: 2,
  });
  return source;
}

const signedOut: PlaceSource = {
  mode: 'api',
  current: async () => ({ ok: false, problem: 'signed_out' }),
  save: async () => ({ ok: false, problem: 'signed_out' }),
  institutions: async () => [],
  programmes: async () => [],
  termUnitCodes: async () => [],
};

beforeEach(() => {
  router.push.mockReset();
  router.replace.mockReset();
  window.history.replaceState(null, '', '/place');
});

describe('PlacePicker', () => {
  it('walks a new student through institution, programme, year and semester, then the verify choice', async () => {
    window.history.replaceState(null, '', '/place?from=signup&returnTo=%2Fblog');
    const user = userEvent.setup();
    render(<PlacePicker source={new PreviewPlaceSource(memory())} />);

    expect(await screen.findByRole('heading', { name: 'Where do you study?' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Step 1 of 3' })).toBeInTheDocument();
    const universities = await screen.findByRole('radiogroup', { name: 'University' });
    await user.click(within(universities).getAllByRole('radio')[0]);

    expect(screen.getByRole('heading', { name: 'What do you study?' })).toBeInTheDocument();
    const programmes = await screen.findByRole('radiogroup', { name: 'Programme' });
    await user.type(screen.getByRole('searchbox', { name: 'Search programmes' }), 'zzz');
    expect(screen.getByText(/No programme matches/)).toBeInTheDocument();
    await user.clear(screen.getByRole('searchbox', { name: 'Search programmes' }));
    await user.click(
      within(await screen.findByRole('radiogroup', { name: 'Programme' })).getAllByRole('radio')[0],
    );
    expect(programmes).not.toBeInTheDocument();

    expect(
      screen.getByRole('heading', { name: 'Which year and semester are you in?' }),
    ).toBeInTheDocument();
    const continueButton = screen.getByRole('button', { name: 'Continue' });
    expect(continueButton).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Year 2' }));
    await user.click(screen.getByRole('radio', { name: 'Semester 1' }));
    expect(await screen.findByText(/course units? this semester/)).toBeInTheDocument();
    await user.click(continueButton);

    expect(
      await screen.findByRole('heading', { name: 'Verify you are a student' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Later' })).toHaveAttribute('href', '/blog');
    expect(screen.getByRole('link', { name: 'Verify now' })).toHaveAttribute(
      'href',
      '/verify?returnTo=%2Fblog',
    );
  });

  it('steps back with the back button', async () => {
    const user = userEvent.setup();
    render(<PlacePicker source={new PreviewPlaceSource(memory())} />);
    await user.click(
      within(await screen.findByRole('radiogroup', { name: 'University' })).getAllByRole(
        'radio',
      )[0],
    );
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: 'Where do you study?' })).toBeInTheDocument();
  });

  it('skips straight on after sign-up when a place is saved already', async () => {
    window.history.replaceState(null, '', '/place?from=signup&returnTo=%2Fblog');
    render(<PlacePicker source={await savedSource()} />);
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith('/blog'));
  });

  it('opens a saved place on its year and semester to change it, then goes back', async () => {
    window.history.replaceState(null, '', '/place?returnTo=%2Fsettings');
    const user = userEvent.setup();
    render(<PlacePicker source={await savedSource()} />);
    expect(await screen.findByRole('radio', { name: 'Semester 2' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Change' }));
    expect(await screen.findByText(/You can change your university again on/)).toBeInTheDocument();
    await user.click(
      within(screen.getByRole('radiogroup', { name: 'University' })).getAllByRole('radio')[0],
    );
    await user.click(
      within(await screen.findByRole('radiogroup', { name: 'Programme' })).getAllByRole('radio')[0],
    );
    await user.click(screen.getByRole('radio', { name: 'Year 1' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith('/settings'));
  });

  it('shows why saving did not work', async () => {
    const user = userEvent.setup();
    const source = await savedSource();
    source.save = async () => ({
      ok: false,
      problem: 'institution_locked',
      nextChangeAt: new Date('2027-01-19T08:00:00Z'),
    });
    render(<PlacePicker source={source} />);
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You can change your university again on 19 January 2027.',
    );
  });

  it('asks a signed-out visitor to log in, and offers a retry when the API is down', async () => {
    const { unmount } = render(<PlacePicker source={signedOut} />);
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login?returnTo=%2Fplace',
    );
    unmount();
    const user = userEvent.setup();
    let calls = 0;
    const down: PlaceSource = {
      ...signedOut,
      current: async () => {
        calls++;
        return { ok: false, problem: 'network' };
      },
    };
    render(<PlacePicker source={down} />);
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    await vi.waitFor(() => expect(calls).toBe(2));
  });
});

describe('PlaceCard and PlaceSettings', () => {
  it('asks for a place on Home only when none is saved', async () => {
    const { unmount } = render(<PlaceCard source={new PreviewPlaceSource(memory())} />);
    expect(await screen.findByRole('link', { name: 'Pick your course' })).toHaveAttribute(
      'href',
      '/place',
    );
    unmount();
    render(<PlaceCard source={await savedSource()} />);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('link', { name: 'Pick your course' })).not.toBeInTheDocument();
  });

  it('shows the saved place in Settings with a link to change it', async () => {
    render(<PlaceSettings source={await savedSource()} />);
    expect(await screen.findByText(/Year 1, Semester 2/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Change your course' })).toHaveAttribute(
      'href',
      '/place?returnTo=%2Fsettings',
    );
    expect(screen.getByText(/change your university again on/)).toBeInTheDocument();
  });

  it('offers to pick a place in Settings when none is saved, and hides when signed out', async () => {
    const { unmount } = render(<PlaceSettings source={new PreviewPlaceSource(memory())} />);
    expect(await screen.findByRole('link', { name: 'Pick your course' })).toBeInTheDocument();
    unmount();
    const { container } = render(<PlaceSettings source={signedOut} />);
    await new Promise((r) => setTimeout(r, 0));
    expect(container).toBeEmptyDOMElement();
  });
});
