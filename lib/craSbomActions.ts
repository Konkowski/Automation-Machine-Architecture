// AMA — Download the CRA SBOM of the open machine.
import { saveAs } from 'file-saver';
import { useStore } from './store';
import { safeFileName } from './helpers';
import { craChecks, craSbomText } from './craSbom';
import { toast } from '../components/Toaster';

export function downloadCraSbom(): void {
    const { assembly, library, units, equipmentModules, controlModules } = useStore.getState();
    const db = { library, units, equipmentModules, controlModules };
    saveAs(new Blob([craSbomText(assembly, db, new Date())], { type: 'application/vnd.cyclonedx+json' }), `${safeFileName(assembly.name)}.cdx.json`);
    const no = craChecks(assembly, db).filter(c => !c.yes).length;
    if (no) toast(`SBOM downloaded, but it is incomplete: ${no} answer(s) are NO (Assembly → SBOM).`, 'info');
    else toast('SBOM downloaded.', 'success');
}
