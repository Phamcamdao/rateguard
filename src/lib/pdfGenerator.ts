import { jsPDF } from 'jspdf';
import { formatCurrency } from './calculations';

export interface QuotePdfData {
  freelancerName: string;
  freelancerEmail: string;
  clientName: string;
  projectTitle: string;
  projectSummary: string;
  quoteAmount: number;
  estimatedHours: number;
  includedRevisions: number;
  extraRevisionHourlyRate: number;
  paymentTerms: string;
  validDays: number;
}

export function hasNonWinAnsiChars(text: string): boolean {
  // Standard jsPDF Helvetica supports ASCII + Latin-1 Supplement (0x20-0xFF)
  return /[^\u0020-\u00FF\r\n\t]/.test(text);
}

function truncateToWidth(doc: jsPDF, text: string, maxWidth: number): string {
  if (doc.getTextWidth(text) <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && doc.getTextWidth(`${trimmed}...`) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

export function generateQuotePdf(data: QuotePdfData): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;
  const footerY = pageHeight - 28;

  const safeValidDays = Math.max(1, Math.min(365, Math.round(data.validDays || 14)));
  const safeHours = Math.max(0, Number.isFinite(data.estimatedHours) ? data.estimatedHours : 0);
  const safeRevisions = Math.max(
    0,
    Math.round(Number.isFinite(data.includedRevisions) ? data.includedRevisions : 0)
  );
  const safeQuoteAmount = Math.max(0, Number.isFinite(data.quoteAmount) ? data.quoteAmount : 0);
  const safeExtraRate = Math.max(
    0,
    Number.isFinite(data.extraRevisionHourlyRate) ? data.extraRevisionHourlyRate : 0
  );

  const now = new Date();
  const issueDate = now.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const validUntilDate = new Date(now.getTime() + safeValidDays * 86400000).toLocaleDateString(
    'en-US',
    {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }
  );
  const quoteNumber = `RG-${now.getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;

  const drawFooter = () => {
    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(
      'Generated 100% locally in browser with RateGuard - No client data uploaded',
      pageWidth / 2,
      footerY,
      { align: 'center' }
    );
  };

  // Top Header Band
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 118, 'F');

  doc.setTextColor(16, 185, 129); // emerald-500
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('PROJECT QUOTE & SCOPE AGREEMENT', margin, 42);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  const headerNameMaxWidth = contentWidth - 155;
  const safeFreelancerName = truncateToWidth(
    doc,
    data.freelancerName.trim() || 'Independent Freelancer',
    headerNameMaxWidth
  );
  doc.text(safeFreelancerName, margin, 72);

  doc.setTextColor(148, 163, 184); // slate-400
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  if (data.freelancerEmail.trim()) {
    doc.text(truncateToWidth(doc, data.freelancerEmail.trim(), headerNameMaxWidth), margin, 92);
  }

  // Right-aligned quote meta in header
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Quote #${quoteNumber}`, pageWidth - margin, 52, { align: 'right' });

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Issued: ${issueDate}`, pageWidth - margin, 72, { align: 'right' });
  doc.text(`Valid Until: ${validUntilDate}`, pageWidth - margin, 88, { align: 'right' });

  // Client & Project Section (multi-line safe)
  let y = 150;
  const leftColWidth = contentWidth * 0.42;
  const rightColX = margin + contentWidth * 0.46;
  const rightColWidth = contentWidth * 0.54;

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('PREPARED FOR', margin, y);
  doc.text('PROJECT', rightColX, y);

  y += 18;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  const clientLines = doc.splitTextToSize(data.clientName.trim() || 'Valued Client', leftColWidth);
  const projectLines = doc.splitTextToSize(
    data.projectTitle.trim() || 'Custom Project Deliverable',
    rightColWidth
  );
  doc.text(clientLines, margin, y);
  doc.text(projectLines, rightColX, y);

  const metaLinesCount = Math.max(clientLines.length, projectLines.length);
  y += metaLinesCount * 16 + 10;

  if (data.projectSummary.trim()) {
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const summaryLines = doc.splitTextToSize(data.projectSummary.trim(), contentWidth);
    doc.text(summaryLines, margin, y);
    y += summaryLines.length * 14 + 16;
  } else {
    y += 10;
  }

  // Pricing Table Header
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, contentWidth, 30, 4, 4, 'F');
  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('DESCRIPTION', margin + 14, y + 19);
  doc.text('EST. HOURS', margin + contentWidth - 150, y + 19, { align: 'right' });
  doc.text('AMOUNT', margin + contentWidth - 14, y + 19, { align: 'right' });

  y += 46;
  const descMaxWidth = contentWidth - 220;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  const tableTitleLines = doc.splitTextToSize(
    data.projectTitle.trim() || 'Project Scope & Delivery',
    descMaxWidth
  );
  doc.text(tableTitleLines, margin + 14, y);

  const revSubtitleY = y + tableTitleLines.length * 14 + 2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Includes up to ${safeRevisions} structured revision ${safeRevisions === 1 ? 'round' : 'rounds'}`,
    margin + 14,
    revSubtitleY
  );

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text(`${safeHours} hrs`, margin + contentWidth - 150, y + 2, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.text(formatCurrency(safeQuoteAmount, 2), margin + contentWidth - 14, y + 2, {
    align: 'right',
  });

  // Divider
  y = revSubtitleY + 20;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(1);
  doc.line(margin, y, pageWidth - margin, y);

  // Total Box
  y += 22;
  doc.setFillColor(236, 253, 245); // emerald-50
  doc.setDrawColor(167, 243, 208); // emerald-200
  doc.roundedRect(margin + contentWidth - 240, y - 10, 240, 44, 6, 6, 'FD');

  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TOTAL QUOTE', margin + contentWidth - 224, y + 16);

  doc.setFontSize(15.5);
  doc.text(formatCurrency(safeQuoteAmount, 2), pageWidth - margin - 14, y + 17, {
    align: 'right',
  });

  // Payment Terms
  y += 64;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Payment Schedule', margin, y);

  y += 16;
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const paymentLines = doc.splitTextToSize(data.paymentTerms, contentWidth);
  doc.text(paymentLines, margin, y);
  y += paymentLines.length * 14 + 20;

  // Anti-Scope-Creep Protection Box
  const clauseText =
    `This quote covers the agreed scope above and includes up to ${safeRevisions} ` +
    `${safeRevisions === 1 ? 'round' : 'rounds'} of consolidated revisions. ` +
    `Any additional revision rounds, new features, or out-of-scope requests will be documented as a ` +
    `Change Order and billed at ${formatCurrency(safeExtraRate, 0)}/hour (estimated and approved in writing before additional work begins).`;

  const clauseLines = doc.splitTextToSize(clauseText, contentWidth - 28);
  const boxHeight = 36 + clauseLines.length * 14 + 12;

  // Page overflow protection before drawing Protection Box + Signatures
  if (y + boxHeight + 90 > footerY - 16) {
    drawFooter();
    doc.addPage();
    y = margin + 12;
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, contentWidth, boxHeight, 6, 6, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Scope & Revision Protection Clause', margin + 14, y + 22);

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(clauseLines, margin + 14, y + 40);

  // Signature Section
  y += boxHeight + 48;
  const sigWidth = (contentWidth - 40) / 2;
  doc.setDrawColor(148, 163, 184);
  doc.line(margin, y, margin + sigWidth, y);
  doc.line(margin + sigWidth + 40, y, pageWidth - margin, y);

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(9);
  doc.text('Client Approval & Date', margin, y + 16);
  doc.text(
    truncateToWidth(
      doc,
      `${data.freelancerName.trim() || 'Freelancer'} Signature & Date`,
      sigWidth
    ),
    margin + sigWidth + 40,
    y + 16
  );

  drawFooter();

  const safeFileName = (data.projectTitle.trim() || 'project-quote')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  doc.save(`${safeFileName || 'quote'}-${quoteNumber.toLowerCase()}.pdf`);
}
