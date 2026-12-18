import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import katex from 'katex';
import { WorkedNotes } from '@/features/sheets/WorkedNotes';
import { FormulaAtlas } from '@/features/sheets/FormulaAtlas';
import { sheets } from '../../content/studio-library.json';
import examples from '../../content/worked-notes.json';

describe('Study calculations',()=>{
  it('typesets all cards and worked steps without a fallback',()=>{
    const math = [
      ...sheets.flatMap(s=>[...s.display,...s.formulas.flatMap(f=>f.display)]),
      ...examples.flatMap(n=>n.steps.flatMap(s=>s.lines))
    ];
    for (const line of math) {
      expect(katex.renderToString(line,{throwOnError:true,displayMode:true,strict:'error'})).toContain('katex-display');
    }
    const {container}=render(<FormulaAtlas/>);
    expect(container.querySelector('.katex-error')).toBeNull();
    expect(container.querySelectorAll('.katex-display')).toHaveLength(math.length-examples.flatMap(n=>n.steps.flatMap(s=>s.lines)).length);
  });
  it('shows the same twelve calculations on both layouts with separate recall prompts',()=>{
    const {container}=render(<WorkedNotes/>);
    expect(new Set(examples.map(n=>n.id)).size).toBe(12);
    const picker=screen.getByLabelText('Choose a calculation');
    for(const n of examples) {
      fireEvent.change(picker,{target:{value:n.id}});
      expect(container.querySelector('article')?.getAttribute('aria-label')).toBe(n.title);
      expect(container.querySelector('.katex-error')).toBeNull();
      expect(container.querySelectorAll('article .study-equation')).toHaveLength(2);
      const reveal=container.querySelector<HTMLDetailsElement>('.worked-recall details')!;
      expect(reveal.open).toBe(false);
      reveal.open=true;
    }
    fireEvent.click(screen.getByText('Charging a capacitor',{selector:'button'}));
    expect(container.querySelector('article .katex-display')).toBeTruthy();
  });
});
