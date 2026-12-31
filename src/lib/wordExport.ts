import {
  AlignmentType,
  BorderStyle,
  Document,
  Header,
  HeightRule,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
} from 'docx';
import { getQuestionsByGroup, QUESTION_GROUPS, TOTAL_QUESTIONS } from '../data/questions';
import { EvaluationSubmission, ReportSettings } from '../types';
import { AggregatedReport, getClassificationLabel, isFullyStudied } from './stats';

export type RosterSortMode = 'name' | 'score_desc' | 'classification';

const FONT = 'Times New Roman';
const MM_TO_TWIP = 56.6929;

const mm = (n: number): number => Math.round(n * MM_TO_TWIP);
const pt = (n: number): number => Math.round(n * 2);
const lineSpacing = (factor: number): number => Math.round(factor * 240);

// Official A4 portrait geometry (HD 36-HD/VPTW & ND 30/2020/ND-CP)
const PAGE_W = mm(210); // 11906 twips
const PAGE_H = mm(297); // 16838 twips
const MARGIN_TOP = mm(20);
const MARGIN_RIGHT = mm(15);
const MARGIN_BOTTOM = mm(20);
const MARGIN_LEFT = mm(30);
const USABLE_W = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT; // 9355 twips (~165mm)

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
} as const;

const THIN_BLACK_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4, // 0.5pt
  color: '000000',
} as const;

const TABLE_BORDERS_GRID = {
  top: THIN_BLACK_BORDER,
  bottom: THIN_BLACK_BORDER,
  left: THIN_BLACK_BORDER,
  right: THIN_BLACK_BORDER,
  insideHorizontal: THIN_BLACK_BORDER,
  insideVertical: THIN_BLACK_BORDER,
};

const TABLE_BORDERS_NONE = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};

function distributeWidths(percents: number[], total = USABLE_W): number[] {
  const sumPct = percents.reduce((s, p) => s + p, 0);
  const raw = percents.map((p) => Math.floor((p / sumPct) * total));
  const diff = total - raw.reduce((s, w) => s + w, 0);
  if (raw.length > 0 && diff !== 0) {
    raw[raw.length - 1] += diff;
  }
  return raw;
}

function slugifyFilePart(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (m) => (m === 'đ' ? 'd' : 'D'))
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface RunStyleOpts {
  size?: number; // in pt (converted via pt())
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  color?: string;
}

function makeRun(text: string, opts: RunStyleOpts = {}): TextRun {
  return new TextRun({
    text,
    font: FONT,
    size: pt(opts.size ?? 12),
    bold: opts.bold,
    italics: opts.italics,
    color: opts.color ?? '000000',
    underline: opts.underline ? { type: UnderlineType.SINGLE } : undefined,
  });
}

/**
 * Safely parses simple Markdown bold (**...**) into Word TextRun nodes
 * and strips any unmatched asterisks so official Word files stay clean.
 */
function parseInlineRuns(text: string, opts: RunStyleOpts = {}): TextRun[] {
  const parts = (text || '').split(/(\*\*[^*\n]+?\*\*)/g);
  const runs: TextRun[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      runs.push(makeRun(part.slice(2, -2), { ...opts, bold: true }));
    } else {
      const cleaned = part.replace(/\*\*/g, '');
      if (cleaned) runs.push(makeRun(cleaned, opts));
    }
  }
  return runs.length > 0 ? runs : [makeRun('', opts)];
}

function isLikelySubheading(para: string): boolean {
  const trimmed = para.trim();
  const stripped = trimmed.replace(/\*\*/g, '').trim();
  if (stripped.length === 0 || stripped.length > 140) return false;
  if (/^\*\*[^*]+\*\*[:.]?$/.test(trimmed)) return true;
  if (/^(\d+\.|[IVX]+\.|[a-z]\))\s+/.test(stripped) && !/[.!?]$/.test(stripped)) return true;
  return false;
}

function splitParagraphs(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function normalizePartyNameForSentence(name: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return 'Đảng ủy trường Tiểu học và THCS Nguyễn Khuyến';
  return trimmed
    .replace(/^ĐẢNG BỘ\s+/i, 'Đảng bộ ')
    .replace(/^ĐẢNG ỦY\s+/i, 'Đảng ủy ');
}

function checkboxText(checked: boolean, sizePt = 12): TextRun {
  return new TextRun({
    text: checked ? '☒' : '☐',
    font: FONT,
    size: pt(sizePt),
    color: '000000',
  });
}

function dots(chars: number): string {
  return '.'.repeat(Math.max(4, chars));
}

function makeDottedParagraph(count: number, sizePt = 12, lineSpaceFactor = 1.45): Paragraph[] {
  const paras: Paragraph[] = [];
  for (let i = 0; i < count; i++) {
    paras.push(
      new Paragraph({
        spacing: { before: 0, after: pt(2), line: lineSpacing(lineSpaceFactor) },
        border: {
          bottom: { style: BorderStyle.DOTTED, size: 4, color: '444444', space: 1 },
        },
        children: [makeRun('\u00A0', { size: sizePt })],
      })
    );
  }
  return paras;
}

interface CellOpts {
  width: number;
  columnSpan?: number;
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  vAlign?: typeof VerticalAlign.TOP | typeof VerticalAlign.CENTER | typeof VerticalAlign.BOTTOM;
  shading?: string;
  margins?: { top: number; bottom: number; left: number; right: number };
  borderless?: boolean;
}

function makeCell(children: Paragraph[], opts: CellOpts): TableCell {
  return new TableCell({
    width: { size: opts.width, type: WidthType.DXA },
    columnSpan: opts.columnSpan,
    verticalAlign: opts.vAlign ?? VerticalAlign.CENTER,
    shading: opts.shading
      ? { type: ShadingType.CLEAR, fill: opts.shading, color: 'auto' }
      : undefined,
    margins: opts.margins ?? {
      top: mm(1.1),
      bottom: mm(1.1),
      left: mm(1.6),
      right: mm(1.6),
    },
    borders: opts.borderless ? TABLE_BORDERS_NONE : undefined,
    children,
  });
}

function makeSimpleCell(
  text: string,
  opts: CellOpts & RunStyleOpts & { lineFactor?: number; multLines?: string[] }
): TableCell {
  const lines = opts.multLines ?? [text];
  const paras = lines.map(
    (line, idx) =>
      new Paragraph({
        alignment: opts.align ?? AlignmentType.CENTER,
        spacing: {
          before: 0,
          after: idx === lines.length - 1 ? 0 : pt(0.5),
          line: lineSpacing(opts.lineFactor ?? 1.18),
        },
        children: [makeRun(line, opts)],
      })
  );
  return makeCell(paras, opts);
}

function makePartyHeaderTable(
  leftLines: Array<{ text: string; bold?: boolean; italics?: boolean; size?: number; spaceBefore?: number }>,
  placeDateText: string,
  fontSizePt = 11.5
): Table {
  const [wLeft, wRight] = distributeWidths([53, 47]);
  return new Table({
    width: { size: USABLE_W, type: WidthType.DXA },
    columnWidths: [wLeft, wRight],
    layout: TableLayoutType.FIXED,
    borders: TABLE_BORDERS_NONE,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeCell(
            leftLines.map(
              (l) =>
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: {
                    before: l.spaceBefore ? pt(l.spaceBefore) : 0,
                    after: pt(1),
                    line: lineSpacing(1.22),
                  },
                  children: [
                    makeRun(l.text, {
                      size: l.size ?? fontSizePt,
                      bold: l.bold,
                      italics: l.italics,
                    }),
                  ],
                })
            ),
            {
              width: wLeft,
              vAlign: VerticalAlign.TOP,
              borderless: true,
              margins: { top: 0, bottom: 0, left: 0, right: mm(2) },
            }
          ),
          makeCell(
            [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: pt(6), line: lineSpacing(1.22) },
                children: [
                  makeRun('ĐẢNG CỘNG SẢN VIỆT NAM', {
                    size: fontSizePt,
                    bold: true,
                    underline: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: pt(2), after: 0, line: lineSpacing(1.22) },
                children: [
                  makeRun(placeDateText, {
                    size: fontSizePt,
                    italics: true,
                  }),
                ],
              }),
            ],
            {
              width: wRight,
              vAlign: VerticalAlign.TOP,
              borderless: true,
              margins: { top: 0, bottom: 0, left: mm(2), right: 0 },
            }
          ),
        ],
      }),
    ],
  });
}

function makeTitleRule(spaceAfterPt = 10, widthPct = 36): Table {
  const sidePct = (100 - widthPct) / 2;
  const [wL, wM, wR] = distributeWidths([sidePct, widthPct, sidePct]);
  return new Table({
    width: { size: USABLE_W, type: WidthType.DXA },
    columnWidths: [wL, wM, wR],
    layout: TableLayoutType.FIXED,
    borders: TABLE_BORDERS_NONE,
    rows: [
      new TableRow({
        height: { value: pt(4), rule: HeightRule.EXACT },
        children: [
          makeCell([new Paragraph({ spacing: { before: 0, after: 0 }, children: [] })], {
            width: wL,
            borderless: true,
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
          }),
          new TableCell({
            width: { size: wM, type: WidthType.DXA },
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
            borders: {
              top: NO_BORDER,
              left: NO_BORDER,
              right: NO_BORDER,
              bottom: { style: BorderStyle.SINGLE, size: 6, color: '000000' },
            },
            children: [
              new Paragraph({
                spacing: { before: 0, after: pt(spaceAfterPt) },
                children: [],
              }),
            ],
          }),
          makeCell([new Paragraph({ spacing: { before: 0, after: 0 }, children: [] })], {
            width: wR,
            borderless: true,
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
          }),
        ],
      }),
    ],
  });
}

function createDocShell(children: Array<Paragraph | Table>): Document {
  return new Document({
    styles: {
      default: {
        document: {
          run: {
            font: FONT,
            size: pt(12),
            color: '000000',
          },
          paragraph: {
            spacing: { before: 0, after: 0, line: lineSpacing(1.3) },
          },
        },
      },
    },
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            size: { width: PAGE_W, height: PAGE_H },
            margin: {
              top: MARGIN_TOP,
              right: MARGIN_RIGHT,
              bottom: MARGIN_BOTTOM,
              left: MARGIN_LEFT,
              header: mm(10),
              footer: mm(10),
            },
          },
        },
        headers: {
          first: new Header({ children: [] }),
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: FONT,
                    size: pt(13),
                    color: '000000',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
}

function makeSpacer(afterPt: number): Paragraph {
  return new Paragraph({
    spacing: { before: 0, after: pt(afterPt), line: lineSpacing(1) },
    children: [],
  });
}

function makeAnswerTable(
  label: string,
  title: string,
  groupId: number,
  chosenMap: Record<string, string> | undefined,
  opts: { headerAlign?: (typeof AlignmentType)[keyof typeof AlignmentType]; fontSizePt?: number; rowHeightMm?: number; spaceAfterPt?: number }
): Array<Paragraph | Table> {
  const qs = getQuestionsByGroup(groupId);
  const colWidths = distributeWidths([18, 27.33, 27.33, 27.34]);
  const fontSize = opts.fontSizePt ?? 11;
  const rowH = mm(opts.rowHeightMm ?? 6.5);

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      makeCell(
        [
          new Paragraph({
            alignment: opts.headerAlign ?? AlignmentType.LEFT,
            spacing: { before: 0, after: 0, line: lineSpacing(1.2) },
            children: [makeRun(title, { size: fontSize, bold: true })],
          }),
        ],
        {
          width: USABLE_W,
          columnSpan: 4,
          margins: { top: mm(1.3), bottom: mm(1.3), left: mm(2.2), right: mm(2.2) },
        }
      ),
    ],
  });

  const dataRows = qs.map((q) => {
    const chosen = chosenMap?.[q.id];
    return new TableRow({
      cantSplit: true,
      height: { value: rowH, rule: HeightRule.ATLEAST },
      children: [
        makeSimpleCell(`Câu ${q.number}`, {
          width: colWidths[0],
          align: AlignmentType.LEFT,
          size: fontSize,
          margins: { top: mm(0.8), bottom: mm(0.8), left: mm(2.6), right: mm(1.2) },
        }),
        ...(['A', 'B', 'C'] as const).map((opt, idx) => {
          const isChosen = chosen === opt;
          return makeCell(
            [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0, line: lineSpacing(1.15) },
                children: [
                  isChosen
                    ? new TextRun({
                        text: ` ${opt} `,
                        font: FONT,
                        size: pt(fontSize),
                        bold: true,
                        color: '000000',
                        border: {
                          style: BorderStyle.SINGLE,
                          size: 6,
                          color: '000000',
                          space: 2,
                        },
                      })
                    : makeRun(opt, { size: fontSize }),
                ],
              }),
            ],
            {
              width: colWidths[idx + 1],
              margins: { top: mm(0.6), bottom: mm(0.6), left: mm(1), right: mm(1) },
            }
          );
        }),
      ],
    });
  });

  return [
    new Paragraph({
      keepNext: true,
      indent: { left: mm(6) },
      spacing: { before: 0, after: pt(2.5), line: lineSpacing(1.2) },
      children: [makeRun(label, { size: fontSize + 0.5, bold: true })],
    }),
    new Table({
      width: { size: USABLE_W, type: WidthType.DXA },
      columnWidths: colWidths,
      layout: TableLayoutType.FIXED,
      borders: TABLE_BORDERS_GRID,
      rows: [headerRow, ...dataRows],
    }),
    makeSpacer(opts.spaceAfterPt ?? 8),
  ];
}

// =====================================================================
// 1. XUẤT PHIẾU ĐÁNH GIÁ NHẬN THỨC (.docx)
// =====================================================================
export async function exportEvaluationFormDocx(
  submission: EvaluationSubmission | null,
  settings: ReportSettings
): Promise<void> {
  const s = submission;
  const branchDisplayUpper = (s?.partyCell || settings.branchName || 'CHI BỘ 1').toUpperCase();
  const branchShortLabel = s?.partyCell
    ? s.partyCell.replace(/^chi bộ\s*/i, '').trim()
    : (settings.branchName || 'CHI BỘ 1').replace(/^chi bộ\s*/i, '').trim();
  const memberNameUpper = s?.fullName ? s.fullName.trim().toLocaleUpperCase('vi-VN') : '';

  const dayText = s?.confirmDay || settings.reportDay || '......';
  const monthText = s?.confirmMonth || settings.reportMonth || '01';
  const yearText = s?.confirmYear || settings.reportYear || '2027';
  const accuracyPct =
    s && s.answeredCount > 0 ? ((s.correctCount / TOTAL_QUESTIONS) * 100).toFixed(1) : '............';

  const children: Array<Paragraph | Table> = [];

  // ---- TRANG 1: THÔNG TIN CHUNG ----
  children.push(
    makePartyHeaderTable(
      [
        { text: settings.parentCommitteeName, size: 12 },
        { text: branchDisplayUpper, bold: true, size: 12 },
        { text: '*', bold: true, size: 12 },
      ],
      `${settings.reportPlace}, ngày ${settings.reportDay || '......'} tháng ${settings.reportMonth || '01'} năm ${settings.reportYear || '2027'}`,
      12
    )
  );

  children.push(makeSpacer(12));

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: pt(8), after: pt(4), line: lineSpacing(1.25) },
      children: [makeRun('PHIẾU ĐÁNH GIÁ NHẬN THỨC', { size: 14.5, bold: true })],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      indent: { left: mm(3), right: mm(3) },
      spacing: { before: 0, after: pt(4), line: lineSpacing(1.38) },
      children: [
        makeRun(
          `nghiên cứu, học tập, quán triệt các văn bản của Trung ương và của Tỉnh ủy, Ban Thường vụ Tỉnh ủy triển khai các nghị quyết, chỉ thị, quy định, kết luận của Bộ Chính trị, Ban Bí thư (${settings.studyBatchLabel})`,
          { size: 13, bold: true }
        ),
      ],
    })
  );
  children.push(makeTitleRule(14, 34));

  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(10) },
      spacing: { before: pt(4), after: pt(16), line: lineSpacing(1.48) },
      children: [
        makeRun(`Thực hiện ${settings.planRef1} và ${settings.planRef2}; Cấp ủy `, { size: 13 }),
        makeRun(branchShortLabel ? `Chi bộ ${branchShortLabel}` : branchDisplayUpper, {
          size: 13,
          bold: true,
        }),
        makeRun(
          ` thuộc ${normalizePartyNameForSentence(settings.parentCommitteeName)} triển khai phiếu đánh giá nhận thức học tập các nghị quyết, chỉ thị, quy định, kết luận của Bộ Chính trị, Ban Bí thư (${settings.studyBatchLabel}), cụ thể như sau:`,
          { size: 13 }
        ),
      ],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: pt(10), after: pt(2), line: lineSpacing(1.35) },
      children: [makeRun('PHẦN 1', { size: 13.5, bold: true })],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(12), line: lineSpacing(1.35) },
      children: [makeRun('THÔNG TIN CHUNG CỦA ĐẢNG VIÊN', { size: 13.5, bold: true })],
    })
  );

  const makeFillLine = (label: string, value: string | undefined, boldVal = false, afterPt = 10) =>
    new Paragraph({
      spacing: { before: 0, after: pt(afterPt), line: lineSpacing(1.65) },
      border: {
        bottom: { style: BorderStyle.DOTTED, size: 4, color: '555555', space: 1 },
      },
      children: [
        makeRun(label, { size: 13, bold: true }),
        makeRun(`  ${value || ''}`, { size: 13, bold: boldVal }),
      ],
    });

  children.push(makeFillLine('1. Họ và tên:', memberNameUpper, Boolean(memberNameUpper), 10));
  children.push(makeFillLine('2. Chức vụ, đơn vị công tác:', s?.positionUnit, false, 10));
  children.push(makeFillLine('3. Sinh hoạt tại chi bộ:', s?.partyCell, false, 14));

  children.push(
    new Paragraph({
      spacing: { before: pt(6), after: pt(10), line: lineSpacing(1.42) },
      children: [
        makeRun('4. THAM GIA HỌC TẬP, QUÁN TRIỆT ', { size: 13, bold: true }),
        makeRun('(đánh dấu chéo vào ô hội nghị đã tham gia học tập):', {
          size: 13,
          italics: true,
        }),
      ],
    })
  );

  const makeCheckPara = (checked: boolean, parts: TextRun[], afterPt = 14) =>
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(6) },
      spacing: { before: 0, after: pt(afterPt), line: lineSpacing(1.52) },
      children: [checkboxText(checked, 12.5), makeRun('  ', { size: 13 }), ...parts],
    });

  children.push(
    makeCheckPara(Boolean(s?.studyProvincialConf), [
      makeRun(
        'Hội nghị trực tiếp kết hợp trực tuyến của Ban Thường vụ Tỉnh ủy về nghiên cứu, học tập, quán triệt các văn bản của Trung ương và của Tỉnh ủy, Ban Thường vụ Tỉnh ủy triển khai một số nghị quyết, chỉ thị, quy định, kết luận của Bộ Chính trị, Ban Bí thư; tổ chức ngày 24/12/2026, tham dự tại điểm cầu: ',
        { size: 13 }
      ),
      makeRun(
        s?.studyProvincialLocation ? `${s.studyProvincialLocation}.` : dots(36),
        { size: 13 }
      ),
    ])
  );

  children.push(
    makeCheckPara(Boolean(s?.studyLocalConf), [
      makeRun('Học tập tại hội nghị của cấp ủy địa phương, cơ quan; thời gian học tập: ', {
        size: 13,
      }),
      makeRun(s?.studyLocalTime || dots(20), { size: 13 }),
      makeRun('; địa điểm: ', { size: 13 }),
      makeRun(s?.studyLocalLocation ? `${s.studyLocalLocation}.` : dots(32), { size: 13 }),
    ])
  );

  children.push(
    makeCheckPara(
      Boolean(s?.studyMakeupOrOther),
      [
        makeRun(
          'Tham gia hình thức khác (hoặc học bù) do chi bộ/đảng ủy tổ chức; thời gian học tập: ',
          { size: 13 }
        ),
        makeRun(s?.studyMakeupTime || dots(20), { size: 13 }),
        makeRun('; địa điểm: ', { size: 13 }),
        makeRun(s?.studyMakeupLocation ? `${s.studyMakeupLocation}.` : dots(32), { size: 13 }),
      ],
      6
    )
  );

  // ---- TRANG 2: PHẦN 2 + BẢNG 1 & 2 ----
  children.push(
    new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(2), line: lineSpacing(1.3) },
      children: [makeRun('PHẦN 2', { size: 13, bold: true })],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(12), line: lineSpacing(1.3) },
      children: [
        makeRun('VỀ KIỂM TRA NHẬN THỨC VÀ THAM GIA TUYÊN TRUYỀN', { size: 13, bold: true }),
      ],
    })
  );
  children.push(
    new Paragraph({
      keepNext: true,
      spacing: { before: 0, after: pt(5), line: lineSpacing(1.3) },
      children: [makeRun('I. TRẢ LỜI CÂU HỎI TRẮC NGHIỆM', { size: 12.5, bold: true })],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(10) },
      spacing: { before: 0, after: pt(12), line: lineSpacing(1.42) },
      children: [
        makeRun(
          'Căn cứ bộ câu hỏi về nghiên cứu, học tập, quán triệt các văn bản nêu tại từng bảng dưới đây do chi bộ cung cấp, đồng chí khoanh tròn vào 01 phương án trả lời đúng nhất cho từng câu hỏi.',
          { size: 12.5 }
        ),
      ],
    })
  );

  children.push(
    ...makeAnswerTable('Bảng số 1', QUESTION_GROUPS[0].tableTitle, 1, s?.answers, {
      headerAlign: AlignmentType.LEFT,
      fontSizePt: 11.5,
      rowHeightMm: 7.4,
      spaceAfterPt: 12,
    })
  );
  children.push(
    ...makeAnswerTable('Bảng số 2', QUESTION_GROUPS[1].tableTitle, 2, s?.answers, {
      headerAlign: AlignmentType.LEFT,
      fontSizePt: 11.5,
      rowHeightMm: 7.4,
      spaceAfterPt: 4,
    })
  );

  // ---- TRANG 3: BẢNG 3, 4, 5 + MỤC II ----
  children.push(
    new Paragraph({
      pageBreakBefore: true,
      keepNext: true,
      indent: { left: mm(6) },
      spacing: { before: 0, after: pt(2.5), line: lineSpacing(1.2) },
      children: [makeRun('Bảng số 3', { size: 11.5, bold: true })],
    })
  );
  {
    const [, ...rest] = makeAnswerTable('Bảng số 3', QUESTION_GROUPS[2].tableTitle, 3, s?.answers, {
      headerAlign: AlignmentType.CENTER,
      fontSizePt: 11,
      rowHeightMm: 6.4,
      spaceAfterPt: 7,
    });
    children.push(...rest);
  }
  children.push(
    ...makeAnswerTable('Bảng số 4', QUESTION_GROUPS[3].tableTitle, 4, s?.answers, {
      headerAlign: AlignmentType.LEFT,
      fontSizePt: 11,
      rowHeightMm: 6.4,
      spaceAfterPt: 7,
    })
  );
  children.push(
    ...makeAnswerTable('Bảng số 5', QUESTION_GROUPS[4].tableTitle, 5, s?.answers, {
      headerAlign: AlignmentType.LEFT,
      fontSizePt: 11,
      rowHeightMm: 6.4,
      spaceAfterPt: 10,
    })
  );

  children.push(
    new Paragraph({
      keepNext: true,
      spacing: { before: pt(4), after: pt(6), line: lineSpacing(1.32) },
      children: [
        makeRun(
          'II. LIÊN HỆ, CỤ THỂ HÓA VÀ VẬN DỤNG NỘI DUNG ĐÃ HỌC VÀO VỊ TRÍ VIỆC LÀM, CHỨC TRÁCH, NHIỆM VỤ CỦA BẢN THÂN',
          { size: 12, bold: true }
        ),
      ],
    })
  );

  const essayLines = splitParagraphs(s?.practiceReflection);
  if (essayLines.length > 0) {
    for (const line of essayLines) {
      const heading = isLikelySubheading(line);
      children.push(
        new Paragraph({
          alignment: heading ? AlignmentType.LEFT : AlignmentType.BOTH,
          keepNext: heading,
          indent: heading ? undefined : { firstLine: mm(10) },
          spacing: {
            before: heading ? pt(5) : 0,
            after: heading ? pt(2) : pt(4),
            line: lineSpacing(1.34),
          },
          children: parseInlineRuns(line, { size: 11.5, bold: heading }),
        })
      );
    }
  } else {
    children.push(...makeDottedParagraph(16, 12, 1.45));
  }

  // ---- MỤC III & CHỮ KÝ ĐẢNG VIÊN ----
  children.push(
    new Paragraph({
      keepNext: true,
      indent: { firstLine: mm(10) },
      spacing: { before: pt(10), after: pt(4), line: lineSpacing(1.35) },
      children: [
        makeRun('III. THAM GIA TUYÊN TRUYỀN CÁC VĂN BẢN CỦA ĐẢNG CHO NHÂN DÂN', {
          size: 11.5,
          bold: true,
        }),
      ],
    })
  );
  children.push(
    new Paragraph({
      keepNext: true,
      indent: { firstLine: mm(10) },
      spacing: { before: 0, after: pt(2), line: lineSpacing(1.35) },
      children: [
        makeRun('1. Cách tham gia ', { size: 11.5, bold: true }),
        makeRun('(đánh dấu chéo vào ô phù hợp)', { size: 11.5, italics: true }),
        makeRun(':', { size: 11.5 }),
      ],
    })
  );
  children.push(
    new Paragraph({
      indent: { left: mm(14) },
      spacing: { before: 0, after: pt(2), line: lineSpacing(1.35) },
      children: [
        checkboxText(Boolean(s?.propWithOrg), 11),
        makeRun('  Cùng cấp ủy, tổ chức đảng, cơ quan, đơn vị tuyên truyền;', { size: 11.5 }),
      ],
    })
  );
  children.push(
    new Paragraph({
      indent: { left: mm(14) },
      spacing: { before: 0, after: pt(4), line: lineSpacing(1.35) },
      children: [
        checkboxText(Boolean(s?.propSelf), 11),
        makeRun('  Tự tuyên truyền.', { size: 11.5 }),
      ],
    })
  );

  children.push(
    new Paragraph({
      keepNext: true,
      indent: { firstLine: mm(10) },
      spacing: { before: 0, after: pt(2), line: lineSpacing(1.35) },
      children: [
        makeRun('2. Hình thức tuyên truyền ', { size: 11.5, bold: true }),
        makeRun('(trực tiếp, trên báo chí, nền tảng số, mạng xã hội...)', {
          size: 11.5,
          italics: true,
        }),
        makeRun(':', { size: 11.5 }),
      ],
    })
  );
  if (s?.propMethod?.trim()) {
    for (const line of splitParagraphs(s.propMethod)) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.BOTH,
          indent: { left: mm(10) },
          spacing: { before: 0, after: pt(3), line: lineSpacing(1.34) },
          children: parseInlineRuns(line, { size: 11.5 }),
        })
      );
    }
  } else {
    children.push(...makeDottedParagraph(2, 11.5, 1.4));
  }

  children.push(
    new Paragraph({
      keepNext: true,
      indent: { firstLine: mm(10) },
      spacing: { before: pt(4), after: pt(2), line: lineSpacing(1.35) },
      children: [
        makeRun('3. Thời gian, địa điểm, đối tượng tuyên truyền:', { size: 11.5, bold: true }),
      ],
    })
  );
  if (s?.propTimePlaceAudience?.trim()) {
    for (const line of splitParagraphs(s.propTimePlaceAudience)) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.BOTH,
          indent: { left: mm(10) },
          spacing: { before: 0, after: pt(3), line: lineSpacing(1.34) },
          children: parseInlineRuns(line, { size: 11.5 }),
        })
      );
    }
  } else {
    children.push(...makeDottedParagraph(2, 11.5, 1.4));
  }

  // Member signature (right-aligned via borderless 2-col table, cantSplit)
  {
    const [wEmpty, wSig] = distributeWidths([55, 45]);
    children.push(makeSpacer(10));
    children.push(
      new Table({
        width: { size: USABLE_W, type: WidthType.DXA },
        columnWidths: [wEmpty, wSig],
        layout: TableLayoutType.FIXED,
        borders: TABLE_BORDERS_NONE,
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              makeCell([new Paragraph({ children: [] })], { width: wEmpty, borderless: true }),
              makeCell(
                [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: pt(1), line: lineSpacing(1.25) },
                    children: [makeRun('Đảng viên thực hiện', { size: 12, bold: true })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: mm(18), line: lineSpacing(1.25) },
                    children: [makeRun('(Ký, ghi rõ họ và tên)', { size: 11, italics: true })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0, line: lineSpacing(1.25) },
                    children: [makeRun(memberNameUpper, { size: 12, bold: true })],
                  }),
                ],
                { width: wSig, borderless: true }
              ),
            ],
          }),
        ],
      })
    );
  }

  // ---- TRANG CUỐI: PHẦN 3 (XÁC NHẬN CỦA CẤP ỦY) ----
  children.push(
    new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(2), line: lineSpacing(1.32) },
      children: [makeRun('PHẦN 3', { size: 13, bold: true })],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(2), line: lineSpacing(1.32) },
      children: [makeRun('CHẤM ĐIỂM, NHẬN XÉT ĐÁNH GIÁ, XÁC NHẬN', { size: 13, bold: true })],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(16), line: lineSpacing(1.32) },
      children: [makeRun(`CỦA CẤP ỦY ${branchDisplayUpper}`, { size: 13, bold: true })],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(10) },
      spacing: { before: 0, after: pt(10), line: lineSpacing(1.56) },
      children: [
        makeRun('1. Tham gia nghiên cứu, học tập, quán triệt (tối đa 50 điểm): ', {
          size: 12.5,
          bold: true,
        }),
        makeRun('Đồng chí ', { size: 12.5 }),
        memberNameUpper
          ? makeRun(memberNameUpper, { size: 12.5, bold: true })
          : makeRun(dots(28), { size: 12.5 }),
        makeRun(' đã tham gia nghiên cứu, học tập, quán triệt các văn bản đợt ', { size: 12.5 }),
        makeRun(s?.studyRemark || settings.studyBatchLabel || dots(22), { size: 12.5 }),
        makeRun('; điểm: ', { size: 12.5 }),
        makeRun(`${s?.isGraded ? s.scoreStudy : '......'}/50 điểm`, { size: 12.5, bold: true }),
        makeRun(' ', { size: 12.5 }),
        makeRun(
          '(vắng có lý do chính đáng nhưng hoàn thành học bù và được xác nhận thì tính như tham gia đầy đủ).',
          { size: 12.5, italics: true }
        ),
      ],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(10) },
      spacing: { before: 0, after: pt(5), line: lineSpacing(1.52) },
      children: [
        makeRun('2. Kết quả nhận thức qua học tập, quán triệt (tối đa 40 điểm):', {
          size: 12.5,
          bold: true,
        }),
      ],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { left: mm(10) },
      spacing: { before: 0, after: pt(5), line: lineSpacing(1.52) },
      children: [
        makeRun('+ Kiểm tra nhận thức có (câu trả lời đúng): ', { size: 12.5 }),
        makeRun(s ? String(s.correctCount) : '...', { size: 12.5, bold: true }),
        makeRun(`/${TOTAL_QUESTIONS} câu; đạt `, { size: 12.5 }),
        makeRun(accuracyPct, { size: 12.5, bold: true }),
        makeRun('%;', { size: 12.5 }),
      ],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { left: mm(10) },
      spacing: { before: 0, after: pt(5), line: lineSpacing(1.52) },
      children: [
        makeRun(
          `+ Về liên hệ, cụ thể hóa, vận dụng thực tiễn nội dung đã học vào vị trí việc làm, chức trách, nhiệm vụ của bản thân: Đồng chí có liên hệ, vận dụng ${
            s?.isGraded
              ? s.reflectionQuality === 'relevant'
                ? 'sát'
                : 'chưa sát'
              : 'sát (hoặc chưa sát)'
          } thực tiễn `,
          { size: 12.5 }
        ),
        makeRun(s?.reflectionRemark || dots(28), { size: 12.5 }),
        makeRun(';', { size: 12.5 }),
      ],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { left: mm(14) },
      spacing: { before: 0, after: pt(10), line: lineSpacing(1.52) },
      children: [
        makeRun('- Điểm nhận thức: ', { size: 12.5 }),
        makeRun(`${s?.isGraded ? s.scoreAwareness : '......'}/40 điểm`, {
          size: 12.5,
          bold: true,
        }),
        makeRun(' ', { size: 12.5 }),
        makeRun('(bằng điểm trắc nghiệm cộng điểm liên hệ, vận dụng).', {
          size: 12.5,
          italics: true,
        }),
      ],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(10) },
      spacing: { before: 0, after: pt(10), line: lineSpacing(1.56) },
      children: [
        makeRun('3. Tham gia tuyên truyền các văn bản của Đảng (tối đa 10 điểm): ', {
          size: 12.5,
          bold: true,
        }),
        makeRun('Đồng chí ', { size: 12.5 }),
        checkboxText(Boolean(s?.isGraded && s.hasPropaganda), 12),
        makeRun(' có   ', { size: 12.5 }),
        checkboxText(Boolean(s?.isGraded && !s.hasPropaganda), 12),
        makeRun(' chưa tham gia tuyên truyền nội dung đã học cho Nhân dân; minh chứng: ', {
          size: 12.5,
        }),
        makeRun(s?.propagandaEvidence || dots(24), { size: 12.5 }),
        makeRun('; điểm: ', { size: 12.5 }),
        makeRun(`${s?.isGraded ? s.scorePropaganda : '......'}/10 điểm`, {
          size: 12.5,
          bold: true,
        }),
        makeRun(' ', { size: 12.5 }),
        makeRun('(chưa tham gia thì 0 điểm).', { size: 12.5, italics: true }),
      ],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(10) },
      spacing: { before: 0, after: pt(10), line: lineSpacing(1.56) },
      children: [
        makeRun('4. Tổng điểm: ', { size: 12.5, bold: true }),
        makeRun(`${s?.isGraded ? s.totalScore : '......'}/100 điểm. `, {
          size: 12.5,
          bold: true,
        }),
        makeRun('Xếp loại căn cứ đồng thời vào tổng điểm và minh chứng của từng tiêu chí: ', {
          size: 12.5,
        }),
        checkboxText(Boolean(s?.isGraded && s.classification === 'tot'), 12),
        makeRun(' Tốt ', { size: 12.5 }),
        makeRun('(từ 80 đến 100 điểm)', { size: 12.5, italics: true }),
        makeRun('; ', { size: 12.5 }),
        checkboxText(Boolean(s?.isGraded && s.classification === 'dat'), 12),
        makeRun(' Đạt yêu cầu ', { size: 12.5 }),
        makeRun('(từ 70 đến dưới 80 điểm)', { size: 12.5, italics: true }),
        makeRun('; ', { size: 12.5 }),
        checkboxText(Boolean(s?.isGraded && s.classification === 'chua_dat'), 12),
        makeRun(' Chưa đạt yêu cầu ', { size: 12.5 }),
        makeRun('(dưới 70 điểm)', { size: 12.5, italics: true }),
        makeRun('.', { size: 12.5 }),
      ],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(10) },
      spacing: { before: 0, after: pt(20), line: lineSpacing(1.56) },
      children: [
        makeRun('5. Xác nhận: ', { size: 12.5, bold: true }),
        makeRun('Đồng chí ', { size: 12.5 }),
        memberNameUpper
          ? makeRun(memberNameUpper, { size: 12.5, bold: true })
          : makeRun(dots(30), { size: 12.5 }),
        makeRun(
          ` ${
            s?.isConfirmed && isFullyStudied(s)
              ? 'đã hoàn thành'
              : s?.isGraded
                ? 'chưa hoàn thành'
                : 'hoàn thành'
          } đợt nghiên cứu, học tập, quán triệt và tuyên truyền các văn bản của Đảng.`,
          { size: 12.5 }
        ),
      ],
    })
  );

  // Cấp ủy signature block
  {
    const [wEmpty, wSig] = distributeWidths([44, 56]);
    children.push(
      new Table({
        width: { size: USABLE_W, type: WidthType.DXA },
        columnWidths: [wEmpty, wSig],
        layout: TableLayoutType.FIXED,
        borders: TABLE_BORDERS_NONE,
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              makeCell([new Paragraph({ children: [] })], { width: wEmpty, borderless: true }),
              makeCell(
                [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: pt(3), line: lineSpacing(1.25) },
                    children: [
                      makeRun(`${settings.reportPlace}, ngày ${dayText} tháng ${monthText} năm ${yearText}`, {
                        size: 12.5,
                        italics: true,
                      }),
                    ],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: pt(1), line: lineSpacing(1.25) },
                    children: [makeRun(`T/M CẤP ỦY ${branchDisplayUpper}`, { size: 12.5, bold: true })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: mm(24), line: lineSpacing(1.25) },
                    children: [makeRun('BÍ THƯ', { size: 12.5, bold: true })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0, line: lineSpacing(1.25) },
                    children: [
                      makeRun((settings.secretaryName || '').trim().toLocaleUpperCase('vi-VN'), {
                        size: 12.5,
                        bold: true,
                      }),
                    ],
                  }),
                ],
                { width: wSig, borderless: true }
              ),
            ],
          }),
        ],
      })
    );
  }

  const doc = createDocShell(children);
  const blob = await Packer.toBlob(doc);
  const suffix = memberNameUpper ? slugifyFilePart(memberNameUpper) : `Mau_Trang_${slugifyFilePart(settings.branchName)}`;
  downloadBlob(blob, `Phieu_Danh_Gia_${suffix || 'Dang_Vien'}.docx`);
}

// =====================================================================
// 2. XUẤT BÁO CÁO & PHỤ LỤC (.docx)
// =====================================================================
export async function exportReportAndAppendixDocx(
  report: AggregatedReport,
  settings: ReportSettings
): Promise<void> {
  const children: Array<Paragraph | Table> = [];
  const recipientsLines = (settings.recipients || '- Ban Xây dựng Đảng;\n- Lưu Chi bộ.')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  // ---- TRANG 1: MỤC I ----
  children.push(
    makePartyHeaderTable(
      [
        { text: settings.parentCommitteeName, size: 11.5 },
        { text: settings.branchName, bold: true, size: 11.5 },
        { text: '*', bold: true, size: 11.5 },
        { text: `Số: ${settings.reportNumber || '......-BC/......'}`, size: 11.5, spaceBefore: 3 },
      ],
      `${settings.reportPlace}, ngày ${settings.reportDay || '...'} tháng ${settings.reportMonth || '01'} năm ${settings.reportYear || '2027'}`,
      11.5
    )
  );

  children.push(makeSpacer(10));
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: pt(4), after: pt(2), line: lineSpacing(1.25) },
      children: [makeRun('BÁO CÁO', { size: 14, bold: true })],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(1), line: lineSpacing(1.28) },
      children: [
        makeRun('Kết quả đánh giá chất lượng, hiệu quả công tác nghiên cứu, học tập,', {
          size: 12.5,
          bold: true,
        }),
      ],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(2), line: lineSpacing(1.28) },
      children: [
        makeRun('quán triệt và tuyên truyền các văn bản của Đảng', { size: 12.5, bold: true }),
      ],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(2), line: lineSpacing(1.25) },
      children: [makeRun(`(${settings.studyBatchLabel})`, { size: 11.5, italics: true })],
    })
  );
  children.push(makeTitleRule(10, 34));

  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(10) },
      spacing: { before: pt(2), after: pt(10), line: lineSpacing(1.38) },
      children: [
        makeRun(
          `Thực hiện ${settings.dispatchRef}, ${settings.reportAuthorLabel} báo cáo kết quả thực hiện như sau:`,
          { size: 12 }
        ),
      ],
    })
  );

  children.push(
    new Paragraph({
      keepNext: true,
      indent: { firstLine: mm(10) },
      spacing: { before: 0, after: pt(5), line: lineSpacing(1.3) },
      children: [makeRun('I- KẾT QUẢ HỌC TẬP, QUÁN TRIỆT VÀ ĐÁNH GIÁ', { size: 12, bold: true })],
    })
  );

  // Table I (A-D, 1-15)
  {
    const colW = distributeWidths([9, 71, 20]);
    const cellM = { top: mm(0.95), bottom: mm(0.95), left: mm(1.6), right: mm(1.6) };
    const headRow = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        makeSimpleCell('STT', { width: colW[0], bold: true, size: 11.2, margins: cellM }),
        makeSimpleCell('Nội dung', { width: colW[1], bold: true, size: 11.2, margins: cellM }),
        makeSimpleCell('', {
          width: colW[2],
          bold: true,
          size: 11.2,
          multLines: ['Số lượng', '(người)'],
          margins: cellM,
        }),
      ],
    });
    const groupRow = (code: string, title: string) =>
      new TableRow({
        cantSplit: true,
        children: [
          makeSimpleCell(code, { width: colW[0], bold: true, size: 11.2, margins: cellM }),
          makeSimpleCell(title, {
            width: colW[1] + colW[2],
            columnSpan: 2,
            align: AlignmentType.LEFT,
            bold: true,
            size: 11.2,
            margins: cellM,
          }),
        ],
      });
    const dataRow = (num: number, label: string, val: number) =>
      new TableRow({
        cantSplit: true,
        children: [
          makeSimpleCell(String(num), { width: colW[0], size: 11.2, margins: cellM }),
          makeSimpleCell(label, {
            width: colW[1],
            align: AlignmentType.LEFT,
            size: 11.2,
            margins: cellM,
          }),
          makeSimpleCell(String(val), { width: colW[2], size: 11.2, margins: cellM }),
        ],
      });

    children.push(
      new Table({
        width: { size: USABLE_W, type: WidthType.DXA },
        columnWidths: colW,
        layout: TableLayoutType.FIXED,
        borders: TABLE_BORDERS_GRID,
        rows: [
          headRow,
          groupRow('A', 'Đối tượng học tập, đánh giá'),
          dataRow(1, 'Tổng số đảng viên của đảng bộ, chi bộ', report.totalMembers),
          dataRow(2, 'Cán bộ, đảng viên thuộc diện học tập, đánh giá', report.eligibleMembers),
          dataRow(3, 'Số được miễn học tập, đánh giá (nếu có)', report.exemptMembers),
          groupRow('B', 'Kết quả học tập, quán triệt'),
          dataRow(4, 'Tham gia Hội nghị ngày 24/12/2026', report.participatedProvincial),
          dataRow(5, 'Tham gia hội nghị do cấp ủy cơ quan, địa phương tổ chức', report.participatedLocal),
          dataRow(6, 'Tham gia học bù, học bổ sung hoặc hình thức khác', report.participatedMakeup),
          dataRow(7, 'Tổng số đã học tập đầy đủ (không tính trùng)', report.fullyStudiedCount),
          dataRow(8, 'Số chưa học tập hoặc học tập chưa đầy đủ', report.notFullyStudiedCount),
          groupRow('C', 'Kết quả kiểm tra, đánh giá và xếp loại'),
          dataRow(9, 'Số đã kiểm tra, đánh giá nhận thức', report.evaluatedCount),
          dataRow(10, 'Số chưa kiểm tra, đánh giá nhận thức', report.notEvaluatedCount),
          dataRow(11, 'Tốt (80–100 điểm)', report.ratedGood),
          dataRow(12, 'Đạt yêu cầu (70 đến dưới 80 điểm)', report.ratedPass),
          dataRow(13, 'Chưa đạt yêu cầu (dưới 70 điểm)', report.ratedFail),
          groupRow('D', 'Kết quả xác nhận hoàn thành'),
          dataRow(14, 'Số được xác nhận hoàn thành', report.confirmedCount),
          dataRow(15, 'Số chưa được xác nhận hoàn thành', report.notConfirmedCount),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(10) },
      spacing: { before: pt(10), after: 0, line: lineSpacing(1.38) },
      children: [
        makeRun('Lưu ý:', { size: 11, bold: true, italics: true, underline: true }),
        makeRun(
          ' Tổng số đã học tập đầy đủ thống kê theo người, không cộng trùng các hình thức học tập. Xếp loại theo tổng điểm và minh chứng; không xác nhận hoàn thành nếu chưa học tập đầy đủ. Ghi 0 nếu không phát sinh.',
          { size: 11, italics: true }
        ),
      ],
    })
  );

  // ---- TRANG 2+: MỤC II, III & CHỮ KÝ ----
  children.push(
    new Paragraph({
      pageBreakBefore: true,
      keepNext: true,
      indent: { firstLine: mm(10) },
      spacing: { before: 0, after: pt(6), line: lineSpacing(1.32) },
      children: [
        makeRun('II- KẾT QUẢ KIỂM TRA NHẬN THỨC, LIÊN HỆ, VẬN DỤNG VÀ TUYÊN TRUYỀN', {
          size: 12.5,
          bold: true,
        }),
      ],
    })
  );

  // II.1 Quiz summary table
  children.push(
    new Paragraph({
      keepNext: true,
      indent: { firstLine: mm(10) },
      spacing: { before: 0, after: pt(4), line: lineSpacing(1.3) },
      children: [makeRun('1. Kết quả kiểm tra trắc nghiệm', { size: 12, bold: true })],
    })
  );
  {
    const colW = distributeWidths([9, 44, 13, 17, 17]);
    const cellM = { top: mm(1.1), bottom: mm(1.1), left: mm(1.4), right: mm(1.4) };
    children.push(
      new Table({
        width: { size: USABLE_W, type: WidthType.DXA },
        columnWidths: colW,
        layout: TableLayoutType.FIXED,
        borders: TABLE_BORDERS_GRID,
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              makeSimpleCell('STT', { width: colW[0], bold: true, size: 11.5, margins: cellM }),
              makeSimpleCell('Nhóm văn bản', { width: colW[1], bold: true, size: 11.5, margins: cellM }),
              makeSimpleCell('', {
                width: colW[2],
                bold: true,
                size: 11.5,
                multLines: ['Số câu', 'hỏi'],
                margins: cellM,
              }),
              makeSimpleCell('', {
                width: colW[3],
                bold: true,
                size: 11.5,
                multLines: ['Số lượt', 'trả lời đúng'],
                margins: cellM,
              }),
              makeSimpleCell('', {
                width: colW[4],
                bold: true,
                size: 11.5,
                multLines: ['Tỷ lệ đúng', '(%)'],
                margins: cellM,
              }),
            ],
          }),
          ...report.groupSummaries.map(
            (g, idx) =>
              new TableRow({
                cantSplit: true,
                children: [
                  makeSimpleCell(String(idx + 1), { width: colW[0], size: 11.5, margins: cellM }),
                  makeSimpleCell(g.shortTitle, {
                    width: colW[1],
                    align: AlignmentType.LEFT,
                    size: 11.5,
                    margins: cellM,
                  }),
                  makeSimpleCell(String(g.questionCount), { width: colW[2], size: 11.5, margins: cellM }),
                  makeSimpleCell(String(g.correctResponses), { width: colW[3], size: 11.5, margins: cellM }),
                  makeSimpleCell(`${g.percentCorrect.toFixed(1)}%`, { width: colW[4], size: 11.5, margins: cellM }),
                ],
              })
          ),
          new TableRow({
            cantSplit: true,
            children: [
              makeSimpleCell('Tổng cộng', {
                width: colW[0] + colW[1],
                columnSpan: 2,
                bold: true,
                size: 11.5,
                margins: cellM,
              }),
              makeSimpleCell(String(report.totalQuizQuestions), {
                width: colW[2],
                bold: true,
                size: 11.5,
                margins: cellM,
              }),
              makeSimpleCell(String(report.totalQuizCorrect), {
                width: colW[3],
                bold: true,
                size: 11.5,
                margins: cellM,
              }),
              makeSimpleCell(`${report.overallQuizPercent.toFixed(1)}%`, {
                width: colW[4],
                bold: true,
                size: 11.5,
                margins: cellM,
              }),
            ],
          }),
        ],
      })
    );
  }

  // II.2 Reflection & Propaganda table
  children.push(
    new Paragraph({
      keepNext: true,
      indent: { firstLine: mm(10) },
      spacing: { before: pt(10), after: pt(4), line: lineSpacing(1.3) },
      children: [
        makeRun('2. Kết quả liên hệ, vận dụng và tham gia tuyên truyền', {
          size: 12,
          bold: true,
        }),
      ],
    })
  );
  {
    const colW = distributeWidths([9, 71, 20]);
    const cellM = { top: mm(1.1), bottom: mm(1.1), left: mm(1.6), right: mm(1.6) };
    const rowsData: Array<[number, string, number]> = [
      [1, 'Liên hệ, vận dụng sát với chức trách, nhiệm vụ', report.reflectionRelevantCount],
      [2, 'Liên hệ, vận dụng chưa sát hoặc chưa thực hiện', report.reflectionNotRelevantCount],
      [3, 'Đã tham gia tuyên truyền, có minh chứng', report.propagandaYesCount],
      [4, 'Chưa tham gia tuyên truyền hoặc chưa có minh chứng', report.propagandaNoCount],
    ];
    children.push(
      new Table({
        width: { size: USABLE_W, type: WidthType.DXA },
        columnWidths: colW,
        layout: TableLayoutType.FIXED,
        borders: TABLE_BORDERS_GRID,
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              makeSimpleCell('STT', { width: colW[0], bold: true, size: 11.5, margins: cellM }),
              makeSimpleCell('Nội dung', { width: colW[1], bold: true, size: 11.5, margins: cellM }),
              makeSimpleCell('', {
                width: colW[2],
                bold: true,
                size: 11.5,
                multLines: ['Số lượng', '(người)'],
                margins: cellM,
              }),
            ],
          }),
          ...rowsData.map(
            ([num, label, val]) =>
              new TableRow({
                cantSplit: true,
                children: [
                  makeSimpleCell(String(num), { width: colW[0], size: 11.5, margins: cellM }),
                  makeSimpleCell(label, {
                    width: colW[1],
                    align: AlignmentType.LEFT,
                    size: 11.5,
                    margins: cellM,
                  }),
                  makeSimpleCell(String(val), { width: colW[2], size: 11.5, margins: cellM }),
                ],
              })
          ),
        ],
      })
    );
  }

  // Narrative helper
  const addNarrativeSection = (rawText: string | undefined, leadLabel?: string, spaceAfterLast = 8) => {
    const paras = splitParagraphs(rawText);
    if (paras.length === 0) {
      if (leadLabel) {
        children.push(
          new Paragraph({
            keepNext: true,
            indent: { firstLine: mm(10) },
            spacing: { before: pt(6), after: pt(2), line: lineSpacing(1.4) },
            children: [makeRun(leadLabel, { size: 12, bold: true })],
          })
        );
      }
      children.push(...makeDottedParagraph(2, 12, 1.45));
      return;
    }
    paras.forEach((p, idx) => {
      const sub = !leadLabel && isLikelySubheading(p);
      const runChildren: TextRun[] = [];
      if (idx === 0 && leadLabel) {
        runChildren.push(makeRun(`${leadLabel} `, { size: 12, bold: true }));
      }
      runChildren.push(...parseInlineRuns(p, { size: 12, bold: sub }));
      children.push(
        new Paragraph({
          alignment: sub ? AlignmentType.LEFT : AlignmentType.BOTH,
          keepNext: sub,
          indent: { firstLine: mm(10) },
          spacing: {
            before: idx === 0 && leadLabel ? pt(8) : 0,
            after: pt(idx === paras.length - 1 ? spaceAfterLast : 4),
            line: lineSpacing(1.42),
          },
          children: runChildren,
        })
      );
    });
  };

  addNarrativeSection(
    settings.propagandaSummary,
    'Khái quát hình thức, đối tượng và kết quả tuyên truyền:',
    10
  );

  // III- ĐÁNH GIÁ CHUNG
  children.push(
    new Paragraph({
      keepNext: true,
      indent: { firstLine: mm(10) },
      spacing: { before: pt(8), after: pt(5), line: lineSpacing(1.32) },
      children: [makeRun('III- ĐÁNH GIÁ CHUNG', { size: 12.5, bold: true })],
    })
  );

  children.push(
    new Paragraph({
      keepNext: true,
      indent: { firstLine: mm(10) },
      spacing: { before: pt(2), after: pt(3), line: lineSpacing(1.35) },
      children: [makeRun('1. Kết quả đạt được:', { size: 12, bold: true })],
    })
  );
  addNarrativeSection(settings.achievements, undefined, 6);

  children.push(
    new Paragraph({
      keepNext: true,
      indent: { firstLine: mm(10) },
      spacing: { before: pt(4), after: pt(3), line: lineSpacing(1.35) },
      children: [
        makeRun('2. Hạn chế, khó khăn, vướng mắc; nguyên nhân chưa hoàn thành:', {
          size: 12,
          bold: true,
        }),
      ],
    })
  );
  addNarrativeSection(settings.limitations, undefined, 6);

  children.push(
    new Paragraph({
      keepNext: true,
      indent: { firstLine: mm(10) },
      spacing: { before: pt(4), after: pt(3), line: lineSpacing(1.35) },
      children: [makeRun('3. Kiến nghị, đề xuất (nếu có):', { size: 12, bold: true })],
    })
  );
  addNarrativeSection(settings.recommendations, undefined, 10);

  // Closing line + Nơi nhận & Signature (kept together)
  children.push(
    new Paragraph({
      keepNext: true,
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(10) },
      spacing: { before: pt(6), after: pt(12), line: lineSpacing(1.4) },
      children: [
        makeRun(`Trên đây là Báo cáo kết quả thực hiện của ${settings.reportAuthorLabel}.`, {
          size: 12,
        }),
      ],
    })
  );

  {
    const [wLeft, wRight] = distributeWidths([48, 52]);
    children.push(
      new Table({
        width: { size: USABLE_W, type: WidthType.DXA },
        columnWidths: [wLeft, wRight],
        layout: TableLayoutType.FIXED,
        borders: TABLE_BORDERS_NONE,
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              makeCell(
                [
                  new Paragraph({
                    spacing: { before: 0, after: pt(2), line: lineSpacing(1.3) },
                    children: [
                      makeRun('Nơi nhận:', {
                        size: 11,
                        bold: true,
                        italics: true,
                        underline: true,
                      }),
                    ],
                  }),
                  ...recipientsLines.map(
                    (line) =>
                      new Paragraph({
                        spacing: { before: 0, after: pt(1), line: lineSpacing(1.35) },
                        children: [makeRun(line, { size: 11 })],
                      })
                  ),
                ],
                { width: wLeft, vAlign: VerticalAlign.TOP, borderless: true }
              ),
              makeCell(
                [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: pt(1), line: lineSpacing(1.28) },
                    children: [makeRun(`T/M ${settings.branchName}`, { size: 12, bold: true })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: mm(22), line: lineSpacing(1.28) },
                    children: [makeRun('BÍ THƯ', { size: 12, bold: true })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0, line: lineSpacing(1.28) },
                    children: [
                      makeRun((settings.secretaryName || '').trim().toLocaleUpperCase('vi-VN'), {
                        size: 12,
                        bold: true,
                      }),
                    ],
                  }),
                ],
                { width: wRight, vAlign: VerticalAlign.TOP, borderless: true }
              ),
            ],
          }),
        ],
      })
    );
  }

  // ---- PHỤ LỤC: BẢNG 1, 2, 3 ----
  const buildAppendixTable = (groupId: number, compact: boolean, spaceAfterPt: number): Array<Paragraph | Table> => {
    const group = QUESTION_GROUPS.find((g) => g.id === groupId)!;
    const rows = report.questionStats.filter((q) => q.groupId === groupId);
    const colW = distributeWidths([15, 14, 14, 14, 21.5, 21.5]);
    const fontSize = compact ? 11 : 11.5;
    const rowH = mm(compact ? 6.6 : 7.6);
    const cellM = {
      top: mm(compact ? 0.65 : 1.0),
      bottom: mm(compact ? 0.65 : 1.0),
      left: mm(1),
      right: mm(1),
    };

    return [
      new Paragraph({
        keepNext: true,
        indent: { firstLine: mm(6) },
        spacing: { before: 0, after: pt(compact ? 3 : 4), line: lineSpacing(1.25) },
        children: [makeRun(group.appendixTitle, { size: compact ? 11.5 : 12, bold: true })],
      }),
      new Table({
        width: { size: USABLE_W, type: WidthType.DXA },
        columnWidths: colW,
        layout: TableLayoutType.FIXED,
        borders: TABLE_BORDERS_GRID,
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              makeSimpleCell('Câu hỏi', { width: colW[0], bold: true, size: fontSize, margins: cellM }),
              makeSimpleCell('Chọn A', { width: colW[1], bold: true, size: fontSize, margins: cellM }),
              makeSimpleCell('Chọn B', { width: colW[2], bold: true, size: fontSize, margins: cellM }),
              makeSimpleCell('Chọn C', { width: colW[3], bold: true, size: fontSize, margins: cellM }),
              makeSimpleCell('Tổng số trả lời', { width: colW[4], bold: true, size: fontSize, margins: cellM }),
              makeSimpleCell('Số trả lời đúng', { width: colW[5], bold: true, size: fontSize, margins: cellM }),
            ],
          }),
          ...rows.map(
            (r) =>
              new TableRow({
                cantSplit: true,
                height: { value: rowH, rule: HeightRule.ATLEAST },
                children: [
                  makeSimpleCell(`Câu ${r.number}`, { width: colW[0], size: fontSize, margins: cellM }),
                  makeSimpleCell(String(r.countA), { width: colW[1], size: fontSize, margins: cellM }),
                  makeSimpleCell(String(r.countB), { width: colW[2], size: fontSize, margins: cellM }),
                  makeSimpleCell(String(r.countC), { width: colW[3], size: fontSize, margins: cellM }),
                  makeSimpleCell(String(r.totalAnswered), { width: colW[4], size: fontSize, margins: cellM }),
                  makeSimpleCell(String(r.correctCount), { width: colW[5], size: fontSize, margins: cellM }),
                ],
              })
          ),
        ],
      }),
      ...(spaceAfterPt > 0 ? [makeSpacer(spaceAfterPt)] : []),
    ];
  };

  children.push(
    new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(2), line: lineSpacing(1.25) },
      children: [makeRun('PHỤ LỤC', { size: 13.5, bold: true })],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(2), line: lineSpacing(1.28) },
      children: [
        makeRun('THỐNG KÊ CHI TIẾT KẾT QUẢ TRẢ LỜI CÂU HỎI TRẮC NGHIỆM', {
          size: 12.5,
          bold: true,
        }),
      ],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(2), line: lineSpacing(1.25) },
      children: [
        makeRun(
          `(Kèm theo Báo cáo số ${settings.reportNumber || '...-BC/...'} ngày ${settings.reportDay || '...'}/${settings.reportMonth || '01'}/${settings.reportYear || '2027'})`,
          { size: 11.5, italics: true }
        ),
      ],
    })
  );
  children.push(makeTitleRule(10, 34));

  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(10) },
      spacing: { before: pt(2), after: pt(10), line: lineSpacing(1.38) },
      children: [
        makeRun(
          'Ghi số lượng người lựa chọn từng phương án; tổng số trả lời đúng căn cứ đáp án do Ban Tuyên giáo Tỉnh ủy cung cấp.',
          { size: 12 }
        ),
      ],
    })
  );

  children.push(...buildAppendixTable(1, true, 10));
  children.push(...buildAppendixTable(2, true, 10));
  children.push(...buildAppendixTable(3, true, 0));

  // ---- PHỤ LỤC: BẢNG 4, 5 ----
  children.push(
    new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.RIGHT,
      spacing: { before: 0, after: pt(12), line: lineSpacing(1.25) },
      children: [
        makeRun('(Tiếp theo Phụ lục thống kê chi tiết kết quả trả lời câu hỏi trắc nghiệm)', {
          size: 10.5,
          italics: true,
        }),
      ],
    })
  );

  children.push(...buildAppendixTable(4, false, 16));
  children.push(...buildAppendixTable(5, false, 12));

  children.push(
    new Paragraph({
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(10) },
      spacing: { before: pt(6), after: 0, line: lineSpacing(1.42) },
      children: [
        makeRun('Tổng số lượt trả lời trắc nghiệm toàn đợt: ', { size: 11.5, italics: true }),
        makeRun(String(report.totalQuizResponses), { size: 11.5, italics: true, bold: true }),
        makeRun(' lượt; số lượt trả lời đúng: ', { size: 11.5, italics: true }),
        makeRun(String(report.totalQuizCorrect), { size: 11.5, italics: true, bold: true }),
        makeRun(' lượt (tỷ lệ chung: ', { size: 11.5, italics: true }),
        makeRun(`${report.overallQuizPercent.toFixed(1)}%`, {
          size: 11.5,
          italics: true,
          bold: true,
        }),
        makeRun(').', { size: 11.5, italics: true }),
      ],
    })
  );

  const doc = createDocShell(children);
  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, `Bao_Cao_Phu_Luc_${slugifyFilePart(settings.branchName) || 'Chi_Bo'}.docx`);
}

// =====================================================================
// 3. XUẤT BẢNG TỔNG HỢP DANH SÁCH & XẾP LOẠI ĐẢNG VIÊN (.docx)
// =====================================================================
function getClassRank(s: EvaluationSubmission): number {
  if (s.isExempt) return 5;
  if (s.status === 'returned') return 4;
  if (!s.isGraded) return 3;
  if (s.classification === 'tot') return 0;
  if (s.classification === 'dat') return 1;
  if (s.classification === 'chua_dat') return 2;
  return 3;
}

function formatScore(val: number | undefined, isGraded: boolean, isExempt?: boolean): string {
  if (isExempt) return '—';
  if (!isGraded || typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

function getShortClassification(s: EvaluationSubmission): string {
  if (s.isExempt) return 'Miễn ĐG';
  if (s.status === 'returned') return 'Trả lại BS';
  if (!s.isGraded) return 'Chưa chấm';
  return getClassificationLabel(s.classification);
}

function getConfirmationLabel(s: EvaluationSubmission): string {
  if (s.isExempt) return 'Miễn đánh giá';
  if (s.status === 'returned') return 'Yêu cầu BS';
  if (s.isConfirmed && s.status === 'confirmed') return 'Đã xác nhận';
  if (s.isGraded) return 'Chờ xác nhận';
  if ((s.returnCount ?? 0) > 0) return 'Đã nộp lại';
  return 'Chờ chấm';
}

export async function exportMemberSummaryDocx(
  submissions: EvaluationSubmission[],
  report: AggregatedReport,
  settings: ReportSettings,
  options: { showBranchColumnNote?: boolean; sortMode?: RosterSortMode } = {}
): Promise<void> {
  const { showBranchColumnNote = false, sortMode = 'name' } = options;
  const sortedRows = [...submissions].sort((a, b) => {
    if (sortMode === 'score_desc') {
      const aExempt = a.isExempt ? 1 : 0;
      const bExempt = b.isExempt ? 1 : 0;
      if (aExempt !== bExempt) return aExempt - bExempt;
      const aGraded = a.isGraded ? 1 : 0;
      const bGraded = b.isGraded ? 1 : 0;
      if (aGraded !== bGraded) return bGraded - aGraded;
      if (a.totalScore !== b.totalScore) return b.totalScore - a.totalScore;
      if (a.correctCount !== b.correctCount) return b.correctCount - a.correctCount;
      return a.fullName.localeCompare(b.fullName, 'vi');
    }
    if (sortMode === 'classification') {
      const rankDiff = getClassRank(a) - getClassRank(b);
      if (rankDiff !== 0) return rankDiff;
      if (a.totalScore !== b.totalScore) return b.totalScore - a.totalScore;
      return a.fullName.localeCompare(b.fullName, 'vi');
    }
    return a.fullName.localeCompare(b.fullName, 'vi');
  });

  const nonExempt = sortedRows.filter((s) => !s.isExempt);
  const exemptCount = sortedRows.filter((s) => s.isExempt).length;
  const graded = nonExempt.filter((s) => s.isGraded && s.status !== 'returned');
  const avgCorrect =
    nonExempt.length > 0
      ? (nonExempt.reduce((sum, s) => sum + (s.correctCount || 0), 0) / nonExempt.length).toFixed(1)
      : '—';
  const avgTotal =
    graded.length > 0
      ? (graded.reduce((sum, s) => sum + (s.totalScore || 0), 0) / graded.length).toFixed(1)
      : '—';
  const pendingCount = nonExempt.filter((s) => !s.isGraded && s.status !== 'returned').length;

  const children: Array<Paragraph | Table> = [];

  children.push(
    makePartyHeaderTable(
      [
        { text: settings.parentCommitteeName, size: 11 },
        { text: settings.branchName, bold: true, size: 11 },
        { text: '*', bold: true, size: 11 },
        {
          text: `(Kèm theo BC số ${settings.reportNumber || '......-BC/......'})`,
          size: 10.5,
          italics: true,
          spaceBefore: 3,
        },
      ],
      `${settings.reportPlace}, ngày ${settings.reportDay || '...'} tháng ${settings.reportMonth || '01'} năm ${settings.reportYear || '2027'}`,
      11
    )
  );

  children.push(makeSpacer(8));
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: pt(2), after: pt(1), line: lineSpacing(1.22) },
      children: [makeRun('BẢNG TỔNG HỢP', { size: 13.5, bold: true })],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(1), line: lineSpacing(1.25) },
      children: [makeRun('DANH SÁCH VÀ KẾT QUẢ XẾP LOẠI ĐẢNG VIÊN', { size: 12, bold: true })],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: pt(2), line: lineSpacing(1.22) },
      children: [makeRun(`(${settings.studyBatchLabel})`, { size: 11, italics: true })],
    })
  );
  children.push(makeTitleRule(8, 34));

  // Stats strip (7 columns)
  {
    const sW = distributeWidths([15, 17, 14, 12, 13, 13, 16]);
    const sM = { top: mm(0.9), bottom: mm(0.9), left: mm(0.8), right: mm(0.8) };
    children.push(
      new Table({
        width: { size: USABLE_W, type: WidthType.DXA },
        columnWidths: sW,
        layout: TableLayoutType.FIXED,
        borders: TABLE_BORDERS_GRID,
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              'Tổng số ĐV',
              'Thuộc diện / Miễn',
              'Đã nộp phiếu',
              'Tốt (80–100)',
              'Đạt (70–<80)',
              'Chưa đạt (<70)',
              'Đã xác nhận',
            ].map((title, i) =>
              makeSimpleCell(title, {
                width: sW[i],
                bold: true,
                size: 8.5,
                shading: 'F5F5F5',
                margins: sM,
              })
            ),
          }),
          new TableRow({
            cantSplit: true,
            children: [
              String(report.totalMembers),
              `${report.eligibleMembers} / ${report.exemptMembers}`,
              String(report.evaluatedCount),
              String(report.ratedGood),
              String(report.ratedPass),
              String(report.ratedFail),
              String(report.confirmedCount),
            ].map((val, i) =>
              makeSimpleCell(val, {
                width: sW[i],
                bold: true,
                size: 9.5,
                margins: sM,
              })
            ),
          }),
        ],
      })
    );
  }

  children.push(makeSpacer(8));

  // Main 10-column roster table
  {
    const colW = distributeWidths([5.5, 22, 14.5, 7, 6.5, 6.5, 6.5, 7.5, 12, 12]);
    const hM = { top: mm(1.1), bottom: mm(1.1), left: mm(0.7), right: mm(0.7) };
    const rM = { top: mm(0.9), bottom: mm(0.9), left: mm(0.7), right: mm(0.7) };

    const headRow = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        makeSimpleCell('STT', { width: colW[0], bold: true, size: 8.5, shading: 'F5F5F5', margins: hM }),
        makeSimpleCell('Họ và tên', { width: colW[1], bold: true, size: 8.5, shading: 'F5F5F5', margins: hM }),
        makeSimpleCell('Chức vụ, đơn vị', { width: colW[2], bold: true, size: 8.5, shading: 'F5F5F5', margins: hM }),
        makeSimpleCell('', { width: colW[3], bold: true, size: 8.5, shading: 'F5F5F5', multLines: ['TN', `(/${TOTAL_QUESTIONS})`], margins: hM }),
        makeSimpleCell('', { width: colW[4], bold: true, size: 8.5, shading: 'F5F5F5', multLines: ['HT', '(/50)'], margins: hM }),
        makeSimpleCell('', { width: colW[5], bold: true, size: 8.5, shading: 'F5F5F5', multLines: ['NT', '(/40)'], margins: hM }),
        makeSimpleCell('', { width: colW[6], bold: true, size: 8.5, shading: 'F5F5F5', multLines: ['TT', '(/10)'], margins: hM }),
        makeSimpleCell('', { width: colW[7], bold: true, size: 8.5, shading: 'F5F5F5', multLines: ['Tổng', '(/100)'], margins: hM }),
        makeSimpleCell('Xếp loại', { width: colW[8], bold: true, size: 8.5, shading: 'F5F5F5', margins: hM }),
        makeSimpleCell('', { width: colW[9], bold: true, size: 8.5, shading: 'F5F5F5', multLines: ['Xác nhận /', 'Ghi chú'], margins: hM }),
      ],
    });

    const bodyRows: TableRow[] =
      sortedRows.length === 0
        ? [
            new TableRow({
              cantSplit: true,
              children: [
                makeSimpleCell('Chưa có dữ liệu phiếu đánh giá nào thuộc phạm vi đã chọn.', {
                  width: USABLE_W,
                  columnSpan: 10,
                  italics: true,
                  size: 10,
                  margins: { top: mm(4), bottom: mm(4), left: mm(2), right: mm(2) },
                }),
              ],
            }),
          ]
        : [
            ...sortedRows.map((s, idx) => {
              const upperName = (s.fullName || '').trim().toLocaleUpperCase('vi-VN');
              const unitParts = [
                s.positionUnit?.trim(),
                showBranchColumnNote ? s.partyCell?.trim() : '',
              ]
                .filter(Boolean)
                .join(' · ');
              return new TableRow({
                cantSplit: true,
                children: [
                  makeSimpleCell(String(idx + 1), { width: colW[0], size: 8.8, margins: rM }),
                  makeSimpleCell(upperName || '—', {
                    width: colW[1],
                    align: AlignmentType.LEFT,
                    bold: true,
                    size: 8.8,
                    margins: { ...rM, left: mm(1.1), right: mm(0.9) },
                  }),
                  makeSimpleCell(unitParts || '—', {
                    width: colW[2],
                    align: AlignmentType.LEFT,
                    size: 8.3,
                    margins: { ...rM, left: mm(0.9), right: mm(0.8) },
                  }),
                  makeSimpleCell(s.isExempt ? '—' : `${s.correctCount}/${TOTAL_QUESTIONS}`, {
                    width: colW[3],
                    size: 8.8,
                    margins: rM,
                  }),
                  makeSimpleCell(formatScore(s.scoreStudy, s.isGraded, s.isExempt), {
                    width: colW[4],
                    size: 8.8,
                    margins: rM,
                  }),
                  makeSimpleCell(formatScore(s.scoreAwareness, s.isGraded, s.isExempt), {
                    width: colW[5],
                    size: 8.8,
                    margins: rM,
                  }),
                  makeSimpleCell(formatScore(s.scorePropaganda, s.isGraded, s.isExempt), {
                    width: colW[6],
                    size: 8.8,
                    margins: rM,
                  }),
                  makeSimpleCell(formatScore(s.totalScore, s.isGraded, s.isExempt), {
                    width: colW[7],
                    bold: Boolean(s.isGraded && !s.isExempt),
                    size: 8.8,
                    margins: rM,
                  }),
                  makeSimpleCell(getShortClassification(s), {
                    width: colW[8],
                    bold: Boolean(s.isGraded && !s.isExempt),
                    size: 8.3,
                    margins: rM,
                  }),
                  makeSimpleCell(getConfirmationLabel(s), {
                    width: colW[9],
                    size: 8.2,
                    margins: rM,
                  }),
                ],
              });
            }),
            // Totals row
            new TableRow({
              cantSplit: true,
              children: [
                makeSimpleCell(`CỘNG / TRUNG BÌNH (${sortedRows.length} đồng chí)`, {
                  width: colW[0] + colW[1] + colW[2],
                  columnSpan: 3,
                  bold: true,
                  size: 8.6,
                  shading: 'F8F8F8',
                  margins: hM,
                }),
                makeSimpleCell(avgCorrect, {
                  width: colW[3],
                  bold: true,
                  size: 8.6,
                  shading: 'F8F8F8',
                  margins: hM,
                }),
                makeCell(
                  [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 0, line: lineSpacing(1.18) },
                      children: [
                        makeRun('Đã xác nhận: ', { size: 8 }),
                        makeRun(String(report.confirmedCount), { size: 8, bold: true }),
                      ],
                    }),
                  ],
                  {
                    width: colW[4] + colW[5] + colW[6],
                    columnSpan: 3,
                    shading: 'F8F8F8',
                    margins: hM,
                  }
                ),
                makeSimpleCell(avgTotal, {
                  width: colW[7],
                  bold: true,
                  size: 8.6,
                  shading: 'F8F8F8',
                  margins: hM,
                }),
                makeCell(
                  [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 0, line: lineSpacing(1.18) },
                      children: [
                        makeRun('Tốt: ', { size: 8 }),
                        makeRun(String(report.ratedGood), { size: 8, bold: true }),
                        makeRun(' · Đạt: ', { size: 8 }),
                        makeRun(String(report.ratedPass), { size: 8, bold: true }),
                        makeRun(' · CĐ: ', { size: 8 }),
                        makeRun(String(report.ratedFail), { size: 8, bold: true }),
                      ],
                    }),
                  ],
                  {
                    width: colW[8] + colW[9],
                    columnSpan: 2,
                    shading: 'F8F8F8',
                    margins: hM,
                  }
                ),
              ],
            }),
          ];

    children.push(
      new Table({
        width: { size: USABLE_W, type: WidthType.DXA },
        columnWidths: colW,
        layout: TableLayoutType.FIXED,
        borders: TABLE_BORDERS_GRID,
        rows: [headRow, ...bodyRows],
      })
    );
  }

  // Closing text
  const summaryParts: TextRun[] = [
    makeRun('Danh sách tổng hợp gồm có ', { size: 10 }),
    makeRun(String(sortedRows.length), { size: 10, bold: true }),
    makeRun(' đồng chí', { size: 10 }),
  ];
  if (sortedRows.length > 0) {
    summaryParts.push(
      makeRun(' (xếp loại Tốt: ', { size: 10 }),
      makeRun(String(report.ratedGood), { size: 10, bold: true }),
      makeRun('; Đạt yêu cầu: ', { size: 10 }),
      makeRun(String(report.ratedPass), { size: 10, bold: true }),
      makeRun('; Chưa đạt yêu cầu: ', { size: 10 }),
      makeRun(String(report.ratedFail), { size: 10, bold: true })
    );
    if (pendingCount > 0) {
      summaryParts.push(
        makeRun('; chờ chấm: ', { size: 10 }),
        makeRun(String(pendingCount), { size: 10, bold: true })
      );
    }
    if (report.returnedCount > 0) {
      summaryParts.push(
        makeRun('; trả lại bổ sung: ', { size: 10 }),
        makeRun(String(report.returnedCount), { size: 10, bold: true })
      );
    }
    if (exemptCount > 0) {
      summaryParts.push(
        makeRun('; miễn đánh giá: ', { size: 10 }),
        makeRun(String(exemptCount), { size: 10, bold: true })
      );
    }
    summaryParts.push(
      makeRun('; đã xác nhận hoàn thành: ', { size: 10 }),
      makeRun(String(report.confirmedCount), { size: 10, bold: true }),
      makeRun(').', { size: 10 })
    );
  } else {
    summaryParts.push(makeRun('.', { size: 10 }));
  }

  children.push(
    new Paragraph({
      keepNext: true,
      alignment: AlignmentType.BOTH,
      indent: { firstLine: mm(8) },
      spacing: { before: pt(8), after: pt(4), line: lineSpacing(1.32) },
      children: summaryParts,
    })
  );

  children.push(
    new Paragraph({
      keepNext: true,
      alignment: AlignmentType.BOTH,
      spacing: { before: 0, after: pt(12), line: lineSpacing(1.28) },
      children: [
        makeRun('Ghi chú ký hiệu: ', { size: 8.5, bold: true, italics: true }),
        makeRun(
          `TN: Trắc nghiệm (${TOTAL_QUESTIONS} câu); HT: Điểm học tập (tối đa 50); NT: Điểm nhận thức gồm trắc nghiệm và liên hệ vận dụng (tối đa 40); TT: Điểm tuyên truyền (tối đa 10); CĐ: Chưa đạt yêu cầu; Miễn ĐG: Miễn học tập, đánh giá; Trả lại BS / Yêu cầu BS: Phiếu trả lại yêu cầu bổ sung và nộp lại.`,
          { size: 8.5, italics: true }
        ),
      ],
    })
  );

  // Dual signature block
  {
    const [wL, wR] = distributeWidths([48, 52]);
    children.push(
      new Table({
        width: { size: USABLE_W, type: WidthType.DXA },
        columnWidths: [wL, wR],
        layout: TableLayoutType.FIXED,
        borders: TABLE_BORDERS_NONE,
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              makeCell(
                [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: pt(1), line: lineSpacing(1.28) },
                    children: [makeRun('NGƯỜI LẬP BẢNG', { size: 11, bold: true })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: mm(20), line: lineSpacing(1.28) },
                    children: [makeRun('(Ký, ghi rõ họ tên)', { size: 9.5, italics: true })],
                  }),
                ],
                { width: wL, vAlign: VerticalAlign.TOP, borderless: true }
              ),
              makeCell(
                [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: pt(1), line: lineSpacing(1.28) },
                    children: [makeRun(`T/M ${settings.branchName}`, { size: 11, bold: true })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: mm(20), line: lineSpacing(1.28) },
                    children: [makeRun('BÍ THƯ', { size: 11, bold: true })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0, line: lineSpacing(1.28) },
                    children: [
                      makeRun((settings.secretaryName || '').trim().toLocaleUpperCase('vi-VN'), {
                        size: 11,
                        bold: true,
                      }),
                    ],
                  }),
                ],
                { width: wR, vAlign: VerticalAlign.TOP, borderless: true }
              ),
            ],
          }),
        ],
      })
    );
  }

  const doc = createDocShell(children);
  const blob = await Packer.toBlob(doc);
  downloadBlob(
    blob,
    `Danh_Sach_Xep_Loai_${slugifyFilePart(settings.branchName) || 'Chi_Bo'}.docx`
  );
}

// =====================================================================
// 4. XUẤT BỘ CÂU HỎI TRẮC NGHIỆM (36 CÂU) (.docx)
// =====================================================================
export async function exportQuestionBankDocx(showAnswers: boolean): Promise<void> {
  const children: Array<Paragraph | Table> = [];

  QUESTION_GROUPS.forEach((group, gIdx) => {
    const qs = getQuestionsByGroup(group.id);

    children.push(
      new Paragraph({
        pageBreakBefore: gIdx > 0,
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: pt(3), line: lineSpacing(1.28) },
        children: [
          makeRun(showAnswers ? 'BỘ CÂU HỎI - ĐÁP ÁN' : 'BỘ CÂU HỎI TRẮC NGHIỆM', {
            size: 13,
            bold: true,
          }),
        ],
      })
    );
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        indent: { left: mm(4), right: mm(4) },
        spacing: { before: 0, after: pt(2), line: lineSpacing(1.3) },
        children: [makeRun(group.fullDocTitle, { size: 11.5, bold: true, italics: true })],
      })
    );
    children.push(makeTitleRule(10, 34));

    qs.forEach((q) => {
      if (q.subPart) {
        children.push(
          new Paragraph({
            keepNext: true,
            alignment: AlignmentType.CENTER,
            spacing: { before: pt(6), after: pt(5), line: lineSpacing(1.3) },
            children: [makeRun(q.subPart, { size: 11.5, bold: true })],
          })
        );
      }

      children.push(
        new Paragraph({
          keepNext: true,
          alignment: AlignmentType.BOTH,
          spacing: { before: pt(2), after: pt(1.5), line: lineSpacing(1.32) },
          children: [
            makeRun(`Câu ${q.number}. `, { size: 11.5, bold: true }),
            makeRun(q.prompt, { size: 11.5 }),
          ],
        })
      );

      (['A', 'B', 'C'] as const).forEach((opt, optIdx) => {
        const keepWithNext = optIdx < 2 || showAnswers;
        children.push(
          new Paragraph({
            keepNext: keepWithNext,
            alignment: AlignmentType.BOTH,
            indent: { left: mm(7) },
            spacing: {
              before: 0,
              after: pt(optIdx === 2 && !showAnswers ? 7 : 1),
              line: lineSpacing(1.3),
            },
            children: [
              makeRun(`${opt}. `, { size: 11.5, bold: true }),
              makeRun(q.options[opt], { size: 11.5 }),
            ],
          })
        );
      });

      if (showAnswers) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.BOTH,
            indent: { left: mm(7) },
            spacing: { before: pt(1), after: pt(7), line: lineSpacing(1.3) },
            children: [
              makeRun('Đáp án đúng:', {
                size: 11.5,
                bold: true,
                italics: true,
                underline: true,
              }),
              makeRun(` ${q.correct}. `, { size: 11.5, bold: true, italics: true }),
              makeRun(q.answerNote || q.options[q.correct], { size: 11.5, italics: true }),
            ],
          })
        );
      }
    });
  });

  const doc = createDocShell(children);
  const blob = await Packer.toBlob(doc);
  downloadBlob(
    blob,
    showAnswers ? 'Bo_Cau_Hoi_36_Cau_Kem_Dap_An.docx' : 'Bo_Cau_Hoi_36_Cau_Trac_Nghiem.docx'
  );
}
