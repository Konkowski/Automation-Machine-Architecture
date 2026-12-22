// ============================================================
// AMA — Machine page (step 1 of the Machine workspace)
//   - nothing yet: three clear ways to begin
//   - always: machine identity, the linked code base, and a
//     "what is done / what is next" list
// Actions live in the ribbon; the start cards just trigger the same commands.
// ============================================================
import { CommitInput } from '../components/CommitInput';
import type { MachineGamp } from '../types/machine';
import { GampSwitch } from '../components/GampSwitch';
import { machineUsesGamp, hasMachineGampData, hasBlockGampData } from '../lib/gamp';
import React, { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link2, FolderOpen, Download, Check, Circle, ArrowRight, RefreshCw } from 'lucide-react';
import { useStore } from '../lib/store';
import { runCommandWhenReady } from '../lib/commands';
import { isAdjusted, isMachineOnly } from '../lib/deviation';

const countAssembled = (nodes: { children?: any[] }[]): number =>
    nodes.reduce((n, x) => n + 1 + countAssembled(x.children || []), 0);

export const ProjectPage: React.FC = () => {
    const navigate = useNavigate();
    const assembly = useStore(s => s.assembly);
    const codebase = useStore(s => s.codebase);
    const units = useStore(s => s.units);
    const ems = useStore(s => s.equipmentModules);
    const cms = useStore(s => s.controlModules);
    const library = useStore(s => s.library);
    const updateAssemblyMeta = useStore(s => s.updateAssemblyMeta);

    const [name, setName] = useState(assembly.name);
    const [desc, setDesc] = useState(assembly.description);
    const [version, setVersion] = useState(assembly.version);
    useEffect(() => { setName(assembly.name); setDesc(assembly.description); setVersion(assembly.version); }, [assembly.id, assembly.name, assembly.description, assembly.version]);

    const all = useMemo(() => [...units, ...ems, ...cms, ...library], [units, ems, cms, library]);
    const released = all.filter(e => e.origin === 'codebase' && e.status === 'Released').length;
    const adjustedCount = all.filter(isAdjusted).length;
    const machineOnlyCount = all.filter(isMachineOnly).length;
    const assembled = useMemo(() => countAssembled(assembly.tree as any[]), [assembly.tree]);
    const empty = all.length === 0 && !codebase;
    const dirty = name !== assembly.name || desc !== assembly.description || version !== assembly.version;

    const steps: { done: boolean; title: string; hint: string; to: string; label: string }[] = [
        { done: !!assembly.name && assembly.name !== 'New Machine' && assembly.name !== 'No Project', title: 'Name the machine', hint: 'Above: name, description and version.', to: '/project', label: 'Machine' },
        { done: !!codebase, title: 'Link the code base', hint: 'The library of blocks this machine is built from.', to: '/project', label: 'Machine' },
        { done: assembled > 0, title: 'Assemble the machine', hint: 'Drag Released blocks into the tree and check hardware and network.', to: '/assembly', label: 'Assembly' },
        { done: false, title: 'Verify and export the PLC code', hint: 'Check the errors, then generate L5X, TIA Portal and the documents.', to: '/export', label: 'Verify and export' },
    ];
    const current = steps.findIndex(s => !s.done);

    return (
        <div className="project-page">
            {empty && (
                <section>
                    <h1>How do you want to start?</h1>
                    <p className="project-lead">A machine is assembled from a code base: the reusable blocks kept in a Git repository.</p>
                    <div className="start-cards">
                        <button className="start-card" onClick={() => runCommandWhenReady('machine:link-codebase')}>
                            <Link2 size={30} />
                            <h3>Link a code base</h3>
                            <p>Pick the code base folder and assemble a new machine from its Released blocks.</p>
                        </button>
                        <button className="start-card" onClick={() => runCommandWhenReady('file:open')}>
                            <FolderOpen size={30} />
                            <h3>Open a saved machine</h3>
                            <p>AMA JSON file or ZIP exported for Git.</p>
                        </button>
                        <button className="start-card" onClick={() => runCommandWhenReady('data:import-l5x')}>
                            <Download size={30} />
                            <h3>Import from Studio 5000</h3>
                            <p>Creates a machine from an .L5X file: programs, tags, I/O, alarms and hardware.</p>
                        </button>
                        <button className="start-card" onClick={() => runCommandWhenReady('data:import-tia')}>
                            <Download size={30} />
                            <h3>Import from TIA Portal</h3>
                            <p>Creates a machine from a TIA Portal project: blocks, tags, I/O, alarms and hardware.</p>
                        </button>
                    </div>
                </section>
            )}

            <section className="project-card">
                <h2>The machine</h2>
                <div className="project-form">
                    <label>Name<input className="input" value={name} onChange={e => setName(e.target.value)} /></label>
                    <label>Version<input className="input" value={version} onChange={e => setVersion(e.target.value)} /></label>
                    <label className="wide">Description<textarea className="input" rows={3} value={desc} onChange={e => setDesc(e.target.value)} /></label>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'center' }}>
                    <button
                        className="btn btn-primary btn-sm"
                        disabled={!dirty || !name.trim()}
                        onClick={() => updateAssemblyMeta({ name: name.trim(), description: desc, version: version.trim() || '1.0.0' })}
                    >Save details</button>
                    <span className="project-counts">{assembled} blocks in the tree</span>
                </div>
            </section>

            {/* FDS document control (every machine) and the GAMP 5 assessment (only if the machine needs it) */}
            <FdsCard />
            <GampCard hasBlockData={hasBlockGampData(all)} />

            <section className="project-card">
                <h2>Code base</h2>
                {codebase ? (
                    <>
                        <div className="cb-line"><strong>{codebase.name}</strong> <span className="project-counts">v{codebase.version}</span></div>
                        <div className="cb-path" title={codebase.path}>{codebase.path}</div>
                        <div className="project-counts" style={{ marginTop: 6 }}>
                            {all.length} blocks · {released} Released in the code base · {adjustedCount} adjusted on this machine · {machineOnlyCount} only on this machine
                            {codebase.syncedAt ? ` · taken on ${new Date(codebase.syncedAt).toLocaleString()}` : ''}
                        </div>
                        <div className="project-counts" style={{ marginTop: 4 }}>
                            {codebase.commit
                                ? <>Commit <code>{codebase.commit.slice(0, 8)}</code>{codebase.dirty ? <span style={{ color: 'var(--orange)' }}> · with uncommitted changes</span> : null}</>
                                : 'No Git commit recorded: commit the code base in its Release step, then refresh.'}
                        </div>
                        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                            <button className="btn btn-secondary btn-sm" onClick={() => runCommandWhenReady('machine:refresh-codebase')}>
                                <RefreshCw size={13} /> Refresh from the code base
                            </button>
                            <button className="btn btn-secondary btn-sm" onClick={() => runCommandWhenReady('machine:link-codebase')}>
                                <Link2 size={13} /> Use another code base
                            </button>
                        </div>
                    </>
                ) : (
                    <p className="project-lead" style={{ margin: 0 }}>
                        No code base linked. Without one, every block already in this project can be assembled.
                        Link a code base to work with released, versioned blocks only.
                    </p>
                )}
            </section>

            <section className="project-card">
                <h2>What to do</h2>
                <ol className="todo-list">
                    {steps.map((s, i) => (
                        <li key={s.title} className={`${s.done ? 'done' : ''} ${i === current ? 'current' : ''}`}>
                            <span className="todo-mark">{s.done ? <Check size={14} /> : <Circle size={10} />}</span>
                            <div style={{ flex: 1 }}>
                                <div className="todo-title">{s.title}</div>
                                <div className="todo-hint">{s.hint}</div>
                            </div>
                            {i === current && s.to !== '/project' && (
                                <button className="btn btn-primary btn-sm" onClick={() => navigate(s.to)}>
                                    Go to {s.label} <ArrowRight size={13} />
                                </button>
                            )}
                        </li>
                    ))}
                </ol>
            </section>
        </div>
    );
};


// ─── FDS document control and GAMP 5 data of the machine ──────
const GAMP_CAT: Record<number, string> = {
    1: '1 – Infrastructure software',
    3: '3 – Non-configured product',
    4: '4 – Configured product',
    5: '5 – Custom application',
};

const setGamp = (u: Partial<MachineGamp>) => useStore.getState().updateAssemblyMeta({ gamp: { ...(useStore.getState().assembly.gamp || {}), ...u } });

const GampCard: React.FC<{ hasBlockData: boolean }> = ({ hasBlockData }) => {
    const assembly = useStore(s => s.assembly);
    const gamp = assembly.gamp || {};
    const on = machineUsesGamp(assembly);
    return (
        <section className="project-card">
            <h2>GAMP 5 / GxP</h2>
            <GampSwitch
                question="Does this machine need GAMP 5?"
                value={on}
                onChange={enabled => setGamp({ enabled })}
                whenOn="GAMP is ON. The FDS has the GAMP classification and data integrity chapters, and each block has the GAMP fields (Info tab)."
                whenOff="GAMP is OFF. The GAMP fields are hidden and the FDS has no GAMP chapters."
                hasData={hasMachineGampData(assembly) || hasBlockData}
            />
            {on && (
                <div className="project-form" style={{ marginTop: 14, gridTemplateColumns: '1fr 1fr' }}>
                    <label>GxP impact of the system
                        <select className="input" value={gamp.gxpAssessment || ''} onChange={e => setGamp({ gxpAssessment: (e.target.value || undefined) as any })}>
                            <option value="">not assessed</option>
                            <option value="Direct">Direct impact (GxP)</option>
                            <option value="Indirect">Indirect impact</option>
                            <option value="None">No impact</option>
                        </select>
                    </label>
                    <label>GAMP category of the system
                        <select className="input" value={gamp.systemCategory || ''} onChange={e => setGamp({ systemCategory: (Number(e.target.value) || undefined) as any })}>
                            <option value="">not set (usually 5 for a machine application)</option>
                            {[1, 3, 4, 5].map(c => <option key={c} value={c}>{GAMP_CAT[c]}</option>)}
                        </select>
                    </label>
                    <label className="wide">Risk-based approach<CommitInput className="input" value={gamp.riskApproach} placeholder="e.g. Functional risk assessment per GAMP 5 (DFMEA of the blocks); critical functions tested at FAT and SAT" onCommit={v => setGamp({ riskApproach: v })} /></label>
                </div>
            )}
        </section>
    );
};

const FdsCard: React.FC = () => {
    const gamp = useStore(s => s.assembly.gamp) || {};
    const set = setGamp;
    const approvals = gamp.approvals?.length ? gamp.approvals : [{ role: 'Prepared by', name: '' }, { role: 'Reviewed by', name: '' }, { role: 'Approved by (customer)', name: '' }];
    const revisions = gamp.revisions || [];
    return (
        <section className="project-card">
            <h2>FDS document</h2>
            <p className="project-lead" style={{ marginTop: 0 }}>Printed on the first pages of the Functional Design Specification.</p>
            <div className="project-form">
                <label>Document number<CommitInput className="input" value={gamp.documentNumber} placeholder="e.g. FDS-TP200-001" onCommit={v => set({ documentNumber: v })} /></label>
                <label>Customer<CommitInput className="input" value={gamp.customer} onCommit={v => set({ customer: v })} /></label>
                <label>URS reference<CommitInput className="input" value={gamp.ursReference} placeholder="Customer URS number and revision" onCommit={v => set({ ursReference: v })} /></label>
                <label className="wide">Intended use<CommitInput className="input" value={gamp.intendedUse} placeholder="What the machine is used for in the customer process" onCommit={v => set({ intendedUse: v })} /></label>
            </div>

            <h4 className="instance-sub">Approvals</h4>
            {approvals.map((a, i) => (
                <div key={i} className="instance-param">
                    <CommitInput className="input input-sm" value={a.role} onCommit={v => set({ approvals: approvals.map((x, j) => (j === i ? { ...x, role: v } : x)) })} />
                    <CommitInput className="input input-sm" value={a.name} placeholder="Name" onCommit={v => set({ approvals: approvals.map((x, j) => (j === i ? { ...x, name: v } : x)) })} />
                    <button className="btn btn-ghost btn-sm" title="Remove" onClick={() => set({ approvals: approvals.filter((_, j) => j !== i) })}>✕</button>
                </div>
            ))}
            <button className="btn btn-secondary btn-sm" onClick={() => set({ approvals: [...approvals, { role: '', name: '' }] })}>+ Approval</button>

            <h4 className="instance-sub">Revision history</h4>
            {revisions.map((r, i) => (
                <div key={i} className="instance-param">
                    <CommitInput className="input input-sm" style={{ width: 60 }} value={r.rev} placeholder="Rev" onCommit={v => set({ revisions: revisions.map((x, j) => (j === i ? { ...x, rev: v } : x)) })} />
                    <CommitInput className="input input-sm" style={{ width: 110 }} value={r.date} placeholder="YYYY-MM-DD" onCommit={v => set({ revisions: revisions.map((x, j) => (j === i ? { ...x, date: v } : x)) })} />
                    <CommitInput className="input input-sm" style={{ width: 140 }} value={r.author} placeholder="Author" onCommit={v => set({ revisions: revisions.map((x, j) => (j === i ? { ...x, author: v } : x)) })} />
                    <CommitInput className="input input-sm" value={r.description} placeholder="What changed" onCommit={v => set({ revisions: revisions.map((x, j) => (j === i ? { ...x, description: v } : x)) })} />
                    <button className="btn btn-ghost btn-sm" title="Remove" onClick={() => set({ revisions: revisions.filter((_, j) => j !== i) })}>✕</button>
                </div>
            ))}
            <button className="btn btn-secondary btn-sm" onClick={() => set({ revisions: [...revisions, { rev: String.fromCharCode(65 + revisions.length), date: new Date().toISOString().slice(0, 10), author: useStore.getState().activeUser || '', description: revisions.length ? '' : 'First issue' }] })}>+ Revision</button>
        </section>
    );
};
