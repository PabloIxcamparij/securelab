import { Alert, Spinner } from '../components/ui';
import { ModuleHeader } from '../components/ModuleHeader';
import { ModuleTabs } from '../components/ModuleTabs';
import { LaboratoryTab } from '../components/LaboratoryTab';
import { TheoryTab } from '../components/TheoryTab';
import { CodeTab } from '../components/CodeTab';
import { useModule } from '../hooks/useModule';
import { Link } from '../router';

export function ModulePage({ moduleKey }: { moduleKey: string }) {
  const {
    mod, error, tab, setTab,
    mode, setMode, input, setInput, executedInput,
    result, comparison, progress, busy,
    run, compare,
  } = useModule(moduleKey);

  if (error && !mod) {
    return (
      <div className="space-y-4">
        <Alert tone="error">{error}</Alert>
        <Link to="/" className="text-sm underline">
          ← Volver al catálogo
        </Link>
      </div>
    );
  }
  if (!mod) return <Spinner />;

  return (
    <div className="space-y-6">
      <ModuleHeader mod={mod} progress={progress} />
      <ModuleTabs tab={tab} setTab={setTab} />

      {tab === 'teoria' && <TheoryTab mod={mod} />}
      {tab === 'codigo' && <CodeTab mod={mod} />}
      {tab === 'laboratorio' && (
        <LaboratoryTab
          mod={mod}
          moduleKey={moduleKey}
          mode={mode}
          setMode={setMode}
          input={input}
          executedInput={executedInput}
          setInput={setInput}
          result={result}
          comparison={comparison}
          error={error}
          busy={busy}
          run={run}
          compare={compare}
        />
      )}
    </div>
  );
}
