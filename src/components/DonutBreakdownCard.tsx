import { useId, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { type FigmaIconName } from './FigmaIcon';
import {
  BudgetDonut,
  type BudgetDonutItem,
  type BudgetDonutView,
} from './BudgetDonut';

export interface DonutSliceItem {
  id: string;
  label: string;
  shortLabel?: string;
  value: number;
  valueText: string;
  percent: number;
  color: string;
  icon?: FigmaIconName;
}

export interface DonutBreakdownTab {
  id: string;
  label: string;
  headlineLabel: string;
  headlineMain: string;
  headlineDecimal?: string;
  headlineMeta?: string;
  centerDefaultCaption?: string;
  centerEmptyLabel?: string;
  items: DonutSliceItem[];
}

export interface DonutBreakdownCardProps {
  title: string;
  tabs: DonutBreakdownTab[];
  className?: string;
}

export function DonutBreakdownCard({
  title,
  tabs,
  className = '',
}: DonutBreakdownCardProps) {
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0]?.id ?? '');
  const [view, setView] = useState<BudgetDonutView>('3D');
  const tabUid = useId();

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId],
  );

  const budgetItems = useMemo<BudgetDonutItem[]>(
    () =>
      (activeTab?.items ?? []).map((item) => ({
        id: item.id,
        name: item.shortLabel ?? item.label,
        amount: Math.max(0, item.value),
        hue: item.color,
        valueText: item.valueText,
        percent: item.percent,
      })),
    [activeTab],
  );

  if (!activeTab) return null;

  const tabBar =
    tabs.length > 1 ? (
      <div className="bdg-seg" role="tablist" aria-label={`${title} view`}>
        {tabs.map((tab) => {
          const isSelected = tab.id === activeTab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className="bdg-seg-opt"
              onClick={() => setActiveTabId(tab.id)}
            >
              {isSelected && (
                <motion.span
                  layoutId={`${tabUid}-tab`}
                  className="bdg-seg-thumb"
                  transition={{ type: 'spring', stiffness: 380, damping: 39 }}
                />
              )}
              <span className="bdg-seg-text">{tab.label}</span>
            </button>
          );
        })}
      </div>
    ) : undefined;

  return (
    <BudgetDonut
      datasetKey={activeTab.id}
      fluid
      title={title}
      subtitle={activeTab.headlineLabel}
      items={budgetItems}
      totalText={`${activeTab.headlineMain}${activeTab.headlineDecimal ?? ''}`}
      totalCaption={activeTab.headlineMeta}
      emptyLabel={activeTab.centerEmptyLabel}
      view={view}
      onViewChange={setView}
      headerExtra={tabBar}
      className={className}
    />
  );
}
