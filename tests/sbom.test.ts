import assert from 'node:assert/strict';
import { defaultLibraryFBs, defaultUnits, defaultEMs, defaultCMs, defaultAssembly } from '../lib/defaults';
import { buildCraSbom, craChecks, idKind, known } from '../lib/craSbom';
import { buildGitStructure } from '../lib/gitExport';
import { normalizeAssembly } from '../lib/normalize';

let n = 0;
const test = (name: string, fn: () => void) => {
    try { fn(); n++; console.log('  ok  ' + name); }
    catch (e: any) { console.error('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; }
};
const db = { library: defaultLibraryFBs, units: defaultUnits, equipmentModules: defaultEMs, controlModules: defaultCMs };
const now = new Date('2026-12-22T10:00:00.123Z');
const CPE = 'cpe:2.3:o:acme:plc_firmware:*:*:*:*:*:*:*:*';
const row = (over: any = {}) => ({ id: 'r1', type: 'Hardware', hardware: 'PLC', firmware: 'v38.011', quantity: 1, notes: '', manufacturer: 'Acme', supplierCode: 'P-1', ...over });
const machine = (rows: any[], over: any = {}) => ({ ...defaultAssembly, sbom: rows, ...over }) as any;
const build = (rows: any[], over: any = {}) => buildCraSbom(machine(rows, over), db, now);
const comp = (b: any, ref: string) => b.components.find((c: any) => c['bom-ref'] === ref);
const answer = (rows: any[], id: string, over: any = {}) => craChecks(machine(rows, over), db).find(c => c.id === id)!;

console.log('CRA SBOM (CycloneDX)');
test('header, and the same content gives the same file', () => {
    const b = build([row()]);
    assert.equal(b.bomFormat, 'CycloneDX'); assert.equal(b.specVersion, '1.6');
    assert.equal(b.metadata.timestamp, '2026-12-22T10:00:00Z');
    assert.match(b.serialNumber, /^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.deepEqual(build([row()]), b);
    assert.notEqual(build([row({ firmware: 'v39' })]).serialNumber, b.serialNumber);
});
test('references are unique and every dependency exists', () => {
    const b = build([...defaultAssembly.sbom, row(), row({ id: 's', type: 'Software' }), row({ id: 'v', type: 'Service' })]);
    const refs = [b.metadata.component, ...b.components, ...b.services].map((c: any) => c['bom-ref']);
    assert.equal(new Set(refs).size, refs.length);
    assert.deepEqual(b.dependencies.map((d: any) => d.ref).sort(), [...refs].sort());
    for (const d of b.dependencies) for (const x of d.dependsOn || []) assert.ok(refs.includes(x), x);
});
test('firmware is its own component and its CPE gets the installed version', () => {
    const b = build([row({ softwareId: CPE })]);
    assert.equal(comp(b, 'firmware:r1').cpe, 'cpe:2.3:o:acme:plc_firmware:38.011:*:*:*:*:*:*:*');
    assert.equal(comp(b, 'item:r1').cpe, undefined);
    assert.deepEqual(b.dependencies.find((d: any) => d.ref === 'item:r1').dependsOn, ['firmware:r1']);
    const special = build([row({ softwareId: CPE, firmware: '1.0+b2' })]);
    assert.equal(comp(special, 'firmware:r1').cpe, 'cpe:2.3:o:acme:plc_firmware:1.0\\+b2:*:*:*:*:*:*:*');
});
test('placeholders are left out, not written', () => {
    const text = JSON.stringify(build([row({ firmware: 'TBC', manufacturer: 'TBC', supplierCode: '25B-xxxx (rating TBC)' })]));
    assert.doesNotMatch(text, /TBC|xxxx/);
    assert.equal(known('NX-ECC203'), 'NX-ECC203');
});
test('no IP, no MAC, no row that was unticked', () => {
    const b = build([row({ ipAddress: '192.168.1.5', macAddress: 'AA:BB:CC:DD:EE:FF' }), row({ id: 'pc', hardware: 'Service laptop', notInSbom: true }), row({ id: 'zero', hardware: 'Spare', quantity: 0 })]);
    assert.doesNotMatch(JSON.stringify(b), /192\.168|AA:BB|laptop|Spare/);
});
test('PLC blocks are listed with their versions', () => {
    const b = build([]);
    const un = comp(b, 'block:demo-un-line');
    assert.equal(un.type, 'library'); assert.equal(un.version, defaultUnits[0].currentVersion);
    assert.deepEqual(b.dependencies.find((d: any) => d.ref === 'block:demo-un-line').dependsOn.sort(), ['block:demo-em-conveyance', 'block:demo-em-rejection']);
});
test('identifiers: CPE 2.3 and purl only', () => {
    assert.equal(idKind(CPE), 'cpe'); assert.equal(idKind('pkg:npm/zustand@5.0.11'), 'purl');
    assert.equal(idKind('cpe:/o:acme:x'), 'invalid'); assert.equal(idKind('Studio 5000'), 'invalid'); assert.equal(idKind(''), 'none');
    assert.equal(comp(build([row({ softwareId: 'nonsense' })]), 'firmware:r1').cpe, undefined);
});
test('yes/no answers', () => {
    const good = [row({ softwareId: CPE })], maker = { maker: { name: 'Acme Machines', email: 'security@example.com' } };
    assert.deepEqual(craChecks(machine(good, maker), db).filter(c => !c.yes).map(c => c.id), []);
    assert.equal(answer(good, 'contact', { maker: { email: 'nobody' } }).yes, false);
    assert.equal(answer([row({ firmware: '' })], 'version').yes, false);
    assert.equal(answer([row({ softwareId: CPE.replace(':o:', ':h:') })], 'id').yes, false);
    assert.equal(answer([row({ softwareId: CPE.replace('firmware:*', 'firmware:37.011') })], 'match').yes, false);
    assert.equal(answer([row({ softwareId: 'pkg:npm/%40a/b@38.011' })], 'match').yes, true);
    assert.equal(answer([row({ softwareId: 'pkg:npm/%40a/b@1.0' })], 'match').yes, false);
});
test('in the Git export, and the manufacturer survives a reload', () => {
    const files = buildGitStructure(machine([row()]), db);
    assert.equal(JSON.parse(files['sbom/machine.cdx.json']).bomFormat, 'CycloneDX');
    assert.deepEqual(normalizeAssembly({ ...defaultAssembly, maker: { name: 'A' } }).maker, { name: 'A' });
});

console.log(`\n${n} SBOM tests passed`);
