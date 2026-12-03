// ============================================================
// AMA — Cybersecurity (IEC 62443), phase 1
//
//   1. Zones and conduits of the machine with their target security
//      level (SL-T) per foundational requirement, decided by a person
//      and recorded with name, date and reason.
//   2. Automatic checks on zones, conduits, Purdue levels and links.
//   3. The IEC 62443-3-3 checklist (company criteria) with the level
//      achieved (SL-A) per FR, and the Machinery Regulation cyber items.
//
// The page proposes and checks; it never sets a level by itself.
// ============================================================
import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, AlertCircle, AlertTriangle, Info, CheckCircle, ChevronDown, ChevronRight, Network, Lock } from 'lucide-react';
import { useStore } from '../lib/store';
import {
    effectiveZones, deriveConduits, networkDevices, securityChecks, systemTarget, checklistResult,
    emptyVector, hasVector, maxVector, PURDUE_LEVELS, rank,
    zoneSlc, conduitSlc, deviceSlc, deviceAssessed, proposeSlt, securityGaps, guessPreset,
    CAPS, CAP_PRESETS, CONSEQUENCES, CONSEQUENCE_SCALE, EXPOSURES, ACTORS, COUNTERMEASURE,
} from '../lib/security';
import { updateZone, updateConduit, setAnswer, setSystemTarget, setDeviceSec } from '../lib/securityActions';
import { REQUIREMENTS_62443_3_3, MACHINERY_REGULATION_CYBER, FR_NAMES, FR_SHORT } from '../lib/iec62443Catalog';
import { CommitInput } from '../components/CommitInput';
import { runCommandWhenReady } from '../lib/commands';
import type { ChecklistStatus, FRVector } from '../types/machine';

const SL_HINT = [
    'SL 0: no specific protection',
    'SL 1: protection against casual or coincidental violation',
    'SL 2: against intentional violation with simple means, low resources, generic skills, low motivation',
    'SL 3: against intentional violation with sophisticated means, moderate resources, IACS-specific skills, moderate motivation',
    'SL 4: against intentional violation with sophisticated means, extended resources, IACS-specific skills, high motivation',
];

const STATUS: { v: ChecklistStatus; label: string }[] = [
    { v: 'yes', label: 'Yes' }, { v: 'no', label: 'No' }, { v: 'check', label: 'To check' }, { v: 'na', label: 'N/A' },
];

/** Seven small selects, one per FR, plus "all to n". */
const VectorEditor: React.FC<{ value?: FRVector; onChange: (v: FRVector) => void; floor?: FRVector }> = ({ value, onChange, floor }) => {
    const v = value && value.length === 7 ? value : emptyVector();
    return (
        <div className="sl-vector">
            {v.map((x, i) => (
                <label key={i} title={`FR${i + 1} ${FR_NAMES[i + 1]}\n${SL_HINT[x]}`}>
                    <span>FR{i + 1}</span>
                    <select value={x} className={`sl-${x} ${floor && x < floor[i] ? 'sl-below' : ''}`} onChange={e => { const n = [...v]; n[i] = Number(e.target.value); onChange(n); }}>
                        {[0, 1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                </label>
            ))}
            <select className="sl-all" value="" title="Set every FR to the same level" onChange={e => e.target.value !== '' && onChange(Array(7).fill(Number(e.target.value)))}>
                <option value="">all…</option>
                {[0, 1, 2, 3, 4].map(n => <option key={n} value={n}>all {n}</option>)}
            </select>
        </div>
    );
};

/** A read-only vector; red where it is below the target. */
const VectorView: React.FC<{ v: FRVector; target?: FRVector; label?: string }> = ({ v, target, label }) => (
    <span className="sl-view" title={label}>
        {label && <span className="sec-hint">{label} </span>}
        {v.map((x, i) => <b key={i} className={target && x < (target[i] || 0) ? 'below' : target && (target[i] || 0) > 0 ? 'ok' : ''} title={`FR${i + 1}`}>{x}</b>)}
    </span>
);

const Stamp: React.FC<{ by?: string; date?: string }> = ({ by, date }) =>
    by || date ? <span className="sec-stamp">{by || '—'}{date ? ` · ${date}` : ''}</span> : null;

export const SecurityPage: React.FC = () => {
    const navigate = useNavigate();
    const assembly = useStore(s => s.assembly);
    const [open, setOpen] = useState<Record<number, boolean>>({});
    const [onlyRequired, setOnlyRequired] = useState(true);
    const [expanded, setExpanded] = useState<string | null>(null);
    const [riskOpen, setRiskOpen] = useState<string | null>(null);

    const zones = useMemo(() => effectiveZones(assembly), [assembly]);
    const devices = useMemo(() => networkDevices(assembly, zones), [assembly, zones]);
    const conduits = useMemo(() => deriveConduits(assembly, zones, devices), [assembly, zones, devices]);
    const findings = useMemo(() => securityChecks(assembly), [assembly]);
    const gaps = useMemo(() => securityGaps(assembly), [assembly]);
    const netRows = useMemo(() => (assembly.sbom || []).filter(r => (r.ipAddress || '').trim() || devices.some(d => d.row.id === r.id)), [assembly.sbom, devices]);
    const target = useMemo(() => systemTarget(assembly), [assembly]);
    const result = useMemo(() => checklistResult(assembly), [assembly]);
    const answers = assembly.security?.answers || {};
    const machinery = assembly.security?.machinery || {};
    const explicitTarget = hasVector(assembly.security?.systemSlt);

    const errors = findings.filter(f => f.level === 'error').length;
    const warnings = findings.filter(f => f.level === 'warning').length;

    return (
        <div className="sec-page">
            <div className="page-header">
                <div>
                    <h1><Shield size={20} style={{ verticalAlign: -3, marginRight: 8, color: 'var(--sky)' }} />Cybersecurity — IEC 62443</h1>
                    <p className="sec-sub">
                        Zones and conduits come from the network topology (Assembly → Topology): give each device a zone there.
                        Here you set the target security level of each zone and conduit, see what the checks question and fill in the 62443-3-3 checklist.
                    </p>
                </div>
                <button className="btn btn-secondary btn-sm" onClick={() => { navigate('/assembly'); runCommandWhenReady('asm:view:topology'); }}>
                    <Network size={13} /> Open topology
                </button>
            </div>

            <div className="dash-kpi-row">
                <div className="dash-kpi"><div className="dash-kpi-num">{zones.length}</div><div className="dash-kpi-label">Zones</div><div className="dash-kpi-sub">{devices.filter(d => !d.zone).length} device(s) on the map without a zone</div></div>
                <div className="dash-kpi"><div className="dash-kpi-num">{conduits.length}</div><div className="dash-kpi-label">Conduits</div><div className="dash-kpi-sub">{conduits.filter(c => !c.allFirewalled).length} without a firewall on every link</div></div>
                <div className="dash-kpi"><div className="dash-kpi-num" style={errors ? { color: 'var(--red)' } : warnings ? { color: 'var(--orange)' } : undefined}>{errors + warnings}</div><div className="dash-kpi-label">Findings</div><div className="dash-kpi-sub">{errors} errors · {warnings} warnings</div></div>
                <div className="dash-kpi"><div className="dash-kpi-num mono" style={{ fontSize: '1.15rem' }}>({target.join(',')})</div><div className="dash-kpi-label">SL-T of the machine</div><div className="dash-kpi-sub">{explicitTarget ? 'set for the machine' : 'highest zone / conduit target'}</div></div>
                <div className="dash-kpi"><div className="dash-kpi-num mono" style={{ fontSize: '1.15rem' }}>({result.map(r => r.sla).join(',')})</div><div className="dash-kpi-label">SL-A from the checklist</div><div className="dash-kpi-sub">{result.filter(r => r.sla < r.slt).length} FR below target</div></div>
            </div>

            {/* ── 1. Zones ── */}
            <section className="card sec-card">
                <div className="card-header"><h3>1 · Zones</h3><span className="sec-hint">Hover an FR for its meaning and the level description.</span></div>
                <div className="card-body">
                    {zones.length === 0 ? <p className="sec-hint">No zones yet. In the topology, select a device and choose "+ New zone…", or add zones in the Zones panel.</p> : (
                        <table className="data-table sec-table">
                            <thead><tr><th style={{ width: 190 }}>Zone</th><th>Devices</th><th style={{ width: 80 }}>Purdue</th><th style={{ width: 330 }}>Target security level (SL-T)</th><th>Reason / basis</th></tr></thead>
                            <tbody>
                                {zones.map(z => {
                                    const ms = devices.filter(d => d.zone?.id === z.id);
                                    const rows = (assembly.sbom || []).filter(r => (r.securityZone || '').trim().toLowerCase() === z.name.trim().toLowerCase());
                                    const levels = [...new Set(ms.map(d => d.level))].sort((a, b) => rank(b) - rank(a));
                                    const zc = zoneSlc(assembly, z, devices, conduits);
                                    const prop = proposeSlt(z.risk);
                                    const r = z.risk || {};
                                    const setRisk = (u: Record<string, any>) => updateZone(z.id, { risk: { ...(z.risk || {}), ...u } });
                                    return (
                                        <React.Fragment key={z.id}>
                                        <tr>
                                            <td><span className="sec-swatch" style={{ background: z.color }} /> <strong>{z.name}</strong>{z.id.startsWith('auto:') && <div className="sec-hint">named in the SBOM</div>}
                                                <div><button className="dash-link" style={{ color: 'var(--sky)', fontWeight: 400, fontSize: '0.74rem' }} onClick={() => setRiskOpen(riskOpen === z.id ? null : z.id)}>{riskOpen === z.id ? '▾' : '▸'} Risk assessment{z.risk ? '' : ' (not done)'}</button></div>
                                            </td>
                                            <td className="sec-devs">{rows.map(r => r.hardware).join(', ') || <span className="sec-hint">none</span>}</td>
                                            <td>{levels.map(l => `L${l}`).join(', ') || '—'}</td>
                                            <td>
                                                <VectorEditor value={z.slt} onChange={v => updateZone(z.id, { slt: v })} /><Stamp by={z.sltBy} date={z.sltDate} />
                                                <div style={{ marginTop: 4 }}><VectorView v={zc.slc} target={z.slt} label="SL-C" />{zc.unassessed.length > 0 && <span className="sec-hint"> · {zc.unassessed.length} device(s) without capabilities</span>}</div>
                                            </td>
                                            <td><CommitInput className="input input-sm" value={z.sltReason} placeholder="e.g. customer URS §4.2, risk assessment RA-012" onCommit={v => updateZone(z.id, { sltReason: v })} /></td>
                                        </tr>
                                        {riskOpen === z.id && (
                                            <tr className="sec-risk-row"><td colSpan={5}>
                                                <div className="sec-risk">
                                                    <div>
                                                        <h4>What happens if the zone is attacked or misused?</h4>
                                                        {CONSEQUENCES.map(c => (
                                                            <label key={c.id} className="sec-risk-line" title={c.hint}>
                                                                <span>{c.label}<small>{c.hint}</small></span>
                                                                <select className="input input-sm" value={(r as any)[c.id] || 0} onChange={e => setRisk({ [c.id]: Number(e.target.value) })}>
                                                                    {CONSEQUENCE_SCALE.map((t, i) => <option key={i} value={i}>{t}</option>)}
                                                                </select>
                                                            </label>
                                                        ))}
                                                    </div>
                                                    <div>
                                                        <h4>How exposed is it?</h4>
                                                        {EXPOSURES.map(x => (
                                                            <label key={x.id} className="sec-risk-check"><input type="checkbox" checked={!!(r as any)[x.id]} onChange={e => setRisk({ [x.id]: e.target.checked })} /> {x.label}</label>
                                                        ))}
                                                        <h4 style={{ marginTop: 10 }}>Who could attack it?</h4>
                                                        <select className="input input-sm" value={r.actor || 0} onChange={e => setRisk({ actor: Number(e.target.value) })}>
                                                            {ACTORS.map((t, i) => <option key={i} value={i}>{t || 'not assessed'}</option>)}
                                                        </select>
                                                    </div>
                                                    <div>
                                                        <h4>Proposed SL-T</h4>
                                                        <div className="sec-prop"><VectorView v={prop.slt} /> <span className="sec-hint">likelihood {prop.likelihood}/5</span></div>
                                                        <ul className="sec-why">{prop.why.map((w, i) => <li key={i}>{w}</li>)}</ul>
                                                        {!prop.complete && <p className="sec-hint" style={{ color: 'var(--orange)' }}>Answer every consequence and the attacker profile for a complete proposal.</p>}
                                                        <button className="btn btn-primary btn-sm" disabled={!hasVector(prop.slt)}
                                                            onClick={() => updateZone(z.id, {
                                                                slt: prop.slt,
                                                                sltReason: `Risk assessment (IEC 62443-3-2 ZCR 5, AMA questionnaire): consequences ${CONSEQUENCES.map(c => `${c.label.toLowerCase()} ${(r as any)[c.id] || '?'}`).join(', ')}; likelihood ${prop.likelihood}/5; attacker ${r.actor || '?'}.`,
                                                            })}>Use as SL-T of the zone</button>
                                                        <p className="sec-hint">A proposal to discuss: you decide the target. The basis is written in the reason, with your name and the date.</p>
                                                    </div>
                                                </div>
                                            </td></tr>
                                        )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
            </section>

            {/* ── 2. Conduits ── */}
            <section className="card sec-card">
                <div className="card-header"><h3>2 · Conduits</h3><span className="sec-hint">Every pair of zones linked in the topology. A cell in red is below the target of one of its zones.</span></div>
                <div className="card-body">
                    {conduits.length === 0 ? <p className="sec-hint">No conduits: no link in the topology joins two different zones.</p> : (
                        <table className="data-table sec-table">
                            <thead><tr><th style={{ width: 230 }}>Conduit</th><th>Links and protocols</th><th style={{ width: 330 }}>Target security level (SL-T)</th><th>Reason / basis</th></tr></thead>
                            <tbody>
                                {conduits.map(c => (
                                    <tr key={c.key}>
                                        <td><span className="sec-swatch" style={{ background: c.a.color }} /> {c.a.name} <span className="sec-hint">↔</span> <span className="sec-swatch" style={{ background: c.b.color }} /> {c.b.name}</td>
                                        <td>
                                            {c.edges.length} link(s): {c.protocols.join(', ')}
                                            <div className="sec-hint">{c.allFirewalled ? 'firewall on every link' : 'not every link has a firewall'} · {c.allEncrypted ? <><Lock size={10} /> encrypted</> : 'not every link is encrypted'}</div>
                                        </td>
                                        <td><VectorEditor value={c.slt} floor={maxVector([c.a.slt, c.b.slt])} onChange={v => updateConduit(c.key, { slt: v })} /><Stamp by={c.sltBy} date={c.sltDate} />
                                            <div style={{ marginTop: 4 }}><VectorView v={conduitSlc(c)} target={c.slt} label="SL-C" /></div></td>
                                        <td><CommitInput className="input input-sm" value={c.sltReason} placeholder="Reason" onCommit={v => updateConduit(c.key, { sltReason: v })} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </section>

            {/* ── 3. Devices: capability levels ── */}
            <section className="card sec-card">
                <div className="card-header"><h3>3 · Devices — what they can do (SL-C)</h3><span className="sec-hint">Tick what each networked device supports (IEC 62443-4-2), or enter the levels of its 62443-4-2 certificate. A preset is a typical starting point for the class: check it against the datasheet.</span></div>
                <div className="card-body" style={{ overflowX: 'auto' }}>
                    {netRows.length === 0 ? <p className="sec-hint">No networked devices (no IP and not on the topology).</p> : (
                        <table className="data-table sec-table sec-caps">
                            <thead><tr><th style={{ minWidth: 170 }}>Device</th><th>Preset</th>{CAPS.map(c => <th key={c.id} title={c.hint} className="cap-h">{c.label}</th>)}<th style={{ minWidth: 150 }}>Certificate SL-C</th><th>SL-C</th></tr></thead>
                            <tbody>
                                {netRows.map(row => {
                                    const caps = row.sec?.caps || {};
                                    const cert = hasVector(row.sec?.cert);
                                    return (
                                        <tr key={row.id} className={deviceAssessed(row) ? '' : 'unassessed'}>
                                            <td><strong>{row.hardware}</strong><div className="sec-hint">{row.securityZone || 'no zone'}{row.ipAddress ? ` · ${row.ipAddress}` : ''}</div></td>
                                            <td>
                                                <select className="input input-sm" value={row.sec?.preset || ''} title="Fill the capabilities typical for the class"
                                                    onChange={e => { const k = e.target.value; if (!k) return setDeviceSec(row.id, { preset: undefined }); setDeviceSec(row.id, { preset: k, caps: Object.fromEntries(CAPS.map(c => [c.id, CAP_PRESETS[k].caps.includes(c.id)])) }); }}>
                                                    <option value="">{guessPreset(row) ? `— (looks like: ${CAP_PRESETS[guessPreset(row)].label})` : '—'}</option>
                                                    {Object.entries(CAP_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
                                                </select>
                                            </td>
                                            {CAPS.map(c => (
                                                <td key={c.id} className="cap-c"><input type="checkbox" disabled={cert} checked={!!caps[c.id]} title={c.hint} onChange={e => setDeviceSec(row.id, { caps: { ...caps, [c.id]: e.target.checked } })} /></td>
                                            ))}
                                            <td>
                                                {cert
                                                    ? <><VectorEditor value={row.sec!.cert} onChange={v => setDeviceSec(row.id, { cert: v })} /><button className="dash-link" style={{ fontWeight: 400, fontSize: '0.7rem' }} onClick={() => setDeviceSec(row.id, { cert: undefined })}>remove certificate</button></>
                                                    : <button className="btn btn-ghost btn-sm" onClick={() => setDeviceSec(row.id, { cert: [1, 1, 1, 1, 1, 1, 1] })}>Has a 62443-4-2 certificate…</button>}
                                            </td>
                                            <td><VectorView v={deviceSlc(row)} /></td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
            </section>

            {/* ── 4. Gaps ── */}
            <section className="card sec-card">
                <div className="card-header"><h3>4 · Target against capability</h3><span className="sec-hint">Where SL-C is below SL-T a countermeasure is needed (IEC 62443-3-2 ZCR 6), in the device, the conduit or as a compensating measure.</span></div>
                <div className="card-body">
                    {gaps.length === 0 ? <p className="sec-hint">Set the SL-T of zones and conduits first.</p> : (
                        <table className="data-table sec-table">
                            <thead><tr><th style={{ width: 230 }}>Zone / conduit</th><th style={{ width: 200 }}>SL-T · SL-C</th><th>What is missing</th></tr></thead>
                            <tbody>
                                {gaps.map((g, i) => (
                                    <tr key={i}>
                                        <td><span className="sec-hint">{g.kind}</span> <strong>{g.name}</strong></td>
                                        <td><VectorView v={g.slt} label="T" /><br /><VectorView v={g.slc} target={g.slt} label="C" /></td>
                                        <td>{g.frs.length === 0 ? <span style={{ color: 'var(--green)' }}>Capability meets the target.</span> : (
                                            <ul className="sec-why">{g.frs.map(f => <li key={f}><strong>FR{f}</strong> ({g.slc[f - 1]} &lt; {g.slt[f - 1]}): {COUNTERMEASURE[f - 1]}</li>)}</ul>
                                        )}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </section>

            {/* ── 5. Checks ── */}
            <section className="card sec-card">
                <div className="card-header"><h3>5 · Checks</h3><span className="sec-hint">What the standard (zones, conduits, Purdue separation) would question. They do not set any level.</span></div>
                <div className="card-body">
                    {findings.length === 0 ? (
                        <div className="dash-qa-ok"><CheckCircle size={32} /><h4>No findings</h4></div>
                    ) : (
                        <div className="dash-qa-list" style={{ maxHeight: 'none' }}>
                            {findings.map((f, i) => {
                                const color = f.level === 'error' ? 'var(--red)' : f.level === 'warning' ? 'var(--orange)' : 'var(--sky)';
                                const Icon = f.level === 'error' ? AlertCircle : f.level === 'warning' ? AlertTriangle : Info;
                                return (
                                    <div key={i} className="dash-qa-item" style={{ borderLeftColor: color }}>
                                        <Icon size={14} style={{ color, flexShrink: 0, marginTop: 1 }} />
                                        <div style={{ minWidth: 0 }}>
                                            <div className="dash-qa-msg">{f.text}</div>
                                            {f.ref && <div className="dash-qa-mod">{f.ref}</div>}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    <details className="sec-purdue">
                        <summary>Purdue levels used in the topology</summary>
                        <table className="data-table"><tbody>{PURDUE_LEVELS.map(l => <tr key={l.level}><td style={{ width: 60 }}><strong>L{l.level}</strong></td><td>{l.name}</td><td className="sec-hint">{l.examples}</td><td style={{ width: 80 }}>{devices.filter(d => d.level === l.level).length} device(s)</td></tr>)}</tbody></table>
                    </details>
                </div>
            </section>

            {/* ── 4. Checklist 62443-3-3 ── */}
            <section className="card sec-card">
                <div className="card-header">
                    <h3>6 · IEC 62443-3-3 system requirements</h3>
                    <label className="dash-toggle"><input type="checkbox" checked={onlyRequired} onChange={e => setOnlyRequired(e.target.checked)} /> only what the target requires</label>
                </div>
                <div className="card-body">
                    <div className="sec-target">
                        <div>
                            <strong>Target of the machine</strong>
                            <div className="sec-hint">{explicitTarget ? 'Set for the whole machine (e.g. from the customer URS).' : 'Taken from the highest zone / conduit target. Set it here to fix it for the machine.'}</div>
                        </div>
                        <VectorEditor value={target} onChange={v => setSystemTarget(v)} />
                        {explicitTarget && <button className="btn btn-ghost btn-sm" onClick={() => setSystemTarget(undefined)}>Use the zones again</button>}
                        <CommitInput className="input input-sm" style={{ flex: 1, minWidth: 200 }} value={assembly.security?.systemSltReason} placeholder="Basis of the target (customer, URS reference)" onCommit={v => setSystemTarget(assembly.security?.systemSlt, v)} />
                    </div>

                    <table className="data-table sec-summary">
                        <thead><tr><th>FR</th><th>Requirement</th><th>SL-T</th><th>SL-A</th><th>Required met</th><th>Open</th></tr></thead>
                        <tbody>
                            {result.map(r => (
                                <tr key={r.fr} className={r.sla < r.slt ? 'below' : ''}>
                                    <td><strong>FR{r.fr}</strong> <span className="sec-hint">{FR_SHORT[r.fr - 1]}</span></td>
                                    <td>{FR_NAMES[r.fr]}</td>
                                    <td className="mono">{r.slt}</td>
                                    <td className="mono"><strong style={{ color: r.sla >= r.slt ? 'var(--green)' : 'var(--orange)' }}>{r.sla}</strong></td>
                                    <td>{r.done} / {r.required}</td>
                                    <td className="sec-hint">{r.open.slice(0, 6).join(', ')}{r.open.length > 6 ? '…' : ''}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <p className="sec-hint">SL-A per FR = the highest level whose requirements are all "Yes" or "N/A" (same rule as the Summary sheet of the checklist, with N/A counted as met).</p>

                    {[1, 2, 3, 4, 5, 6, 7].map(fr => {
                        const reqs = REQUIREMENTS_62443_3_3.filter(r => r.fr === fr && (!onlyRequired || r.sl <= target[fr - 1] || target[fr - 1] === 0));
                        const res = result[fr - 1];
                        const isOpen = open[fr] ?? false;
                        return (
                            <div key={fr} className="sec-fr">
                                <button className="sec-fr-head" onClick={() => setOpen(o => ({ ...o, [fr]: !isOpen }))}>
                                    {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                    <strong>FR{fr} – {FR_NAMES[fr]}</strong>
                                    <span className="sec-hint">SL-T {res.slt} · SL-A {res.sla} · {res.done}/{res.required} required met · {reqs.length} shown</span>
                                </button>
                                {isOpen && (
                                    <table className="data-table sec-req">
                                        <thead><tr><th style={{ width: 110 }}>Id</th><th>Requirement</th><th style={{ width: 50 }}>SL</th><th style={{ width: 100 }}>Met?</th><th style={{ width: '32%' }}>How / evidence</th></tr></thead>
                                        <tbody>
                                            {reqs.map(r => {
                                                const a = answers[r.id];
                                                const needed = r.sl <= res.slt;
                                                return (
                                                    <React.Fragment key={r.id}>
                                                        <tr className={`${needed ? '' : 'not-needed'} st-${a?.status || 'none'}`}>
                                                            <td className="mono">{r.id}</td>
                                                            <td>
                                                                <button className="sec-req-title" onClick={() => setExpanded(expanded === r.id ? null : r.id)}>{r.title}</button>
                                                                {!needed && <span className="sec-hint"> · above the target</span>}
                                                            </td>
                                                            <td className="mono">SL{r.sl}</td>
                                                            <td>
                                                                <select className="input input-sm" value={a?.status || ''} onChange={e => setAnswer('answers', r.id, { status: (e.target.value || 'no') as ChecklistStatus })}>
                                                                    <option value="">—</option>
                                                                    {STATUS.map(s => <option key={s.v} value={s.v}>{s.label}</option>)}
                                                                </select>
                                                            </td>
                                                            <td><CommitInput className="input input-sm" value={a?.note} placeholder="How it is met, or why not" onCommit={v => setAnswer('answers', r.id, { note: v, status: a?.status || 'check' })} /></td>
                                                        </tr>
                                                        {expanded === r.id && (
                                                            <tr className="sec-req-detail"><td /><td colSpan={4}>
                                                                <p><strong>Requisito.</strong> {r.requirement}</p>
                                                                {r.guidance && <p><strong>Principio.</strong> {r.guidance}</p>}
                                                                {r.notes && <p><strong>Note.</strong> {r.notes}</p>}
                                                                {a?.by && <p className="sec-hint">Last answer: {a.by} · {a.date}</p>}
                                                            </td></tr>
                                                        )}
                                                    </React.Fragment>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* ── 5. Machinery Regulation ── */}
            <section className="card sec-card">
                <div className="card-header"><h3>7 · Machinery Regulation (EU) 2023/1230 — protection against corruption</h3></div>
                <div className="card-body">
                    <table className="data-table sec-req">
                        <thead><tr><th>Requirement</th><th style={{ width: 110 }}>Met?</th><th style={{ width: '38%' }}>Notes</th></tr></thead>
                        <tbody>
                            {MACHINERY_REGULATION_CYBER.map(m => {
                                const a = machinery[m.id];
                                return (
                                    <tr key={m.id} className={`st-${a?.status || 'none'}`}>
                                        <td><strong>{m.title}</strong><div className="sec-hint">{m.requirement}{m.notes ? ` — ${m.notes}` : ''}</div></td>
                                        <td>
                                            <select className="input input-sm" value={a?.status || ''} onChange={e => setAnswer('machinery', m.id, { status: (e.target.value || 'no') as ChecklistStatus })}>
                                                <option value="">—</option>
                                                {STATUS.map(s => <option key={s.v} value={s.v}>{s.label}</option>)}
                                            </select>
                                        </td>
                                        <td><CommitInput className="input input-sm" value={a?.note} placeholder="Notes" onCommit={v => setAnswer('machinery', m.id, { note: v, status: a?.status || 'check' })} /></td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
};
