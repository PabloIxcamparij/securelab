import { useEffect, useRef, useState } from 'react';
import { api, ApiError, type LabMode, type LabRunResult, type ModuleDetail, type ProgressRow } from '../api';

export type Tab = 'laboratorio' | 'teoria' | 'codigo';
export type LabComparison = { vulnerable: LabRunResult; secure: LabRunResult };

// Centraliza el estado y las operaciones de un módulo.
export function useModule(moduleKey: string) {
  const [mod, setMod] = useState<ModuleDetail | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('laboratorio');
  const [mode, setMode] = useState<LabMode>('vulnerable');
  const [input, setInput] = useState('');
  const [executedInput, setExecutedInput] = useState('');
  const [result, setResult] = useState<LabRunResult | null>(null);
  const [comparison, setComparison] = useState<LabComparison | null>(null);
  const [progress, setProgress] = useState<ProgressRow | null>(null);
  const [busy, setBusy] = useState(false);
  const theoryMarked = useRef(false);

  useEffect(() => {
    setMod(null);
    setError('');
    theoryMarked.current = false;
    api.module(moduleKey).then((r) => setMod(r.module)).catch((e) => setError(e.message));
    api.progress().then((r) => setProgress(r.progress.find((p) => p.moduleKey === moduleKey) ?? null)).catch(() => { });
  }, [moduleKey]);

  useEffect(() => {
    if (tab === 'teoria' && mod && !theoryMarked.current) {
      theoryMarked.current = true;
      api.theoryViewed(moduleKey).then((r) => setProgress(r.progress)).catch(() => { });
    }
  }, [tab, mod, moduleKey]);

  async function run() {
    setBusy(true);
    setError('');
    setComparison(null);
    setResult(null);
    const submitted = input;
    try {
      const r = await api.run(moduleKey, mode, submitted);
      setExecutedInput(submitted);
      setResult(r.result);
      setProgress(r.progress);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error al ejecutar la simulación');
    } finally {
      setBusy(false);
    }
  }

  async function compare() {
    setBusy(true);
    setError('');
    setResult(null);
    setComparison(null);
    const submitted = input;
    try {
      const r = await api.compare(moduleKey, submitted);
      setExecutedInput(submitted);
      setComparison({ vulnerable: r.vulnerable, secure: r.secure });
      setProgress(r.progress);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error al comparar');
    } finally {
      setBusy(false);
    }
  }

  return {
    mod, error, tab, setTab,
    mode, setMode, input, setInput, executedInput,
    result, comparison, progress, busy,
    run, compare,
  };
}
