import { FigmaIcon } from '../FigmaIcon';
import { SellerCard, SellerTableFrame } from '../SellerUiPrimitives';

export interface SpecRowDraft {
  key: string;
  value: string;
}

interface SellerSpecsEditorProps {
  specs: SpecRowDraft[];
  onChangeSpecs: (next: SpecRowDraft[]) => void;
  embedded?: boolean;
}

export function SellerSpecsEditor({
  specs,
  onChangeSpecs,
  embedded = false,
}: SellerSpecsEditorProps) {
  const addSpecRow = (key = '', value = '') => {
    onChangeSpecs([...specs, { key, value }]);
  };

  const updateRow = (idx: number, patch: Partial<SpecRowDraft>) => {
    onChangeSpecs(
      specs.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
    );
  };

  const removeRow = (idx: number) => {
    onChangeSpecs(specs.filter((_, i) => i !== idx));
  };

  const content = (
    <div
      className={
        embedded
          ? 'flex flex-col gap-3 pt-4 border-t border-[#f1f1f1]'
          : 'flex flex-col gap-3'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="text-[15px] font-semibold text-[#111111]">
          Specification
        </h2>
        <button
          type="button"
          onClick={() => addSpecRow('', '')}
          className="inline-flex items-center gap-1.5 text-[12px] font-semibold tracking-[0.03em] uppercase text-[#ff6e20] hover:text-[#e85d12] transition-colors cursor-pointer"
        >
          <FigmaIcon name="plus" className="w-3.5 h-3.5" />
          <span>Add specification</span>
        </button>
      </div>

      {specs.length > 0 && (
        <SellerTableFrame className="kova-nested-table">
          <table>
            <thead>
              <tr>
                <th className="w-[38%] sm:w-[34%]">Specification</th>
                <th>Value</th>
                <th className="w-[56px] text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {specs.map((row, idx) => (
                <tr key={idx}>
                  <td className="kova-cell-editable">
                    <input
                      type="text"
                      maxLength={60}
                      value={row.key}
                      onChange={(e) => updateRow(idx, { key: e.target.value })}
                      placeholder="e.g. Warranty"
                      className="kova-inline-input bg-transparent border-0 w-full h-[42px] px-3.5 text-[13px] font-medium text-[#111111] outline-none"
                    />
                  </td>
                  <td className="kova-cell-editable">
                    <input
                      type="text"
                      maxLength={140}
                      value={row.value}
                      onChange={(e) =>
                        updateRow(idx, { value: e.target.value })
                      }
                      placeholder="Enter value..."
                      className="kova-inline-input bg-transparent border-0 w-full h-[42px] px-3.5 text-[13px] text-[#111111] outline-none"
                    />
                  </td>
                  <td className="text-right">
                    <button
                      type="button"
                      aria-label="Remove specification"
                      title="Remove specification"
                      onClick={() => removeRow(idx)}
                      className="w-8 h-8 rounded-[8px] inline-flex items-center justify-center text-[#71717A] hover:text-[#e5322d] hover:bg-[#fdecec] transition-colors cursor-pointer"
                    >
                      <FigmaIcon name="trash" className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </SellerTableFrame>
      )}
    </div>
  );

  if (embedded) {
    return content;
  }

  return <SellerCard padding="md">{content}</SellerCard>;
}
