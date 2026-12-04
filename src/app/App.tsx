import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Shell } from './Shell';
import { ErrorBoundary } from './ErrorBoundary';
import { PolarisMotionProvider } from '@/ui/motion';
import { CountdownView } from '@/features/countdown/CountdownView';
import { MissionsView } from '@/features/missions/MissionsView';
import { FocusView } from '@/features/focus/FocusView';
import { PracticeView } from '@/features/practice/PracticeView';
import { TrackerView } from '@/features/tracker/TrackerView';
import { SkillsView } from '@/features/skills/SkillsView';
import { SettingsView } from '@/features/settings/SettingsView';
import { RevisionSheetsView } from '@/features/sheets/RevisionSheetsView';

export const App: React.FC = () => {
  return (
    <PolarisMotionProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Shell />}>
            <Route
              index
              element={
                <ErrorBoundary>
                  <CountdownView />
                </ErrorBoundary>
              }
            />
            <Route
              path="missions"
              element={
                <ErrorBoundary>
                  <MissionsView />
                </ErrorBoundary>
              }
            />
            <Route
              path="focus"
              element={
                <ErrorBoundary>
                  <FocusView />
                </ErrorBoundary>
              }
            />
            <Route
              path="practice"
              element={
                <ErrorBoundary>
                  <PracticeView />
                </ErrorBoundary>
              }
            />
            <Route
              path="sheets"
              element={
                <ErrorBoundary>
                  <RevisionSheetsView />
                </ErrorBoundary>
              }
            />
            <Route
              path="sheets/:sheetId"
              element={
                <ErrorBoundary>
                  <RevisionSheetsView />
                </ErrorBoundary>
              }
            />
            <Route
              path="tracker"
              element={
                <ErrorBoundary>
                  <TrackerView />
                </ErrorBoundary>
              }
            />
            <Route
              path="skills"
              element={
                <ErrorBoundary>
                  <SkillsView />
                </ErrorBoundary>
              }
            />
            <Route
              path="settings"
              element={
                <ErrorBoundary>
                  <SettingsView />
                </ErrorBoundary>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </PolarisMotionProvider>
  );
};
