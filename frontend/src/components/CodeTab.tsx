import type { ModuleDetail } from '../api';
import { CodeBlock } from './ui';

export function CodeTab({ mod }: { mod: ModuleDetail }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div>
        <h3 className="mb-2 text-sm font-semibold text-red-700">Versión vulnerable</h3>
        <CodeBlock code={mod.code.vulnerable} tone="red" />
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold text-emerald-700">Versión segura</h3>
        <CodeBlock code={mod.code.secure} tone="green" />
      </div>
    </div>
  );
}
