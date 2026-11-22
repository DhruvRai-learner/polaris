import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Tabs } from '@/ui/Tabs';

describe('Tabs component', () => {
  const sampleTabs = [
    { id: 'tab1', label: 'Syllabus Grid', badge: '7/39' },
    { id: 'tab2', label: 'Mock Test Log', badge: 10 },
  ];

  it('renders tab items with badges', () => {
    render(<Tabs tabs={sampleTabs} activeTab="tab1" onChange={() => {}} />);
    expect(screen.getByRole('tab', { name: /Syllabus Grid/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Mock Test Log/ })).toBeInTheDocument();
    expect(screen.getByText('7/39')).toBeInTheDocument();
  });

  it('calls onChange when a tab is clicked', () => {
    const handleChange = vi.fn();
    render(<Tabs tabs={sampleTabs} activeTab="tab1" onChange={handleChange} />);

    fireEvent.click(screen.getByRole('tab', { name: /Mock Test Log/ }));
    expect(handleChange).toHaveBeenCalledWith('tab2');
  });

  it('navigates with arrow keys', () => {
    const handleChange = vi.fn();
    render(<Tabs tabs={sampleTabs} activeTab="tab1" onChange={handleChange} />);

    const firstTab = screen.getByRole('tab', { name: /Syllabus Grid/ });
    fireEvent.keyDown(firstTab, { key: 'ArrowRight' });
    expect(handleChange).toHaveBeenCalledWith('tab2');
  });
});
