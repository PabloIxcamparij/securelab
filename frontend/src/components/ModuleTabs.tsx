import type { Tab } from '../hooks/useModule';

export function ModuleTabs({ tab, setTab }: { tab: Tab; setTab: (tab: Tab) => void }) {
  return (
    <div className="flex gap-1 border-b border-slate-200">
      {(
        [
          ['laboratorio', 'Laboratorio'],
          ['teoria', 'Teoría'],
          ['codigo', 'Código vulnerable vs. seguro'],
        ] as const
      ).map(([k, label]) => (
        <button
          key={k}
          onClick={() => setTab(k)}
          className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
