import type { ParsedDataset } from '../../types/student';
import { mapRowsToDataset } from './columnMapper';

/**
 * Minimal RFC-4180 compliant CSV parser supporting quoted fields, embedded commas,
 * escaped double quotes (""), and CRLF / LF line endings.
 */
export function parseCsvText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, ''); // strip UTF-8 BOM
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  // Flush trailing field/row
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

export async function parseCsvFile(
  file: File,
  onProgress?: (pct: number, label: string) => void,
): Promise<ParsedDataset> {
  onProgress?.(20, 'Reading CSV file...');
  const text = await file.text();
  onProgress?.(55, 'Parsing rows and headers...');
  const rows = parseCsvText(text);
  onProgress?.(85, 'Validating schema and building records...');
  const dataset = mapRowsToDataset(rows, {
    fileName: file.name,
    sheetName: 'CSV',
    fileType: 'csv',
  });
  onProgress?.(100, 'Done');
  return dataset;
}
