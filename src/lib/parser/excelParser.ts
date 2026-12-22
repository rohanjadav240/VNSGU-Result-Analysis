import ExcelJS from 'exceljs';
import type { ParsedDataset } from '../../types/student';
import { mapRowsToDataset } from './columnMapper';
import { parseCsvFile } from './csvParser';
import { parsePdfFile } from './pdfParser';

/**
 * Parse an uploaded .xlsx workbook using ExcelJS.
 * Prefers sheet named "All Records" (case-insensitive), falling back to sheet 1.
 * Respects merged cells in row 1 so group headings propagate cleanly.
 */
export async function parseExcelBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  onProgress?: (pct: number, label: string) => void,
): Promise<ParsedDataset> {
  onProgress?.(20, 'Opening Excel workbook...');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet =
    workbook.worksheets.find((ws) => ws.name.trim().toLowerCase() === 'all records') ??
    workbook.worksheets[0];

  if (!worksheet) {
    return mapRowsToDataset([], {
      fileName,
      sheetName: 'None',
      fileType: 'xlsx',
    });
  }

  onProgress?.(50, `Reading sheet "${worksheet.name}"...`);

  const maxCols = worksheet.columnCount;
  const rows: unknown[][] = [];

  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    // Ensure we preserve exact row indexing (row 1 = index 0, row 2 = index 1, etc.)
    const arr: unknown[] = new Array(maxCols).fill('');
    for (let c = 1; c <= maxCols; c++) {
      const cell = row.getCell(c);
      // In ExcelJS, merged slave cells automatically return the master cell's value
      arr[c - 1] = cell.value ?? '';
    }
    rows[rowNumber - 1] = arr;
  });

  // Compact any leading empty gaps only after row 2, keeping rows 0 and 1 intact
  const header0 = rows[0] ?? [];
  const header1 = rows[1] ?? [];
  const dataRows: unknown[][] = [];
  for (let i = 2; i < rows.length; i++) {
    if (rows[i]) dataRows.push(rows[i]);
  }

  onProgress?.(85, 'Validating schema and mapping columns...');
  const dataset = mapRowsToDataset([header0, header1, ...dataRows], {
    fileName,
    sheetName: worksheet.name,
    fileType: 'xlsx',
  });

  onProgress?.(100, 'Done');
  return dataset;
}

export async function parseResultFile(
  file: File,
  onProgress?: (pct: number, label: string) => void,
): Promise<ParsedDataset> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) {
    return parsePdfFile(file, onProgress);
  }
  if (lower.endsWith('.csv')) {
    return parseCsvFile(file, onProgress);
  }
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    onProgress?.(10, 'Loading file into memory...');
    const buffer = await file.arrayBuffer();
    return parseExcelBuffer(buffer, file.name, onProgress);
  }
  throw new Error('Unsupported file format. Please upload a .pdf, .xlsx, or .csv result file.');
}
