import { useState } from 'react';
import type { FormEvent } from 'react';
import type { ChecklistCategory, ChecklistItem } from '../model/types.ts';

interface ChecklistPanelProps {
  items: ChecklistItem[];
  onToggle: (id: string) => void;
  onAdd: (category: ChecklistCategory, title: string, timing: string) => void;
  onRemove: (id: string) => void;
}

const CATEGORIES: ChecklistCategory[] = [
  'Scholarships',
  'Community',
  'Aid & Loans',
  'Verification',
];

type FilterMode = 'all' | 'open' | 'done';

export function ChecklistPanel({ items, onToggle, onAdd, onRemove }: ChecklistPanelProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<ChecklistCategory>('Scholarships');
  const [newTiming, setNewTiming] = useState('');

  const doneCount = items.filter((item) => item.done).length;
  const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

  const visible = items.filter((item) => {
    if (filter === 'open') return !item.done;
    if (filter === 'done') return item.done;
    return true;
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAdd(newCategory, trimmed, newTiming.trim() || 'Before enrollment');
    setNewTitle('');
    setNewTiming('');
  };

  return (
    <section id="checklist" className="panel section-block" aria-labelledby="checklist-title">
      <div className="panel-header">
        <div>
          <h2 id="checklist-title">Community &amp; Scholarship Action Checklist</h2>
          <p className="panel-desc">
            Practical offline steps to cut borrowing before signing a loan note. Saved locally with your scenarios.
          </p>
        </div>

        <div className="control-group no-print" role="group" aria-label="Filter checklist items">
          {(['all', 'open', 'done'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className="seg-btn"
              aria-pressed={filter === mode}
              onClick={() => setFilter(mode)}
            >
              {mode === 'all' ? 'All' : mode === 'open' ? 'Open' : 'Done'}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', fontWeight: 600 }}>
        <span>
          {doneCount} of {items.length} actions completed
        </span>
        <span style={{ fontVariantNumeric: 'tabular-nums', color: '#194d3e' }}>{pct}%</span>
      </div>
      <div
        className="progress-track"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Checklist completion"
      >
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>

      {visible.length === 0 ? (
        <p className="panel-desc">No checklist items match the current filter.</p>
      ) : (
        <ul className="checklist-list">
          {visible.map((item) => {
            const inputId = `chk-${item.id}`;
            return (
              <li
                key={item.id}
                className={`checklist-item ${item.done ? 'is-done' : ''}`}
              >
                <input
                  id={inputId}
                  type="checkbox"
                  checked={item.done}
                  onChange={() => onToggle(item.id)}
                />
                <div className="checklist-body">
                  <label htmlFor={inputId} className="checklist-title">
                    {item.title}
                  </label>
                  {item.detail && <p className="checklist-detail">{item.detail}</p>}
                  <div className="checklist-meta">
                    <span className="status-badge badge-neutral">{item.category}</span>
                    <span>Timing: {item.timing}</span>
                  </div>
                </div>
                {item.custom && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm no-print"
                    onClick={() => onRemove(item.id)}
                    aria-label={`Delete custom task ${item.title}`}
                  >
                    Delete
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <form className="add-item-form no-print" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="new-chk-title">Add custom action or scholarship deadline</label>
          <input
            id="new-chk-title"
            type="text"
            maxLength={140}
            value={newTitle}
            placeholder="e.g., Submit Regional Econ Essay Award"
            onChange={(event) => setNewTitle(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="new-chk-category">Category</label>
          <select
            id="new-chk-category"
            value={newCategory}
            onChange={(event) => setNewCategory(event.target.value as ChecklistCategory)}
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="new-chk-timing">Target timing</label>
          <input
            id="new-chk-timing"
            type="text"
            maxLength={60}
            value={newTiming}
            placeholder="e.g., March 15"
            onChange={(event) => setNewTiming(event.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={!newTitle.trim()}>
          Add task
        </button>
      </form>
    </section>
  );
}
