import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Tabs } from '@/ui/Tabs';
import { PolarisMotionProvider } from '@/ui/motion';

describe('Tabs component', () => {
  const sampleTabs = [
    { id: 'tab1', label: 'Syllabus Grid', badge: '7/39' },
    { id: 'tab2', label: 'Mock Test Log', badge: 10 },
    { id: 'tab3', label: 'Blunder Book' },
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

  it('renders active tab indicator and supports Home/End/ArrowLeft inside PolarisMotionProvider', () => {
    const handleChange = vi.fn();
    const { container, rerender } = render(
      <PolarisMotionProvider>
        <Tabs tabs={sampleTabs} activeTab="tab1" onChange={handleChange} />
      </PolarisMotionProvider>
    );

    expect(container.querySelectorAll('.polaris-tab-indicator')).toHaveLength(1);
    const firstTab = screen.getByRole('tab', { name: /Syllabus Grid/ });
    expect(firstTab).toHaveAttribute('aria-selected', 'true');
    expect(firstTab.querySelector('.polaris-tab-indicator')).not.toBeNull();

    fireEvent.keyDown(firstTab, { key: 'End' });
    expect(handleChange).toHaveBeenCalledWith('tab3');

    rerender(
      <PolarisMotionProvider>
        <Tabs tabs={sampleTabs} activeTab="tab3" onChange={handleChange} />
      </PolarisMotionProvider>
    );
    const thirdTab = screen.getByRole('tab', { name: /Blunder Book/ });
    expect(thirdTab.querySelector('.polaris-tab-indicator')).not.toBeNull();
    fireEvent.keyDown(thirdTab, { key: 'ArrowLeft' });
    expect(handleChange).toHaveBeenCalledWith('tab2');
    fireEvent.keyDown(thirdTab, { key: 'Home' });
    expect(handleChange).toHaveBeenCalledWith('tab1');
  });

  it('supports grouped tabs and panelId accessibility links', () => {
    const groupedTabs = [
      { id: 'syllabus', group: 'Plan', label: 'Syllabus Grid', badge: '1/39' },
      { id: 'mocks', group: 'Tests', label: 'Mock Log', badge: 2 },
    ];
    render(
      <Tabs
        tabs={groupedTabs}
        activeTab="syllabus"
        onChange={() => {}}
        panelId="tracker-section-panel"
      />,
    );
    const tab = screen.getByRole('tab', { name: /Syllabus Grid/ });
    expect(tab).toHaveAttribute('aria-controls', 'tracker-section-panel');
    expect(tab).toHaveAttribute('aria-describedby');
    expect(screen.getByText('Plan')).toBeInTheDocument();
    expect(screen.getByText('Tests')).toBeInTheDocument();
  });
});
