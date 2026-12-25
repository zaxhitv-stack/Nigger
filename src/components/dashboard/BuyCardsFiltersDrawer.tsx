import { useEffect } from 'react';
import { X } from 'lucide-react';
import {
  DEFAULT_BUY_CARD_FILTERS,
  type BuyCardFilters,
  type CardFacetOptions,
  type RefundableFilter,
  type TriStateFilter,
} from '../../lib/buyCards';

interface BuyCardsFiltersDrawerProps {
  open: boolean;
  filters: BuyCardFilters;
  facets: CardFacetOptions;
  resultCount: number;
  activeFilterCount: number;
  onChangeFilters: (next: BuyCardFilters) => void;
  onClose: () => void;
}

const DATA_ATTRIBUTE_FIELDS: {
  key: keyof Pick<
    BuyCardFilters,
    | 'email'
    | 'phone'
    | 'name'
    | 'fullAddress'
    | 'dob'
    | 'ssn'
    | 'ipAddress'
    | 'userAgent'
  >;
  label: string;
}[] = [
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'name', label: 'Name' },
  { key: 'fullAddress', label: 'Full address' },
  { key: 'dob', label: 'DOB' },
  { key: 'ssn', label: 'SSN' },
  { key: 'ipAddress', label: 'IP address' },
  { key: 'userAgent', label: 'User agent' },
];

export function BuyCardsFiltersDrawer({
  open,
  filters,
  facets,
  resultCount,
  activeFilterCount,
  onChangeFilters,
  onClose,
}: BuyCardsFiltersDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const updateField = <K extends keyof BuyCardFilters>(
    key: K,
    value: BuyCardFilters[K]
  ) => {
    onChangeFilters({
      ...filters,
      [key]: value,
    });
  };

  const handleResetFilters = () => {
    onChangeFilters({
      ...DEFAULT_BUY_CARD_FILTERS,
      search: filters.search,
      baseName: filters.baseName,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="buy-cards-filters-title"
    >
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 flex h-full w-[340px] max-w-[92vw] flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#0e0e11]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div className="flex items-center gap-2">
            <h2
              id="buy-cards-filters-title"
              className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white"
            >
              Filters
            </h2>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="cursor-pointer text-[11.5px] font-medium text-zinc-500 underline underline-offset-2 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                Reset ({activeFilterCount})
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Filter Sections */}
        <div className="rulf-scrollbar flex-1 space-y-6 overflow-y-auto px-5 pt-2 pb-6">
          {/* Location & identifiers */}
          <div className="space-y-3">
            <h3 className="text-[12.5px] font-semibold text-zinc-900 dark:text-zinc-100">
              Location &amp; identifiers
            </h3>

            <div>
              <label
                htmlFor="filter-country"
                className="mb-1.5 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300"
              >
                Country
              </label>
              <select
                id="filter-country"
                value={filters.country}
                onChange={(e) => updateField('country', e.target.value)}
                className="h-9 w-full cursor-pointer rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:focus:border-zinc-600"
              >
                <option value="all">All countries</option>
                {facets.countries.map((country) => (
                  <option key={country} value={country}>
                    {country}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-state"
                className="mb-1.5 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300"
              >
                State
              </label>
              <select
                id="filter-state"
                value={filters.state}
                onChange={(e) => updateField('state', e.target.value)}
                className="h-9 w-full cursor-pointer rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:focus:border-zinc-600"
              >
                <option value="all">All states</option>
                {facets.states.map((state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-zip"
                className="mb-1.5 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300"
              >
                ZIP
              </label>
              <input
                id="filter-zip"
                type="text"
                value={filters.zip}
                onChange={(e) => updateField('zip', e.target.value)}
                placeholder="ZIP code"
                className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
              />
            </div>

            <div>
              <label
                htmlFor="filter-bin"
                className="mb-1.5 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300"
              >
                BIN
              </label>
              <input
                id="filter-bin"
                type="text"
                value={filters.binQuery}
                onChange={(e) => updateField('binQuery', e.target.value)}
                placeholder="BIN or comma-separated"
                className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
              />
            </div>
          </div>

          {/* Card attributes */}
          <div className="space-y-3">
            <h3 className="text-[12.5px] font-semibold text-zinc-900 dark:text-zinc-100">
              Card attributes
            </h3>

            <div>
              <label
                htmlFor="filter-brand"
                className="mb-1.5 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300"
              >
                Brand
              </label>
              <select
                id="filter-brand"
                value={filters.brand}
                onChange={(e) => updateField('brand', e.target.value)}
                className="h-9 w-full cursor-pointer rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:focus:border-zinc-600"
              >
                <option value="all">All brands</option>
                {facets.brands.map((brand) => (
                  <option key={brand} value={brand}>
                    {brand}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-bank"
                className="mb-1.5 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300"
              >
                Bank
              </label>
              <select
                id="filter-bank"
                value={filters.bank}
                onChange={(e) => updateField('bank', e.target.value)}
                className="h-9 w-full cursor-pointer rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:focus:border-zinc-600"
              >
                <option value="all">All banks</option>
                {facets.banks.map((bank) => (
                  <option key={bank} value={bank}>
                    {bank}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-refundable"
                className="mb-1.5 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300"
              >
                Refundable
              </label>
              <select
                id="filter-refundable"
                value={filters.refundable}
                onChange={(e) =>
                  updateField('refundable', e.target.value as RefundableFilter)
                }
                className="h-9 w-full cursor-pointer rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:focus:border-zinc-600"
              >
                <option value="all">All</option>
                <option value="refundable">Refundable</option>
                <option value="non-refundable">Non-refundable</option>
              </select>
            </div>
          </div>

          {/* Data attributes */}
          <div className="space-y-3">
            <h3 className="text-[12.5px] font-semibold text-zinc-900 dark:text-zinc-100">
              Data attributes
            </h3>

            <div className="grid grid-cols-2 gap-3">
              {DATA_ATTRIBUTE_FIELDS.map((field) => (
                <div key={field.key}>
                  <label
                    htmlFor={`filter-attr-${field.key}`}
                    className="mb-1.5 block text-[12px] font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    {field.label}
                  </label>
                  <select
                    id={`filter-attr-${field.key}`}
                    value={filters[field.key]}
                    onChange={(e) =>
                      updateField(field.key, e.target.value as TriStateFilter)
                    }
                    className="h-9 w-full cursor-pointer rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-[13px] text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:focus:border-zinc-600"
                  >
                    <option value="all">All</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sticky Footer CTA */}
        <div className="border-t border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-lg bg-zinc-900 px-4 text-[13px] font-semibold tabular-nums text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
          >
            Show {resultCount} {resultCount === 1 ? 'result' : 'results'}
          </button>
        </div>
      </aside>
    </div>
  );
}
