// ============================================================
// AMA — Functional Design Specification (FDS)
//
// Written for the person who writes the machine manual: what the
// machine does and how, section by section, in the order of the
// machine itself (ISA-88: Unit → Equipment module → Control module).
// The description of each block is the heart of the document; tables
// (alarms, signals, components) support it. What this machine changes
// against the code base is marked "not approved" where it appears and
// listed again in its own chapter.
//
// One document model, two renderings: HTML (to open, print, or paste
// into Word) and Markdown (kept in Git with the project).
// Pure functions: no store, no UI.
// ============================================================
import type { AssemblyNode, AssemblyProject, BlockBase, CodebaseInfo, HardwareItem } from '../types/machine';
import type { EntityDB } from './helpers';
import { machineUsesGamp } from './gamp';
import { blockDeviations, isAdjusted, isMachineOnly, sbomDeviations, blockApproval, sbomApproval } from './deviation';
import { effectiveZones, networkDevices, deriveConduits, securityChecks, systemTarget, checklistResult, hasVector, rank, zoneSlc, conduitSlc, securityGaps, deviceSlc, deviceAssessed, COUNTERMEASURE } from './security';
import { FR_NAMES, REQUIREMENTS_62443_3_3, MACHINERY_REGULATION_CYBER } from './iec62443Catalog';

type Block =
    | { t: 'h'; level: 1 | 2 | 3 | 4; text: string; num?: string; id?: string; flag?: string }
    | { t: 'p'; text: string; cls?: 'missing' | 'muted' | 'lead' }
    | { t: 'kv'; rows: [string, string][] }
    | { t: 'table'; head: string[]; rows: string[][]; cls?: string }
    | { t: 'list'; items: string[]; cls?: 'deviation' }
    | { t: 'note'; kind: 'deviation' | 'info'; title: string; items?: string[] }
    | { t: 'tree'; lines: { depth: number; text: string; flag?: string }[] }
    | { t: 'risk'; title: string; rows: { rpn: number; cells: string[] }[]; head: string[]; foot?: string }
    | { t: 'pagebreak' };

export interface FdsOptions { codebase?: CodebaseInfo | null; author?: string; date?: Date }

export const GAMP_CATEGORY: Record<number, string> = {
    1: 'Category 1 – Infrastructure software (operating systems, firmware, network software)',
    3: 'Category 3 – Non-configured product (used as supplied)',
    4: 'Category 4 – Configured product (standard software configured for the process)',
    5: 'Category 5 – Custom application (software written for this purpose)',
};
/** A first guess when the block has no category: PLC code written by us is custom (5); a block with no code is configuration (4). */
export const suggestGampCategory = (e: BlockBase): number => (e.code?.trim() ? 5 : 4);
const catOf = (e: BlockBase) => e.gamp?.category || suggestGampCategory(e);
const ANSWER: Record<string, string> = { yes: 'Yes', no: 'No', check: 'To check', na: 'N/A' };

const LEVEL_NAME: Record<string, string> = { UN: 'Unit', EM: 'Equipment module', CM: 'Control module', FB: 'Function block' };
const NOT_APPROVED = 'NOT APPROVED';

const firstSentence = (s: string) => {
    const t = (s || '').replace(/\s+/g, ' ').trim();
    const m = t.match(/^(.{20,200}?[.!?])(\s|$)/);
    return m ? m[1] : t.slice(0, 160) + (t.length > 160 ? '…' : '');
};

/** Builds the document. */
export function buildFds(assembly: AssemblyProject, db: EntityDB, opt: FdsOptions = {}): { title: string; blocks: Block[] } {
    const out: Block[] = [];
    const all: BlockBase[] = [...db.units, ...db.equipmentModules, ...db.controlModules, ...db.library];
    const byId = new Map(all.map(e => [e.id, e]));
    const date = opt.date || new Date();
    const differs = (e: BlockBase) => isMachineOnly(e) || isAdjusted(e);
    const flagOf = (e: BlockBase) => (!differs(e) || blockApproval(assembly, e) ? undefined : isMachineOnly(e) ? 'only on this machine' : 'differs from the code base');

    // chapters: without GAMP the GAMP chapters go away and the numbers close up
    const gampOn = machineUsesGamp(assembly);
    const hasUrs = (nodes: AssemblyNode[]): boolean => nodes.some(n => !!byId.get(n.refId)?.gamp?.urs?.trim() || hasUrs(n.children));
    const chapters = ['about', ...(gampOn ? ['gamp'] : []), 'overview', 'functions', 'alarms', 'hardware', 'network',
        ...(gampOn ? ['data'] : []), ...(gampOn || hasUrs(assembly.tree) ? ['trace'] : []), 'changes', 'open'];
    const ch = (id: string) => String(chapters.indexOf(id) + 1);

    // numbering of the blocks in machine order; the first use of a block carries its full description
    const described = new Map<string, string>();   // block id -> section number where it is described
    const sections: { node: AssemblyNode; e: BlockBase; num: string; depth: number }[] = [];
    const number = (nodes: AssemblyNode[], prefix: string, depth: number) => {
        let i = 0;
        for (const n of nodes) {
            const e = byId.get(n.refId);
            if (!e) { number(n.children, prefix, depth); continue; }
            i++;
            const num = `${prefix}.${i}`;
            sections.push({ node: n, e, num, depth });
            number(n.children, num, depth + 1);
        }
    };
    number(assembly.tree, ch('functions'), 0);

    // blocks used (tree + assigned FBs)
    const usedIds = new Set<string>();
    for (const s of sections) { usedIds.add(s.e.id); for (const f of (s.e as any).assignedFBs || []) usedIds.add(f); }
    const used = [...usedIds].map(id => byId.get(id)).filter(Boolean) as BlockBase[];
    const devBlocks = all.filter(e => usedIds.has(e.id) && differs(e));
    const devSbom = sbomDeviations(assembly.sbom || [], assembly.sbomRemoved || []);
    const openBlocks = devBlocks.filter(e => !blockApproval(assembly, e));
    const openSbom = devSbom.filter(d => !sbomApproval(assembly, d));
    const rowOpen = new Set(openSbom.map(d => d.key));

    // ── Cover ──
    out.push({ t: 'h', level: 1, text: assembly.name || 'Machine' });
    out.push({ t: 'p', cls: 'lead', text: 'Functional Design Specification' });
    const g = assembly.gamp || {};
    const nDev = openBlocks.length + openSbom.length;
    out.push({ t: 'kv', rows: [
        ...(g.documentNumber ? [['Document number', g.documentNumber] as [string, string]] : []),
        ['Machine', assembly.name],
        ['Version', `v${assembly.version}`],
        ...(g.customer ? [['Customer', g.customer] as [string, string]] : []),
        ...(g.ursReference ? [['User requirements (URS)', g.ursReference] as [string, string]] : []),
        ['Code base', opt.codebase ? `${opt.codebase.name} v${opt.codebase.version}${opt.codebase.commit ? ` (commit ${String(opt.codebase.commit).slice(0, 10)})` : ''}` : 'none linked'],
        ['Document date', date.toISOString().slice(0, 10)],
        ...(opt.author ? [['Prepared by', opt.author] as [string, string]] : []),
        ['Status', nDev > 0 ? `Draft — ${nDev} machine-specific change(s) not approved (chapter ${ch('changes')})` : 'Draft'],
    ] });
    // document control: approvals with signature lines, revision history
    const approvals = g.approvals?.length ? g.approvals : [{ role: 'Prepared by', name: opt.author || '' }, { role: 'Reviewed by', name: '' }, { role: 'Approved by (customer)', name: '' }];
    out.push({ t: 'p', cls: 'muted', text: 'Approval' });
    out.push({ t: 'table', cls: 'sign', head: ['Role', 'Name', 'Signature', 'Date'], rows: approvals.map(a => [a.role, a.name || '', '', a.date || '']) });
    if (g.revisions?.length) {
        out.push({ t: 'p', cls: 'muted', text: 'Revision history' });
        out.push({ t: 'table', head: ['Rev.', 'Date', 'Author', 'Description'], rows: g.revisions.map(r => [r.rev, r.date, r.author, r.description]) });
    }
    if (assembly.description) out.push({ t: 'p', text: assembly.description });
    if (assembly.secondaryDescription) out.push({ t: 'p', cls: 'muted', text: assembly.secondaryDescription });
    out.push({ t: 'pagebreak' });

    // ── Introduction ──
    out.push({ t: 'h', level: 2, num: ch('about'), text: 'About this document', id: 'sec-about' });
    out.push({ t: 'p', text: `This document describes what the ${assembly.name} does and how its automation is organised. It is the reference for the operating and maintenance manuals, for commissioning and for the customer. It is generated from the machine project; the PLC code is built from the same data.` });
    out.push({ t: 'p', text: 'The machine is divided according to ISA-88 into parts that each carry one responsibility:' });
    out.push({ t: 'table', head: ['Level', 'What it is'], rows: [
        ['Unit (UN)', 'A whole section of the machine that runs a process from start to end, e.g. the filling station.'],
        ['Equipment module (EM)', 'A group of devices that together carry out one task of the unit, e.g. bottle transport or dosing.'],
        ['Control module (CM)', 'A single device or a small group of devices with one function: a motor, a valve, a sensor.'],
        ['Function block (FB)', 'Reusable PLC software used inside the modules, e.g. the drive control.'],
    ] });
    out.push({ t: 'p', text: `Chapter ${ch('functions')} follows the machine from the top down. For each part it states first what it does, then what it controls, measures and processes, ${gampOn ? 'its GAMP classification ' : ''}and its risk analysis (DFMEA, highlighted). Each process (unit, equipment module) also summarises the risks of the modules under it. The alarms and the field signals of the whole machine are listed together in chapter ${ch('alarms')}, the components in chapter ${ch('hardware')}.` });
    if (nDev > 0) {
        out.push({ t: 'note', kind: 'deviation', title: `Parts marked ${NOT_APPROVED} were changed for this machine and differ from the approved code base. They are listed in chapter ${ch('changes')} and need approval before this document is released.` });
    }
    out.push({ t: 'h', level: 3, num: `${ch('about')}.1`, text: 'References' });
    out.push({ t: 'table', head: ['Reference', 'Title'], rows: [
        ...(g.ursReference ? [[g.ursReference, 'User Requirements Specification (customer)']] : []),
        ...(gampOn ? [['ISPE GAMP 5, 2nd ed.', 'A Risk-Based Approach to Compliant GxP Computerized Systems'],
        ['21 CFR Part 11 / EU GMP Annex 11', 'Electronic records and signatures; computerised systems']] : []),
        ['ANSI/ISA-88', 'Batch control: models and terminology'],
        ['IEC 62443-3-2 / 62443-3-3', 'Security risk assessment; system security requirements and security levels'],
        ['Regulation (EU) 2023/1230', 'Machinery Regulation'],
        ['Regulation (EU) 2024/2847', 'Cyber Resilience Act'],
    ] });
    out.push({ t: 'h', level: 3, num: `${ch('about')}.2`, text: 'Abbreviations' });
    out.push({ t: 'table', head: ['Term', 'Meaning'], rows: [
        ['FDS', 'Functional Design Specification'], ['URS', 'User Requirements Specification'],
        ...(gampOn ? [['GxP', 'Good practice regulations (GMP, GLP, GDP…)'],
        ['ALCOA+', 'Attributable, Legible, Contemporaneous, Original, Accurate + Complete, Consistent, Enduring, Available']] : []),
        ['SL-T / SL-A', 'Target / achieved security level (IEC 62443), one value per foundational requirement FR1–FR7'],
        ['FAT / SAT', 'Factory / Site Acceptance Test'], ['DFMEA', 'Design Failure Mode and Effects Analysis'],
    ] });

    // ── GAMP 5 (only when the machine needs it) ──
    if (gampOn) {
    out.push({ t: 'h', level: 2, num: ch('gamp'), text: 'GAMP 5 classification and GxP assessment', id: 'sec-gamp' });
    out.push({ t: 'kv', rows: [
        ['Intended use', g.intendedUse || '—'],
        ['GxP impact of the system', g.gxpAssessment ? `${g.gxpAssessment}${g.gxpAssessment === 'Direct' ? ' impact: the system affects product quality, patient safety or GxP data' : g.gxpAssessment === 'Indirect' ? ' impact' : ''}` : 'not assessed'],
        ['GAMP category of the system', g.systemCategory ? GAMP_CATEGORY[g.systemCategory] : 'not set'],
        ['Risk-based approach', g.riskApproach || 'Functional risk assessment by DFMEA of each block (severity, occurrence, detection); functions with high risk are verified at FAT/SAT.'],
    ] });
    if (!g.gxpAssessment) out.push({ t: 'p', cls: 'missing', text: 'GxP impact of the system not assessed (Machine → GAMP 5).' });
    out.push({ t: 'p', text: 'Classification of the parts of the machine. A category in brackets is suggested, not yet confirmed: custom PLC code is category 5, a block with no code (configuration only) category 4.' });
    out.push({ t: 'table', head: ['Part', 'Level', 'GAMP category', 'GxP impact', 'URS', 'Highest risk (RPN)'], rows: used.map(e => {
        const maxRpn = Math.max(0, ...(e.dfmea || []).map(d => d.rpn || d.severity * d.occurrence * d.detection));
        return [e.name, e.level, e.gamp?.category ? String(e.gamp.category) : `(${suggestGampCategory(e)})`, e.gamp?.gxp || '—', e.gamp?.urs || '—', maxRpn ? String(maxRpn) : '—'];
    }) });
    const firmware = (assembly.sbom || []).filter(r => r.firmware?.trim() || r.type === 'Software');
    if (firmware.length) {
        out.push({ t: 'p', cls: 'muted', text: 'Firmware and software products (category 1 or 3, used as supplied; version under configuration management):' });
        out.push({ t: 'table', head: ['Item', 'Version', 'Manufacturer'], rows: firmware.map(r => [r.hardware, r.firmware || '—', r.manufacturer || '—']) });
    }

    }

    // ── Machine overview ──
    out.push({ t: 'h', level: 2, num: ch('overview'), text: 'Machine overview', id: 'sec-overview' });
    out.push({ t: 'p', text: assembly.description || 'No machine description entered yet (Assembly → edit the machine name and description).', cls: assembly.description ? undefined : 'missing' });
    if (!gampOn && g.intendedUse?.trim()) out.push({ t: 'kv', rows: [['Intended use', g.intendedUse]] });
    out.push({ t: 'h', level: 3, num: `${ch('overview')}.1`, text: 'Structure' });
    out.push({ t: 'p', cls: 'muted', text: `The numbers are the sections of chapter ${ch('functions')} where each part is described.` });
    out.push({ t: 'tree', lines: sections.map(s => ({
        depth: s.depth,
        text: `${s.num}  ${s.node.label || s.e.name}  —  ${LEVEL_NAME[s.e.level]}${s.e.description ? `: ${firstSentence(s.e.description)}` : ''}`,
        flag: flagOf(s.e),
    })) });
    const units = sections.filter(s => s.e.level === 'UN').length, ems = sections.filter(s => s.e.level === 'EM').length, cms = sections.filter(s => s.e.level === 'CM').length;
    const io = sections.reduce((n, s) => n + (s.e.io || []).length, 0), al = sections.reduce((n, s) => n + (s.e.alarms || []).length, 0);
    out.push({ t: 'h', level: 3, num: `${ch('overview')}.2`, text: 'Key figures' });
    out.push({ t: 'kv', rows: [
        ['Units / equipment modules / control modules', `${units} / ${ems} / ${cms}`],
        ['Physical I/O signals', String(io)],
        ['Alarms and messages', String(al)],
        ['Hardware and software items (SBOM)', String((assembly.sbom || []).length)],
    ] });

    // ── Functional description ──
    out.push({ t: 'pagebreak' });
    out.push({ t: 'h', level: 2, num: ch('functions'), text: 'Functional description', id: 'sec-functions' });
    for (const s of sections) {
        const { e, node, num } = s;
        const title = node.label && node.label !== e.name ? `${node.label} (${e.name})` : e.name;
        const lvl = (Math.min(4, 3 + Math.min(1, s.depth)) as 3 | 4);
        out.push({ t: 'h', level: lvl, num, text: `${title} — ${LEVEL_NAME[e.level]}`, flag: flagOf(e) });

        const params = (node.params || []).filter(p => p.name);
        const already = described.get(e.id);
        if (already) {
            out.push({ t: 'p', text: `Same block as section ${already} (${e.name}); its function and risk analysis are described there.` });
            if (params.length) out.push({ t: 'table', head: ['Setting of this use', 'Value'], rows: params.map(p => [p.name, `${p.value}${p.unit ? ' ' + p.unit : ''}`]) });
            continue;
        }
        described.set(e.id, num);

        if (e.description?.trim()) out.push({ t: 'p', text: e.description.trim() });
        else out.push({ t: 'p', cls: 'missing', text: `Description missing. Write in the block what this ${LEVEL_NAME[e.level].toLowerCase()} does, when and how.` });

        // what it controls and what it measures or processes (the detail of every signal is in chapter 5)
        const kids = node.children.map(c => { const k = byId.get(c.refId); return k ? (c.label || k.name) : ''; }).filter(Boolean);
        const outs = (e.io || []).filter(x => /^(DO|AO)$/i.test(String(x.signalType))).map(x => x.description || x.signalId);
        const ins = (e.io || []).filter(x => /^(DI|AI)$/i.test(String(x.signalType))).map(x => x.description || x.signalId);
        const fbs = ((e as any).assignedFBs || []).map((id: string) => byId.get(id)).filter(Boolean) as BlockBase[];
        const role: [string, string][] = [];
        if (kids.length) role.push([e.level === 'UN' ? 'Made of' : 'Commands', kids.join(', ')]);
        if (outs.length) role.push(['Controls (outputs)', outs.join('; ')]);
        if (ins.length) role.push(['Measures / monitors (inputs)', ins.join('; ')]);
        if (fbs.length) role.push(['Processes with', fbs.map(f => `${f.name}${f.description ? ` (${firstSentence(f.description)})` : ''}${flagOf(f) ? ` [${NOT_APPROVED}]` : ''}`).join('; ')]);
        if ((e.alarms || []).length || (e.io || []).length) role.push(['Alarms / signals', `${(e.alarms || []).length} alarm(s), ${(e.io || []).length} I/O signal(s) — listed in chapter ${ch('alarms')}`]);
        if (gampOn) role.push(['GAMP category', e.gamp?.category ? GAMP_CATEGORY[e.gamp.category] : `${GAMP_CATEGORY[suggestGampCategory(e)]} (suggested)`]);
        if (gampOn) role.push(['GxP impact', e.gamp?.gxp || 'not assessed']);
        if (e.gamp?.urs) role.push(['Fulfils URS', e.gamp.urs]);
        if (gampOn && e.gamp?.dataIntegrity) role.push(['GxP data', e.gamp.dataIntegrity]);
        out.push({ t: 'kv', rows: role });

        if (differs(e)) {
            const ap = blockApproval(assembly, e);
            const devs = isMachineOnly(e) ? ['This block exists only on this machine; it is not part of the code base.'] : blockDeviations(e).map(d => d.text);
            out.push(ap
                ? { t: 'note', kind: 'info', title: `Machine-specific change, approved by ${ap.by} on ${ap.date}: ${ap.reason}`, items: devs }
                : { t: 'note', kind: 'deviation', title: `${NOT_APPROVED} — machine-specific change against the code base`, items: devs });
        }

        if (params.length) out.push({ t: 'table', head: ['Setting of this use', 'Value'], rows: params.map(p => [p.name, `${p.value}${p.unit ? ' ' + p.unit : ''}`]) });

        const interfaceVars = (e.variables || []).filter(v => v.scope !== 'Local' && v.description?.trim());
        if (interfaceVars.length) {
            out.push({ t: 'p', cls: 'muted', text: 'Commands and states exchanged with the rest of the machine:' });
            out.push({ t: 'table', head: ['Name', 'Direction', 'Meaning'], rows: interfaceVars.map(v => [v.name, v.scope === 'Input' ? 'in' : v.scope === 'Output' ? 'out' : 'in/out', v.description]) });
        }

        // DFMEA of this block, highlighted
        const fm = (e.dfmea || []).map(d => ({ d, rpn: d.rpn || d.severity * d.occurrence * d.detection })).sort((a, b) => b.rpn - a.rpn);
        if (fm.length) {
            out.push({ t: 'risk', title: `Risk analysis (DFMEA) — ${e.name}`, head: ['RPN', 'Failure mode', 'Effect', 'Cause', 'S·O·D', 'Control / action', 'Status'],
                rows: fm.map(({ d, rpn }) => ({ rpn, cells: [String(rpn), d.failureMode, d.effect || '—', d.cause || '—', `${d.severity}·${d.occurrence}·${d.detection}`, [d.controls, d.actions].filter(Boolean).join(' / ') || '—', d.status] })) });
        } else if (e.level === 'CM' || e.level === 'FB') {
            out.push({ t: 'p', cls: 'missing', text: 'No DFMEA for this block.' });
        }

        // a process (unit or equipment module): the risks of everything under it
        if (e.level === 'UN' || e.level === 'EM') {
            const under: { name: string; d: any; rpn: number }[] = [];
            const walk = (ns: AssemblyNode[]) => { for (const c of ns) { const k = byId.get(c.refId); if (k) { for (const d of k.dfmea || []) under.push({ name: c.label || k.name, d, rpn: d.rpn || d.severity * d.occurrence * d.detection }); for (const f of (k as any).assignedFBs || []) { const fb = byId.get(f); for (const d of fb?.dfmea || []) under.push({ name: fb!.name, d, rpn: d.rpn || d.severity * d.occurrence * d.detection }); } } walk(c.children); } };
            walk(node.children);
            if (under.length) {
                under.sort((a, b) => b.rpn - a.rpn);
                const open = under.filter(u => u.d.status !== 'Implemented' && u.d.status !== 'Verified').length;
                out.push({ t: 'risk', title: `Risks of the process ${node.label || e.name}: ${under.length} failure mode(s) in its modules, ${open} not yet implemented`, head: ['RPN', 'Where', 'Failure mode', 'Effect', 'Status'],
                    rows: under.slice(0, 8).map(u => ({ rpn: u.rpn, cells: [String(u.rpn), u.name, u.d.failureMode, u.d.effect || '—', u.d.status] })),
                    foot: under.length > 8 ? `${under.length - 8} more in the sections of the modules below.` : undefined });
            }
        }
    }
    if (sections.length === 0) out.push({ t: 'p', cls: 'missing', text: 'No blocks are assembled on this machine yet.' });

    // ── Alarm list ──
    out.push({ t: 'pagebreak' });
    out.push({ t: 'h', level: 2, num: ch('alarms'), text: 'Alarms, messages and signals', id: 'sec-alarms' });
    out.push({ t: 'h', level: 3, num: `${ch('alarms')}.1`, text: 'Alarms and messages' });
    out.push({ t: 'p', text: 'All alarms of the machine in one list, for the troubleshooting chapter of the manual.' });
    const alarmRows: string[][] = [];
    for (const e of used) for (const a of e.alarms || []) alarmRows.push([a.alarmId, a.message, a.level, reaction(a.action), e.name, a.possibleCauses || '—', a.possibleSolutions || '—']);
    if (alarmRows.length) out.push({ t: 'table', head: ['ID', 'Message', 'Class', 'Reaction', 'Part', 'Possible causes', 'What to do'], rows: alarmRows });
    else out.push({ t: 'p', cls: 'muted', text: 'No alarms defined.' });
    const missingHelp = alarmRows.filter(r => r[5] === '—' || r[6] === '—').length;
    if (missingHelp) out.push({ t: 'p', cls: 'missing', text: `${missingHelp} alarm(s) have no possible causes or no remedy: the manual cannot tell the operator what to do.` });
    out.push({ t: 'h', level: 3, num: `${ch('alarms')}.2`, text: 'Field signals (I/O)' });
    const ioRows: string[][] = [];
    for (const sec of sections) for (const x of sec.e.io || []) ioRows.push([sec.num, sec.node.label || sec.e.name, x.signalId, x.signalType, x.description || '—', x.address || '—']);
    if (ioRows.length) out.push({ t: 'table', head: ['Section', 'Part', 'Signal', 'Type', 'Meaning', 'Address'], rows: ioRows });
    else out.push({ t: 'p', cls: 'muted', text: 'No I/O signals defined.' });

    // ── Hardware ──
    out.push({ t: 'h', level: 2, num: ch('hardware'), text: 'Hardware and software', id: 'sec-hardware' });
    const sbom = assembly.sbom || [];
    if (sbom.length) {
        out.push({ t: 'table', head: ['Item', 'Type', 'Code', 'Manufacturer', 'Qty', 'Version', 'Used in'], rows: sbom.map((r: HardwareItem) => [
            r.hardware || '—', r.type || 'Hardware', r.supplierCode || '—', r.manufacturer || '—', `${r.quantity}${r.unit && r.unit !== 'pz' ? ' ' + r.unit : ''}`, r.firmware || '—',
            (r.sourceEntity || (r.fromCodebase ? 'code base hardware' : 'added on this machine')) + (rowOpen.has(`sbom:${r.id}`) ? ` [${NOT_APPROVED}]` : ''),
        ]) });
    } else out.push({ t: 'p', cls: 'muted', text: 'No hardware listed.' });

    // ── Network and cybersecurity (IEC 62443) ──
    out.push({ t: 'h', level: 2, num: ch('network'), text: 'Network and cybersecurity (IEC 62443)', id: 'sec-network' });
    const zones = effectiveZones(assembly);
    const devs = networkDevices(assembly, zones);
    const conduits = deriveConduits(assembly, zones, devs);
    const vec = (v?: number[]) => (hasVector(v) ? `(${v!.join(', ')})` : 'not set');
    out.push({ t: 'p', text: 'The machine network is divided into zones (devices with the same security needs) joined by conduits, as IEC 62443-3-2 describes. Each zone and conduit has a target security level (SL-T) per foundational requirement, written as (FR1, FR2, FR3, FR4, FR5, FR6, FR7). The Purdue level of each device shows where it sits between the process (L0) and the enterprise (L5).' });
    out.push({ t: 'h', level: 3, num: `${ch('network')}.1`, text: 'Zones' });
    if (zones.length) {
        out.push({ t: 'table', head: ['Zone', 'Devices', 'Purdue', 'SL-T', 'SL-C', 'Basis'], rows: zones.map(z => {
            const ms = devs.filter(d => d.zone?.id === z.id);
            const rows = sbom.filter(r => (r.securityZone || '').trim().toLowerCase() === z.name.trim().toLowerCase());
            return [z.name, rows.map(r => r.hardware).join(', ') || '—', [...new Set(ms.map(d => 'L' + d.level))].sort().reverse().join(', ') || '—', vec(z.slt), `(${zoneSlc(assembly, z, devs, conduits).slc.join(', ')})`, [z.sltReason, z.sltBy && `${z.sltBy} ${z.sltDate || ''}`].filter(Boolean).join(' — ') || '—'];
        }) });
    } else out.push({ t: 'p', cls: 'missing', text: 'No zones defined (Assembly → Topology).' });
    out.push({ t: 'h', level: 3, num: `${ch('network')}.2`, text: 'Conduits' });
    if (conduits.length) out.push({ t: 'table', head: ['Conduit', 'Links / protocols', 'Firewall', 'Encrypted', 'SL-T', 'SL-C', 'Basis'], rows: conduits.map(c => [
        `${c.a.name} ↔ ${c.b.name}`, `${c.edges.length}: ${c.protocols.join(', ')}`, c.allFirewalled ? 'yes' : 'not on every link', c.allEncrypted ? 'yes' : 'not on every link', vec(c.slt), `(${conduitSlc(c).join(', ')})`, c.sltReason || '—',
    ]) });
    else out.push({ t: 'p', cls: 'muted', text: 'No link joins two different zones.' });
    out.push({ t: 'h', level: 3, num: `${ch('network')}.3`, text: 'Devices on the network' });
    const netDevices = sbom.filter(r => (r.ipAddress || '').trim());
    const lvlOf = new Map(devs.map(d => [d.row.id, d.level]));
    if (netDevices.length) out.push({ t: 'table', head: ['Device', 'IP address', 'Zone', 'Purdue', 'VLAN', 'Version'], rows: netDevices
        .sort((x, y) => rank(lvlOf.get(y.id) || '0') - rank(lvlOf.get(x.id) || '0'))
        .map(r => [r.hardware, r.ipAddress || '', r.securityZone || '—', lvlOf.has(r.id) ? `L${lvlOf.get(r.id)}` : '—', r.vlanId || '—', r.firmware || '—']) });
    const nodes = assembly.networkNodes || [], edges = assembly.networkEdges || [];
    const nameOf = (nodeId: string) => { const n = nodes.find((x: any) => x.id === nodeId); const it = sbom.find(r => r.id === n?.sbomId); return it?.hardware || n?.label || '?'; };
    if (edges.length) {
        out.push({ t: 'p', cls: 'muted', text: 'Connections:' });
        out.push({ t: 'table', head: ['From', 'To', 'Protocol', 'Encrypted', 'Firewall'], rows: edges.map((e: any) => [
            nameOf(e.source), nameOf(e.target), e.protocol === 'Other' ? (e.customProtocol || 'other') : (e.protocol || 'not set'), e.isEncrypted ? 'yes' : 'no', e.isFirewalled ? 'yes' : 'no',
        ]) });
    }
    if (netDevices.length) {
        out.push({ t: 'p', cls: 'muted', text: 'Security capability of the devices (SL-C per FR, from their 62443-4-2 certificate or their declared capabilities):' });
        out.push({ t: 'table', head: ['Device', 'Basis', 'SL-C'], rows: netDevices.map(r => [r.hardware, r.sec?.cert && hasVector(r.sec.cert) ? '62443-4-2 certificate' : deviceAssessed(r) ? `declared capabilities${r.sec?.preset ? ' (from a preset, to verify)' : ''}` : 'not assessed', `(${deviceSlc(r).join(', ')})`]) });
    }
    const gaps = securityGaps(assembly).filter(g => g.frs.length);
    out.push({ t: 'h', level: 3, num: `${ch('network')}.4`, text: 'Target against capability' });
    if (gaps.length) out.push({ t: 'table', head: ['Zone / conduit', 'SL-T', 'SL-C', 'Countermeasures needed'], rows: gaps.map(g => [g.name, `(${g.slt.join(', ')})`, `(${g.slc.join(', ')})`, g.frs.map(f => `FR${f}: ${COUNTERMEASURE[f - 1]}`).join('\n')]) });
    else out.push({ t: 'p', text: securityGaps(assembly).length ? 'The capability of every zone and conduit meets its target.' : 'No targets set yet.' });
    const findings = securityChecks(assembly).filter(f => f.level !== 'info');
    out.push({ t: 'h', level: 3, num: `${ch('network')}.5`, text: 'Open security findings' });
    if (findings.length) out.push({ t: 'list', items: findings.map(f => `${f.level === 'error' ? 'ERROR' : 'Warning'}: ${f.text}${f.ref ? ` (${f.ref})` : ''}`) });
    else out.push({ t: 'p', text: 'No open findings in the zone, conduit and Purdue checks.' });
    out.push({ t: 'h', level: 3, num: `${ch('network')}.6`, text: 'System requirements (IEC 62443-3-3)' });
    const res = checklistResult(assembly);
    const answers = assembly.security?.answers || {};
    out.push({ t: 'table', head: ['FR', 'Foundational requirement', 'SL-T', 'SL-A', 'Required met'], rows: res.map(r => [`FR${r.fr}`, FR_NAMES[r.fr], String(r.slt), String(r.sla), `${r.done} / ${r.required}`]) });
    if (assembly.security?.systemSltReason) out.push({ t: 'p', cls: 'muted', text: `Basis of the target: ${assembly.security.systemSltReason}` });
    const target = systemTarget(assembly);
    const answered = REQUIREMENTS_62443_3_3.filter(r => r.sl <= target[r.fr - 1] || answers[r.id]);
    if (answered.length) out.push({ t: 'table', head: ['Requirement', 'SL', 'Met', 'How / evidence'], rows: answered.map(r => [`${r.id} ${r.title}`, String(r.sl), answers[r.id] ? ANSWER[answers[r.id].status] : 'not assessed', answers[r.id]?.note || '—']) });
    const mr = assembly.security?.machinery || {};
    out.push({ t: 'h', level: 3, num: `${ch('network')}.7`, text: 'Machinery Regulation (EU) 2023/1230 — protection against corruption' });
    out.push({ t: 'table', head: ['Requirement', 'Met', 'Notes'], rows: MACHINERY_REGULATION_CYBER.map(m => [`${m.title}: ${m.requirement}`, mr[m.id] ? ANSWER[mr[m.id].status] : 'not assessed', mr[m.id]?.note || '—']) });

    // ── Data integrity (GAMP only) ──
    if (gampOn) {
    out.push({ t: 'h', level: 2, num: ch('data'), text: 'Data integrity (ALCOA+, 21 CFR Part 11, EU GMP Annex 11)', id: 'sec-data' });
    const gxpData = used.filter(e => e.gamp?.dataIntegrity?.trim());
    out.push({ t: 'p', text: 'GxP records the machine creates or changes, and the controls that keep them attributable, complete and protected.' });
    if (gxpData.length) out.push({ t: 'table', head: ['Part', 'GxP data and controls'], rows: gxpData.map(e => [e.name, e.gamp!.dataIntegrity!]) });
    else out.push({ t: 'p', cls: g.gxpAssessment === 'Direct' ? 'missing' : 'muted', text: 'No GxP data declared in the blocks (block → Info → GAMP 5).' });
    const diReqs = ['SR 1.1', 'SR 1.3', 'SR 2.1', 'SR 2.8', 'SR 2.9', 'SR 2.11', 'SR 3.9'].map(id => REQUIREMENTS_62443_3_3.find(r => r.id === id)).filter(Boolean) as typeof REQUIREMENTS_62443_3_3;
    out.push({ t: 'p', cls: 'muted', text: 'Controls shared with IEC 62443 (users, authorisation, audit trail, time stamps):' });
    out.push({ t: 'table', head: ['Control', 'Status', 'How'], rows: diReqs.map(r => [`${r.id} ${r.title}`, answers[r.id] ? ANSWER[answers[r.id].status] : 'not assessed', answers[r.id]?.note || '—']) });

    }

    // ── Traceability (GAMP, or when the blocks name URS requirements) ──
    if (chapters.includes('trace')) {
    out.push({ t: 'h', level: 2, num: ch('trace'), text: 'Traceability: URS → FDS', id: 'sec-trace' });
    const trace = new Map<string, string[]>();
    for (const sec of sections) for (const id of (sec.e.gamp?.urs || '').split(/[,;]+/).map(x => x.trim()).filter(Boolean)) {
        const where = `${sec.num} ${sec.node.label || sec.e.name}`;
        trace.set(id, [...new Set([...(trace.get(id) || []), where])]);
    }
    if (trace.size) out.push({ t: 'table', head: ['URS requirement', 'FDS section(s)'], rows: [...trace].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).map(([k, v]) => [k, v.join('; ')]) });
    else out.push({ t: 'p', cls: 'missing', text: 'No URS requirement is linked to the blocks yet (block → Info → URS requirements fulfilled).' });
    }

    // ── Differences from the code base ──
    out.push({ t: 'h', level: 2, num: ch('changes'), text: 'Machine-specific changes', id: 'sec-changes' });
    if (devBlocks.length + devSbom.length === 0) {
        out.push({ t: 'p', text: opt.codebase ? `The machine uses the code base ${opt.codebase.name} v${opt.codebase.version} without changes.` : 'No code base is linked: every block belongs to this machine.' });
    } else {
        out.push({ t: 'p', text: `These parts differ from the approved code base: ${openBlocks.length + openSbom.length} not approved yet, ${devBlocks.length + devSbom.length - openBlocks.length - openSbom.length} approved. A change that is not approved must be approved (or brought back to the code base) before the machine is released.` });
        for (const e of devBlocks) {
            const ap = blockApproval(assembly, e);
            const items = isMachineOnly(e) ? undefined : blockDeviations(e).map(d => d.text);
            out.push(ap
                ? { t: 'note', kind: 'info', title: `${e.name} (${LEVEL_NAME[e.level]}) — approved by ${ap.by} on ${ap.date}: ${ap.reason}`, items }
                : { t: 'note', kind: 'deviation', title: `${e.name} (${LEVEL_NAME[e.level]}) — ${isMachineOnly(e) ? 'only on this machine' : 'differs from the code base'} — ${NOT_APPROVED}`, items });
        }
        if (devSbom.length) out.push({ t: 'table', head: ['Hardware / software change', 'Approval'], rows: devSbom.map(d => { const ap = sbomApproval(assembly, d); return [d.text, ap ? `${ap.by}, ${ap.date}: ${ap.reason}` : `[${NOT_APPROVED}]`]; }) });
    }

    // ── Open points ──
    const missingDesc = used.filter(e => !e.description?.trim());
    const noGxp = gampOn ? used.filter(e => !e.gamp?.gxp) : [];
    if (missingDesc.length || missingHelp || noGxp.length || findings.length) {
        out.push({ t: 'h', level: 2, num: ch('open'), text: 'Open points', id: 'sec-open' });
        const items = [
            ...missingDesc.map(e => `${e.name}: no description`),
            ...(missingHelp ? [`${missingHelp} alarm(s) without causes or remedy`] : []),
            ...(noGxp.length ? [`${noGxp.length} part(s) without GxP impact assessment`] : []),
            ...(findings.length ? [`${findings.length} open security finding(s) (section ${ch('network')}.5)`] : []),
        ];
        out.push({ t: 'list', items });
    }

    return { title: `${assembly.name} — Functional Design Specification`, blocks: out };
}

function reaction(action: string): string {
    switch (action) {
        case 'Stop': return 'Machine stops';
        case 'EmergencyStop': return 'Emergency stop';
        case 'AutoReset': return 'Resets by itself when the cause is gone';
        case 'Log': return 'Logged only';
        default: return action || '—';
    }
}

// ─── Renderers ──────────────────────────────────────────────

const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mdCell = (s: string) => String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');

export function fdsToMarkdown(doc: { title: string; blocks: Block[] }): string {
    const L: string[] = [];
    for (const b of doc.blocks) {
        switch (b.t) {
            case 'h': L.push(`${'#'.repeat(b.level)} ${b.num ? b.num + ' ' : ''}${b.text}${b.flag ? ` — **${NOT_APPROVED}** (${b.flag})` : ''}`, ''); break;
            case 'p': L.push(b.cls === 'missing' ? `> **Missing:** ${b.text}` : b.cls === 'lead' ? `**${b.text}**` : b.cls === 'muted' ? `_${b.text}_` : b.text, ''); break;
            case 'kv': L.push('| | |', '|---|---|', ...b.rows.map(([k, v]) => `| **${mdCell(k)}** | ${mdCell(v)} |`), ''); break;
            case 'table': L.push(`| ${b.head.map(mdCell).join(' | ')} |`, `|${b.head.map(() => '---').join('|')}|`, ...b.rows.map(r => `| ${r.map(mdCell).join(' | ')} |`), ''); break;
            case 'list': L.push(...b.items.map(i => `- ${i}`), ''); break;
            case 'note': L.push(`> **${b.title}**`, ...(b.items || []).map(i => `> - ${i}`), ''); break;
            case 'tree': L.push('```', ...b.lines.map(l => `${'    '.repeat(l.depth)}${l.text}${l.flag ? `   [${NOT_APPROVED}: ${l.flag}]` : ''}`), '```', ''); break;
            case 'risk': L.push(`> **${b.title}**`, '', `| ${b.head.join(' | ')} |`, `|${b.head.map(() => '---').join('|')}|`, ...b.rows.map(r => `| ${r.cells.map(mdCell).join(' | ')} |`), ...(b.foot ? ['', `_${b.foot}_`] : []), ''); break;
            case 'pagebreak': L.push('---', ''); break;
        }
    }
    return L.join('\n');
}

export function fdsToHtml(doc: { title: string; blocks: Block[] }): string {
    const toc = doc.blocks.filter(b => b.t === 'h' && b.level === 2) as Extract<Block, { t: 'h' }>[];
    const H: string[] = [];
    let tocDone = false;
    for (const b of doc.blocks) {
        switch (b.t) {
            case 'h': {
                const flag = b.flag ? ` <span class="na">${NOT_APPROVED}</span>` : '';
                H.push(`<h${b.level}${b.id ? ` id="${b.id}"` : ''}>${b.num ? `<span class="num">${esc(b.num)}</span> ` : ''}${esc(b.text)}${flag}</h${b.level}>`);
                break;
            }
            case 'p': H.push(`<p${b.cls ? ` class="${b.cls}"` : ''}>${b.cls === 'missing' ? '<b>Missing:</b> ' : ''}${esc(b.text).replace(/\n/g, '<br>')}</p>`); break;
            case 'kv': H.push(`<table class="kv">${b.rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>`); break;
            case 'table': H.push(`<table${b.cls ? ` class="${b.cls}"` : ''}><thead><tr>${b.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${esc(c).replace(/\n/g, '<br>').replace(new RegExp(`\\[${NOT_APPROVED}\\]`, 'g'), `<span class="na">${NOT_APPROVED}</span>`)}</td>`).join('')}</tr>`).join('')}</tbody></table>`); break;
            case 'list': H.push(`<ul>${b.items.map(i => `<li>${esc(i).replace(new RegExp(`\\[${NOT_APPROVED}\\]`, 'g'), `<span class="na">${NOT_APPROVED}</span>`)}</li>`).join('')}</ul>`); break;
            case 'note': H.push(`<div class="note ${b.kind}"><b>${esc(b.title)}</b>${b.items?.length ? `<ul>${b.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}</div>`); break;
            case 'tree': H.push(`<div class="tree">${b.lines.map(l => `<div style="padding-left:${l.depth * 22}px">${esc(l.text)}${l.flag ? ` <span class="na">${NOT_APPROVED}</span>` : ''}</div>`).join('')}</div>`); break;
            case 'risk': {
                const band = (n: number) => (n >= 200 ? 'crit' : n >= 100 ? 'high' : n >= 50 ? 'med' : 'low');
                H.push(`<div class="risk"><div class="risk-title">${esc(b.title)}</div><table><thead><tr>${b.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr class="rpn-${band(r.rpn)}">${r.cells.map((c, i) => `<td${i === 0 ? ' class="rpn"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>${b.foot ? `<p class="muted">${esc(b.foot)}</p>` : ''}</div>`);
                break;
            }
            case 'pagebreak':
                if (!tocDone) {
                    H.push(`<nav class="toc"><h2>Contents</h2><ol>${toc.map(t => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}</ol></nav>`);
                    tocDone = true;
                }
                H.push('<div class="pb"></div>');
                break;
        }
    }
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(doc.title)}</title>
<style>
@page { size: A4; margin: 20mm 18mm; }
body { font-family: "Segoe UI", Calibri, Arial, sans-serif; color: #1f2933; font-size: 10.5pt; line-height: 1.5; max-width: 190mm; margin: 0 auto; padding: 16px; }
h1 { font-size: 26pt; margin: 40px 0 4px; color: #0b3c5d; }
h2 { font-size: 16pt; color: #0b3c5d; border-bottom: 2px solid #0b3c5d; padding-bottom: 3px; margin-top: 28px; }
h3 { font-size: 13pt; color: #12344d; margin: 22px 0 6px; border-bottom: 1px solid #d9e2ec; }
h4 { font-size: 11.5pt; color: #243b53; margin: 16px 0 6px; }
.num { color: #627d98; font-weight: 600; margin-right: 4px; }
p.lead { font-size: 15pt; color: #486581; margin-top: 0; }
p.muted { color: #52606d; font-style: italic; margin: 10px 0 4px; }
p.missing { background: #fff4e5; border-left: 4px solid #e68a00; padding: 6px 10px; color: #8a4b00; }
table { border-collapse: collapse; width: 100%; margin: 4px 0 12px; font-size: 9.5pt; page-break-inside: auto; }
th, td { border: 1px solid #bcccdc; padding: 4px 7px; text-align: left; vertical-align: top; }
thead th { background: #f0f4f8; }
tr { page-break-inside: avoid; }
table.sign td { height: 30px; } table.sign td:nth-child(3) { width: 30%; }
table.kv { width: auto; min-width: 60%; } table.kv th { background: #f0f4f8; width: 38%; }
.note { border-left: 4px solid #829ab1; background: #f5f7fa; padding: 8px 12px; margin: 8px 0 12px; }
.note.deviation { border-left-color: #d64545; background: #fdecec; }
.note.info { border-left-color: #2f9e44; background: #ebfbee; }
.risk { border: 2px solid #e8590c; border-radius: 6px; padding: 8px 10px 4px; margin: 10px 0 14px; background: #fff8f1; page-break-inside: avoid; }
.risk-title { font-weight: 700; color: #b33c00; margin-bottom: 6px; }
.risk table { background: #fff; margin-bottom: 6px; }
.risk td.rpn { font-weight: 700; text-align: center; width: 44px; }
.risk tr.rpn-crit td.rpn { background: #e03131; color: #fff; } .risk tr.rpn-high td.rpn { background: #f76707; color: #fff; }
.risk tr.rpn-med td.rpn { background: #fcc419; } .risk tr.rpn-low td.rpn { background: #b2f2bb; }
.note ul { margin: 4px 0 0 18px; padding: 0; }
.na { display: inline-block; font-size: 7.5pt; font-weight: 700; letter-spacing: .04em; color: #fff; background: #d64545; border-radius: 3px; padding: 1px 5px; vertical-align: 2px; }
.tree { font-family: Consolas, "Courier New", monospace; font-size: 9pt; background: #f5f7fa; border: 1px solid #d9e2ec; padding: 8px 10px; }
.toc ol { line-height: 1.9; } .toc a { color: #0b3c5d; text-decoration: none; }
.pb { page-break-after: always; height: 0; }
@media screen { .pb { border-top: 1px dashed #d9e2ec; margin: 28px 0; } }
</style></head><body>
${H.join('\n')}
<p class="muted" style="margin-top:40px">Generated by AMA — Automation Machine Architecture.</p>
</body></html>`;
}
