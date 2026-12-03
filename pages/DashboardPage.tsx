// ============================================================
// AMA — Analysis (machine workspace, step 3)
// For the engineer who assembled the machine, in the order the
// questions come: what differs from the code base (not approved),
// where the risk is (DFMEA), is it ready, how big and how long,
// hardware and network. SVG charts, no chart library.
// ============================================================
import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { getAssemblyDFMEA } from '../lib/helpers';
import { blockDeviations, isAdjusted, isMachineOnly, sbomDeviations, blockApproval, sbomApproval, blockKey, blockHash, type Change } from '../lib/deviation';
import { approveDeviation, withdrawApproval } from '../lib/approvalActions';
import { isMitigated, RPN_ATTENTION } from '../lib/dfmeaGuide';
import { effectiveZones, deriveConduits, securityChecks, systemTarget, checklistResult } from '../lib/security';
import type { AssemblyNode, EntityLevel, BlockBase } from '../types/machine';
import {
    Shield, Cpu, AlertTriangle, Activity, Clock, GitCompare, HardDrive,
    CheckCircle, AlertCircle, Info, Layers, Network, Recycle, Gauge, ArrowUpRight
} from 'lucide-react';

// ─── Chart primitives ───────────────────────────────────────
interface Seg { label: string; value: number; color: string }

const Donut: React.FC<{ segments: Seg[]; size?: number; thickness?: number; centerValue?: React.ReactNode; centerLabel?: string }> =
    ({ segments, size = 132, thickness = 16, centerValue, centerLabel }) => {
        const total = segments.reduce((s, x) => s + x.value, 0);
        const r = (size - thickness) / 2;
        const c = size / 2;
        const circ = 2 * Math.PI * r;
        let offset = 0;
        return (
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ flexShrink: 0 }}>
                <circle cx={c} cy={c} r={r} fill="none" stroke="var(--border)" strokeWidth={thickness} />
                {total > 0 && segments.filter(s => s.value > 0).map((s, i) => {
                    const dash = (s.value / total) * circ;
                    const el = (
                        <circle key={i} cx={c} cy={c} r={r} fill="none" stroke={s.color} strokeWidth={thickness}
                            strokeDasharray={`${dash} ${circ - dash}`} strokeDashoffset={-offset}
                            transform={`rotate(-90 ${c} ${c})`} />
                    );
                    offset += dash;
                    return el;
                })}
                {centerValue !== undefined && (
                    <text x={c} y={c} textAnchor="middle" dominantBaseline="central"
                        fontSize={size * 0.26} fontWeight={300} fill="var(--text)" fontFamily="Inter">{centerValue}</text>
                )}
                {centerLabel && (
                    <text x={c} y={c + size * 0.18} textAnchor="middle" dominantBaseline="central"
                        fontSize={size * 0.075} fill="var(--text-muted)" fontFamily="Inter"
                        letterSpacing="1.5">{centerLabel.toUpperCase()}</text>
                )}
            </svg>
        );
    };

const Legend: React.FC<{ segments: Seg[] }> = ({ segments }) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        {segments.map((s, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: s.color, flexShrink: 0 }} />
                <span style={{ color: 'var(--text-secondary)', flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.label}</span>
                <span style={{ color: 'var(--text)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{s.value}</span>
            </div>
        ))}
    </div>
);

const ChartCard: React.FC<{ title: string; icon: React.ReactNode; children: React.ReactNode; right?: React.ReactNode }> =
    ({ title, icon, children, right }) => (
        <div className="card dash-chart-card">
            <div className="dash-chart-head">
                <span className="dash-chart-title">{icon} {title}</span>
                {right}
            </div>
            <div className="dash-chart-body">{children}</div>
        </div>
    );

const DashboardPage: React.FC = () => {
    const navigate = useNavigate();
    const library = useStore(s => s.library);
    const units = useStore(s => s.units);
    const equipmentModules = useStore(s => s.equipmentModules);
    const controlModules = useStore(s => s.controlModules);
    const assembly = useStore(s => s.assembly);
    const codebase = useStore(s => s.codebase);
    const [dfmeaOpenOnly, setDfmeaOpenOnly] = useState(true);

    const all = useMemo<BlockBase[]>(() => [...units, ...equipmentModules, ...controlModules, ...library], [units, equipmentModules, controlModules, library]);
    const byId = useMemo(() => new Map(all.map(e => [e.id, e])), [all]);
    const findEntity = (id: string): BlockBase | null => byId.get(id) || null;
    const openBlock = (e: { id: string; level: string } | null | undefined, tab = 'info', focus: string | null = null) => {
        if (!e) return;
        useStore.setState({ archTab: e.level as any, selectedNodeId: e.id, selectedTab: tab as any, focusItem: focus });
        navigate('/');
    };

    const activeNodes = useMemo(() => {
        const nodes: AssemblyNode[] = [];
        const traverse = (tn: AssemblyNode[]) => { for (const n of tn) { nodes.push(n); traverse(n.children); } };
        traverse(assembly.tree);
        return nodes;
    }, [assembly.tree]);

    // Blocks the machine uses: the tree plus the function blocks they are assigned
    const used = useMemo(() => {
        const ids = new Set<string>();
        for (const n of activeNodes) {
            ids.add(n.refId);
            for (const fb of ((byId.get(n.refId) as any)?.assignedFBs || [])) ids.add(fb);
        }
        return [...ids].map(id => byId.get(id)).filter(Boolean) as BlockBase[];
    }, [activeNodes, byId]);
    const usedIds = useMemo(() => new Set(used.map(e => e.id)), [used]);

    const counts = useMemo(() => {
        const c = { UN: 0, EM: 0, CM: 0, FB: 0 } as Record<EntityLevel, number>;
        activeNodes.forEach(n => { c[n.level] = (c[n.level] || 0) + 1; });
        return c;
    }, [activeNodes]);

    // I/O and alarms: per instance (six heads = six times the I/O)
    const ioCounts = useMemo(() => {
        let di = 0, do_ = 0, ai = 0, ao = 0;
        activeNodes.forEach(n => {
            findEntity(n.refId)?.io?.forEach(io => {
                const t = String(io.signalType).toUpperCase();
                if (t === 'DI') di++; else if (t === 'DO') do_++; else if (t === 'AI') ai++; else if (t === 'AO') ao++;
            });
        });
        return { di, do_, ai, ao, total: di + do_ + ai + ao };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeNodes, byId]);

    const alarmCounts = useMemo(() => {
        let fault = 0, alarm = 0, warning = 0, safety = 0;
        activeNodes.forEach(n => {
            findEntity(n.refId)?.alarms?.forEach(a => {
                if (a.level === 'Fault') fault++; else if (a.level === 'Alarm') alarm++;
                else if (a.level === 'Warning') warning++; else if (a.level === 'Safety') safety++;
            });
        });
        return { fault, alarm, warning, safety, total: fault + alarm + warning + safety };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeNodes, byId]);

    // ── 1. Deviations from the code base (not approved) ──
    const deviations = useMemo(() => {
        const blocks = all
            .filter(e => isAdjusted(e) || isMachineOnly(e))
            .map(e => ({ e, used: usedIds.has(e.id), machineOnly: isMachineOnly(e), changes: isMachineOnly(e) ? [] as Change[] : blockDeviations(e), approval: blockApproval(assembly, e) }))
            .sort((a, b) => Number(b.used) - Number(a.used) || a.e.level.localeCompare(b.e.level) || a.e.name.localeCompare(b.e.name));
        const sbom = sbomDeviations(assembly.sbom || [], assembly.sbomRemoved || []).map(d => ({ ...d, approval: sbomApproval(assembly, d) }));
        const open = blocks.filter(b => !b.approval).length + sbom.filter(d => !d.approval).length;
        return { blocks, sbom, total: blocks.length + sbom.length, open };
    }, [all, usedIds, assembly]);

    // ── 2. DFMEA of the machine ──
    const dfmeaEntries = useMemo(
        () => getAssemblyDFMEA({ units, equipmentModules, controlModules, library, assembly }),
        [units, equipmentModules, controlModules, library, assembly]
    );
    const dfmeaProfile = useMemo(() => {
        let crit = 0, high = 0, med = 0, low = 0, open = 0;
        dfmeaEntries.forEach(d => {
            if (d.rpn >= 200) crit++; else if (d.rpn >= 100) high++; else if (d.rpn >= 50) med++; else low++;
            if (d.rpn >= RPN_ATTENTION && !isMitigated(d)) open++;
        });
        return { crit, high, med, low, open, total: dfmeaEntries.length };
    }, [dfmeaEntries]);
    const dfmeaShown = dfmeaOpenOnly ? dfmeaEntries.filter(d => !isMitigated(d)) : dfmeaEntries;
    const blocksWithoutDfmea = used.filter(e => (e.level === 'CM' || e.level === 'FB') && (e.dfmea || []).length === 0);

    // ── 3. Readiness (QA checkout) ──
    const gaps = useMemo(() => {
        const issues: { level: 'error' | 'warning' | 'info'; message: string; module: string; entity?: BlockBase; tab?: string }[] = [];
        used.forEach(e => {
            const m = `${e.level}: ${e.name}`;
            if (!e.description?.trim()) issues.push({ level: 'warning', message: 'No description: the FDS has nothing to say about this block.', module: m, entity: e, tab: 'info' });
            if (!e.code || e.code.trim().length === 0) issues.push({ level: 'warning', message: 'No PLC code yet.', module: m, entity: e, tab: 'code' });
            e.alarms?.forEach(a => { if (!a.triggerVariable?.trim()) issues.push({ level: 'error', message: `Alarm '${a.alarmId}' has no trigger variable.`, module: m, entity: e, tab: 'alarms' }); });
            e.io?.forEach(io => { if (!io.variable?.trim()) issues.push({ level: 'error', message: `I/O signal '${io.signalId}' has no software variable.`, module: m, entity: e, tab: 'io' }); });
        });
        const ipMap: Record<string, string[]> = {};
        (assembly.sbom || []).forEach(item => {
            const ip = (item.ipAddress || '').trim();
            if (ip && ip !== '—') { ipMap[ip] = ipMap[ip] || []; ipMap[ip].push(item.hardware || 'Device'); }
        });
        Object.entries(ipMap).forEach(([ip, d]) => { if (d.length > 1) issues.push({ level: 'error', message: `IP conflict ${ip} (${d.join(', ')}).`, module: 'Network / SBOM' }); });
        const prio = { error: 0, warning: 1, info: 2 };
        return issues.sort((a, b) => prio[a.level] - prio[b.level]);
    }, [used, assembly.sbom]);
    const errorGaps = gaps.filter(g => g.level === 'error').length;
    const warnGaps = gaps.filter(g => g.level === 'warning').length;
    const readiness = activeNodes.length === 0 ? 0 : Math.max(0, Math.round(100 - errorGaps * 8 - warnGaps * 3 - dfmeaProfile.open * 4));

    // ── 4. Effort and reuse ──
    const effort = useMemo(() => {
        let plc = 0, hmi = 0, comm = 0;
        const rows = used.map(e => {
            const t = (e as any).devTimes || {};
            const r = { e, plc: Number(t.plcHours) || 0, hmi: Number(t.hmiHours) || 0, comm: Number(t.commissioningHours) || 0 };
            plc += r.plc; hmi += r.hmi; comm += r.comm;
            return r;
        }).filter(r => r.plc + r.hmi + r.comm > 0).sort((a, b) => (b.plc + b.hmi + b.comm) - (a.plc + a.hmi + a.comm)).slice(0, 7);
        return { plc, hmi, comm, total: plc + hmi + comm, rows };
    }, [used]);
    const reuse = useMemo(() => {
        const inst = new Map<string, number>();
        activeNodes.forEach(n => inst.set(n.refId, (inst.get(n.refId) || 0) + 1));
        const reused = [...inst.values()].filter(c => c > 1).length;
        const fromCodebase = used.filter(e => e.origin === 'codebase' && !isAdjusted(e)).length;
        return {
            reuseRate: inst.size ? Math.round((reused / inst.size) * 100) : 0,
            unique: inst.size, instances: activeNodes.length,
            standardRate: used.length ? Math.round((fromCodebase / used.length) * 100) : 0, fromCodebase,
        };
    }, [activeNodes, used]);

    // ── 5. Hardware and network ──
    const hw = useMemo(() => {
        const sbom = assembly.sbom || [];
        const byType: Record<string, number> = {};
        sbom.forEach(r => { const t = r.type || 'Hardware'; byType[t] = (byType[t] || 0) + (r.quantity || 0); });
        const edges = assembly.networkEdges || [];
        return {
            rows: sbom.length, byType,
            withIp: sbom.filter(r => (r.ipAddress || '').trim()).length,
            noZone: sbom.filter(r => (r.ipAddress || '').trim() && !(r.securityZone || '').trim()).length,
            links: edges.length,
            noProtocol: edges.filter((e: any) => !e.protocol).length,
            plain: edges.filter((e: any) => e.protocol && !e.isEncrypted && !e.isFirewalled).length,
        };
    }, [assembly.sbom, assembly.networkEdges]);

    // ── 6. Cybersecurity (IEC 62443) summary ──
    const sec = useMemo(() => {
        const zones = effectiveZones(assembly);
        const f = securityChecks(assembly);
        return {
            zones: zones.length, conduits: deriveConduits(assembly, zones).length,
            errors: f.filter(x => x.level === 'error').length, warnings: f.filter(x => x.level === 'warning').length,
            slt: systemTarget(assembly), sla: checklistResult(assembly).map(r => r.sla),
        };
    }, [assembly]);

    const hasAssembly = assembly.tree.length > 0;

    const ioSegs: Seg[] = [
        { label: 'Digital inputs (DI)', value: ioCounts.di, color: 'var(--un-color)' },
        { label: 'Digital outputs (DO)', value: ioCounts.do_, color: 'var(--em-color)' },
        { label: 'Analog inputs (AI)', value: ioCounts.ai, color: 'var(--cm-color)' },
        { label: 'Analog outputs (AO)', value: ioCounts.ao, color: 'var(--fb-color)' },
    ];
    const alarmSegs: Seg[] = [
        { label: 'Fault', value: alarmCounts.fault, color: 'var(--red)' },
        { label: 'Alarm', value: alarmCounts.alarm, color: 'var(--orange)' },
        { label: 'Warning', value: alarmCounts.warning, color: 'var(--yellow)' },
        { label: 'Safety', value: alarmCounts.safety, color: 'var(--sky)' },
    ];
    const riskSegs: Seg[] = [
        { label: 'Critical (RPN ≥ 200)', value: dfmeaProfile.crit, color: 'var(--red)' },
        { label: 'High (100–199)', value: dfmeaProfile.high, color: 'var(--orange)' },
        { label: 'Medium (50–99)', value: dfmeaProfile.med, color: 'var(--yellow)' },
        { label: 'Low (< 50)', value: dfmeaProfile.low, color: 'var(--em-color)' },
    ];
    const effortMax = Math.max(...effort.rows.map(r => r.plc + r.hmi + r.comm), 1);
    const rpnColor = (rpn: number) => rpn >= 200 ? 'var(--red)' : rpn >= 100 ? 'var(--orange)' : rpn >= 50 ? 'var(--yellow)' : 'var(--em-color)';
    const readyColor = readiness >= 80 ? 'var(--em-color)' : readiness >= 50 ? 'var(--yellow)' : 'var(--red)';

    return (
        <div className="dash-page">
            <div className="page-header">
                <div>
                    <h1>Analysis</h1>
                    <p style={{ color: 'var(--text-secondary)', marginTop: 2, fontSize: '0.85rem' }}>
                        {assembly.name} v{assembly.version}
                        {codebase ? <> · code base <strong>{codebase.name}</strong> v{codebase.version}{codebase.commit ? ` (${String(codebase.commit).slice(0, 7)})` : ''}</> : ' · no code base linked'}
                    </p>
                </div>
            </div>

            {!hasAssembly ? (
                <div className="card" style={{ padding: 48, textAlign: 'center', border: '1px dashed var(--border)' }}>
                    <Network size={44} style={{ opacity: 0.25, marginBottom: 14 }} />
                    <h3 style={{ marginBottom: 6 }}>Nothing assembled yet</h3>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', maxWidth: 460, margin: '0 auto' }}>
                        Put the blocks of the machine in the Assembly tree: this page then shows what differs from the code base, the risks, readiness, effort and hardware.
                    </p>
                </div>
            ) : (
                <>
                    {/* ── KPI strip ── */}
                    <div className="dash-kpi-row">
                        <a className="dash-kpi" href="#dash-dev">
                            <div className="dash-kpi-icon" style={{ color: deviations.open ? 'var(--orange)' : 'var(--em-color)' }}><GitCompare size={18} /></div>
                            <div className="dash-kpi-num" style={deviations.open ? { color: 'var(--orange)' } : undefined}>{deviations.open}</div>
                            <div className="dash-kpi-label">Not approved</div>
                            <div className="dash-kpi-sub">{deviations.total} change(s) from the code base · {deviations.total - deviations.open} approved</div>
                        </a>
                        <a className="dash-kpi" href="#dash-dfmea">
                            <div className="dash-kpi-icon" style={{ color: dfmeaProfile.open ? 'var(--red)' : 'var(--em-color)' }}><Shield size={18} /></div>
                            <div className="dash-kpi-num">{dfmeaProfile.open}</div>
                            <div className="dash-kpi-label">Open risks (RPN ≥ {RPN_ATTENTION})</div>
                            <div className="dash-kpi-sub">{dfmeaProfile.total} failure modes · {dfmeaProfile.crit} critical</div>
                        </a>
                        <a className="dash-kpi" href="#dash-qa">
                            <div className="dash-kpi-icon" style={{ color: readyColor }}><Gauge size={18} /></div>
                            <div className="dash-kpi-num">{readiness}<span className="dash-kpi-unit">%</span></div>
                            <div className="dash-kpi-label">Readiness</div>
                            <div className="dash-kpi-sub">{errorGaps} errors · {warnGaps} warnings</div>
                        </a>
                        <div className="dash-kpi">
                            <div className="dash-kpi-icon" style={{ color: 'var(--un-color)' }}><Layers size={18} /></div>
                            <div className="dash-kpi-num">{activeNodes.length}</div>
                            <div className="dash-kpi-label">Blocks in the tree</div>
                            <div className="dash-kpi-sub">{counts.UN} UN · {counts.EM} EM · {counts.CM} CM · {counts.FB} FB</div>
                        </div>
                        <div className="dash-kpi">
                            <div className="dash-kpi-icon" style={{ color: 'var(--em-color)' }}><Activity size={18} /></div>
                            <div className="dash-kpi-num">{ioCounts.total}</div>
                            <div className="dash-kpi-label">I/O points</div>
                            <div className="dash-kpi-sub">{ioCounts.di} DI · {ioCounts.do_} DO · {ioCounts.ai} AI · {ioCounts.ao} AO</div>
                        </div>
                        <div className="dash-kpi">
                            <div className="dash-kpi-icon" style={{ color: 'var(--sky)' }}><Clock size={18} /></div>
                            <div className="dash-kpi-num">{effort.total}<span className="dash-kpi-unit">h</span></div>
                            <div className="dash-kpi-label">Estimated effort</div>
                            <div className="dash-kpi-sub">{effort.plc} PLC · {effort.hmi} HMI · {effort.comm} commissioning</div>
                        </div>
                    </div>

                    {/* ── 1. Deviations ── */}
                    <div className="dash-grid-1" id="dash-dev">
                        <ChartCard title="Differences from the code base" icon={<GitCompare size={15} />}
                            right={<span className={`badge ${deviations.open ? 'badge-deviation' : 'badge-un'}`}>{deviations.open ? `${deviations.open} to approve` : deviations.total ? 'all approved' : 'none'}</span>}>
                            {deviations.total === 0 ? (
                                <div className="dash-qa-ok">
                                    <CheckCircle size={36} />
                                    <h4>{codebase ? 'This machine is the code base, unchanged' : 'No code base linked'}</h4>
                                    <p>{codebase ? 'Every block and SBOM row is as the code base has it.' : 'Link a code base (step 1) to see what this machine changes.'}</p>
                                </div>
                            ) : (
                                <div className="dash-dev-list">
                                    <p className="dash-hint" style={{ margin: 0 }}>Approve each change here or in the block (Open). An approval records who, when and why; if the block changes again it needs a new one.</p>
                                    {deviations.blocks.map(({ e, used: u, machineOnly, changes, approval }) => (
                                        <div key={e.id} className={`dash-dev-item ${approval ? 'approved' : ''}`}>
                                            <div className="dash-dev-head">
                                                <span className={`badge badge-${e.level.toLowerCase()}`} style={{ fontSize: '0.6rem', padding: '1px 5px' }}>{e.level}</span>
                                                <button className="dash-link" onClick={() => openBlock(e)}>{e.name} <ArrowUpRight size={12} /></button>
                                                <span className="badge badge-deviation" style={{ fontSize: '0.6rem', padding: '1px 6px' }}>{machineOnly ? 'only on this machine' : `${changes.length} change(s)`}</span>
                                                {!u && <span className="dash-muted">not used in the tree</span>}
                                                <span style={{ flex: 1 }} />
                                                {approval
                                                    ? <span className="dash-muted"><span className="badge badge-approved" style={{ fontSize: '0.6rem', padding: '1px 6px' }}>approved</span> {approval.by} · {approval.date} · {approval.reason} <button className="dash-link" style={{ fontWeight: 400, fontSize: '0.72rem' }} onClick={() => withdrawApproval(blockKey(e))}>withdraw</button></span>
                                                    : <button className="btn btn-secondary btn-sm" onClick={() => approveDeviation(blockKey(e), blockHash(e), e.name)}>Approve</button>}
                                            </div>
                                            {changes.length > 0 && (
                                                <ul className="deviation-list">
                                                    {changes.slice(0, 5).map((c, i) => <li key={i} className={`dev-${c.kind}`}>{c.text}</li>)}
                                                    {changes.length > 5 && <li>… and {changes.length - 5} more</li>}
                                                </ul>
                                            )}
                                        </div>
                                    ))}
                                    {deviations.sbom.length > 0 && (
                                        <div className="dash-dev-item">
                                            <div className="dash-dev-head"><HardDrive size={13} /> <strong>SBOM</strong> <span className="badge badge-deviation" style={{ fontSize: '0.6rem', padding: '1px 6px' }}>{deviations.sbom.filter(d => !d.approval).length} of {deviations.sbom.length} row(s) to approve</span></div>
                                            <ul className="deviation-list">
                                                {deviations.sbom.map((c, i) => (
                                                    <li key={i} className={`dev-${c.kind}`}>
                                                        {c.text}{' '}
                                                        {c.approval
                                                            ? <span className="dash-muted"><span className="badge badge-approved" style={{ fontSize: '0.58rem', padding: '0 5px' }}>approved</span> {c.approval.by} · {c.approval.reason} <button className="dash-link" style={{ fontWeight: 400, fontSize: '0.72rem' }} onClick={() => withdrawApproval(c.key)}>withdraw</button></span>
                                                            : <button className="dash-link" style={{ color: 'var(--sky)', fontSize: '0.75rem' }} onClick={() => approveDeviation(c.key, c.hash, c.text)}>approve</button>}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                </div>
                            )}
                        </ChartCard>
                    </div>

                    {/* ── 2. DFMEA ── */}
                    <div className="dash-grid-2 dash-grid-2-wide" id="dash-dfmea">
                        <ChartCard title="DFMEA risk profile" icon={<Shield size={15} />}>
                            <div className="dash-donut-row">
                                <Donut segments={riskSegs} centerValue={dfmeaProfile.total} centerLabel="failures" />
                                <Legend segments={riskSegs} />
                            </div>
                            {blocksWithoutDfmea.length > 0 && (
                                <p className="dash-hint" style={{ marginTop: 12 }}>
                                    {blocksWithoutDfmea.length} CM / FB used without any DFMEA: {blocksWithoutDfmea.slice(0, 5).map(b => b.name).join(', ')}{blocksWithoutDfmea.length > 5 ? '…' : ''}
                                </p>
                            )}
                        </ChartCard>
                        <ChartCard title="Failure modes of this machine" icon={<AlertTriangle size={15} />}
                            right={<label className="dash-toggle"><input type="checkbox" checked={dfmeaOpenOnly} onChange={e => setDfmeaOpenOnly(e.target.checked)} /> only not implemented</label>}>
                            {dfmeaEntries.length === 0 ? (
                                <p className="dash-hint">No DFMEA in the blocks used on this machine. Add failure modes in the blocks (Open to edit → DFMEA).</p>
                            ) : dfmeaShown.length === 0 ? (
                                <p className="dash-hint">Every failure mode is implemented or verified.</p>
                            ) : (
                                <div className="dash-table-wrap">
                                    <table className="data-table dash-dfmea-table">
                                        <thead><tr><th>RPN</th><th>Failure mode</th><th>Where</th><th>S·O·D</th><th>Status</th></tr></thead>
                                        <tbody>
                                            {dfmeaShown.slice(0, 40).map((d, i) => (
                                                <tr key={`${d.entityId}-${d.id}-${i}`} onClick={() => openBlock(byId.get(d.entityId), 'dfmea', d.id)} style={{ cursor: 'pointer' }} title="Open this failure mode">
                                                    <td><strong style={{ color: rpnColor(d.rpn) }}>{d.rpn}</strong></td>
                                                    <td><div>{d.failureMode}</div><div className="dash-muted">{d.effect}</div></td>
                                                    <td className="dash-muted">{d.context}</td>
                                                    <td className="mono">{d.severity}·{d.occurrence}·{d.detection}</td>
                                                    <td>{d.status}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                    {dfmeaShown.length > 40 && <p className="dash-hint">… {dfmeaShown.length - 40} more (CSV DFMEA in Verify and export)</p>}
                                </div>
                            )}
                        </ChartCard>
                    </div>

                    {/* ── 3. Readiness ── */}
                    <div className="dash-grid-1" id="dash-qa">
                        <ChartCard title="Readiness checks" icon={<Gauge size={15} />}
                            right={<span className={`badge ${errorGaps > 0 ? 'badge-error' : gaps.length > 0 ? 'badge-warning' : 'badge-un'}`}>{gaps.length} findings</span>}>
                            {gaps.length === 0 ? (
                                <div className="dash-qa-ok">
                                    <CheckCircle size={36} />
                                    <h4>All blocks pass the checks</h4>
                                    <p>Descriptions, code, alarm triggers, I/O mapping and IP addresses are in order.</p>
                                </div>
                            ) : (
                                <div className="dash-qa-list">
                                    {gaps.slice(0, 60).map((g, i) => {
                                        const color = g.level === 'error' ? 'var(--red)' : g.level === 'warning' ? 'var(--orange)' : 'var(--sky)';
                                        const Icon = g.level === 'error' ? AlertCircle : g.level === 'warning' ? AlertTriangle : Info;
                                        return (
                                            <div className={`dash-qa-item ${g.entity ? 'clickable' : ''}`} key={i} style={{ borderLeftColor: color }}
                                                onClick={() => g.entity && openBlock(g.entity, g.tab)}>
                                                <Icon size={14} style={{ color, flexShrink: 0, marginTop: 1 }} />
                                                <div style={{ minWidth: 0 }}>
                                                    <div className="dash-qa-msg">{g.message}</div>
                                                    <div className="dash-qa-mod">{g.module}</div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </ChartCard>
                    </div>

                    {/* ── Cybersecurity ── */}
                    <div className="dash-grid-1">
                        <ChartCard title="Cybersecurity — IEC 62443" icon={<Shield size={15} />}
                            right={<button className="btn btn-secondary btn-sm" onClick={() => navigate('/security')}>Open <ArrowUpRight size={12} /></button>}>
                            <div className="dash-stat-grid">
                                <div><b>{sec.zones}</b><span>zones</span></div>
                                <div><b>{sec.conduits}</b><span>conduits</span></div>
                                <div><b style={sec.errors ? { color: 'var(--red)' } : undefined}>{sec.errors}</b><span>errors in the checks</span></div>
                                <div><b style={sec.warnings ? { color: 'var(--orange)' } : undefined}>{sec.warnings}</b><span>warnings</span></div>
                                <div><b className="mono" style={{ fontSize: '1.1rem' }}>({sec.slt.join(',')})</b><span>SL-T per FR</span></div>
                                <div><b className="mono" style={{ fontSize: '1.1rem' }}>({sec.sla.join(',')})</b><span>SL-A from the checklist</span></div>
                            </div>
                        </ChartCard>
                    </div>

                    {/* ── 4. Size, effort, standardization ── */}
                    <div className="dash-grid-3">
                        <ChartCard title="I/O distribution" icon={<Activity size={15} />}>
                            <div className="dash-donut-row">
                                <Donut segments={ioSegs} centerValue={ioCounts.total} centerLabel="points" />
                                <Legend segments={ioSegs} />
                            </div>
                        </ChartCard>
                        <ChartCard title="Alarms by severity" icon={<AlertTriangle size={15} />}>
                            <div className="dash-donut-row">
                                <Donut segments={alarmSegs} centerValue={alarmCounts.total} centerLabel="alarms" />
                                <Legend segments={alarmSegs} />
                            </div>
                        </ChartCard>
                        <ChartCard title="Standardization" icon={<Recycle size={15} />}>
                            <div className="dash-stat-pair">
                                <div><b>{reuse.standardRate}%</b><span>of the blocks used are the code base unchanged ({reuse.fromCodebase}/{used.length})</span></div>
                                <div><b>{reuse.reuseRate}%</b><span>of the blocks are used more than once ({reuse.unique} blocks → {reuse.instances} uses)</span></div>
                            </div>
                        </ChartCard>
                    </div>

                    <div className="dash-grid-2">
                        <ChartCard title="Estimated development effort" icon={<Clock size={15} />}
                            right={<span className="dash-chart-total">{effort.total} h</span>}>
                            {effort.rows.length === 0 ? <p className="dash-hint">No development times in the blocks used (block → Info → development times).</p> : (
                                <>
                                    <div className="dash-bars">
                                        {effort.rows.map((r, i) => {
                                            const t = r.plc + r.hmi + r.comm;
                                            return (
                                                <div className="dash-bar-row" key={i}>
                                                    <span className="dash-bar-label" title={r.e.name}>{r.e.name}</span>
                                                    <div className="dash-bar-track" style={{ display: 'flex' }}>
                                                        <div className="dash-bar-seg" style={{ width: `${(r.plc / effortMax) * 100}%`, background: 'var(--sky)' }} />
                                                        <div className="dash-bar-seg" style={{ width: `${(r.hmi / effortMax) * 100}%`, background: 'var(--purple)' }} />
                                                        <div className="dash-bar-seg" style={{ width: `${(r.comm / effortMax) * 100}%`, background: 'var(--em-color)' }} />
                                                    </div>
                                                    <span className="dash-bar-val">{t} h</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <div className="dash-stack-legend" style={{ marginTop: 10 }}>
                                        <span><i style={{ background: 'var(--sky)' }} /> PLC</span>
                                        <span><i style={{ background: 'var(--purple)' }} /> HMI</span>
                                        <span><i style={{ background: 'var(--em-color)' }} /> Commissioning</span>
                                    </div>
                                </>
                            )}
                        </ChartCard>
                        <ChartCard title="Hardware and network" icon={<Cpu size={15} />}
                            right={<span className="dash-chart-total">{hw.rows} SBOM rows</span>}>
                            <div className="dash-stat-grid">
                                {Object.entries(hw.byType).map(([t, n]) => <div key={t}><b>{n}</b><span>{t}</span></div>)}
                                <div><b>{hw.withIp}</b><span>devices with an IP</span></div>
                                <div><b>{hw.links}</b><span>network links</span></div>
                            </div>
                            {(hw.noZone > 0 || hw.noProtocol > 0 || hw.plain > 0) && (
                                <ul className="dash-warn-list">
                                    {hw.noZone > 0 && <li>{hw.noZone} networked device(s) with no security zone (IEC 62443 / CRA)</li>}
                                    {hw.noProtocol > 0 && <li>{hw.noProtocol} link(s) with no protocol set</li>}
                                    {hw.plain > 0 && <li>{hw.plain} link(s) neither encrypted nor behind a firewall</li>}
                                </ul>
                            )}
                        </ChartCard>
                    </div>
                </>
            )}
        </div>
    );
};

export default DashboardPage;
