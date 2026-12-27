export interface BundledDataset {
  id: string;
  label: string;
  batch: string;
  semester: string;
  fileName: string;
  /** Relative URL under Vite's public/ directory */
  url: string;
  isDefault?: boolean;
}

const base = import.meta.env.BASE_URL ?? '/';
const prefix = base.endsWith('/') ? base : `${base}/`;

export const BUNDLED_DATASETS: BundledDataset[] = [
  {
    id: '2024-sem-5',
    label: '2024 Batch · Sem 5',
    batch: '2024 Batch',
    semester: 'Semester 5',
    fileName: '2024 batch sem-5.pdf',
    url: `${prefix}data/2024-batch-sem-5.pdf`,
    isDefault: true,
  },
  {
    id: '2024-sem-3',
    label: '2024 Batch · Sem 3',
    batch: '2024 Batch',
    semester: 'Semester 3',
    fileName: '2024 batch sem-3.pdf',
    url: `${prefix}data/2024-batch-sem-3.pdf`,
  },
];

export interface BundledConnectFile {
  id: string;
  label: string;
  description: string;
  fileName: string;
  url: string;
  mimeType: string;
}

export const BUNDLED_CONNECT_FILES: BundledConnectFile[] = [
  {
    id: '24bca-details',
    label: '24BCA Student Details (Excel)',
    description: 'Built-in workbook with Division, Category, Phone, ABC ID, Birth Date & Blood Group',
    fileName: '24BCA.xlsx',
    url: `${prefix}data/24BCA.xlsx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
];

export const DEFAULT_BUNDLED_DATASET =
  BUNDLED_DATASETS.find((d) => d.isDefault) ?? BUNDLED_DATASETS[0];
