import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { MissionsView } from '@/features/missions/MissionsView';
import { PracticeView } from '@/features/practice/PracticeView';
import { RevisionSheetsView } from '@/features/sheets/RevisionSheetsView';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { PolarisMotionProvider } from '@/ui/motion';

describe('Missions & Practice Revision Sheet Deep-Links (M4.5)', () => {
  beforeEach(() => {
    storageAdapter.deleteAccountData();
  });

  it('shows Revision Sheet deep-link(s) in MissionsView for eng-math-* topics and leaves non-eng-math topics unchanged', () => {
    const nonMath = render(
      <PolarisMotionProvider>
        <MemoryRouter initialEntries={['/missions?topicId=networks-kcl-kvl-theorems']}>
          <Routes>
            <Route path="/missions" element={<MissionsView />} />
          </Routes>
        </MemoryRouter>
      </PolarisMotionProvider>,
    );
    expect(screen.queryByRole('button', { name: /Open .* Sheet/i })).toBeNull();
    nonMath.unmount();

    render(
      <PolarisMotionProvider>
        <MemoryRouter initialEntries={['/missions?topicId=eng-math-probability-statistics']}>
          <Routes>
            <Route path="/missions" element={<MissionsView />} />
            <Route path="/sheets/:sheetId" element={<RevisionSheetsView />} />
          </Routes>
        </MemoryRouter>
      </PolarisMotionProvider>,
    );

    const probBtn = screen.getByRole('button', {
      name: 'Open Probability & Random Variables Sheet',
    });
    const distBtn = screen.getByRole('button', {
      name: 'Open Distributions and Statistics Sheet',
    });
    expect(probBtn).toBeInTheDocument();
    expect(distBtn).toBeInTheDocument();

    fireEvent.click(distBtn);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Name the story and the distribution hands you its mean, variance and tail\./i,
    );
  });

  it('shows Revision Sheet deep-link in PracticeView Practice Mode, hides it in Exam Mode before submit, and unlocks post-submit', () => {
    render(
      <PolarisMotionProvider>
        <MemoryRouter initialEntries={['/practice']}>
          <Routes>
            <Route path="/practice" element={<PracticeView />} />
            <Route path="/sheets/:sheetId" element={<RevisionSheetsView />} />
          </Routes>
        </MemoryRouter>
      </PolarisMotionProvider>,
    );

    // Q1 (Networks) has no sheet link
    expect(screen.queryByRole('button', { name: /Open .* Sheet/i })).toBeNull();

    // Q2 (Linear Algebra) in Practice Mode shows Linear Algebra sheet button
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 2' }));
    expect(
      screen.getByRole('button', { name: 'Open Linear Algebra Sheet' }),
    ).toBeInTheDocument();

    // Switch to Exam Mode -> sheet link + solution controls strictly hidden before submit
    fireEvent.click(screen.getByRole('button', { name: /^Exam Mode$/i }));
    expect(screen.queryByRole('button', { name: /Open .* Sheet/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Show Solution and Working/i })).toBeNull();

    // Submit Exam -> post-submit unlocks sheet link for Q2
    fireEvent.click(screen.getByRole('button', { name: /Submit and Score/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to Question 2' }));
    const postSubmitBtn = screen.getByRole('button', {
      name: 'Open Linear Algebra Sheet',
    });
    expect(postSubmitBtn).toBeInTheDocument();

    fireEvent.click(postSubmitBtn);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Recognise the pattern and the determinant, rank and eigenvalues come free\./i,
    );
  });

  it('shows matching Revision Sheet button(s) in Topic Practice empty state for eng-math topics with 0 questions', () => {
    render(
      <PolarisMotionProvider>
        <MemoryRouter initialEntries={['/practice?tab=topic&topicId=eng-math-calculus']}>
          <Routes>
            <Route path="/practice" element={<PracticeView />} />
            <Route path="/sheets/:sheetId" element={<RevisionSheetsView />} />
          </Routes>
        </MemoryRouter>
      </PolarisMotionProvider>,
    );

    expect(screen.getByText(/No Questions Loaded for this Topic/i)).toBeInTheDocument();
    const emptyRegion = screen.getByRole('status');
    expect(
      within(emptyRegion).getByRole('button', { name: /Start mission for this topic/i }),
    ).toBeInTheDocument();
    const sheetBtn = within(emptyRegion).getByRole('button', {
      name: 'Open Numerical Methods Sheet',
    });
    expect(sheetBtn).toBeInTheDocument();

    fireEvent.click(sheetBtn);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Numerical methods reduce to three families of formulas and one order-of-error argument\./i,
    );
  });
});
