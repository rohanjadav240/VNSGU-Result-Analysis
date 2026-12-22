import React, { createContext, useCallback, useContext, useState } from 'react';
import type { ParsedDataset } from '../types/student';
import { parseResultFile } from '../lib/parser/excelParser';

interface DataContextValue {
  dataset: ParsedDataset | null;
  loading: boolean;
  progress: number;
  progressLabel: string;
  error: string | null;
  loadFile: (file: File) => Promise<ParsedDataset | null>;
  clearData: () => void;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [dataset, setDataset] = useState<ParsedDataset | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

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
      return parsed;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to parse uploaded file.';
      setError(message);
      setDataset(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const clearData = useCallback(() => {
    setDataset(null);
    setError(null);
    setProgress(0);
    setProgressLabel('');
  }, []);

  return (
    <DataContext.Provider
      value={{ dataset, loading, progress, progressLabel, error, loadFile, clearData }}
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
