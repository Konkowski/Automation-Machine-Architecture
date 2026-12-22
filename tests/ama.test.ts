import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultLibraryFBs, defaultUnits, defaultEMs, defaultCMs, defaultAssembly } from '../lib/defaults';
import { mergeFromCodebase, isAdjusted, isAssemblable, contentHash, blockDeviations, sbomDeviations } from '../lib/deviation';
import { getAssemblyDFMEA } from '../lib/helpers';
import { buildFds, fdsToHtml } from '../lib/fds';
import { effectiveZones, deriveConduits, securityChecks, checklistResult, levelOfY, bandY, guessPurdue, deviceSlc, proposeSlt, securityGaps, zoneSlc, securityVerdict, placeInLevel, startLevels, levelIsConfirmed, deviceAssessed, CAPS } from '../lib/security';
import { QUESTIONS_62443_3_3, QUESTIONS_MACHINERY, CAP_QUESTION, askAbout, devicesByKind, partAnswers, statusOfParts } from '../lib/iec62443Questions';
import { answerQuestion, setAnswer } from '../lib/securityActions';
import { blockApproval, blockKey, blockHash, needsApproval } from '../lib/deviation';
import { normalizeProjectData } from '../lib/normalize';
import { REQUIREMENTS_62443_3_3, MACHINERY_REGULATION_CYBER } from '../lib/iec62443Catalog';
import { releaseIssues, errorsOf, bumpVersion } from '../lib/releaseCheck';
import { releaseBlock, revokeAcceptance } from '../lib/releaseActions';
import { suggestFor, blockRisk, componentRisks, needsAttention, rpnBand } from '../lib/dfmeaGuide';
import { createEmptyBlock } from '../lib/helpers';
import { useStore } from '../lib/store';
import { stableStringify, buildCodebaseFiles, parseCodebaseFiles } from '../lib/codebase';
import { mergeHardware } from '../lib/hardware';
import { addProjectToCodebase } from '../lib/codebaseImport';

let n = 0;
const test = (name: string, fn: () => void) => {
    try { fn(); n++; console.log('  ok  ' + name); }
    catch (e: any) { console.error('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; }
};
const empty = { library: [], units: [], equipmentModules: [], controlModules: [] } as any;
const dfmea = (over: any = {}) => ({ id: 'd' + Math.random(), failureMode: 'Jam', effect: '', cause: '', severity: 5, occurrence: 5, detection: 5, rpn: 125, controls: '', actions: '', status: 'To Do', ...over });

console.log('release checks');
test('empty CM cannot be released', () => {
    const cm = createEmptyBlock('CM', 'CM_A');
    const errs = errorsOf(releaseIssues(cm, empty)).map(i => i.text).join('|');
    assert.match(errs, /description/); assert.match(errs, /code/);
});
test('complete CM passes', () => {
    const cm = { ...createEmptyBlock('CM', 'CM_A'), description: 'Moves X', code: 'x := 1;' };
    assert.equal(errorsOf(releaseIssues(cm, empty)).length, 0);
});
test('parent needs Released children', () => {
    const fb = { ...createEmptyBlock('FB', 'FB_A'), description: 'd', code: 'c', status: 'In Review' };
    const cm = { ...createEmptyBlock('CM', 'CM_A'), description: 'd', code: 'c', assignedFBs: [fb.id] };
    assert.ok(errorsOf(releaseIssues(cm, { ...empty, library: [fb] })).some(i => /release it first/i.test(i.text)));
    assert.equal(errorsOf(releaseIssues(cm, { ...empty, library: [{ ...fb, status: 'Released' }] })).length, 0);
});
test('critical open DFMEA blocks release, implemented does not', () => {
    const base = { ...createEmptyBlock('CM', 'CM_A'), description: 'd', code: 'c' };
    const crit = { ...base, dfmea: [dfmea({ rpn: 250, severity: 10, occurrence: 5, detection: 5 })] };
    assert.ok(errorsOf(releaseIssues(crit, empty)).some(i => /critical/.test(i.text)));
    const done = { ...base, dfmea: [dfmea({ rpn: 250, status: 'Implemented' })] };
    assert.equal(errorsOf(releaseIssues(done, empty)).length, 0);
});
test('each check says where it is', () => {
    const fb = { ...createEmptyBlock('FB', 'FB_A'), description: 'd', code: 'c', status: 'In Review' };
    const cm = { ...createEmptyBlock('CM', 'CM_A'), assignedFBs: [fb.id], dfmea: [dfmea({ rpn: 250, id: 'dd1' })] };
    const byText = (t: RegExp) => releaseIssues(cm, { ...empty, library: [fb] }).find(i => t.test(i.text))!;
    assert.equal(byText(/No description/).tab, 'info');
    assert.equal(byText(/No code/).tab, 'code');
    assert.equal(byText(/release it first/).targetId, fb.id);
    assert.deepEqual([byText(/critical/).tab, byText(/critical/).itemId], ['dfmea', 'dd1']);
});
test('an error can be accepted with a reason: the block is released, the acceptance is kept', () => {
    const cm = { ...createEmptyBlock('CM', 'CM_A'), status: 'In Review' } as any;   // no description, no code
    useStore.setState({ workspaceKind: 'codebase', units: [], equipmentModules: [], controlModules: [cm], library: [], activeUser: 'po' } as any);
    const lists = () => { const s = useStore.getState(); return { library: s.library, units: s.units, equipmentModules: s.equipmentModules, controlModules: s.controlModules } as any; };
    assert.equal(releaseBlock(cm).ok, false);
    assert.equal(useStore.getState().controlModules[0].status, 'In Review');
    assert.equal(releaseBlock(cm, '   ').ok, false);                       // a reason is required
    assert.equal(releaseBlock(cm, 'Tested on the machine').ok, true);
    const after = useStore.getState().controlModules[0] as any;
    assert.equal(after.status, 'Released'); assert.equal(after.currentVersion, '1.0');   // accepting is not an edit
    assert.equal(after.waivers.length, 2); assert.equal(after.waivers[0].by, 'po');
    assert.match(after.revisions[after.revisions.length - 1].notes, /accepted 2 checks: Tested on the machine/);
    const now = releaseIssues(after, lists());
    assert.ok(now.length === 2 && now.every(i => i.severity === 'accepted' && i.was === 'error' && i.reason === 'Tested on the machine'));
    assert.equal(errorsOf(now).length, 0);
    revokeAcceptance(after, now[0].text);
    assert.equal(errorsOf(releaseIssues(useStore.getState().controlModules[0], lists())).length, 1);
});
test('bumpVersion', () => { assert.equal(bumpVersion('1.0'), '1.1'); assert.equal(bumpVersion('2.3.9'), '2.3.10'); });

console.log('dfmea guidance');
test('bands', () => { assert.equal(rpnBand(250), 'critical'); assert.equal(rpnBand(100), 'high'); assert.equal(rpnBand(49), 'low'); });
test('severity 9 asks for a safety interlock', () => {
    const b = createEmptyBlock('CM', 'CM_A');
    assert.ok(suggestFor({ severity: 9, occurrence: 2, detection: 2 } as any, b).some(s => s.kind === 'safety'));
});
test('hard to detect sensor gets a plausibility hint and an alarm suggestion', () => {
    const b = { ...createEmptyBlock('CM', 'CM_S'), category: 'Sensor' };
    const tips = suggestFor({ severity: 6, occurrence: 4, detection: 8 } as any, b);
    assert.ok(tips.some(s => /plausibility/i.test(s.text)));
    assert.ok(tips.some(s => s.kind === 'alarm'));
});
test('component risk ranks by RPN and flags missing alternative', () => {
    const part = { id: 'p1', code: 'X', description: 'Motor', manufacturer: '', quantity: 1 };
    const b = { ...createEmptyBlock('CM', 'CM_M'), bom: [part], dfmea: [dfmea({ componentId: 'p1', rpn: 200, occurrence: 7 })] };
    const rows = componentRisks([b as any]);
    assert.equal(rows.length, 1); assert.match(rows[0].hint, /alternative/i);
    assert.equal(blockRisk(b as any).open, 1);
    assert.ok(needsAttention(b.dfmea[0] as any));
});

console.log('store rules');
const reset = () => useStore.setState({ workspaceKind: 'codebase', units: [], equipmentModules: [], controlModules: [], library: [], activeUser: 'tester' } as any);
test('editing a Released block returns it to Draft with a new version and a revision', () => {
    reset();
    const cm = { ...createEmptyBlock('CM', 'CM_A'), description: 'd', code: 'c', status: 'Released' };
    useStore.setState({ controlModules: [cm] } as any);
    useStore.getState().updateEntity(cm.id, 'CM', { code: 'c2' });
    const after = useStore.getState().controlModules[0];
    assert.equal(after.status, 'Draft'); assert.equal(after.currentVersion, '1.1');
    assert.equal(after.revisions[after.revisions.length - 1].notes, 'Edited after release: back to Draft');
});
test('changing only the status of a Released block is not an edit', () => {
    reset();
    const cm = { ...createEmptyBlock('CM', 'CM_A'), status: 'Released' };
    useStore.setState({ controlModules: [cm] } as any);
    useStore.getState().updateEntity(cm.id, 'CM', { status: 'Deprecated' });
    assert.equal(useStore.getState().controlModules[0].status, 'Deprecated');
    assert.equal(useStore.getState().controlModules[0].currentVersion, '1.0');
});
test('machine assembly: copies, names and chosen alternative reach the SBOM', () => {
    reset();
    useStore.setState({ workspaceKind: 'machine', codebase: null } as any);
    const part = { id: 'p1', code: 'MOT-1', description: 'Motor', manufacturer: 'A', quantity: 2, alternatives: [{ id: 'a1', code: 'MOT-2', manufacturer: 'B', description: 'Motor B' }] };
    const cm = { ...createEmptyBlock('CM', 'CM_Head'), bom: [part] };
    useStore.setState({ controlModules: [cm] } as any);
    const st = () => useStore.getState();
    st().addToAssembly(null, cm.id, 'CM');
    const id = st().assembly.tree[0].id;
    st().duplicateAssemblyNode(id, 2);
    assert.deepEqual(st().assembly.tree.map(x => x.label), ['CM_Head 1', 'CM_Head 2', 'CM_Head 3']);
    assert.equal(st().assembly.sbom.find(r => r.supplierCode === 'MOT-1')!.quantity, 6);
    st().updateAssemblyNode(st().assembly.tree[2].id, { componentChoice: { p1: 'a1' } });
    const rows = st().assembly.sbom;
    assert.equal(rows.find(r => r.supplierCode === 'MOT-1')!.quantity, 4);
    assert.equal(rows.find(r => r.supplierCode === 'MOT-2')!.quantity, 2);
});

console.log('code base format');
test('new fields survive a code base round trip', () => {
    const part = { id: 'p1', code: 'X', description: 'Motor', manufacturer: '', quantity: 1, alternatives: [{ id: 'a1', code: 'Y', manufacturer: '', description: '' }] };
    const cm = { ...createEmptyBlock('CM', 'CM_A'), bom: [part], dfmea: [dfmea({ componentId: 'p1', alarmId: 'al1' })] };
    const info = { name: 'CB', version: '1.0.0', description: '', path: '' };
    const { files } = buildCodebaseFiles(info, { ...empty, controlModules: [cm] });
    const back = parseCodebaseFiles(files).lists.controlModules[0] as any;
    assert.equal(back.bom[0].alternatives[0].code, 'Y');
    assert.equal(back.dfmea[0].componentId, 'p1'); assert.equal(back.dfmea[0].alarmId, 'al1');
    assert.equal(stableStringify(back), stableStringify(cm));
});

console.log('machine SBOM and topology');
test('loading the demo machine keeps SBOM, topology nodes and edges', () => {
    const data = { library: defaultLibraryFBs, units: defaultUnits, equipmentModules: defaultEMs, controlModules: defaultCMs, assembly: defaultAssembly };
    useStore.getState().loadProject(JSON.parse(JSON.stringify(data)));
    const a = useStore.getState().assembly;
    assert.equal(a.sbom.length, defaultAssembly.sbom.length);
    assert.equal((a.networkNodes || []).length, defaultAssembly.networkNodes!.length);
    assert.equal((a.networkEdges || []).length, defaultAssembly.networkEdges!.length);
    assert.ok(a.sbom.length > 0 && a.tree.length > 0);
});
test('customer changes on a derived SBOM row survive re-sync; removed parts stay off', () => {
    reset();
    useStore.setState({ workspaceKind: 'machine', codebase: null } as any);
    const parts = [
        { id: 'p1', code: 'MOT-1', description: 'Motor', manufacturer: 'A', quantity: 2 },
        { id: 'p2', code: 'SEN-1', description: 'Sensor', manufacturer: 'A', quantity: 1 },
    ];
    const cm = { ...createEmptyBlock('CM', 'CM_X'), bom: parts };
    useStore.setState({ controlModules: [cm] } as any);
    const st = () => useStore.getState();
    st().addToAssembly(null, cm.id, 'CM');
    const row = (code: string) => st().assembly.sbom.find(r => r.supplierCode === code)!;
    st().overrideSbomRow(row('MOT-1').id, { quantity: 5, supplierCode: 'MOT-9' });
    assert.equal(st().assembly.sbom.find(r => r.supplierCode === 'MOT-9')!.quantity, 5);
    st().addToAssembly(null, cm.id, 'CM');   // any re-sync must keep the customer change
    assert.equal(st().assembly.sbom.find(r => r.supplierCode === 'MOT-9')!.quantity, 5);
    st().removeSbomPart(row('SEN-1').id);
    st().addToAssembly(null, cm.id, 'CM');
    assert.equal(st().assembly.sbom.some(r => r.supplierCode === 'SEN-1'), false);
    assert.equal(st().assembly.sbomRemoved!.length, 1);
    st().restoreSbomPart('p2');
    assert.ok(st().assembly.sbom.some(r => r.supplierCode === 'SEN-1'));
    const back = st().assembly.sbom.find(r => r.supplierCode === 'MOT-9')!;
    st().overrideSbomRow(back.id, null);
    assert.equal(st().assembly.sbom.find(r => r.supplierCode === 'MOT-1')!.quantity, 6);
});

console.log('machine keeps its own blocks when a code base is linked');
test('merge never deletes: adjusted and machine-only blocks survive, untouched ones update', () => {
    const mk = (name: string, code: string) => ({ ...createEmptyBlock('CM', name), description: 'd', code });
    const a = mk('CM_A', 'a1'), b = mk('CM_B', 'b1'), local = mk('CM_Local', 'x');
    const cb1 = { ...empty, controlModules: [a, b] };
    // first link: everything new
    const first = mergeFromCodebase({ ...empty, controlModules: [local] }, cb1);
    assert.equal(first.summary.added, 2); assert.equal(first.summary.machineOnly, 1);
    const cur = first.lists.controlModules as any[];
    assert.equal(cur.length, 3);
    assert.equal(cur.find(e => e.name === 'CM_Local').origin, 'machine');
    // the machine adjusts CM_A (alarms, code...)
    const adj = cur.map(e => (e.name === 'CM_A' ? { ...e, code: 'a-adjusted' } : e));
    assert.ok(isAdjusted(adj.find(e => e.name === 'CM_A')));
    assert.equal(isAdjusted(adj.find(e => e.name === 'CM_B')), false);
    // the code base changes both A and B, and drops nothing; refresh
    const cb2 = { ...empty, controlModules: [{ ...a, code: 'a2' }, { ...b, code: 'b2' }] };
    const second = mergeFromCodebase({ ...empty, controlModules: adj }, cb2);
    const out = second.lists.controlModules as any[];
    assert.equal(out.find(e => e.name === 'CM_A').code, 'a-adjusted');   // kept
    assert.equal(out.find(e => e.name === 'CM_B').code, 'b2');           // updated
    assert.equal(out.find(e => e.name === 'CM_Local').code, 'x');        // kept
    assert.equal(second.summary.keptAdjusted, 1); assert.equal(second.summary.adjustedNewer, 1);
    // the code base drops CM_B: the machine keeps it as its own
    const third = mergeFromCodebase({ ...empty, controlModules: out }, { ...empty, controlModules: [{ ...a, code: 'a2' }] });
    assert.equal((third.lists.controlModules as any[]).find(e => e.name === 'CM_B').origin, 'machine');
    assert.equal(third.lists.controlModules.length, 3);
});
test('assembling: a code base block must be Released unless adjusted; machine-only is free', () => {
    const base = { ...createEmptyBlock('CM', 'CM_A'), description: 'd', code: 'c' } as any;
    assert.equal(isAssemblable({ ...base, origin: 'codebase', baseline: contentHash(base), status: 'Draft' }), false);
    assert.equal(isAssemblable({ ...base, origin: 'codebase', baseline: contentHash(base), status: 'Released' }), true);
    assert.equal(isAssemblable({ ...base, origin: 'codebase', baseline: contentHash(base), code: 'changed', status: 'Draft' }), true);
    assert.equal(isAssemblable({ ...base, origin: 'machine', status: 'Draft' }), true);
});

console.log('opening a code base folder');
test('reads the current layout and the older Git-export layout', () => {
    const cm = { ...createEmptyBlock('CM', 'CM_A'), description: 'd', code: 'c' };
    const { files } = buildCodebaseFiles({ name: 'CB', version: '2.0.0', description: '', path: '' }, { ...empty, controlModules: [cm] });
    const now = parseCodebaseFiles(files);
    assert.equal(now.recognized, 1); assert.equal(now.info.version, '2.0.0'); assert.equal(now.lists.controlModules.length, 1);
    const legacy = parseCodebaseFiles({ 'physical_hierarchy/control_modules/CM_A.json': JSON.stringify(cm), 'software_library/function_blocks/FB_X.json': JSON.stringify(createEmptyBlock('FB', 'FB_X')) });
    assert.equal(legacy.recognized, 2); assert.equal(legacy.lists.library.length, 1); assert.equal(legacy.lists.controlModules.length, 1);
    assert.equal(parseCodebaseFiles({}).recognized, 0);
});

console.log('hardware in the code base');
const dev = (hardware: string, ip: string, id: string) => ({ id, type: 'Hardware', hardware, firmware: '', quantity: 1, notes: '', ipAddress: ip, supplierCode: '' }) as any;
test('hardware travels with the code base (hardware.json) and merging only adds', () => {
    const plc = dev('CPU 1516', '192.168.0.1', 'h1'), drv = dev('G120 drive', '192.168.0.20', 'h2');
    const cb = { sbom: [plc, drv], nodes: [{ id: 'n1', sbomId: 'h1', x: 0, y: 0, label: 'CPU', ip: '', type: 'Hardware', note: '' }, { id: 'n2', sbomId: 'h2', x: 200, y: 0, label: 'Drive', ip: '', type: 'Hardware', note: '' }], edges: [{ id: 'e1', source: 'n1', target: 'n2', protocol: 'PROFINET' }] };
    const { files } = buildCodebaseFiles({ name: 'CB', version: '1.0.0', description: '', path: '' }, empty, cb);
    const back = parseCodebaseFiles(files).hardware;
    assert.equal(back.sbom.length, 2); assert.equal(back.nodes.length, 2); assert.equal(back.edges[0].protocol, 'PROFINET');
    assert.equal(parseCodebaseFiles({}).hardware.sbom.length, 0);                 // a code base without hardware.json still opens
    // a machine that already has the CPU (with another row id) and a customer-added switch
    const machine = { sbom: [dev('CPU 1516', '192.168.0.1', 'm1'), dev('Customer switch', '192.168.0.9', 'm2')], nodes: [{ id: 'mn1', sbomId: 'm1', x: 0, y: 0, label: 'CPU', ip: '', type: 'Hardware', note: '' }], edges: [] };
    const merged = mergeHardware(machine, back);
    assert.equal(merged.added, 1);                                                  // only the drive is new
    assert.equal(merged.set.sbom.length, 3);
    assert.ok(merged.set.sbom.some(h => h.hardware === 'Customer switch'));         // customer change kept
    const drive = merged.set.sbom.find(h => h.hardware === 'G120 drive')!;
    assert.ok(merged.set.nodes.some(n => n.sbomId === drive.id));
    assert.equal(merged.set.edges.length, 1);                                       // the link CPU-drive follows, on the machine's own nodes
    assert.equal(merged.set.edges[0].source, 'mn1');
    assert.equal(mergeHardware(merged.set, back).added, 0);                         // doing it again changes nothing
});
test('importing a PLC project into the code base adds blocks as Draft and the hardware, without duplicating', () => {
    useStore.setState({ workspaceKind: 'codebase', library: [], units: [], equipmentModules: [], controlModules: [], assembly: { ...defaultAssembly, sbom: [], networkNodes: [], networkEdges: [], tree: [] } } as any);
    const cm = { ...createEmptyBlock('CM', 'CM_Imported'), description: 'd', code: 'x', status: 'Released' } as any;
    const project = { library: [], units: [], equipmentModules: [], controlModules: [cm],
        assembly: { sbom: [dev('CPU 1516', '192.168.0.1', 'p1')], networkNodes: [{ id: 'pn1', sbomId: 'p1', x: 0, y: 0, label: 'CPU', ip: '', type: 'Hardware', note: '' }], networkEdges: [] } };
    const r1 = addProjectToCodebase(project);
    assert.equal(r1.added, 1); assert.equal(r1.hardwareAdded, 1);
    const st = useStore.getState();
    assert.equal(st.controlModules[0].status, 'Draft');                             // never Released by an import
    assert.equal(st.assembly.sbom.length, 1); assert.equal(st.assembly.networkNodes!.length, 1);
    const r2 = addProjectToCodebase(project);                                       // same project again
    assert.equal(r2.added, 0); assert.equal(r2.skipped, 1); assert.equal(r2.hardwareAdded, 0);
    assert.equal(useStore.getState().assembly.sbom.length, 1);
});

console.log('machine against the code base');
test('editing a code base block on a machine keeps the code base copy and lists the changes', () => {
    const cm = { ...createEmptyBlock('CM', 'CM_Valve'), description: 'Opens the valve.', code: 'x := 1;', status: 'Released' } as any;
    const { lists } = mergeFromCodebase(empty, { ...empty, controlModules: [cm] });
    useStore.setState({ workspaceKind: 'machine', ...lists, assembly: { ...defaultAssembly, tree: [], sbom: [] } } as any);
    const id = lists.controlModules[0].id;
    useStore.getState().updateEntity(id, 'CM', { description: 'Opens the valve twice.' });
    useStore.getState().addAlarm(id, { id: 'a1', alarmId: 'ALM_1', message: 'Valve stuck', level: 'Fault', triggerVariable: 'x', action: 'Stop', linkedModules: [] } as any);
    const e = useStore.getState().controlModules[0] as any;
    assert.ok(isAdjusted(e));
    assert.equal(e.baseSnapshot.description, 'Opens the valve.');
    const ch = blockDeviations(e).map(c => c.text).join('|');
    assert.match(ch, /Description/); assert.match(ch, /Alarm added: ALM_1/);
    useStore.getState().revertToCodebase(id);
    assert.ok(!isAdjusted(useStore.getState().controlModules[0]));
});
test('SBOM: rows added on the machine and changed derived rows are deviations', () => {
    const d = sbomDeviations([
        { id: '1', type: 'Hardware', hardware: 'Extra drive', firmware: '', quantity: 1, notes: '' },
        { id: '2', type: 'Hardware', hardware: 'Motor', firmware: '', quantity: 3, notes: '', sourcePartId: 'p', overrides: { quantity: 3 } },
        { id: '3', type: 'Hardware', hardware: 'Switch', firmware: '', quantity: 1, notes: '', fromCodebase: true, codebaseKey: 'hardware|switch||' },
    ] as any);
    assert.equal(d.length, 2);
});
test('machine DFMEA includes assigned function blocks and goes past missing blocks', () => {
    const fb = { ...createEmptyBlock('FB', 'FB_Drive'), dfmea: [dfmea({ rpn: undefined, severity: 4, occurrence: 5, detection: 6 })] } as any;
    const cm = { ...createEmptyBlock('CM', 'CM_Motor'), assignedFBs: [fb.id], dfmea: [dfmea()] } as any;
    const tree = [{ id: 'n0', refId: 'missing', level: 'UN', children: [{ id: 'n1', refId: cm.id, level: 'CM', children: [] }] }];
    const all = getAssemblyDFMEA({ library: [fb], units: [], equipmentModules: [], controlModules: [cm], assembly: { tree } });
    assert.equal(all.length, 2);
    assert.ok(all.some(d => d.rpn === 120 && /FB_Drive/.test(d.context)));
});
test('FDS: descriptions first, deviations marked NOT APPROVED', () => {
    const st = useStore.getState();
    const id = st.controlModules[0].id;
    st.updateEntity(id, 'CM', { description: 'Changed here.' });
    const s2 = useStore.getState();
    const html = fdsToHtml(buildFds({ ...defaultAssembly, name: 'M1', tree: [{ id: 'n', refId: id, level: 'CM', children: [] }], sbom: [] } as any,
        { library: s2.library, units: s2.units, equipmentModules: s2.equipmentModules, controlModules: s2.controlModules } as any));
    assert.match(html, /Functional description/); assert.match(html, /Changed here\./); assert.match(html, /NOT APPROVED/);
});

console.log('IEC 62443 zones, conduits, checklist');
const net = () => ({
    ...defaultAssembly, tree: [],
    sbom: [
        { id: 'r1', type: 'Hardware', hardware: 'Siemens PLC S7-1500', firmware: '', quantity: 1, notes: '', ipAddress: '192.168.193.180', securityZone: 'Machine' },
        { id: 'r2', type: 'Hardware', hardware: 'Siemens HMI', firmware: '', quantity: 1, notes: '', ipAddress: '192.168.193.181', securityZone: 'Machine' },
        { id: 'r3', type: 'Hardware', hardware: 'Secomea remote access', firmware: '', quantity: 1, notes: '', ipAddress: '10.0.193.1', securityZone: 'Remote' },
        { id: 'r4', type: 'Hardware', hardware: 'Customer ERP', firmware: '', quantity: 1, notes: '', ipAddress: '10.0.0.5' },
    ],
    networkNodes: [
        { id: 'n1', sbomId: 'r1', x: 0, y: bandY('1') + 60 }, { id: 'n2', sbomId: 'r2', x: 0, y: bandY('2') + 60 },
        { id: 'n3', sbomId: 'r3', x: 0, y: bandY('3.5') + 60 }, { id: 'n4', sbomId: 'r4', x: 0, y: bandY('4') + 60 },
    ],
    networkEdges: [
        { id: 'e1', source: 'n1', target: 'n2', protocol: 'PROFINET' },
        { id: 'e2', source: 'n3', target: 'n1', protocol: 'Modbus TCP' },
        { id: 'e3', source: 'n4', target: 'n1', protocol: 'OPC UA' },
    ],
}) as any;
test('zones come from the SBOM, conduits from links that cross zones', () => {
    const a = net();
    const z = effectiveZones(a);
    assert.deepEqual(z.map(x => x.name), ['Machine', 'Remote']);
    const c = deriveConduits(a, z);
    assert.equal(c.length, 1); assert.equal(c[0].edges.length, 1); assert.deepEqual(c[0].protocols, ['Modbus TCP']);
});
test('Purdue band of a node and a first guess from the name', () => {
    assert.equal(levelOfY(bandY('3.5') + 60), '3.5');
    assert.equal(guessPurdue({ hardware: 'Secomea SiteManager', type: 'Hardware' } as any), '3.5');
    assert.equal(guessPurdue({ hardware: 'Siemens inverter G120', type: 'Hardware' } as any), '0');
    assert.equal(guessPurdue({ hardware: 'Siemens HMI', type: 'Hardware' } as any), '2');
});
test('checks: device without zone, conduit without firewall, IT straight to PLC, protocol without authentication', () => {
    const t = securityChecks(net()).map(f => f.text).join('\n');
    assert.match(t, /without a zone: Customer ERP/);
    assert.match(t, /no firewall/);
    assert.match(t, /must pass the industrial DMZ/);
    assert.match(t, /Modbus TCP has no authentication/);
    assert.match(t, /SL-T not set/);
});
test('checklist: SL-A is the highest level whose requirements are all met or N/A', () => {
    const a = net();
    a.securityZones = [{ id: 'z1', name: 'Machine', color: '#000', slt: [2, 2, 2, 1, 1, 1, 1] }];
    const sl1fr1 = REQUIREMENTS_62443_3_3.filter(r => r.fr === 1 && r.sl === 1);
    const sl2fr1 = REQUIREMENTS_62443_3_3.filter(r => r.fr === 1 && r.sl === 2);
    a.security = { answers: Object.fromEntries([...sl1fr1.map(r => [r.id, { status: 'yes' }]), ...sl2fr1.map((r, i) => [r.id, { status: i ? 'na' : 'yes' }])]) };
    const r = checklistResult(a);
    assert.equal(r[0].slt, 2); assert.equal(r[0].sla, 2); assert.equal(r[0].required, sl1fr1.length + sl2fr1.length); assert.equal(r[0].open.length, 0);
    assert.equal(r[1].sla, 0);
    assert.equal(REQUIREMENTS_62443_3_3.length, 100);
});
test('FDS carries GAMP and the 62443 chapter', () => {
    const a = { ...net(), gamp: { documentNumber: 'FDS-001', gxpAssessment: 'Direct', systemCategory: 5 } };
    const html = fdsToHtml(buildFds(a, { library: [], units: [], equipmentModules: [], controlModules: [] } as any));
    assert.match(html, /FDS-001/); assert.match(html, /GAMP 5 classification/); assert.match(html, /Conduits/); assert.match(html, /62443-3-3/); assert.match(html, /Traceability/);
});

console.log('approvals, code base import, phase 2');
test('an approval holds until the block changes again', () => {
    const cm = { ...createEmptyBlock('CM', 'CM_X'), origin: 'machine' } as any;
    const a: any = { approvals: { [blockKey(cm)]: { hash: blockHash(cm), by: 'T', date: '2026-12-02', reason: 'customer CR-7' } } };
    assert.ok(blockApproval(a, cm)); assert.ok(!needsApproval(a, cm));
    const changed = { ...cm, description: 'other' };
    assert.ok(!blockApproval(a, changed)); assert.ok(needsApproval(a, changed));
});
test('a JSON made elsewhere goes into the code base as Draft blocks', () => {
    useStore.setState({ workspaceKind: 'codebase', library: [], units: [], equipmentModules: [], controlModules: [], assembly: { ...defaultAssembly, sbom: [], networkNodes: [], networkEdges: [], tree: [] } } as any);
    const raw = { controlModules: [{ name: 'CM_Pump', level: 'CM', description: 'Pumps', status: 'Released', variables: [{ name: 'Run' }] }], assembly: { sbom: [{ hardware: 'Pump drive', type: 'Hardware' }] } };
    const r = addProjectToCodebase(normalizeProjectData(raw));
    assert.equal(r.added, 1); assert.equal(r.hardwareAdded, 1);
    const cm = useStore.getState().controlModules[0];
    assert.equal(cm.name, 'CM_Pump'); assert.equal(cm.status, 'Draft'); assert.ok(cm.id);
});
test('SL-C of a device from capabilities, a certificate wins', () => {
    assert.deepEqual(deviceSlc({ sec: { caps: { auth: true, uniqueUsers: true, roles: true, encryption: true, audit: true, backup: true } } } as any), [2, 2, 0, 2, 0, 1, 1]);
    assert.deepEqual(deviceSlc({ sec: { cert: [3, 3, 3, 3, 3, 3, 3], caps: {} } } as any), [3, 3, 3, 3, 3, 3, 3]);
});
test('risk questionnaire proposes an SL-T, raised by the attacker when exposed', () => {
    const p = proposeSlt({ safety: 4, environment: 1, production: 3, quality: 4, data: 2, remote: true, plant: true, actor: 3 });
    assert.equal(p.likelihood, 3);
    assert.equal(p.slt[0], 3);            // 4 x 3 = 12 -> 3
    assert.equal(p.slt[3], 3);            // data 2 x 3 = 6 -> 2, raised to the attacker 3
    assert.ok(p.complete);
    assert.deepEqual(proposeSlt({}).slt, [0, 0, 0, 0, 0, 0, 0]);
});
test('gaps: zone capability below its target', () => {
    const a = net();
    a.securityZones = [{ id: 'z1', name: 'Machine', color: '#000', slt: [2, 2, 1, 1, 1, 1, 1] }];
    const g = securityGaps(a).find(x => x.name === 'Machine')!;
    assert.deepEqual(g.frs, [1, 2, 3, 4, 5, 6, 7]);   // nothing declared: SL-C 0; FR5 0 too, the conduit to Remote has no firewall
    assert.equal(zoneSlc(a, a.securityZones[0]).unassessed.length, 2);
});

console.log('62443 as yes / no questions, Purdue levels');
test('every requirement and every device capability has its questions', () => {
    assert.deepEqual(Object.keys(QUESTIONS_62443_3_3).sort(), REQUIREMENTS_62443_3_3.map(r => r.id).sort());
    assert.deepEqual(Object.keys(QUESTIONS_MACHINERY).sort(), MACHINERY_REGULATION_CYBER.map(r => r.id).sort());
    assert.deepEqual(Object.keys(CAP_QUESTION).sort(), CAPS.map(c => c.id).sort());
    const none = devicesByKind({ sbom: [], networkNodes: [] } as any);
    for (const q of [...Object.values(QUESTIONS_62443_3_3), ...Object.values(QUESTIONS_MACHINERY)].flat()) {
        assert.match(q, /\?$/);
        assert.doesNotMatch(askAbout(q, none), /[{}]/);
    }
});
test('questions name the devices of the machine', () => {
    const k = devicesByKind(net());
    assert.equal(askAbout('On {remote}, is it on?', k), 'On "Secomea remote access", is it on?');
    assert.equal(askAbout('On {safety}, is it on?', k), 'On the safety controller, is it on?');
    assert.match(askAbout('{plc}', { ...k, plc: ['A', 'B', 'C'] }), /all 3 PLCs/);
});
test('a requirement is met only when each of its questions is', () => {
    assert.equal(statusOfParts(['yes', 'yes']), 'yes'); assert.equal(statusOfParts(['yes', 'na']), 'yes'); assert.equal(statusOfParts(['na', 'na']), 'na');
    assert.equal(statusOfParts(['yes', null]), 'check'); assert.equal(statusOfParts(['yes', 'no', null]), 'no'); assert.equal(statusOfParts([null, undefined]), undefined);
    // answers saved before the questions existed
    assert.deepEqual(partAnswers({ status: 'yes' }, 2), ['yes', 'yes']);
    assert.deepEqual(partAnswers({ status: 'no' }, 2), [undefined, undefined]);
});
test('answering, clearing and noting a question', () => {
    useStore.setState({ assembly: { ...defaultAssembly, security: undefined } } as any);
    const get = () => useStore.getState().assembly.security?.answers?.['SR 1.4b'];
    answerQuestion('answers', 'SR 1.4b', 2, 0, 'yes'); assert.equal(get()!.status, 'check');
    answerQuestion('answers', 'SR 1.4b', 2, 1, 'yes'); assert.equal(get()!.status, 'yes');
    setAnswer('answers', 'SR 1.4b', { note: 'manual p. 4' }); assert.deepEqual(get()!.parts, ['yes', 'yes']);
    answerQuestion('answers', 'SR 1.4b', 2, 0, undefined); assert.equal(get()!.status, 'check'); assert.equal(get()!.note, 'manual p. 4');
    setAnswer('answers', 'SR 1.4b', { note: '' });
    answerQuestion('answers', 'SR 1.4b', 2, 1, undefined); assert.equal(get(), undefined);   // cleared, not turned into a No
});
test('verdict: unknown while something is missing, no when something is wrong', () => {
    const empty: any = { ...net(), networkNodes: [], networkEdges: [], sbom: [] };
    assert.equal(securityVerdict(empty).answer, 'unknown');
    assert.equal(securityVerdict(net()).answer, 'no');       // the office is linked straight to the PLC
    const ok: any = { ...empty, securityZones: [{ id: 'z', name: 'M', color: '#000', slt: [1, 1, 1, 1, 1, 1, 1] }] };
    ok.sbom = [{ id: 'x', type: 'Hardware', hardware: 'PLC', ipAddress: '10.0.0.1', securityZone: 'M', sec: { cert: [2, 2, 2, 2, 2, 2, 2] } }];
    ok.security = { answers: Object.fromEntries(REQUIREMENTS_62443_3_3.filter(r => r.sl === 1).map(r => [r.id, { status: 'yes' }])) };
    assert.deepEqual(securityVerdict(ok), { answer: 'yes', reasons: [] });
    ok.security.answers['SR 1.1'] = { status: 'no' };
    assert.equal(securityVerdict(ok).answer, 'no');
});
test('every finding says what to do', () => {
    for (const f of securityChecks(net())) { assert.ok(f.todo.length > 10); assert.ok(f.step); }
});
test('a confirmed Purdue level holds until the device moves to another band', () => {
    const nodes = [{ id: 'a', x: 260, y: bandY('5') + 60 }, { id: 'b', x: 260, y: bandY('1') + 60 }];
    const [a] = placeInLevel<any>(nodes, 'a', '1', true);
    assert.equal(levelOfY(a.y), '1'); assert.ok(levelIsConfirmed(a)); assert.ok(a.x > 260);   // beside b, not on top of it
    assert.ok(!levelIsConfirmed({ ...a, y: bandY('0') + 60 }));
});
test('a map drawn without levels starts from the names; saved levels are never moved', () => {
    const row = (id: string, hardware: string) => ({ id, type: 'Hardware', hardware, firmware: '', quantity: 1, notes: '' });
    const sbom: any[] = [row('p', 'PLC S7-1500'), row('h', 'HMI panel'), row('d', 'Drive G120')];
    const at = (p: number, h: number, d: number): any[] => [{ id: '1', sbomId: 'p', x: 0, y: p }, { id: '2', sbomId: 'h', x: 0, y: h }, { id: '3', sbomId: 'd', x: 0, y: d }];
    const levels = (n: any[]) => n.map(x => levelOfY(x.y));
    const drawn = startLevels(at(40, 190, 350), sbom);
    assert.deepEqual(levels(drawn), ['1', '2', '0']); assert.ok(drawn.every(n => !levelIsConfirmed(n)));   // still to be confirmed
    assert.equal(startLevels(drawn, sbom), drawn);                        // second load: nothing moves
    const saved = at(40, bandY('2') + 60, bandY('0') + 60);
    assert.equal(startLevels(saved, sbom), saved);                        // has levels, even if one looks wrong
    const confirmed = at(60, 190, 350); confirmed[0].levelConfirmed = '5';
    assert.equal(startLevels(confirmed, sbom), confirmed);
    assert.deepEqual(levels(normalizeProjectData({ assembly: { sbom, networkNodes: at(40, 190, 350) } }).assembly.networkNodes!), ['1', '2', '0']);
    assert.ok(levels(defaultAssembly.networkNodes!).every(l => l !== '5'));
});
test('a device answered No everywhere counts as assessed', () => {
    assert.ok(deviceAssessed({ sec: { caps: { auth: false } } } as any)); assert.ok(!deviceAssessed({} as any));
});

console.log(`\n${n} tests passed`);
