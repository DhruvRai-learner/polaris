import { useState, useSyncExternalStore } from 'react';
import { getCloudAccountSnapshot, subscribeCloudState } from '@/data/firestore/cloud-sync';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { sheets } from '../../../content/studio-library.json';
import { Equation } from './WorkedNotes';

export function FormulaAtlas() {
  const {uid} = useSyncExternalStore(subscribeCloudState,getCloudAccountSnapshot);
  const owner = storageAdapter.isDemo() ? '' : 'polaris.formulaPins.' + (uid ? 'user.'+uid : 'guest');
  return <Atlas key={owner} owner={owner}/>;
}

function Atlas({owner}:{owner:string}) {
  const [query,search] = useState('');
  const [onlyPins,filter] = useState(false);
  const [failed,setFailed] = useState(false);
  const [pins,setPins] = useState<string[]>(() => {
    try {
      const data: unknown = owner && JSON.parse(localStorage.getItem(owner) ?? '[]');
      return Array.isArray(data) ? data.filter(v => typeof v === 'string') : [];
    } catch { return []; }
  });
  function toggle(id:string) {
    const next = pins.includes(id) ? pins.filter(i => i!==id) : [...pins,id];
    setPins(next);
    try { if (owner) localStorage.setItem(owner,JSON.stringify(next)); setFailed(false); }
    catch { setFailed(true); }
  }
  const records = sheets.filter(s => (!onlyPins || pins.includes(s.id)) &&
    [s.subject,s.title,s.keyFormula,s.mentalModel,...s.formulas.map(f => f.label+' '+f.expression)]
      .join(' ').toLowerCase().includes(query.toLowerCase().trim()));
  return <details className="hy-box formula-atlas">
    <summary>Formula atlas <small>{sheets.length} cards · {pins.length} pinned</small></summary>
    <div className="hy-filters">
      <input type="search" aria-label="Find a formula" placeholder="Search formulas" value={query} onChange={e=>search(e.target.value)}/>
      <button className="hy-button" aria-pressed={onlyPins} onClick={()=>filter(!onlyPins)}>Pinned only</button>
    </div>
    <p>{failed ? 'Unable to save pins. They will last until you leave this screen.' : owner ? 'Supplemental study cards. Pins stay on this device.' : 'Demo pins last until you leave this screen.'}</p>
    {!records.length && <p>No cards match. Try another search or switch off the pin filter.</p>}
    <div className="formula-grid">{records.map(s => <article key={s.id}>
      <div className="hy-row"><small>{s.subject}</small>
        <button className="hy-button" aria-label={'Pin '+s.title} aria-pressed={pins.includes(s.id)}
          onClick={()=>toggle(s.id)}>{pins.includes(s.id) ? '★ Pinned' : '☆ Pin'}</button></div>
      <h3>{s.title}</h3><Equation lines={s.display}/>
      <details><summary>Formulas &amp; pitfalls</summary><p>{s.mentalModel}</p>
        {s.formulas.map(f=><div key={f.label}><strong>{f.label}</strong>
          <Equation lines={f.display}/><p>{f.note}</p></div>)}
        <ul>{s.traps.map(t => <li key={t}>{t}</li>)}</ul>
      </details>
      <details><summary>Test recall</summary><p>{s.recallQuestion}</p>
        <details><summary>Reveal solution</summary><p>{s.recallAnswer}</p></details>
      </details>
    </article>)}</div>
  </details>;
}
