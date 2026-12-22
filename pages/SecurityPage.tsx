// ============================================================
// AMA — Cybersecurity (IEC 62443), one step at a time
//
//   1. Zones: risk assessment and target security level (SL-T).
//   2. Purdue levels: where each device sits.
//   3. Conduits: firewall, encryption and target of every link between zones.
//   4. Devices: what each one is configured to do (SL-C).
//   5. Target against capability.
//   6. Automatic checks, each with what to do.
//   7. The IEC 62443-3-3 checklist as yes / no questions (SL-A).
//   8. The Machinery Regulation cyber items.
//
// The page proposes and checks; it never sets a level by itself.
// "Yes" always means "met".
// ============================================================
import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Shield, AlertCircle, AlertTriangle, Info, CheckCircle, Network, HelpCircle, XCircle, ArrowLeft, ArrowRight } from 'lucide-react';
import { useStore } from '../lib/store';
import {
    effectiveZones, deriveConduits, networkDevices, securityChecks, systemTarget, checklistResult, securityVerdict, isDone,
    hasVector, maxVector, PURDUE_LEVELS, PURDUE_SIDES, sideOf, rank, guessPurdue,
    zoneSlc, conduitSlc, deviceSlc, deviceAssessed, proposeSlt, securityGaps, guessPreset,
    CAPS, CAP_PRESETS, CONSEQUENCES, CONSEQUENCE_SCALE, EXPOSURES, ACTORS, COUNTERMEASURE,
} from '../lib/security';
import type { FindingPlace } from '../lib/security';
import { updateZone, updateConduit, setAnswer, answerQuestion, setSystemTarget, setDeviceSec, setDeviceLevel, updateLink } from '../lib/securityActions';
import { REQUIREMENTS_62443_3_3, MACHINERY_REGULATION_CYBER, FR_NAMES } from '../lib/iec62443Catalog';
import { QUESTIONS_62443_3_3, QUESTIONS_MACHINERY, FR_QUESTION, CAP_QUESTION, askAbout, devicesByKind, partAnswers } from '../lib/iec62443Questions';
import { CommitInput } from '../components/CommitInput';
import { AnswerButtons, Fold, LevelButtons, LevelPicker, LevelTable, Question, Stamp, YesNo } from '../components/security/parts';
import { runCommandWhenReady } from '../lib/commands';
import type { HardwareItem } from '../types/machine';

type StepId = 'zones' | 'levels' | 'conduits' | 'devices' | 'gaps' | 'checks' | 'checklist' | 'machinery';
type State = 'ok' | 'todo' | 'bad';

const EXPOSURE_QUESTION: Record<string, string> = {
    plant: 'is it connected to the plant or MES network?',
    remote: 'can it be reached by remote access (teleservice)?',
    internet: 'can it be reached from the internet?',
    usb: 'are USB sticks or other removable media used in it?',
    wireless: 'does it use wireless (Wi-Fi, 4G)?',
    vendor: 'do third parties connect to it (service laptops)?',
};
const CONSEQUENCE_QUESTION: Record<string, string> = {
    safety: 'How badly could people be hurt?',
    environment: 'How badly could the environment be damaged?',
    production: 'How badly would production suffer?',
    quality: 'How badly would the product or the patient suffer?',
    data: 'How serious would the loss or theft of data be?',
};

const FILTERS = [
    { v: 'all', label: 'All' }, { v: 'open', label: 'Not answered' }, { v: 'no', label: 'No' }, { v: 'check', label: 'To check' }, { v: 'done', label: 'Yes or N/A' },
] as const;

export const SecurityPage: React.FC = () => {
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const assembly = useStore(s => s.assembly);
    const [folds, setFolds] = useState<Record<string, boolean>>({});
    const [onlyRequired, setOnlyRequired] = useState(true);
    const [filter, setFilter] = useState<typeof FILTERS[number]['v']>('all');
    const [search, setSearch] = useState('');
    const [choosing, setChoosing] = useState<string | null>(null);

    const zones = useMemo(() => effectiveZones(assembly), [assembly]);
    const devices = useMemo(() => networkDevices(assembly, zones), [assembly, zones]);
    const conduits = useMemo(() => deriveConduits(assembly, zones, devices), [assembly, zones, devices]);
    const findings = useMemo(() => securityChecks(assembly), [assembly]);
    const gaps = useMemo(() => securityGaps(assembly), [assembly]);
    const verdict = useMemo(() => securityVerdict(assembly), [assembly]);
    const netRows = useMemo(() => (assembly.sbom || []).filter(r => (r.ipAddress || '').trim() || devices.some(d => d.row.id === r.id)), [assembly.sbom, devices]);
    const target = useMemo(() => systemTarget(assembly), [assembly]);
    const result = useMemo(() => checklistResult(assembly), [assembly]);
    const kinds = useMemo(() => devicesByKind(assembly), [assembly]);
    const answers = assembly.security?.answers || {};
    const machinery = assembly.security?.machinery || {};
    const explicitTarget = hasVector(assembly.security?.systemSlt);

    const errors = findings.filter(f => f.level === 'error').length;
    const warnings = findings.filter(f => f.level === 'warning').length;
    const nameOfNode = (id: string) => devices.find(d => d.nodeId === id)?.row.hardware || '?';
    const isOpen = (key: string, dflt = false) => folds[key] ?? dflt;
    const toggle = (key: string, dflt = false) => setFolds(f => ({ ...f, [key]: !(f[key] ?? dflt) }));

    // ── progress of each step ──
    const deviceDone = (r: HardwareItem) => hasVector(r.sec?.cert) || (CAPS.every(c => typeof r.sec?.caps?.[c.id] === 'boolean') && (!r.sec?.preset || !!r.sec.presetConfirmed));
    const required = result.reduce((n, r) => n + r.required, 0), met = result.reduce((n, r) => n + r.done, 0);
    const anyNo = result.some(r => r.open.some(id => answers[id]?.status === 'no'));
    const count = (done: number, total: number, bad = false): { state: State; text: string } => ({ state: bad ? 'bad' : total > 0 && done === total ? 'ok' : 'todo', text: total ? `${done} of ${total}` : 'nothing yet' });
    const mrDone = MACHINERY_REGULATION_CYBER.filter(m => isDone(machinery[m.id])).length;
    const gapsOk = gaps.filter(g => !g.frs.length).length;
    const steps: { id: StepId; name: string; what: string; state: State; text: string }[] = [
        { id: 'zones', name: 'Zones', what: 'A zone is a group of devices that need the same protection. For each zone, assess the risk and choose the protection level it must have.', ...count(zones.filter(z => hasVector(z.slt)).length, zones.length) },
        { id: 'levels', name: 'Purdue levels', what: 'The Purdue level says what a device does: 0 is the process, 5 is the office. Confirm the level of every device.', ...count(devices.filter(d => d.levelConfirmed).length, devices.length) },
        { id: 'conduits', name: 'Conduits', what: 'A conduit is the connection between two zones. For each link say if it is protected, then choose the level of the conduit.', ...(conduits.length ? count(conduits.filter(c => hasVector(c.slt)).length, conduits.length) : { state: 'ok' as State, text: 'none' }) },
        { id: 'devices', name: 'Devices', what: 'For each networked device, answer how it is configured (IEC 62443-4-2). The answers give the level the device can reach (SL-C).', ...count(netRows.filter(deviceDone).length, netRows.length) },
        { id: 'gaps', name: 'Target reached?', what: 'Compares the level you want (SL-T) with the level the devices can reach (SL-C). Where the answer is No, a countermeasure is needed (IEC 62443-3-2 ZCR 6).', ...count(gapsOk, gaps.length, gapsOk < gaps.length) },
        { id: 'checks', name: 'Automatic checks', what: 'What the standard would question in zones, conduits and Purdue levels. Each point says what is wrong and what to do. The checks do not set any level.', state: errors ? 'bad' : warnings ? 'todo' : 'ok', text: errors + warnings ? `${errors + warnings} to solve` : 'no problems' },
        { id: 'checklist', name: 'Checklist 62443-3-3', what: 'Answer Yes or No for this machine. "Yes" always means the requirement is met. If you do not know, choose "To check". If it does not apply, choose "N/A" and write why.', ...count(met, required, anyNo) },
        { id: 'machinery', name: 'Machinery Regulation', what: 'Protection against corruption, Regulation (EU) 2023/1230. "Yes" always means the requirement is met.', ...count(mrDone, MACHINERY_REGULATION_CYBER.length, MACHINERY_REGULATION_CYBER.some(m => machinery[m.id]?.status === 'no')) },
    ];
    const step = steps.find(s => s.id === params.get('step')) || steps[0];
    const at = steps.indexOf(step);
    const go = (id: StepId) => {
        setParams({ step: id });
        document.querySelector('.sec-page')?.scrollTo({ top: 0 });
    };
    const openTopology = () => { navigate('/assembly'); runCommandWhenReady('asm:view:topology'); };
    const goPlace = (p: FindingPlace) => {
        if (p === 'topology') openTopology();
        else if (p === 'sbom') { navigate('/assembly'); runCommandWhenReady('asm:view:sbom'); }
        else go(p);
    };
    const placeName = (p: FindingPlace) => (p === 'topology' ? 'the topology' : p === 'sbom' ? 'the SBOM' : `step ${steps.findIndex(s => s.id === p) + 1}`);

    // ── checklist ──
    const inScope = (fr: number, sl: number) => !onlyRequired || sl <= target[fr - 1] || target[fr - 1] === 0;
    const needle = search.trim().toLowerCase();
    const shown = REQUIREMENTS_62443_3_3.filter(r => {
        if (!inScope(r.fr, r.sl)) return false;
        const a = answers[r.id];
        const parts = partAnswers(a, QUESTIONS_62443_3_3[r.id].length);
        if (filter === 'open' && !parts.some(p => !p)) return false;
        if (filter === 'no' && a?.status !== 'no') return false;
        if (filter === 'check' && a?.status !== 'check') return false;
        if (filter === 'done' && !isDone(a)) return false;
        return !needle || `${r.id} ${r.title} ${r.requirement} ${r.guidance} ${r.notes} ${a?.note || ''} ${QUESTIONS_62443_3_3[r.id].map(q => askAbout(q, kinds)).join(' ')}`.toLowerCase().includes(needle);
    });
    const firstOpenFr = result.find(r => r.open.length)?.fr ?? 1;
    const nextOpen = () => {
        const r = REQUIREMENTS_62443_3_3.find(x => inScope(x.fr, x.sl) && partAnswers(answers[x.id], QUESTIONS_62443_3_3[x.id].length).some(p => !p));
        if (!r) return;
        setFilter('all'); setSearch('');
        setFolds(f => ({ ...f, [`fr${r.fr}`]: true }));
        setTimeout(() => document.getElementById(`req-${r.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60);
    };
    const unansweredLeft = REQUIREMENTS_62443_3_3.filter(x => inScope(x.fr, x.sl) && partAnswers(answers[x.id], QUESTIONS_62443_3_3[x.id].length).some(p => !p)).length;

    /** The questions of one requirement, its note and the original text. */
    const requirement = (kind: 'answers' | 'machinery', id: string, title: string, questions: string[], meta: React.ReactNode, original: React.ReactNode) => {
        const a = (kind === 'answers' ? answers : machinery)[id];
        const parts = partAnswers(a, questions.length);
        const wholeOnly = questions.length > 1 && a && !a.parts && (a.status === 'no' || (a.status === 'check' && !a.note));
        const needsWhy = parts.some(p => p === 'na') && !a?.note?.trim();
        return (
            <div key={id} id={`req-${id}`} className={`req st-${a?.status || 'none'}`}>
                <div className="req-head">
                    <b>{id}</b> <span>{title}</span> {meta}
                    <span className={`pill pill-${isDone(a) ? 'ok' : a?.status === 'no' ? 'bad' : 'todo'}`}>{!a || parts.every(p => !p) && !wholeOnly ? 'Not answered' : isDone(a) ? (a.status === 'na' ? 'Not applicable' : 'Met') : a.status === 'no' ? 'Not met' : parts.some(p => !p) ? 'Not finished' : 'To check'}</span>
                </div>
                {wholeOnly && <p className="sec-hint">The whole requirement was answered "{a.status === 'no' ? 'No' : 'To check'}" earlier. Answer each question to say exactly what is missing.</p>}
                {questions.map((q, i) => {
                    const text = askAbout(q, kinds);
                    return (
                        <Question key={i} text={text} state={parts[i]}>
                            <AnswerButtons label={text} value={parts[i]} onChange={v => answerQuestion(kind, id, questions.length, i, v)} />
                        </Question>
                    );
                })}
                <CommitInput className={`input input-sm ${needsWhy ? 'needs-why' : ''}`} aria-label={`Note for ${id}`} value={a?.note} placeholder={needsWhy ? 'Write why it does not apply' : 'How it is met, or what is missing (document, setting, page of the manual)'} onCommit={v => setAnswer(kind, id, { note: v, status: a?.status || 'check' })} />
                <details><summary>Text of the requirement</summary>{original}{a?.by && <p className="sec-hint">Last answer: {a.by} · {a.date}</p>}</details>
            </div>
        );
    };

    const VerdictIcon = verdict.answer === 'yes' ? CheckCircle : verdict.answer === 'no' ? XCircle : HelpCircle;

    return (
        <div className="sec-page">
            <div className="page-header">
                <div>
                    <h1><Shield size={20} style={{ verticalAlign: -3, marginRight: 8, color: 'var(--sky)' }} />Cybersecurity — IEC 62443</h1>
                    <p className="sec-sub">Follow the steps from 1 to 8. Zones and links come from the network topology.</p>
                </div>
                <button className="btn btn-secondary btn-sm" onClick={openTopology}><Network size={13} /> Open topology</button>
            </div>

            <div className={`verdict verdict-${verdict.answer}`}>
                <VerdictIcon size={34} />
                <div>
                    <div className="verdict-q">Does this machine meet its IEC 62443 target?</div>
                    <div className="verdict-a">{verdict.answer === 'yes' ? 'Yes' : verdict.answer === 'no' ? 'No' : 'Not known yet'}</div>
                </div>
                <div className="verdict-why">
                    {verdict.reasons.length === 0
                        ? <span>Every target is set and reached, and every required question is answered. This is the result of your answers, not a certification.</span>
                        : verdict.reasons.map((r, i) => <button key={i} className="sec-link" onClick={() => go(r.step)}>{r.text} →</button>)}
                </div>
            </div>

            <div className="dash-kpi-row">
                <div className="dash-kpi"><div className="dash-kpi-num">{zones.length}</div><div className="dash-kpi-label">Zones</div><div className="dash-kpi-sub">{devices.filter(d => !d.zone).length} device(s) on the map without a zone</div></div>
                <div className="dash-kpi"><div className="dash-kpi-num">{conduits.length}</div><div className="dash-kpi-label">Conduits</div><div className="dash-kpi-sub">{conduits.filter(c => !c.allFirewalled).length} without a firewall on every link</div></div>
                <div className="dash-kpi"><div className="dash-kpi-num" style={errors ? { color: 'var(--red)' } : warnings ? { color: 'var(--orange)' } : undefined}>{errors + warnings}</div><div className="dash-kpi-label">Findings</div><div className="dash-kpi-sub">{errors} errors · {warnings} warnings</div></div>
                <div className="dash-kpi"><div className="dash-kpi-num mono" style={{ fontSize: '1.15rem' }}>({target.join(',')})</div><div className="dash-kpi-label">Target of the machine (SL-T)</div><div className="dash-kpi-sub">{explicitTarget ? 'set for the machine' : 'highest zone / conduit target'}</div></div>
                <div className="dash-kpi"><div className="dash-kpi-num mono" style={{ fontSize: '1.15rem' }}>({result.map(r => r.sla).join(',')})</div><div className="dash-kpi-label">Achieved, from the checklist (SL-A)</div><div className="dash-kpi-sub">{result.filter(r => r.sla < r.slt).length} of 7 areas below target</div></div>
            </div>

            <nav className="sec-steps" aria-label="Steps">
                {steps.map((s, i) => (
                    <button key={s.id} className={`${s.id === step.id ? 'on' : ''} s-${s.state}`} aria-current={s.id === step.id ? 'step' : undefined} onClick={() => go(s.id)}>
                        <span className="sec-step-n">{s.state === 'ok' ? '✓' : i + 1}</span>
                        <span><b>{s.name}</b><small>{s.text}</small></span>
                    </button>
                ))}
            </nav>

            <section className="card sec-card">
                <div className="card-header"><h3>{at + 1} · {step.name}</h3></div>
                <div className="card-body">
                    <p className="sec-what">{step.what}</p>

                    {/* ── 1. Zones ── */}
                    {step.id === 'zones' && (zones.length === 0
                        ? <div className="sec-empty"><p>There are no zones yet. In the topology, select a device and choose "+ New zone…".</p><button className="btn btn-primary btn-sm" onClick={openTopology}>Open topology</button></div>
                        : zones.map((z, i) => {
                            const ms = devices.filter(d => d.zone?.id === z.id);
                            const rows = (assembly.sbom || []).filter(r => (r.securityZone || '').trim().toLowerCase() === z.name.trim().toLowerCase());
                            const levels = [...new Set(ms.map(d => d.level))].sort((a, b) => rank(b) - rank(a));
                            const zc = zoneSlc(assembly, z, devices, conduits);
                            const prop = proposeSlt(z.risk);
                            const r = (z.risk || {}) as Record<string, any>;
                            const setRisk = (u: Record<string, any>) => updateZone(z.id, { risk: { ...(z.risk || {}), ...u } });
                            const set = hasVector(z.slt);
                            const key = `z-${z.name}`, riskKey = `r-${z.name}`;
                            return (
                                <Fold key={z.name} open={isOpen(key, i === 0)} onToggle={() => toggle(key, i === 0)} state={set ? 'ok' : 'todo'} stateText={set ? 'Target set' : 'Target not set'}
                                    title={<><span className="sec-swatch" style={{ background: z.color }} /> {z.name}{z.id.startsWith('auto:') && <span className="sec-hint"> named in the SBOM</span>}</>}
                                    sub={<>{rows.length} device(s): {rows.slice(0, 3).map(x => x.hardware).join(', ') || 'none'}{rows.length > 3 ? '…' : ''} · Purdue {levels.map(l => `L${l}`).join(', ') || '—'}</>}>
                                    {rows.length > 3 && <details className="sec-purdue"><summary>All {rows.length} devices of the zone</summary>{rows.map(x => x.hardware).join(', ')}</details>}
                                    <div className="sub-block">
                                        <button className="sec-link sub-title" aria-expanded={isOpen(riskKey, !set)} onClick={() => toggle(riskKey, !set)}>{isOpen(riskKey, !set) ? '▾' : '▸'} A. How big is the risk?{z.risk ? '' : ' (not done)'}</button>
                                        {isOpen(riskKey, !set) && (
                                            <div className="sec-risk">
                                                <div>
                                                    <h4>If "{z.name}" is attacked or misused…</h4>
                                                    {CONSEQUENCES.map(c => (
                                                        <Question key={c.id} text={CONSEQUENCE_QUESTION[c.id]} hint={c.hint}>
                                                            <select className="input input-sm" aria-label={CONSEQUENCE_QUESTION[c.id]} value={r[c.id] || 0} onChange={e => setRisk({ [c.id]: Number(e.target.value) })}>
                                                                {CONSEQUENCE_SCALE.map((t, k) => <option key={k} value={k}>{t}</option>)}
                                                            </select>
                                                        </Question>
                                                    ))}
                                                    <h4 style={{ marginTop: 14 }}>How exposed is "{z.name}"?</h4>
                                                    {EXPOSURES.map(x => (
                                                        <Question key={x.id} text={EXPOSURE_QUESTION[x.id].charAt(0).toUpperCase() + EXPOSURE_QUESTION[x.id].slice(1)}>
                                                            <YesNo neutral label={`${z.name}: ${EXPOSURE_QUESTION[x.id]}`} value={r[x.id]} onChange={v => setRisk({ [x.id]: v })} />
                                                        </Question>
                                                    ))}
                                                    <Question text="Who could attack it?">
                                                        <select className="input input-sm" aria-label="Who could attack it?" style={{ maxWidth: 260 }} value={r.actor || 0} onChange={e => setRisk({ actor: Number(e.target.value) })}>
                                                            {ACTORS.map((t, k) => <option key={k} value={k}>{t || 'not assessed'}</option>)}
                                                        </select>
                                                    </Question>
                                                </div>
                                                <div>
                                                    <h4>Level proposed from your answers</h4>
                                                    <LevelTable value={prop.slt} valueLabel="Proposed" />
                                                    {!prop.complete && <p className="t-orange">Not complete: answer every consequence and who could attack.</p>}
                                                    {prop.unanswered > 0 && <p className="t-orange">{prop.unanswered} exposure question(s) not answered: counted as No.</p>}
                                                    <button className="btn btn-primary btn-sm" disabled={!hasVector(prop.slt)}
                                                        onClick={() => updateZone(z.id, {
                                                            slt: prop.slt,
                                                            sltReason: `Risk assessment (IEC 62443-3-2 ZCR 5, AMA questionnaire): consequences ${CONSEQUENCES.map(c => `${c.label.toLowerCase()} ${r[c.id] || '?'}`).join(', ')}; likelihood ${prop.likelihood}/5; attacker ${r.actor || '?'}.`,
                                                        })}>Use this level for the zone</button>
                                                    <p className="sec-hint">It is a proposal: you decide. The basis is written in the reason, with your name and the date.</p>
                                                    <details><summary>How it is calculated (likelihood {prop.likelihood}/5)</summary><ul className="sec-why">{prop.why.map((w, k) => <li key={k}>{w}</li>)}</ul></details>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    <div className="sub-block">
                                        <div className="sub-title">B. Which attacks must "{z.name}" resist?</div>
                                        <LevelPicker value={z.slt} reached={zc.slc} onChange={v => updateZone(z.id, { slt: v })} />
                                        <Stamp by={z.sltBy} date={z.sltDate} />
                                        {zc.unassessed.length > 0 && <p className="sec-hint">{zc.unassessed.length} device(s) not answered in step 4, so they count as level 0: {zc.unassessed.slice(0, 5).join(', ')}{zc.unassessed.length > 5 ? '…' : ''}</p>}
                                    </div>
                                    <div className="sub-block">
                                        <div className="sub-title">C. Why this level?</div>
                                        <CommitInput className="input input-sm" aria-label={`Reason for the level of ${z.name}`} value={z.sltReason} placeholder="e.g. customer URS §4.2, risk assessment RA-012" onCommit={v => updateZone(z.id, { sltReason: v })} />
                                    </div>
                                </Fold>
                            );
                        }))}

                    {/* ── 2. Purdue levels ── */}
                    {step.id === 'levels' && (
                        <>
                            {devices.length === 0 && <div className="sec-empty"><p>There are no devices on the network map yet.</p><button className="btn btn-primary btn-sm" onClick={openTopology}>Open topology</button></div>}
                            {PURDUE_LEVELS.map((l, i) => {
                                const side = PURDUE_SIDES[sideOf(l.level)];
                                const here = devices.filter(d => d.level === l.level);
                                const newSide = i === 0 || sideOf(PURDUE_LEVELS[i - 1].level) !== sideOf(l.level);
                                return (
                                    <React.Fragment key={l.level}>
                                        {newSide && <div className="purdue-side" style={{ color: side.color }}>{side.name}<small>{side.hint}</small></div>}
                                        <div className="purdue-level" style={{ borderLeftColor: side.color }}>
                                            <div className="purdue-name"><b style={{ color: side.color }}>{l.level}</b><span>{l.name}<small>{l.examples}</small></span></div>
                                            <div className="purdue-devs">
                                                {here.length === 0 && <span className="sec-hint">No devices at this level</span>}
                                                {here.map(d => {
                                                    const guess = guessPurdue(d.row);
                                                    const q = `Is "${d.row.hardware}" at level ${l.level}, ${l.name}?`;
                                                    return (
                                                        <div key={d.nodeId}>
                                                            <Question state={d.levelConfirmed ? 'yes' : undefined} text={q} hint={guess !== l.level ? <span className="t-orange">From its name it looks like level {guess}.</span> : undefined}>
                                                                <YesNo label={q} value={choosing === d.nodeId ? false : d.levelConfirmed || undefined}
                                                                    onChange={v => { if (v) { setDeviceLevel(d.nodeId, l.level); setChoosing(null); } else setChoosing(d.nodeId); }} />
                                                            </Question>
                                                            {choosing === d.nodeId && (
                                                                <div className="purdue-pick">
                                                                    <span>Choose the right level:</span>
                                                                    {PURDUE_LEVELS.filter(x => x.level !== l.level).map(x => <button key={x.level} className="btn btn-secondary btn-sm" title={x.examples} onClick={() => { setDeviceLevel(d.nodeId, x.level); setChoosing(null); }}><b>{x.level}</b> {x.name}</button>)}
                                                                    <button className="btn btn-ghost btn-sm" onClick={() => setChoosing(null)}>Cancel</button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </React.Fragment>
                                );
                            })}
                            {netRows.some(r => !devices.some(d => d.row.id === r.id)) && <p className="t-orange">Not on the map, so without a level: {netRows.filter(r => !devices.some(d => d.row.id === r.id)).map(r => r.hardware).join(', ')}. <button className="sec-link" onClick={openTopology}>Add them in the topology →</button></p>}
                        </>
                    )}

                    {/* ── 3. Conduits ── */}
                    {step.id === 'conduits' && (conduits.length === 0
                        ? <div className="sec-empty"><p>There are no conduits: no link in the topology joins two different zones.</p><button className="btn btn-secondary btn-sm" onClick={openTopology}>Open topology</button></div>
                        : conduits.map((c, i) => {
                            const name = `${c.a.name} ↔ ${c.b.name}`;
                            const set = hasVector(c.slt);
                            const key = `c-${name}`;
                            return (
                                <Fold key={name} open={isOpen(key, i === 0)} onToggle={() => toggle(key, i === 0)} state={set ? 'ok' : 'todo'} stateText={set ? 'Target set' : 'Target not set'}
                                    title={<><span className="sec-swatch" style={{ background: c.a.color }} /> {c.a.name} ↔ <span className="sec-swatch" style={{ background: c.b.color }} /> {c.b.name}</>}
                                    sub={<>{c.edges.length} link(s): {c.protocols.join(', ')} · {c.allFirewalled ? 'firewall on every link' : 'not every link has a firewall'} · {c.allEncrypted ? 'every link encrypted' : 'not every link is encrypted'}</>}>
                                    <div className="sub-block">
                                        <div className="sub-title">A. Are the links protected?</div>
                                        {c.edges.map(e => {
                                            const link = `"${nameOfNode(e.source)}" and "${nameOfNode(e.target)}"`;
                                            const proto = e.protocol === 'Other' ? (e.customProtocol || 'Other') : (e.protocol || 'protocol not set');
                                            return (
                                                <React.Fragment key={e.id}>
                                                    <Question text={`Does the link between ${link} pass through a firewall?`} hint={proto} state={e.isFirewalled ? 'yes' : 'no'}><YesNo label={`Firewall between ${link}`} value={!!e.isFirewalled} onChange={v => updateLink(e.id, { isFirewalled: v })} /></Question>
                                                    <Question text={`Is the link between ${link} encrypted?`} hint={proto} state={e.isEncrypted ? 'yes' : 'no'}><YesNo label={`Encryption between ${link}`} value={!!e.isEncrypted} onChange={v => updateLink(e.id, { isEncrypted: v })} /></Question>
                                                </React.Fragment>
                                            );
                                        })}
                                    </div>
                                    <div className="sub-block">
                                        <div className="sub-title">B. Which attacks must this conduit resist?</div>
                                        <LevelPicker value={c.slt} reached={conduitSlc(c)} floor={maxVector([c.a.slt, c.b.slt])} onChange={v => updateConduit(c.key, { slt: v })} />
                                        <Stamp by={c.sltBy} date={c.sltDate} />
                                    </div>
                                    <div className="sub-block">
                                        <div className="sub-title">C. Why this level?</div>
                                        <CommitInput className="input input-sm" aria-label={`Reason for the level of ${name}`} value={c.sltReason} placeholder="Reason" onCommit={v => updateConduit(c.key, { sltReason: v })} />
                                    </div>
                                </Fold>
                            );
                        }))}

                    {/* ── 4. Devices ── */}
                    {step.id === 'devices' && (netRows.length === 0 ? <p className="sec-empty">There are no networked devices (no IP address and not on the topology).</p> : <>
                        {netRows.map((row, i) => {
                            const caps = row.sec?.caps || {};
                            const cert = hasVector(row.sec?.cert);
                            const preset = row.sec?.preset;
                            const guess = guessPreset(row);
                            const answered = CAPS.filter(c => typeof caps[c.id] === 'boolean').length;
                            const done = deviceDone(row);
                            const key = `d-${row.id}`;
                            return (
                                <Fold key={row.id} open={isOpen(key, i === 0)} onToggle={() => toggle(key, i === 0)} state={done ? 'ok' : 'todo'}
                                    stateText={cert ? 'Certified' : done ? 'Done' : preset && !row.sec?.presetConfirmed && answered === CAPS.length ? 'To confirm' : `${answered} of ${CAPS.length} answered`}
                                    title={row.hardware} sub={<>{row.securityZone || 'no zone'}{row.ipAddress ? ` · ${row.ipAddress}` : ''} · reaches SL-C ({deviceSlc(row).join(', ')})</>}>
                                    <Question text={`Does "${row.hardware}" have an IEC 62443-4-2 certificate?`} hint="With a certificate, its levels replace the questions below.">
                                        <YesNo neutral label={`${row.hardware}: certificate`} value={cert} onChange={v => setDeviceSec(row.id, { cert: v ? (cert ? row.sec!.cert : [1, 1, 1, 1, 1, 1, 1]) : undefined })} />
                                    </Question>
                                    {cert && <div className="sub-block"><div className="sub-title">Levels written on the certificate</div><LevelPicker value={row.sec!.cert} onChange={v => setDeviceSec(row.id, { cert: v })} valueLabel="Certificate (SL-C)" /></div>}
                                    {!cert && (
                                        <>
                                            <Question text="What kind of device is it?" hint="Fills in the typical answers for that kind. They are a starting point: check them against the datasheet.">
                                                <select className="input input-sm" aria-label={`Kind of ${row.hardware}`} style={{ maxWidth: 260 }} value={preset || ''}
                                                    onChange={e => { const k = e.target.value; if (!k) return setDeviceSec(row.id, { preset: undefined, presetConfirmed: undefined }); setDeviceSec(row.id, { preset: k, presetConfirmed: undefined, caps: Object.fromEntries(CAPS.map(c => [c.id, CAP_PRESETS[k].caps.includes(c.id)])) }); }}>
                                                    <option value="">{guess ? `Choose… (looks like: ${CAP_PRESETS[guess].label})` : 'Choose…'}</option>
                                                    {Object.entries(CAP_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
                                                </select>
                                            </Question>
                                            {preset && (
                                                <Question text={`Did you compare the answers below with the datasheet of "${row.hardware}"?`} state={row.sec?.presetConfirmed ? 'yes' : 'check'} hint="Until then they are only typical values.">
                                                    <YesNo label={`${row.hardware}: answers compared with the datasheet`} value={row.sec?.presetConfirmed} onChange={v => setDeviceSec(row.id, { presetConfirmed: v })} />
                                                </Question>
                                            )}
                                            <div className="sub-title" style={{ marginTop: 10 }}>On "{row.hardware}":</div>
                                            {CAPS.map(c => (
                                                <Question key={c.id} text={CAP_QUESTION[c.id].charAt(0).toUpperCase() + CAP_QUESTION[c.id].slice(1)} hint={c.hint} state={caps[c.id] === true ? 'yes' : caps[c.id] === false ? 'no' : undefined}>
                                                    <YesNo label={`On ${row.hardware}, ${CAP_QUESTION[c.id]}`} value={caps[c.id]} onChange={v => setDeviceSec(row.id, { caps: { ...caps, [c.id]: v } })} />
                                                </Question>
                                            ))}
                                        </>
                                    )}
                                </Fold>
                            );
                        })}
                        <details className="sec-purdue">
                            <summary>All devices in one table</summary>
                            <div style={{ overflowX: 'auto' }}>
                                <table className="data-table sec-table sec-caps">
                                    <thead><tr><th style={{ minWidth: 170 }}>Device</th>{CAPS.map(c => <th key={c.id} title={c.hint} className="cap-h">{c.label}</th>)}<th>SL-C</th></tr></thead>
                                    <tbody>{netRows.map(row => {
                                        const caps = row.sec?.caps || {};
                                        const cert = hasVector(row.sec?.cert);
                                        return (
                                            <tr key={row.id} className={deviceAssessed(row) ? '' : 'unassessed'}>
                                                <td><strong>{row.hardware}</strong><div className="sec-hint">{cert ? '62443-4-2 certificate' : row.sec?.preset ? CAP_PRESETS[row.sec.preset]?.label : ''}</div></td>
                                                {CAPS.map(c => <td key={c.id} className="cap-c"><input type="checkbox" disabled={cert} checked={!!caps[c.id]} aria-label={`${row.hardware}: ${c.label}`} title={c.hint} onChange={e => setDeviceSec(row.id, { caps: { ...caps, [c.id]: e.target.checked } })} /></td>)}
                                                <td className="mono">({deviceSlc(row).join(',')})</td>
                                            </tr>
                                        );
                                    })}</tbody>
                                </table>
                            </div>
                        </details>
                    </>)}

                    {/* ── 5. Target against capability ── */}
                    {step.id === 'gaps' && (gaps.length === 0
                        ? <div className="sec-empty"><p>Nothing to compare yet: first choose the target of the zones and conduits.</p><button className="btn btn-primary btn-sm" onClick={() => go('zones')}>Go to step 1</button></div>
                        : gaps.map(g => {
                            const ok = g.frs.length === 0, key = `g-${g.kind}-${g.name}`;
                            return (
                                <Fold key={key} open={isOpen(key, !ok)} onToggle={() => toggle(key, !ok)} state={ok ? 'ok' : 'bad'} stateText={ok ? 'Yes' : 'No'} title={`Does the ${g.kind} "${g.name}" reach its target?`} sub={`Target SL-T (${g.slt.join(', ')}) · reached SL-C (${g.slc.join(', ')})`}>
                                    {ok ? <p className="t-green">Capability meets the target in all seven areas.</p> : (
                                        <table className="data-table sec-table">
                                            <thead><tr><th>Area not reached</th><th>Target</th><th>Reached</th><th>What to add</th></tr></thead>
                                            <tbody>{g.frs.map(f => <tr key={f}><td><b>FR{f}</b> {FR_NAMES[f]}<div className="sec-hint">{FR_QUESTION[f]}</div></td><td className="mono">{g.slt[f - 1]}</td><td className="mono t-red">{g.slc[f - 1]}</td><td>{COUNTERMEASURE[f - 1]}</td></tr>)}</tbody>
                                        </table>
                                    )}
                                </Fold>
                            );
                        }))}

                    {/* ── 6. Checks ── */}
                    {step.id === 'checks' && (findings.length === 0
                        ? <div className="dash-qa-ok"><CheckCircle size={32} /><h4>No problems found</h4></div>
                        : ([['error', 'Must be solved', AlertCircle, 'var(--red)'], ['warning', 'Should be solved', AlertTriangle, 'var(--orange)'], ['info', 'Good to know', Info, 'var(--sky)']] as const).map(([lvl, title, Icon, color]) => {
                            const list = findings.filter(f => f.level === lvl);
                            if (!list.length) return null;
                            return (
                                <div key={lvl} style={{ marginBottom: 18 }}>
                                    <h4 className="sec-group" style={{ color }}><Icon size={15} /> {title} ({list.length})</h4>
                                    {list.map((f, i) => (
                                        <div key={i} className="finding" style={{ borderLeftColor: color }}>
                                            <div>
                                                <div>{f.text}</div>
                                                <div className="finding-do"><b>What to do:</b> {f.todo}</div>
                                                {f.ref && <div className="sec-hint">{f.ref}</div>}
                                            </div>
                                            <button className="btn btn-secondary btn-sm" onClick={() => goPlace(f.step)}>Go to {placeName(f.step)}</button>
                                        </div>
                                    ))}
                                </div>
                            );
                        }))}

                    {/* ── 7. Checklist 62443-3-3 ── */}
                    {step.id === 'checklist' && (
                        <>
                            <Fold open={isOpen('target', !hasVector(target))} onToggle={() => toggle('target', !hasVector(target))} state={hasVector(target) ? 'ok' : 'todo'} stateText={hasVector(target) ? `SL-T (${target.join(', ')})` : 'Not set'}
                                title="Which attacks must the machine resist?" sub={explicitTarget ? 'Set for the whole machine (e.g. from the customer URS).' : 'Taken from the highest zone / conduit target. Choose a level here to fix it for the machine.'}>
                                <LevelButtons value={target} onChange={v => setSystemTarget(v)} />
                                <LevelTable value={target} reached={result.map(r => r.sla)} reachedLabel="Achieved (SL-A)" onChange={v => setSystemTarget(v)} />
                                {explicitTarget && <button className="btn btn-ghost btn-sm" onClick={() => setSystemTarget(undefined)}>Use the zones again</button>}
                                <CommitInput className="input input-sm" style={{ marginTop: 8 }} aria-label="Basis of the target" value={assembly.security?.systemSltReason} placeholder="Basis of the target (customer, URS reference)" onCommit={v => setSystemTarget(assembly.security?.systemSlt, v)} />
                                <p className="sec-hint">Achieved = the highest level whose requirements are all "Yes" or "N/A".</p>
                            </Fold>

                            <div className="sec-tools">
                                <div className="yn yn-filter" role="group" aria-label="Show">{FILTERS.map(f => <button key={f.v} className={filter === f.v ? 'on' : ''} aria-pressed={filter === f.v} onClick={() => setFilter(f.v)}>{f.label}</button>)}</div>
                                <input className="input input-sm" style={{ width: 200 }} aria-label="Search in the checklist" placeholder="Search (e.g. password, SR 2.8)" value={search} onChange={e => setSearch(e.target.value)} />
                                <label className="dash-toggle"><input type="checkbox" checked={onlyRequired} onChange={e => setOnlyRequired(e.target.checked)} /> only what the target requires</label>
                                <button className="btn btn-primary btn-sm" disabled={!unansweredLeft} onClick={nextOpen}>{unansweredLeft ? `Next question (${unansweredLeft} requirements left)` : 'Everything is answered'}</button>
                            </div>

                            {[1, 2, 3, 4, 5, 6, 7].map(fr => {
                                const reqs = shown.filter(r => r.fr === fr);
                                const res = result[fr - 1];
                                const narrowed = filter !== 'all' || !!needle;
                                if (narrowed && !reqs.length) return null;
                                const key = `fr${fr}`, dflt = narrowed || fr === firstOpenFr;
                                const no = res.open.some(id => answers[id]?.status === 'no');
                                return (
                                    <Fold key={fr} open={isOpen(key, dflt)} onToggle={() => toggle(key, dflt)} title={`FR${fr} · ${FR_QUESTION[fr]}`} sub={`${FR_NAMES[fr]} · target SL-T ${res.slt} · achieved SL-A ${res.sla} · ${reqs.length} requirement(s) shown`}
                                        state={res.slt > 0 && res.sla >= res.slt ? 'ok' : no ? 'bad' : 'todo'} stateText={res.slt ? `${res.done} of ${res.required} met` : 'no target'}>
                                        {reqs.map(r => requirement('answers', r.id, r.title, QUESTIONS_62443_3_3[r.id],
                                            <span className="sec-hint">required from SL {r.sl}{r.sl > res.slt ? ' · above the target' : ''}</span>,
                                            <>
                                                <p><strong>Requisito.</strong> {r.requirement}</p>
                                                {r.guidance && <p><strong>Principio.</strong> {r.guidance}</p>}
                                                {r.notes && <p><strong>Note.</strong> {r.notes}</p>}
                                            </>))}
                                    </Fold>
                                );
                            })}
                            {!shown.length && <p className="sec-empty">No requirement matches this filter.</p>}
                        </>
                    )}

                    {/* ── 8. Machinery Regulation ── */}
                    {step.id === 'machinery' && MACHINERY_REGULATION_CYBER.map(m => requirement('machinery', m.id, m.title, QUESTIONS_MACHINERY[m.id], null, <p>{m.requirement}{m.notes ? ` — ${m.notes}` : ''}</p>))}

                    <div className="sec-nav">
                        {at > 0 ? <button className="btn btn-secondary btn-sm" onClick={() => go(steps[at - 1].id)}><ArrowLeft size={13} /> {at}. {steps[at - 1].name}</button> : <span />}
                        {at < steps.length - 1 && <button className="btn btn-primary btn-sm" onClick={() => go(steps[at + 1].id)}>{at + 2}. {steps[at + 1].name} <ArrowRight size={13} /></button>}
                    </div>
                </div>
            </section>
        </div>
    );
};
