import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Shell } from './Shell';
import { CountdownView } from '@/features/countdown/CountdownView';
import { MissionsView } from '@/features/missions/MissionsView';
import { FocusView } from '@/features/focus/FocusView';
import { PracticeView } from '@/features/practice/PracticeView';
import { TrackerView } from '@/features/tracker/TrackerView';
import { SkillsView } from '@/features/skills/SkillsView';
import { SettingsView } from '@/features/settings/SettingsView';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Shell />}>
          <Route index element={<CountdownView />} />
          <Route path="missions" element={<MissionsView />} />
          <Route path="focus" element={<FocusView />} />
          <Route path="practice" element={<PracticeView />} />
          <Route path="tracker" element={<TrackerView />} />
          <Route path="skills" element={<SkillsView />} />
          <Route path="settings" element={<SettingsView />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};
