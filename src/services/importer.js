import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import TextRecognition from '@react-native-ml-kit/text-recognition';
import * as XLSX from 'xlsx';
import { fromRows, fromOcrLines } from '../utils/statementParser';

export const IMPORT_KINDS = {
  sheet: { title: 'Bank statement (CSV / Excel)', hint: 'Download it from net banking, usually under Statements' },
  pdf: { title: 'Statement PDF', hint: 'From your bank, Google Pay, PhonePe or Paytm' },
  screenshot: { title: 'Screenshots', hint: 'Of your UPI app\'s payment history' },
};

// Statement parsing relies on native modules (file system, ML Kit, the PDF WebView), so web gets none (I15)
export function availableImportKinds(os) {
  return os === 'web' ? [] : Object.keys(IMPORT_KINDS);
}

const SHEET_TYPES = [
  'text/csv',
  'text/comma-separated-values',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream',
];

// Returns { name, base64 } or null if the user cancelled
async function pickFile(type) {
  const res = await DocumentPicker.getDocumentAsync({ type, copyToCacheDirectory: true });
  if (res.canceled) return null;
  const file = res.assets[0];
  const base64 = await FileSystem.readAsStringAsync(file.uri, { encoding: FileSystem.EncodingType.Base64 });
  return { name: file.name, base64 };
}

export async function importSpreadsheet() {
  const file = await pickFile(SHEET_TYPES);
  if (!file) return null;
  return { name: file.name, transactions: fromRows(rowsFromSheet(file.base64), 'Statement') };
}

export function rowsFromSheet(base64) {
  const book = XLSX.read(base64, { type: 'base64', cellDates: true, raw: true }) // raw: CSV cells stay strings so findDate reads dd/mm (C1);
  return book.SheetNames.flatMap((n) => XLSX.utils.sheet_to_json(book.Sheets[n], { header: 1, raw: true, defval: '' }));
}

// PDF text extraction happens in <PdfTextReader>; this only picks the file.
export function pickPdf() {
  return pickFile('application/pdf');
}

export async function importScreenshots() {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsMultipleSelection: true,
    quality: 1,
  });
  if (res.canceled) return null;
  const transactions = [];
  for (const asset of res.assets) {
    const result = await TextRecognition.recognize(asset.uri);
    const lines = result.blocks.flatMap((b) => b.lines.map((l) => ({
      text: l.text,
      top: l.frame?.top ?? 0,
      height: l.frame?.height ?? 20,
    })));
    transactions.push(...fromOcrLines(lines, 'Screenshot'));
  }
  return { name: `${res.assets.length} screenshot${res.assets.length > 1 ? 's' : ''}`, transactions };
}

/**
 * Same merchant + amount + day would collide on the Firestore id (see txId in firebase.js),
 * so nudge repeats by a few ms. Re-importing the same statement still dedupes.
 */
export function withStableIds(transactions) {
  const seen = {};
  return transactions.map((t) => {
    const key = `${t.date}_${t.amount}_${t.merchant}`;
    const n = (seen[key] = (seen[key] ?? -1) + 1);
    return n ? { ...t, date: t.date + n } : t;
  });
}
