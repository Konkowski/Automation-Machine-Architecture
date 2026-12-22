// ============================================================
// AMA — CRA SBOM panel: who makes the machine, yes/no questions on what
// is still missing, and the CycloneDX file.
// ============================================================
import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, ShieldCheck } from 'lucide-react';
import { useStore } from '../lib/store';
import { craChecks, craRows } from '../lib/craSbom';
import { downloadCraSbom } from '../lib/craSbomActions';
import { CommitInput } from './CommitInput';
import type { MachineMaker } from '../types/machine';

const FIELDS: { key: keyof MachineMaker; label: string; placeholder: string }[] = [
    { key: 'name', label: 'Manufacturer', placeholder: 'Company that sells the machine' },
    { key: 'email', label: 'E-mail', placeholder: 'security@company.com' },
    { key: 'url', label: 'Website', placeholder: 'https://www.company.com' },
];

export const CraSbomPanel: React.FC = () => {
    const assembly = useStore(s => s.assembly);
    const library = useStore(s => s.library);
    const units = useStore(s => s.units);
    const equipmentModules = useStore(s => s.equipmentModules);
    const controlModules = useStore(s => s.controlModules);
    const [open, setOpen] = useState(false);
    const checks = useMemo(() => craChecks(assembly, { library, units, equipmentModules, controlModules }), [assembly, library, units, equipmentModules, controlModules]);
    const yes = checks.filter(c => c.yes).length;
    const left = (assembly.sbom || []).length - craRows(assembly).length;
    const setMaker = (key: keyof MachineMaker, v: string) => {
        const st = useStore.getState();
        st.updateAssemblyMeta({ maker: { ...(st.assembly.maker || {}), [key]: v.trim() } });
    };
    return (
        <section className="cra-panel">
            <div className="cra-head">
                <button type="button" className="cra-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
                    {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    <ShieldCheck size={16} />
                    <strong>SBOM for the Cyber Resilience Act</strong>
                    <span className={`badge ${yes === checks.length ? 'badge-success' : 'badge-warning'}`}>{yes} of {checks.length} answers are YES</span>
                </button>
                <button className="btn btn-primary btn-sm" onClick={downloadCraSbom} title="CycloneDX 1.6 JSON file, read by vulnerability scanners"><Download size={14} /> CycloneDX file</button>
            </div>
            {open && (
                <div className="cra-body">
                    <div className="cra-maker">
                        {FIELDS.map(f => (
                            <label key={f.key}>
                                <span className="form-label">{f.label}</span>
                                <CommitInput className="input input-sm" value={assembly.maker?.[f.key]} placeholder={f.placeholder} onCommit={v => setMaker(f.key, v)} />
                            </label>
                        ))}
                    </div>
                    <ol className="cra-checks">
                        {checks.map(c => (
                            <li key={c.id}>
                                <span className={`badge cra-answer ${c.yes ? 'badge-success' : 'badge-danger'}`}>{c.yes ? 'YES' : 'NO'}</span>
                                <div>
                                    <div>{c.question}</div>
                                    {!c.yes && (<>
                                        <div className="cra-fix">{c.fix}</div>
                                        <details>
                                            <summary>{c.missing.length} to fix</summary>
                                            <ul>{c.missing.map((x, i) => <li key={i}>{x}</li>)}</ul>
                                        </details>
                                    </>)}
                                </div>
                            </li>
                        ))}
                    </ol>
                    <p className="cra-note">
                        The file can be downloaded with answers still on NO: what is missing is left out, never invented. IP and MAC addresses are not written in it.
                        {left > 0 && <> {left} row{left > 1 ? 's are' : ' is'} left out (unticked in the row, or quantity 0).</>}
                    </p>
                </div>
            )}
        </section>
    );
};
