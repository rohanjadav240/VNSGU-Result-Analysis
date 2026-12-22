import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ParsedDataset } from '../types/student';
import { parseResultFile } from '../lib/parser/excelParser';
import { BUNDLED_DATASETS, DEFAULT_BUNDLED_DATASET } from '../lib/data/bundledDatasets';

interface DataContextValue {
  dataset: ParsedDataset | null;
  /** Bundled dataset ID when a built-in PDF is active, 'manual' for uploads, or null */
  activeSourceId: string | null;
  loading: boolean;
  progress: number;
  progressLabel: string;
  error: string | null;
  loadFile: (file: File) => Promise<ParsedDataset | null>;
  loadBundledDataset: (id: string) => Promise<ParsedDataset | null>;
  clearData: () => void;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [dataset, setDataset] = useState<ParsedDataset | null>(null);
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const autoLoadedRef = useRef(false);

  const loadFile = useCallback(async (file: File): Promise<ParsedDataset | null> => {
    setLoading(true);
    setError(null);
    setProgress(5);
    setProgressLabel('Starting...');
    try {
      const parsed = await parseResultFile(file, (pct, label) => {
        setProgress(pct);
        setProgressLabel(label);
      });
      setDataset(parsed);
      setActiveSourceId('manual');
      return parsed;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to parse uploaded file.';
      setError(message);
      setDataset(null);
      setActiveSourceId(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBundledDataset = useCallback(async (id: string): Promise<ParsedDataset | null> => {
    const item = BUNDLED_DATASETS.find((d) => d.id === id);
    if (!item) return null;

    setLoading(true);
    setError(null);
    setProgress(5);
    setProgressLabel(`Loading ${item.label}...`);
    try {
      const res = await fetch(item.url);
      if (!res.ok) {
        throw new Error(`Could not fetch built-in PDF (${item.fileName}): HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const file = new File([blob], item.fileName, { type: 'application/pdf' });
      const parsed = await parseResultFile(file, (pct, label) => {
        setProgress(Math.max(10, pct));
        setProgressLabel(`${item.label}: ${label}`);
      });
      setDataset(parsed);
      setActiveSourceId(item.id);
      return parsed;
    } catch (err) {
      const message = err instanceof Error ? err.message : `Failed to load ${item.label}.`;
      setError(message);
      setDataset(null);
      setActiveSourceId(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const clearData = useCallback(() => {
    setDataset(null);
    setActiveSourceId(null);
    setError(null);
    setProgress(0);
    setProgressLabel('');
  }, []);

  // Auto-load the default built-in PDF once when the app starts
  useEffect(() => {
    if (autoLoadedRef.current || !DEFAULT_BUNDLED_DATASET) return;
    autoLoadedRef.current = true;
    void loadBundledDataset(DEFAULT_BUNDLED_DATASET.id);
  }, [loadBundledDataset]);

  return (
    <DataContext.Provider
      value={{
        dataset,
        activeSourceId,
        loading,
        progress,
        progressLabel,
        error,
        loadFile,
        loadBundledDataset,
        clearData,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
