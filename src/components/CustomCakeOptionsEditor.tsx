import { useState } from 'react';
import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { saveCustomCakeOptions } from '../lib/firestoreService';
import { DEFAULT_CUSTOM_CAKE_OPTIONS } from '../lib/seedData';
import type { CustomCakeOptionsConfig } from '../types/bakery';

interface CustomCakeOptionsEditorProps {
  config: CustomCakeOptionsConfig;
  onSaved: (next: CustomCakeOptionsConfig) => void;
  onToast: (message: string) => void;
}

export function CustomCakeOptionsEditor({
  config,
  onSaved,
  onToast,
}: CustomCakeOptionsEditorProps) {
  const [draft, setDraft] = useState<CustomCakeOptionsConfig>(config);
  const [saving, setSaving] = useState(false);

  const [newOccName, setNewOccName] = useState('');
  const [newOccDesc, setNewOccDesc] = useState('');
  const [newShapeName, setNewShapeName] = useState('');
  const [newFlavourName, setNewFlavourName] = useState('');
  const [newFlavourCat, setNewFlavourCat] = useState('Fresh Cream');
  const [newFlavourPrice, setNewFlavourPrice] = useState('450');
  const [newSizeLabel, setNewSizeLabel] = useState('');
  const [newSizeWeight, setNewSizeWeight] = useState('');
  const [newSizeServes, setNewSizeServes] = useState('');
  const [newFrosting, setNewFrosting] = useState('');
  const [newFilling, setNewFilling] = useState('');
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex1, setNewColorHex1] = useState('#FFDBE2');
  const [newColorHex2, setNewColorHex2] = useState('#E34F4D');
  const [newColorHex3, setNewColorHex3] = useState('#FFFFFF');
  const [newThemeName, setNewThemeName] = useState('');
  const [newThemeDesc, setNewThemeDesc] = useState('');
  const [newDecoration, setNewDecoration] = useState('');

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveCustomCakeOptions(draft);
      onSaved(draft);
      onToast('Saved custom cake builder options for customers.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setDraft(DEFAULT_CUSTOM_CAKE_OPTIONS);
    onToast('Loaded default Cake+ options. Click Save to publish.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#F4C4CF] rounded-2xl p-5">
        <div>
          <h2 className="font-display text-2xl text-[#303030]">Custom Cake Builder Options</h2>
          <p className="text-xs text-[#4A4A4A] mt-0.5">
            Control which occasions, shapes, flavours, weights, frostings, colour palettes, themes,
            and decorations appear to customers in the Guided Cake Builder &amp; Upload form.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Defaults
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-5 py-2 text-xs font-semibold bg-[#E34F4D] hover:bg-[#cc413f] text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Options'}
          </button>
        </div>
      </div>

      {/* Flavours & Base Pricing */}
      <section className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-4">
        <h3 className="font-display text-xl text-[#303030]">
          Flavours &amp; 0.5 Kg Base Prices ({draft.flavours.length})
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
          {draft.flavours.map((fl, idx) => (
            <div
              key={`${fl.name}-${idx}`}
              className="flex items-center justify-between gap-2 px-3 py-2 bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[#303030] truncate">{fl.name}</p>
                <p className="text-[11px] text-[#6E6E6E]">{fl.category}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="number"
                  value={fl.basePriceHalfKg}
                  onChange={(e) => {
                    const price = Math.max(0, Number(e.target.value) || 0);
                    setDraft((prev) => ({
                      ...prev,
                      flavours: prev.flavours.map((item, i) =>
                        i === idx ? { ...item, basePriceHalfKg: price } : item
                      ),
                    }));
                  }}
                  aria-label={`${fl.name} base price`}
                  className="w-20 px-2 py-1 text-xs font-mono bg-white border border-[#F4C4CF] rounded-lg text-right"
                />
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      flavours: prev.flavours.filter((_, i) => i !== idx),
                    }))
                  }
                  aria-label={`Remove ${fl.name}`}
                  className="text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2 border-t border-[#FFDBE2]">
          <input
            type="text"
            value={newFlavourName}
            onChange={(e) => setNewFlavourName(e.target.value)}
            placeholder="New flavour name"
            className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
          />
          <input
            type="text"
            value={newFlavourCat}
            onChange={(e) => setNewFlavourCat(e.target.value)}
            placeholder="Range (e.g., Special Flavour)"
            className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
          />
          <input
            type="number"
            value={newFlavourPrice}
            onChange={(e) => setNewFlavourPrice(e.target.value)}
            placeholder="0.5 Kg price (₹)"
            className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl font-mono"
          />
          <button
            type="button"
            onClick={() => {
              if (!newFlavourName.trim()) return;
              setDraft((prev) => ({
                ...prev,
                flavours: [
                  ...prev.flavours,
                  {
                    name: newFlavourName.trim(),
                    category: newFlavourCat.trim() || 'Special Flavour',
                    basePriceHalfKg: Math.max(0, Number(newFlavourPrice) || 450),
                  },
                ],
              }));
              setNewFlavourName('');
            }}
            className="px-3 py-2 text-xs font-semibold bg-[#303030] text-white rounded-xl inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Flavour
          </button>
        </div>
      </section>

      {/* Occasions & Shapes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-xl text-[#303030]">
            Occasions ({draft.occasions.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {draft.occasions.map((o, idx) => (
              <span
                key={`${o.name}-${idx}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl"
              >
                {o.name}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      occasions: prev.occasions.filter((_, i) => i !== idx),
                    }))
                  }
                  className="text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={newOccName}
              onChange={(e) => setNewOccName(e.target.value)}
              placeholder="Occasion name"
              className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
            />
            <input
              type="text"
              value={newOccDesc}
              onChange={(e) => setNewOccDesc(e.target.value)}
              placeholder="Short description"
              className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
            />
            <button
              type="button"
              onClick={() => {
                if (!newOccName.trim()) return;
                setDraft((prev) => ({
                  ...prev,
                  occasions: [
                    ...prev.occasions,
                    { name: newOccName.trim(), description: newOccDesc.trim() },
                  ],
                }));
                setNewOccName('');
                setNewOccDesc('');
              }}
              className="px-3 py-2 text-xs font-semibold bg-[#303030] text-white rounded-xl cursor-pointer"
            >
              Add Occasion
            </button>
          </div>
        </section>

        <section className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-xl text-[#303030]">
            Cake Shapes ({draft.shapes.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {draft.shapes.map((s, idx) => (
              <span
                key={`${s.name}-${idx}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl"
              >
                {s.name}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      shapes: prev.shapes.filter((_, i) => i !== idx),
                    }))
                  }
                  className="text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newShapeName}
              onChange={(e) => setNewShapeName(e.target.value)}
              placeholder="e.g., Hexagon, Number Shape"
              className="flex-1 px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
            />
            <button
              type="button"
              onClick={() => {
                if (!newShapeName.trim()) return;
                setDraft((prev) => ({
                  ...prev,
                  shapes: [...prev.shapes, { name: newShapeName.trim() }],
                }));
                setNewShapeName('');
              }}
              className="px-4 py-2 text-xs font-semibold bg-[#303030] text-white rounded-xl cursor-pointer"
            >
              Add Shape
            </button>
          </div>
        </section>
      </div>

      {/* Weights & Sizes */}
      <section className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-4">
        <h3 className="font-display text-xl text-[#303030]">
          Weights &amp; Serving Sizes ({draft.sizes.length})
        </h3>
        <div className="flex flex-wrap gap-2">
          {draft.sizes.map((s, idx) => (
            <span
              key={`${s.label}-${idx}`}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl"
            >
              <strong className="text-[#303030]">{s.label}</strong>
              <span className="text-[#6E6E6E]">({s.serves})</span>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    sizes: prev.sizes.filter((_, i) => i !== idx),
                  }))
                }
                className="text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input
            type="text"
            value={newSizeLabel}
            onChange={(e) => setNewSizeLabel(e.target.value)}
            placeholder="Label (e.g., 3 Kg)"
            className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
          />
          <input
            type="text"
            value={newSizeWeight}
            onChange={(e) => setNewSizeWeight(e.target.value)}
            placeholder="Weight (e.g., 3 Kg)"
            className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
          />
          <input
            type="text"
            value={newSizeServes}
            onChange={(e) => setNewSizeServes(e.target.value)}
            placeholder="Serves (e.g., 25–35 guests)"
            className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
          />
          <button
            type="button"
            onClick={() => {
              if (!newSizeLabel.trim() || !newSizeWeight.trim()) return;
              setDraft((prev) => ({
                ...prev,
                sizes: [
                  ...prev.sizes,
                  {
                    label: newSizeLabel.trim(),
                    weight: newSizeWeight.trim(),
                    serves: newSizeServes.trim() || 'Custom servings',
                    price: 900,
                  },
                ],
              }));
              setNewSizeLabel('');
              setNewSizeWeight('');
              setNewSizeServes('');
            }}
            className="px-3 py-2 text-xs font-semibold bg-[#303030] text-white rounded-xl cursor-pointer"
          >
            Add Size
          </button>
        </div>
      </section>

      {/* Frostings, Fillings, Decorations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-lg text-[#303030]">Frostings / Creams</h3>
          <div className="flex flex-wrap gap-1.5">
            {draft.frostings.map((item, idx) => (
              <span
                key={`${item}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg"
              >
                {item}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      frostings: prev.frostings.filter((_, i) => i !== idx),
                    }))
                  }
                  className="hover:text-[#E34F4D] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newFrosting}
              onChange={(e) => setNewFrosting(e.target.value)}
              placeholder="Add frosting..."
              className="flex-1 px-3 py-1.5 text-xs border border-[#F4C4CF] rounded-xl"
            />
            <button
              type="button"
              onClick={() => {
                if (!newFrosting.trim()) return;
                setDraft((prev) => ({ ...prev, frostings: [...prev.frostings, newFrosting.trim()] }));
                setNewFrosting('');
              }}
              className="px-3 py-1.5 text-xs font-semibold bg-[#303030] text-white rounded-xl cursor-pointer"
            >
              Add
            </button>
          </div>
        </section>

        <section className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-lg text-[#303030]">Fillings</h3>
          <div className="flex flex-wrap gap-1.5">
            {draft.fillings.map((item, idx) => (
              <span
                key={`${item}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg"
              >
                {item}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      fillings: prev.fillings.filter((_, i) => i !== idx),
                    }))
                  }
                  className="hover:text-[#E34F4D] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newFilling}
              onChange={(e) => setNewFilling(e.target.value)}
              placeholder="Add filling..."
              className="flex-1 px-3 py-1.5 text-xs border border-[#F4C4CF] rounded-xl"
            />
            <button
              type="button"
              onClick={() => {
                if (!newFilling.trim()) return;
                setDraft((prev) => ({ ...prev, fillings: [...prev.fillings, newFilling.trim()] }));
                setNewFilling('');
              }}
              className="px-3 py-1.5 text-xs font-semibold bg-[#303030] text-white rounded-xl cursor-pointer"
            >
              Add
            </button>
          </div>
        </section>

        <section className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-3">
          <h3 className="font-display text-lg text-[#303030]">Decorations</h3>
          <div className="flex flex-wrap gap-1.5">
            {draft.decorations.map((item, idx) => (
              <span
                key={`${item}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg"
              >
                {item}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      decorations: prev.decorations.filter((_, i) => i !== idx),
                    }))
                  }
                  className="hover:text-[#E34F4D] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newDecoration}
              onChange={(e) => setNewDecoration(e.target.value)}
              placeholder="Add decoration..."
              className="flex-1 px-3 py-1.5 text-xs border border-[#F4C4CF] rounded-xl"
            />
            <button
              type="button"
              onClick={() => {
                if (!newDecoration.trim()) return;
                setDraft((prev) => ({
                  ...prev,
                  decorations: [...prev.decorations, newDecoration.trim()],
                }));
                setNewDecoration('');
              }}
              className="px-3 py-1.5 text-xs font-semibold bg-[#303030] text-white rounded-xl cursor-pointer"
            >
              Add
            </button>
          </div>
        </section>
      </div>

      {/* Colour Palettes & Themes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-xl text-[#303030]">
            Colour Palettes ({draft.colors.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {draft.colors.map((c, idx) => (
              <span
                key={`${c.name}-${idx}`}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl"
              >
                <span className="flex -space-x-1">
                  {c.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="w-3.5 h-3.5 rounded-full border border-[#D8B8C0]"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
                {c.name}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      colors: prev.colors.filter((_, i) => i !== idx),
                    }))
                  }
                  className="hover:text-[#E34F4D] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newColorName}
              onChange={(e) => setNewColorName(e.target.value)}
              placeholder="Palette name"
              className="flex-1 min-w-[140px] px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
            />
            <input type="color" value={newColorHex1} onChange={(e) => setNewColorHex1(e.target.value)} className="w-8 h-8 rounded cursor-pointer border border-[#F4C4CF]" />
            <input type="color" value={newColorHex2} onChange={(e) => setNewColorHex2(e.target.value)} className="w-8 h-8 rounded cursor-pointer border border-[#F4C4CF]" />
            <input type="color" value={newColorHex3} onChange={(e) => setNewColorHex3(e.target.value)} className="w-8 h-8 rounded cursor-pointer border border-[#F4C4CF]" />
            <button
              type="button"
              onClick={() => {
                if (!newColorName.trim()) return;
                setDraft((prev) => ({
                  ...prev,
                  colors: [
                    ...prev.colors,
                    {
                      name: newColorName.trim(),
                      swatches: [newColorHex1, newColorHex2, newColorHex3],
                    },
                  ],
                }));
                setNewColorName('');
              }}
              className="px-3 py-2 text-xs font-semibold bg-[#303030] text-white rounded-xl cursor-pointer"
            >
              Add
            </button>
          </div>
        </section>

        <section className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-xl text-[#303030]">
            Design Themes ({draft.themes.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {draft.themes.map((t, idx) => (
              <span
                key={`${t.name}-${idx}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl"
              >
                {t.name}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      themes: prev.themes.filter((_, i) => i !== idx),
                    }))
                  }
                  className="hover:text-[#E34F4D] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={newThemeName}
              onChange={(e) => setNewThemeName(e.target.value)}
              placeholder="Theme name"
              className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
            />
            <input
              type="text"
              value={newThemeDesc}
              onChange={(e) => setNewThemeDesc(e.target.value)}
              placeholder="Short description"
              className="px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl"
            />
            <button
              type="button"
              onClick={() => {
                if (!newThemeName.trim()) return;
                setDraft((prev) => ({
                  ...prev,
                  themes: [
                    ...prev.themes,
                    { name: newThemeName.trim(), description: newThemeDesc.trim() },
                  ],
                }));
                setNewThemeName('');
                setNewThemeDesc('');
              }}
              className="px-3 py-2 text-xs font-semibold bg-[#303030] text-white rounded-xl cursor-pointer"
            >
              Add Theme
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
