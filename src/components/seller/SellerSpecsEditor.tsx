import type { CategoryPreset } from '../../data/productPresets';
import { FigmaIcon } from '../FigmaIcon';
import { SellerCard } from '../SellerUiPrimitives';

export interface SpecRowDraft {
  key: string;
  value: string;
}

interface SellerSpecsEditorProps {
  specs: SpecRowDraft[];
  onChangeSpecs: (next: SpecRowDraft[]) => void;
  categoryPreset: CategoryPreset;
}

export function SellerSpecsEditor({
  specs,
  onChangeSpecs,
  categoryPreset,
}: SellerSpecsEditorProps) {
  const existingKeys = new Set(
    specs.map((row) => row.key.trim().toLowerCase()).filter(Boolean),
  );

  const unusedFields = categoryPreset.specFields.filter(
    (field) => !existingKeys.has(field.key.toLowerCase()),
  );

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

  return (
    <SellerCard padding="md" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[14.5px] font-semibold text-[#111111]">
            Key specifications (optional)
          </h2>
          <p className="text-[12px] text-[#8a8a8a] mt-0.5">
            Shown as a clean spec table on your product page — pick quick fields
            below or add your own.
          </p>
        </div>
        <button
          type="button"
          onClick={() => addSpecRow('', '')}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#ffefe6] text-[#ff6e20] hover:bg-[#ff6e20] hover:text-white text-[12px] font-semibold transition-colors cursor-pointer"
        >
          <FigmaIcon name="plus" className="w-3.5 h-3.5" />
          <span>Add spec</span>
        </button>
      </div>

      {unusedFields.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#8a8a8a]">
            Quick add:
          </span>
          {unusedFields.map((field) => (
            <button
              key={field.key}
              type="button"
              onClick={() => addSpecRow(field.key, '')}
              className="px-2.5 py-1 rounded-full text-[11.5px] font-medium bg-[#f7f7f7] border border-[#ececec] text-[#555555] hover:border-[#ff6e20] hover:text-[#ff6e20] transition-colors cursor-pointer"
            >
              + {field.key}
            </button>
          ))}
        </div>
      )}

      {specs.length > 0 && (
        <div className="flex flex-col gap-2">
          {specs.map((row, idx) => {
            const matchedPreset = categoryPreset.specFields.find(
              (f) => f.key.toLowerCase() === row.key.trim().toLowerCase(),
            );
            return (
              <div
                key={idx}
                className="bg-[#fafafa] border border-[#ececec] rounded-[10px] p-2.5 flex flex-col gap-2"
              >
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    maxLength={60}
                    value={row.key}
                    onChange={(e) => updateRow(idx, { key: e.target.value })}
                    placeholder="Spec name (e.g. Brand, Material)"
                    className="h-[34px] sm:w-[190px] bg-white border border-[#ececec] focus:border-[#ff6e20] rounded-full px-3 text-[12.5px] font-semibold outline-none"
                  />
                  <input
                    type="text"
                    maxLength={140}
                    value={row.value}
                    onChange={(e) => updateRow(idx, { value: e.target.value })}
                    placeholder={
                      matchedPreset?.placeholder || 'Value (e.g. 100% Cotton)'
                    }
                    className="h-[34px] flex-1 bg-white border border-[#ececec] focus:border-[#ff6e20] rounded-full px-3 text-[12.5px] outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Remove specification"
                    onClick={() => removeRow(idx)}
                    className="h-[34px] px-3 rounded-full text-[11.5px] font-semibold text-[#e5322d] hover:bg-[#fdecec] transition-colors cursor-pointer self-end sm:self-auto"
                  >
                    Remove
                  </button>
                </div>

                {matchedPreset && matchedPreset.suggestions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {matchedPreset.suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => updateRow(idx, { value: suggestion })}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                          row.value === suggestion
                            ? 'bg-[#ffefe6] border-[#ff6e20] text-[#ff6e20]'
                            : 'bg-white border-[#ececec] text-[#555555] hover:border-[#ff6e20]'
                        }`}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SellerCard>
  );
}
