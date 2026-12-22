// ============================================================
// AMA — Building blocks of the Security page
// Yes / No answers, security levels in plain words, target against reached.
// ============================================================
import React, { useState } from 'react';
import { emptyVector, hasVector } from '../../lib/security';
import { FR_NAMES, FR_SHORT } from '../../lib/iec62443Catalog';
import { FR_QUESTION } from '../../lib/iec62443Questions';
import type { ChecklistStatus, FRVector } from '../../types/machine';

/** The levels in plain words, with the definition of the standard. */
export const SL_TEXT: { short: string; long: string }[] = [
    { short: 'None', long: 'SL 0: no specific protection' },
    { short: 'Mistakes', long: 'SL 1: protection against casual or coincidental violation' },
    { short: 'Simple attack', long: 'SL 2: against intentional violation with simple means, low resources, generic skills, low motivation' },
    { short: 'Skilled attack', long: 'SL 3: against intentional violation with sophisticated means, moderate resources, IACS-specific skills, moderate motivation' },
    { short: 'State-level attack', long: 'SL 4: against intentional violation with sophisticated means, extended resources, IACS-specific skills, high motivation' },
];

const ANSWERS: { v: ChecklistStatus; label: string; hint: string }[] = [
    { v: 'yes', label: 'Yes', hint: 'It is configured this way' },
    { v: 'no', label: 'No', hint: 'It is not configured this way' },
    { v: 'check', label: 'To check', hint: 'Not known yet: someone has to verify it' },
    { v: 'na', label: 'N/A', hint: 'Does not apply to this machine. Write why in the note.' },
];

/** Yes / No / To check / N/A as buttons; the chosen one is filled. */
export const AnswerButtons: React.FC<{ value?: ChecklistStatus; onChange: (v: ChecklistStatus | undefined) => void; label: string }> = ({ value, onChange, label }) => (
    <div className="yn" role="group" aria-label={label}>
        {ANSWERS.map(a => (
            <button key={a.v} type="button" className={`yn-${a.v} ${value === a.v ? 'on' : ''}`} aria-pressed={value === a.v} title={a.hint} onClick={() => onChange(a.v)}>{a.label}</button>
        ))}
        <button type="button" className="yn-clear" style={{ visibility: value ? 'visible' : 'hidden' }} title="Remove the answer" onClick={() => onChange(undefined)}>Clear</button>
    </div>
);

/** Plain Yes / No. */
export const YesNo: React.FC<{ value?: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; neutral?: boolean }> = ({ value, onChange, label, disabled, neutral }) => (
    <div className={`yn ${neutral ? 'yn-neutral' : ''}`} role="group" aria-label={label}>
        <button type="button" disabled={disabled} className={`yn-yes ${value === true ? 'on' : ''}`} aria-pressed={value === true} onClick={() => onChange(true)}>Yes</button>
        <button type="button" disabled={disabled} className={`yn-no ${value === false ? 'on' : ''}`} aria-pressed={value === false} onClick={() => onChange(false)}>No</button>
    </div>
);

/** One question on the left, its answer on the right. */
export const Question: React.FC<{ text: React.ReactNode; hint?: React.ReactNode; state?: string; children: React.ReactNode }> = ({ text, hint, state, children }) => (
    <div className={`q-row ${state ? `q-${state}` : ''}`}>
        <div className="q-text">{text}{hint && <small>{hint}</small>}</div>
        {children}
    </div>
);

/** The same level for all seven areas, in plain words. */
export const LevelButtons: React.FC<{ value?: FRVector; onChange: (v: FRVector) => void; from?: number }> = ({ value, onChange, from = 1 }) => {
    const same = hasVector(value) && value!.every(x => x === value![0]) ? value![0] : null;
    return (
        <div className="sl-pick">
            {SL_TEXT.map((l, n) => n >= from && (
                <button key={n} type="button" className={same === n ? 'on' : ''} aria-pressed={same === n} title={l.long} onClick={() => onChange(Array(7).fill(n))}>
                    <b>SL {n}</b><span>{l.short}</span>
                </button>
            ))}
        </div>
    );
};

/** Seven areas: target (editable), what is reached, enough yes / no. */
export const LevelTable: React.FC<{
    value?: FRVector;
    onChange?: (v: FRVector) => void;
    reached?: FRVector;
    /** the target should not be lower than this */
    floor?: FRVector;
    valueLabel?: string;
    reachedLabel?: string;
}> = ({ value, onChange, reached, floor, valueLabel = 'Target (SL-T)', reachedLabel = 'Reached (SL-C)' }) => {
    const v = value && value.length === 7 ? value : emptyVector();
    return (
        <table className="sl-table">
            <thead><tr><th>Area</th><th>{valueLabel}</th>{reached && <><th>{reachedLabel}</th><th>Enough?</th></>}</tr></thead>
            <tbody>
                {v.map((x, i) => {
                    const low = !!floor && x < floor[i];
                    return (
                        <tr key={i}>
                            <td title={FR_NAMES[i + 1]}><b>FR{i + 1}</b> {FR_QUESTION[i + 1]}<small>{FR_NAMES[i + 1]} ({FR_SHORT[i]})</small></td>
                            <td>
                                {onChange
                                    ? <select className={`input input-sm ${low ? 'sl-below' : ''}`} aria-label={`FR${i + 1} ${FR_NAMES[i + 1]}`} title={SL_TEXT[x].long} value={x} onChange={e => { const n = [...v]; n[i] = Number(e.target.value); onChange(n); }}>
                                        {SL_TEXT.map((l, n) => <option key={n} value={n}>{n} – {l.short}</option>)}
                                    </select>
                                    : <b className="mono">{x}</b>}
                                {low && <small className="t-orange">one of its zones needs {floor![i]}</small>}
                            </td>
                            {reached && <><td><b className="mono">{reached[i]}</b></td><td>{!hasVector(value) || x === 0 ? <span className="sec-hint">no target</span> : reached[i] >= x ? <b className="t-green">Yes</b> : <b className="t-red">No</b>}</td></>}
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
};

/** Plain choice first; the seven areas one by one on request (open when they differ). */
export const LevelPicker: React.FC<React.ComponentProps<typeof LevelTable> & { onChange: (v: FRVector) => void; from?: number }> = ({ from, ...p }) => {
    const mixed = hasVector(p.value) && !p.value!.every(x => x === p.value![0]);
    const [open, setOpen] = useState<boolean | null>(null);
    const show = open ?? (mixed || (!!p.reached && hasVector(p.value)));
    return (
        <div>
            <LevelButtons value={p.value} onChange={p.onChange} from={from} />
            <button type="button" className="sec-link" aria-expanded={show} onClick={() => setOpen(!show)}>{show ? '▾ Hide' : '▸ Show'} the seven areas one by one{mixed ? ' (they have different levels)' : ''}</button>
            {show && <LevelTable {...p} />}
        </div>
    );
};

export const Stamp: React.FC<{ by?: string; date?: string }> = ({ by, date }) =>
    by || date ? <span className="sec-stamp">Decided by {by || '—'}{date ? ` · ${date}` : ''}</span> : null;

/** A foldable card with its state always visible. */
export const Fold: React.FC<{ title: React.ReactNode; sub?: React.ReactNode; state: 'ok' | 'todo' | 'bad'; stateText: string; open: boolean; onToggle: () => void; children: React.ReactNode; id?: string }> = ({ title, sub, state, stateText, open, onToggle, children, id }) => (
    <div className={`fold ${open ? 'open' : ''}`} id={id}>
        <button type="button" className="fold-head" aria-expanded={open} onClick={onToggle}>
            <span className="fold-arrow">{open ? '▾' : '▸'}</span>
            <span className="fold-title">{title}{sub && <small>{sub}</small>}</span>
            <span className={`pill pill-${state}`}>{stateText}</span>
        </button>
        {open && <div className="fold-body">{children}</div>}
    </div>
);
