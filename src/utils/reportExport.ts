import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Task } from '../types';
import {
  formatDateTime,
  getDeadlineMeta,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from './taskHelpers';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function normalizePdfText(value: string | number | undefined | null): string {
  return String(value ?? '')
    .replace(/[\u2018\u2019\u02BB\u02BC`]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, '-')
    .replace(/\u00B7/g, '|');
}

function getStatusColors(status: Task['status']): { bg: string; fg: string } {
  switch (status) {
    case 'approved':
      return { bg: 'FFD1FAE5', fg: 'FF065F46' };
    case 'submitted':
      return { bg: 'FFFEF3C7', fg: 'FF92400E' };
    case 'revision_requested':
      return { bg: 'FFFEE2E2', fg: 'FF991B1B' };
    case 'new':
      return { bg: 'FFDBEAFE', fg: 'FF1E40AF' };
    default:
      return { bg: 'FFF1F5F9', fg: 'FF334155' };
  }
}

function getPriorityColors(priority: Task['priority']): { bg: string; fg: string } {
  switch (priority) {
    case 'high':
      return { bg: 'FFFEE2E2', fg: 'FF991B1B' };
    case 'medium':
      return { bg: 'FFFEF3C7', fg: 'FF92400E' };
    default:
      return { bg: 'FFF1F5F9', fg: 'FF475569' };
  }
}

export async function exportTasksToXlsx(
  tasks: Task[],
  generatedBy: string,
  filenamePrefix = 'ijronazorat-hisobot'
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IjroNazorat';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Topshiriqlar hisoboti', {
    views: [{ state: 'frozen', ySplit: 7 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  const nowStr = formatDateTime(Date.now());

  const total = tasks.length;
  const approved = tasks.filter((t) => t.status === 'approved').length;
  const submitted = tasks.filter((t) => t.status === 'submitted').length;
  const unaccepted = tasks.filter((t) => t.status === 'new').length;
  const overdue = tasks.filter((t) => getDeadlineMeta(t).state === 'overdue').length;

  // Title banner
  sheet.mergeCells('A1:Q1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = 'IJRONAZORAT — TASHKILOT TOPSHIRIQLARI IJROSI BO‘YICHA HISOBOT';
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 30;

  // Subtitle row
  sheet.mergeCells('A2:Q2');
  const subCell = sheet.getCell('A2');
  subCell.value = `Shakllantirildi: ${nowStr}   |   Mas'ul: ${generatedBy}   |   Jami yozuvlar: ${total} ta`;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF334155' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(2).height = 22;

  // Summary KPI block (Rows 4-5)
  const kpiCards = [
    { col: 'A', label: 'Jami topshiriqlar', val: total, bg: 'FFF8FAFC', fg: 'FF0F172A' },
    { col: 'C', label: 'Bajarilgan (Qabul qilindi)', val: approved, bg: 'FFECFDF5', fg: 'FF065F46' },
    { col: 'E', label: 'Tekshiruv kutilmoqda', val: submitted, bg: 'FFFFFBEB', fg: 'FF92400E' },
    { col: 'G', label: 'Qabul qilinmagan (Yangi)', val: unaccepted, bg: 'FFEFF6FF', fg: 'FF1E40AF' },
    { col: 'I', label: "Muddati o'tgan", val: overdue, bg: 'FFFEF2F2', fg: 'FF991B1B' },
  ];

  const colPairs: Record<string, string> = { A: 'B', C: 'D', E: 'F', G: 'H', I: 'J' };
  sheet.getRow(4).height = 18;
  sheet.getRow(5).height = 24;

  kpiCards.forEach((k) => {
    const endCol = colPairs[k.col];
    sheet.mergeCells(`${k.col}4:${endCol}4`);
    sheet.mergeCells(`${k.col}5:${endCol}5`);

    const lbl = sheet.getCell(`${k.col}4`);
    lbl.value = k.label;
    lbl.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF475569' } };
    lbl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: k.bg } };
    lbl.alignment = { vertical: 'middle', horizontal: 'center' };

    const val = sheet.getCell(`${k.col}5`);
    val.value = k.val;
    val.font = { name: 'Calibri', size: 13, bold: true, color: { argb: k.fg } };
    val.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: k.bg } };
    val.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  // Table Headers (Row 7)
  const headers = [
    '№',
    'Topshiriq sarlavhasi',
    'Batafsil tavsif',
    "Mas'ul xodim",
    "Bo'lim",
    'Topshiriq beruvchi',
    'Muhimlik',
    'Holat',
    'Muddat (Deadline)',
    'Muddat tahlili',
    'Biriktirilgan sana',
    'Qabul qilingan sana',
    'Topshirilgan sana',
    'Tasdiqlangan sana',
    'Qaytarishlar',
    'Xodim natijasi / Havola',
    'Kamchilik / Rahbar izohi',
  ];

  const colWidths = [6, 28, 34, 22, 18, 22, 13, 24, 18, 22, 18, 18, 18, 18, 13, 32, 30];
  colWidths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  const headerRow = sheet.getRow(7);
  headerRow.height = 28;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: i === 0 || i === 14 ? 'center' : 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });

  sheet.autoFilter = 'A7:Q7';

  // Data rows
  tasks.forEach((t, idx) => {
    const rowIdx = 8 + idx;
    const row = sheet.getRow(rowIdx);
    const dm = getDeadlineMeta(t);
    const isEven = idx % 2 === 1;
    const baseBg = isEven ? 'FFF8FAFC' : 'FFFFFFFF';

    const resultCombined = [t.resultNote, t.resultLink ? `Havola: ${t.resultLink}` : '']
      .filter(Boolean)
      .join('\n');
    const reviewCombined = [
      t.rejectionReason ? `Kamchilik: ${t.rejectionReason}` : '',
      t.reviewNote ? `Izoh: ${t.reviewNote}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const values = [
      idx + 1,
      t.title,
      t.description || '—',
      t.assigneeName,
      t.assigneeDepartment || '—',
      t.assignerName,
      PRIORITY_LABELS[t.priority],
      STATUS_LABELS[t.status],
      formatDateTime(t.dueAt),
      dm.label,
      formatDateTime(t.createdAt),
      formatDateTime(t.acknowledgedAt),
      formatDateTime(t.submittedAt),
      formatDateTime(t.approvedAt),
      t.revisionCount,
      resultCombined || '—',
      reviewCombined || '—',
    ];

    values.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: baseBg } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: cIdx === 0 || cIdx === 14 ? 'center' : 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });

    // Semantic highlights on Priority (col 7), Status (col 8), Deadline Analysis (col 10)
    const pColors = getPriorityColors(t.priority);
    const pCell = row.getCell(7);
    pCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pColors.bg } };
    pCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: pColors.fg } };

    const sColors = getStatusColors(t.status);
    const sCell = row.getCell(8);
    sCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: sColors.bg } };
    sCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: sColors.fg } };

    if (dm.state === 'overdue') {
      const dCell = row.getCell(10);
      dCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      dCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } };
    } else if (dm.state === 'completed_ontime') {
      const dCell = row.getCell(10);
      dCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF065F46' } };
    }

    row.height = 28;
  });

  // Sheet 2: Employee & Department Summary
  const summarySheet = workbook.addWorksheet('Xodimlar kesimi', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });
  summarySheet.mergeCells('A1:G1');
  const sTitle = summarySheet.getCell('A1');
  sTitle.value = "XODIMLAR VA BO'LIMLAR BO'YICHA IJRO KO'RSATKICHLARI";
  sTitle.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  sTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  sTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  summarySheet.getRow(1).height = 28;

  const sHeaders = [
    'Xodim',
    "Bo'lim",
    'Jami',
    'Bajarilgan',
    'Qabul qilinmagan',
    "Muddati o'tgan",
    'Bajarilish %',
  ];
  [26, 22, 12, 14, 18, 16, 15].forEach((w, i) => {
    summarySheet.getColumn(i + 1).width = w;
  });

  const sHeaderRow = summarySheet.getRow(4);
  sHeaderRow.height = 24;
  sHeaders.forEach((h, i) => {
    const cell = sHeaderRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: i >= 2 ? 'center' : 'left' };
  });

  const grouped = new Map<
    string,
    { name: string; dept: string; total: number; done: number; unack: number; overdue: number }
  >();
  tasks.forEach((t) => {
    const cur = grouped.get(t.assigneeId) ?? {
      name: t.assigneeName,
      dept: t.assigneeDepartment || '—',
      total: 0,
      done: 0,
      unack: 0,
      overdue: 0,
    };
    cur.total += 1;
    if (t.status === 'approved') cur.done += 1;
    if (t.status === 'new') cur.unack += 1;
    if (getDeadlineMeta(t).state === 'overdue') cur.overdue += 1;
    grouped.set(t.assigneeId, cur);
  });

  Array.from(grouped.values()).forEach((g, idx) => {
    const r = summarySheet.getRow(5 + idx);
    r.height = 22;
    const pct = g.total > 0 ? Math.round((g.done / g.total) * 100) : 0;
    [g.name, g.dept, g.total, g.done, g.unack, g.overdue, `${pct}%`].forEach((v, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      cell.alignment = { vertical: 'middle', horizontal: cIdx >= 2 ? 'center' : 'left' };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, `${filenamePrefix}-${dateStamp}.xlsx`);
}

export function exportTasksToPdf(
  tasks: Task[],
  generatedBy: string,
  filenamePrefix = 'ijronazorat-hisobot'
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const nowStr = formatDateTime(Date.now());
  const dateStamp = new Date().toISOString().slice(0, 10);

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(
    normalizePdfText("IJRONAZORAT - TOPSHIRIQLAR IJROSI BO'YICHA RASMIY HISOBOT"),
    14,
    10.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(
    normalizePdfText(`Shakllantirildi: ${nowStr}   |   Mas'ul: ${generatedBy}`),
    14,
    17.5
  );

  // KPI Strip
  const total = tasks.length;
  const approved = tasks.filter((t) => t.status === 'approved').length;
  const submitted = tasks.filter((t) => t.status === 'submitted').length;
  const unaccepted = tasks.filter((t) => t.status === 'new').length;
  const overdue = tasks.filter((t) => getDeadlineMeta(t).state === 'overdue').length;

  const kpis = [
    { label: 'Jami topshiriqlar', value: String(total), bg: [248, 250, 252], fg: [15, 23, 42] },
    { label: 'Bajarilgan', value: String(approved), bg: [236, 253, 245], fg: [6, 95, 70] },
    { label: 'Tekshiruvda', value: String(submitted), bg: [255, 251, 235], fg: [146, 64, 14] },
    { label: 'Qabul qilinmagan', value: String(unaccepted), bg: [239, 246, 255], fg: [30, 64, 175] },
    { label: "Muddati o'tgan", value: String(overdue), bg: [254, 242, 242], fg: [153, 27, 27] },
  ];

  const boxGap = 4;
  const boxWidth = (pageWidth - 28 - boxGap * 4) / 5;
  kpis.forEach((k, idx) => {
    const x = 14 + idx * (boxWidth + boxGap);
    doc.setFillColor(k.bg[0], k.bg[1], k.bg[2]);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, 29, boxWidth, 16, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(normalizePdfText(k.label), x + 4, 34.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(k.fg[0], k.fg[1], k.fg[2]);
    doc.text(k.value, x + 4, 41.5);
  });

  // Table
  const bodyRows = tasks.map((t, idx) => {
    const dm = getDeadlineMeta(t);
    const notes = [
      t.resultNote ? `Natija: ${t.resultNote}` : '',
      t.rejectionReason ? `Kamchilik: ${t.rejectionReason}` : '',
      t.reviewNote ? `Izoh: ${t.reviewNote}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    return [
      String(idx + 1),
      normalizePdfText(t.title),
      normalizePdfText(`${t.assigneeName}\n(${t.assigneeDepartment || '-'})`),
      normalizePdfText(t.assignerName),
      normalizePdfText(PRIORITY_LABELS[t.priority]),
      normalizePdfText(STATUS_LABELS[t.status]),
      normalizePdfText(`${formatDateTime(t.dueAt)}\n${dm.label}`),
      normalizePdfText(t.acknowledgedAt ? formatDateTime(t.acknowledgedAt) : 'Qabul qilinmagan'),
      normalizePdfText(notes || '-'),
    ];
  });

  autoTable(doc, {
    startY: 50,
    margin: { left: 14, right: 14, bottom: 16 },
    head: [
      [
        '#',
        'Topshiriq',
        "Mas'ul xodim",
        'Beruvchi',
        'Muhimlik',
        'Holat',
        'Muddat',
        'Qabul vaqti',
        'Natija / Izoh',
      ].map(normalizePdfText),
    ],
    body: bodyRows,
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.6,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 42 },
      2: { cellWidth: 34 },
      3: { cellWidth: 28 },
      4: { cellWidth: 18 },
      5: { cellWidth: 32 },
      6: { cellWidth: 33 },
      7: { cellWidth: 25 },
      8: { cellWidth: 'auto' },
    },
    didParseCell: (hookData) => {
      if (hookData.section !== 'body') return;
      const task = tasks[hookData.row.index];
      if (!task) return;

      if (hookData.column.index === 5) {
        if (task.status === 'approved') hookData.cell.styles.textColor = [6, 95, 70];
        else if (task.status === 'revision_requested') hookData.cell.styles.textColor = [153, 27, 27];
        else if (task.status === 'submitted') hookData.cell.styles.textColor = [146, 64, 14];
        else if (task.status === 'new') hookData.cell.styles.textColor = [30, 64, 175];
        hookData.cell.styles.fontStyle = 'bold';
      }

      if (hookData.column.index === 6 && getDeadlineMeta(task).state === 'overdue') {
        hookData.cell.styles.textColor = [153, 27, 27];
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
    didDrawPage: () => {
      const pageCount = doc.getNumberOfPages();
      const currentPage = doc.getCurrentPageInfo().pageNumber;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        normalizePdfText(`IjroNazorat - Tashkilot ijro intizomi hisoboti`),
        14,
        pageHeight - 7
      );
      doc.text(
        `Sahifa ${currentPage} / ${pageCount}`,
        pageWidth - 14,
        pageHeight - 7,
        { align: 'right' }
      );
    },
  });

  doc.save(`${filenamePrefix}-${dateStamp}.pdf`);
}
