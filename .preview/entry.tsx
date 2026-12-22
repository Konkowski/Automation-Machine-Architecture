import React, { useState } from 'react';
import ReactDOM from 'react-dom/client';
import App from '../App';
import '../styles/theme.css';
import './mobile.css';
import machine from '../examples/tablet-press/TP-200_machine.json';
import { useStore } from '../lib/store';
import { runCommandWhenReady } from '../lib/commands';
import { toast } from '../components/Toaster';

// Browser dialogs do not open inside the page
window.confirm = () => true;
window.alert = (m?: string) => { toast(String(m ?? '')); };
window.prompt = () => 'Prévia';

useStore.getState().loadProject(machine);

const run = (d: string) => window.dispatchEvent(new CustomEvent('ama-command', { detail: d }));
const when = (find: () => HTMLElement | null | undefined, act: (e: HTMLElement) => void, n = 40) => {
  const e = find();
  if (e) act(e); else if (n) setTimeout(() => when(find, act, n - 1), 50);
};
const step = (word: RegExp, target = '') => when(
  () => [...document.querySelectorAll<HTMLElement>('.sec-steps button')].find(b => word.test(b.textContent || '')),
  b => { b.click(); setTimeout(() => ((target && document.querySelector(target)) || document.querySelector('.sec-steps')?.nextElementSibling)?.scrollIntoView(), 120); });

const VIEWS: { name: string; note: string; open: () => void }[] = [
  { name: 'GAMP', note: 'Responda Yes ou No e veja os campos de GAMP aparecerem ou sumirem.', open: () => { run('nav:/project'); when(() => document.querySelector<HTMLElement>('.gamp-switch'), e => e.scrollIntoView({ block: 'center' })); } },
  { name: '62443', note: 'Os requisitos como perguntas de sim ou não.', open: () => { run('nav:/security'); step(/checklist/i, '.sec-tools'); } },
  { name: 'Purdue', note: 'Os dispositivos por nível, do escritório até a máquina.', open: () => { run('nav:/security'); step(/purdue|level/i); } },
  { name: 'SBOM', note: 'Toque em "CycloneDX file" para ver o arquivo gerado.', open: () => { run('nav:/assembly'); runCommandWhenReady('asm:view:sbom'); when(() => document.querySelector<HTMLElement>('.cra-panel'), e => e.scrollIntoView()); } },
];

const Preview: React.FC = () => {
  const [at, setAt] = useState(-1);
  return <>
    <p className="pv-note">{at < 0 ? 'Prévia com uma máquina inventada. Escolha uma mudança na barra de baixo.' : VIEWS[at].note}</p>
    <div className="pv-app"><App /></div>
    <nav className="pv-bar" aria-label="Mudanças">
      {VIEWS.map((v, i) => <button key={v.name} className={i === at ? 'on' : ''} onClick={() => { setAt(i); v.open(); }}>{v.name}</button>)}
    </nav>
  </>;
};
ReactDOM.createRoot(document.getElementById('root')!).render(<Preview />);
