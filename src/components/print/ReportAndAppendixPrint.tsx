import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { QUESTION_GROUPS } from '../../data/questions';
import { AggregatedReport } from '../../lib/stats';
import { ReportSettings } from '../../types';
import {
  isLikelySubheading,
  MeasureHost,
  measureOuterHeight,
  renderFormattedInline,
  SheetFrame,
  splitIntoSentences,
} from './printUtils';

interface ReportAndAppendixPrintProps {
  report: AggregatedReport;
  settings: ReportSettings;
}

type ReportBlockKind =
  | 'sectionHeading'
  | 'tableBlock'
  | 'subHeading'
  | 'paragraph'
  | 'dottedLines'
  | 'closingSignature';

interface ReportBlock {
  key: string;
  kind: ReportBlockKind;
  keepWithNext?: boolean;
  isContinuation?: boolean;
  leadBold?: string;
  text?: string;
  lineCount?: number;
  node?: React.ReactNode;
  spaceBefore?: number;
  spaceAfter?: number;
}

function splitParagraphs(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function renderReportBlock(block: ReportBlock, isFirstOnPage: boolean): React.ReactNode {
  const mt = isFirstOnPage ? 0 : (block.spaceBefore ?? 0);
  const mb = block.spaceAfter ?? 0;

  switch (block.kind) {
    case 'sectionHeading':
      return (
        <div
          style={{
            fontWeight: 700,
            fontSize: '12.5pt',
            lineHeight: 1.32,
            marginTop: `${mt}px`,
            marginBottom: `${mb}px`,
            textIndent: '10mm',
          }}
        >
          {block.text}
        </div>
      );

    case 'subHeading':
      return (
        <div
          style={{
            fontWeight: 700,
            fontSize: '12pt',
            lineHeight: 1.35,
            marginTop: `${mt}px`,
            marginBottom: `${mb}px`,
            textIndent: '10mm',
          }}
        >
          {block.text}
        </div>
      );

    case 'paragraph': {
      const text = block.text || '';
      const looksLikeSub = !block.leadBold && !block.isContinuation && isLikelySubheading(text);
      return (
        <p
          style={{
            fontSize: '12pt',
            lineHeight: 1.42,
            textAlign: 'justify',
            textIndent: block.isContinuation ? '0mm' : '10mm',
            fontWeight: looksLikeSub ? 700 : 400,
            marginTop: `${mt}px`,
            marginBottom: `${mb}px`,
          }}
        >
          {block.leadBold ? <strong style={{ fontWeight: 600 }}>{block.leadBold} </strong> : null}
          {renderFormattedInline(text)}
        </p>
      );
    }

    case 'dottedLines':
      return (
        <div style={{ marginTop: `${mt}px`, marginBottom: `${mb}px` }}>
          {Array.from({ length: block.lineCount || 2 }).map((_, i) => (
            <div key={i} className="doc-dotted-line" style={{ height: '7mm' }} />
          ))}
        </div>
      );

    case 'tableBlock':
    case 'closingSignature':
      return (
        <div style={{ marginTop: `${mt}px`, marginBottom: `${mb}px` }}>
          {block.node}
        </div>
      );
  }
}

/**
 * Splits an atomic block list across A4 sheets using exact measured DOM heights.
 * Guarantees:
 * - Zero bottom clipping (uses safe margin buffer below 20mm bottom margin)
 * - No orphan section/subsection headings at bottom of a page
 * - Clean sentence-level split ONLY when a paragraph would leave a large empty gap
 * - Signature & Nơi nhận kept together
 */
function paginateBlocks(
  blocks: ReportBlock[],
  getHeight: (key: string) => number,
  getSpaceOnlyHeight: (block: ReportBlock) => number,
  measureSentenceChunk: (block: ReportBlock, text: string, isContinuation: boolean) => number,
  safePagePx: number
): ReportBlock[][] {
  const pages: ReportBlock[][] = [];
  let currentPage: ReportBlock[] = [];
  let used = 0;

  const pushPage = () => {
    if (currentPage.length > 0) {
      pages.push(currentPage);
      currentPage = [];
      used = 0;
    }
  };

  const blockHeightOnCurrentPage = (b: ReportBlock, measured: number): number => {
    const isTop = currentPage.length === 0;
    return isTop ? Math.max(0, measured - (b.spaceBefore ?? 0)) : measured;
  };

  let i = 0;
  while (i < blocks.length) {
    const block = blocks[i];
    const h = getHeight(block.key) || 24;
    const needed = blockHeightOnCurrentPage(block, h);

    // Prevent orphan headings by checking heading + next block fit together
    if (block.keepWithNext && i + 1 < blocks.length) {
      const next = blocks[i + 1];
      const nextH = getHeight(next.key) || 24;
      const minKeepH = next.kind === 'paragraph' && next.text
        ? Math.min(nextH, 48) // at least heading + ~2 lines of first paragraph
        : nextH;
      if (currentPage.length > 0 && used + needed + minKeepH > safePagePx) {
        pushPage();
        continue;
      }
    }

    if (used + needed <= safePagePx) {
      currentPage.push(block);
      used += needed;
      i += 1;
      continue;
    }

    // If it's a long paragraph and there's meaningful space left (>= 56px ~ 2 lines), split by sentence
    if (block.kind === 'paragraph' && block.text) {
      const remaining = safePagePx - used;
      const sentences = splitIntoSentences(block.text);
      if (sentences.length > 1 && remaining >= 52) {
        const fitted: string[] = [];
        let fittedHeight = 0;
        const isFirstOnPage = currentPage.length === 0;
        const topTrim = isFirstOnPage ? (block.spaceBefore ?? 0) : 0;

        for (let sIdx = 0; sIdx < sentences.length; sIdx++) {
          const candidateText = [...fitted, sentences[sIdx]].join(' ');
          const probe: ReportBlock = {
            ...block,
            text: candidateText,
            spaceBefore: topTrim,
          };
          const candH = measureSentenceChunk(probe, candidateText, Boolean(block.isContinuation));
          if (candH <= remaining) {
            fitted.push(sentences[sIdx]);
            fittedHeight = candH;
          } else {
            break;
          }
        }

        if (fitted.length > 0 && fitted.length < sentences.length) {
          const part1: ReportBlock = {
            ...block,
            key: `${block.key}__p1`,
            text: fitted.join(' '),
            spaceAfter: 0,
          };
          currentPage.push(part1);
          used += fittedHeight;
          pushPage();

          const restBlock: ReportBlock = {
            ...block,
            key: `${block.key}__p2`,
            leadBold: undefined,
            isContinuation: true,
            text: sentences.slice(fitted.length).join(' '),
            spaceBefore: 0,
          };
          // Measure and handle remainder iteratively
          let remainder: ReportBlock | null = restBlock;
          let safety = 0;
          while (remainder && safety < 20) {
            safety += 1;
            const rText = remainder.text || '';
            const rFullH = measureSentenceChunk(
              { ...remainder, spaceBefore: 0 },
              rText,
              true
            );
            if (rFullH <= safePagePx) {
              currentPage.push(remainder);
              used += rFullH;
              remainder = null;
            } else {
              const rSentences = splitIntoSentences(rText);
              if (rSentences.length <= 1) {
                currentPage.push(remainder);
                pushPage();
                remainder = null;
              } else {
                const subFit: string[] = [];
                let subH = 0;
                for (let k = 0; k < rSentences.length; k++) {
                  const cand = [...subFit, rSentences[k]].join(' ');
                  const ch = measureSentenceChunk(
                    { ...remainder, text: cand, spaceBefore: 0 },
                    cand,
                    true
                  );
                  if (ch <= safePagePx || subFit.length === 0) {
                    subFit.push(rSentences[k]);
                    subH = ch;
                  } else {
                    break;
                  }
                }
                currentPage.push({
                  ...remainder,
                  key: `${remainder.key}_s${safety}`,
                  text: subFit.join(' '),
                  spaceAfter: 0,
                });
                used += subH;
                pushPage();
                if (subFit.length >= rSentences.length) {
                  remainder = null;
                } else {
                  remainder = {
                    ...remainder,
                    key: `${block.key}__r${safety + 1}`,
                    text: rSentences.slice(subFit.length).join(' '),
                    spaceBefore: 0,
                    isContinuation: true,
                  };
                }
              }
            }
          }
          i += 1;
          continue;
        }
      }
    }

    // Standard overflow handling: start a fresh page
    if (currentPage.length > 0) {
      pushPage();
      continue;
    }

    // Single block taller than an entire page — place it anyway to guarantee progress
    const fallbackH = getSpaceOnlyHeight(block);
    currentPage.push(block);
    used += fallbackH;
    pushPage();
    i += 1;
  }

  if (currentPage.length > 0) {
    pages.push(currentPage);
  }
  return pages;
}

export function ReportAndAppendixPrint({ report, settings }: ReportAndAppendixPrintProps) {
  const numCell = (n: number, cellStyle?: React.CSSProperties) => (
    <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums', ...cellStyle }}>{n}</td>
  );

  const renderAppendixTable = (groupId: number, compact: boolean, isLastOnPage = false) => {
    const group = QUESTION_GROUPS.find((g) => g.id === groupId)!;
    const rows = report.questionStats.filter((q) => q.groupId === groupId);
    const cellPad = compact ? '2.5px 4px' : '4px 5px';
    const rowH = compact ? '6.9mm' : '7.8mm';
    const gapBottom = isLastOnPage ? '0px' : compact ? '15px' : '22px';
    return (
      <div
        key={groupId}
        className="doc-keep-together"
        style={{ marginBottom: gapBottom }}
      >
        <div
          style={{
            fontWeight: 700,
            fontSize: compact ? '11.5pt' : '12pt',
            marginBottom: compact ? '4px' : '6px',
            textIndent: '6mm',
            lineHeight: 1.3,
          }}
        >
          {group.appendixTitle}
        </div>
        <table style={{ fontSize: compact ? '11pt' : '11.5pt', lineHeight: 1.2 }}>
          <colgroup>
            <col style={{ width: '15%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '21.5%' }} />
            <col style={{ width: '21.5%' }} />
          </colgroup>
          <thead>
            <tr>
              <th style={{ padding: compact ? '3.5px 4px' : '4.5px 4px' }}>Câu hỏi</th>
              <th style={{ padding: compact ? '3.5px 4px' : '4.5px 4px' }}>Chọn A</th>
              <th style={{ padding: compact ? '3.5px 4px' : '4.5px 4px' }}>Chọn B</th>
              <th style={{ padding: compact ? '3.5px 4px' : '4.5px 4px' }}>Chọn C</th>
              <th style={{ padding: compact ? '3.5px 4px' : '4.5px 4px' }}>Tổng số trả lời</th>
              <th style={{ padding: compact ? '3.5px 4px' : '4.5px 4px' }}>Số trả lời đúng</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td style={{ textAlign: 'center', padding: cellPad, height: rowH }}>
                  Câu {r.number}
                </td>
                {numCell(r.countA, { padding: cellPad, height: rowH })}
                {numCell(r.countB, { padding: cellPad, height: rowH })}
                {numCell(r.countC, { padding: cellPad, height: rowH })}
                {numCell(r.totalAnswered, { padding: cellPad, height: rowH })}
                {numCell(r.correctCount, { padding: cellPad, height: rowH })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const reportBlocks = useMemo<ReportBlock[]>(() => {
    const recipientsLines = (settings.recipients || '- Ban Xây dựng Đảng;\n- Lưu Chi bộ.')
      .split('\n')
      .filter((l) => l.trim().length > 0);
    const blocks: ReportBlock[] = [];

    // II- heading + 1. Trắc nghiệm table
    blocks.push({
      key: 'p2_head',
      kind: 'sectionHeading',
      keepWithNext: true,
      text: 'II- KẾT QUẢ KIỂM TRA NHẬN THỨC, LIÊN HỆ, VẬN DỤNG VÀ TUYÊN TRUYỀN',
      spaceBefore: 0,
      spaceAfter: 8,
    });

    blocks.push({
      key: 'p2_quiz_table',
      kind: 'tableBlock',
      spaceBefore: 0,
      spaceAfter: 12,
      node: (
        <div className="doc-keep-together">
          <div
            style={{
              fontWeight: 700,
              fontSize: '12pt',
              marginBottom: '5px',
              textIndent: '10mm',
            }}
          >
            1. Kết quả kiểm tra trắc nghiệm
          </div>
          <table style={{ fontSize: '11.5pt', lineHeight: 1.24 }}>
            <colgroup>
              <col style={{ width: '9%' }} />
              <col style={{ width: '44%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '17%' }} />
              <col style={{ width: '17%' }} />
            </colgroup>
            <thead>
              <tr>
                <th style={{ padding: '4.5px 4px' }}>STT</th>
                <th style={{ padding: '4.5px 6px' }}>Nhóm văn bản</th>
                <th style={{ padding: '4.5px 4px' }}>
                  Số câu
                  <br />
                  hỏi
                </th>
                <th style={{ padding: '4.5px 4px' }}>
                  Số lượt
                  <br />
                  trả lời đúng
                </th>
                <th style={{ padding: '4.5px 4px' }}>
                  Tỷ lệ đúng
                  <br />
                  (%)
                </th>
              </tr>
            </thead>
            <tbody>
              {report.groupSummaries.map((g, idx) => (
                <tr key={g.groupId}>
                  <td style={{ textAlign: 'center', padding: '4px 4px' }}>{idx + 1}</td>
                  <td style={{ padding: '4px 6px' }}>{g.shortTitle}</td>
                  {numCell(g.questionCount, { padding: '4px 4px' })}
                  {numCell(g.correctResponses, { padding: '4px 4px' })}
                  <td
                    style={{
                      textAlign: 'center',
                      padding: '4px 4px',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {g.percentCorrect.toFixed(1)}%
                  </td>
                </tr>
              ))}
              <tr>
                <td colSpan={2} style={{ textAlign: 'center', fontWeight: 700, padding: '4.5px 4px' }}>
                  Tổng cộng
                </td>
                <td style={{ textAlign: 'center', fontWeight: 700, padding: '4.5px 4px' }}>
                  {report.totalQuizQuestions}
                </td>
                <td style={{ textAlign: 'center', fontWeight: 700, padding: '4.5px 4px' }}>
                  {report.totalQuizCorrect}
                </td>
                <td style={{ textAlign: 'center', fontWeight: 700, padding: '4.5px 4px' }}>
                  {report.overallQuizPercent.toFixed(1)}%
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      ),
    });

    blocks.push({
      key: 'p2_prop_table',
      kind: 'tableBlock',
      spaceBefore: 0,
      spaceAfter: 10,
      node: (
        <div className="doc-keep-together">
          <div
            style={{
              fontWeight: 700,
              fontSize: '12pt',
              marginBottom: '5px',
              textIndent: '10mm',
            }}
          >
            2. Kết quả liên hệ, vận dụng và tham gia tuyên truyền
          </div>
          <table style={{ fontSize: '11.5pt', lineHeight: 1.24 }}>
            <colgroup>
              <col style={{ width: '9%' }} />
              <col style={{ width: '71%' }} />
              <col style={{ width: '20%' }} />
            </colgroup>
            <thead>
              <tr>
                <th style={{ padding: '4.5px 4px' }}>STT</th>
                <th style={{ padding: '4.5px 6px' }}>Nội dung</th>
                <th style={{ padding: '4.5px 4px' }}>
                  Số lượng
                  <br />
                  (người)
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ textAlign: 'center', padding: '4px 4px' }}>1</td>
                <td style={{ padding: '4px 6px' }}>Liên hệ, vận dụng sát với chức trách, nhiệm vụ</td>
                {numCell(report.reflectionRelevantCount, { padding: '4px 4px' })}
              </tr>
              <tr>
                <td style={{ textAlign: 'center', padding: '4px 4px' }}>2</td>
                <td style={{ padding: '4px 6px' }}>
                  Liên hệ, vận dụng chưa sát hoặc chưa thực hiện
                </td>
                {numCell(report.reflectionNotRelevantCount, { padding: '4px 4px' })}
              </tr>
              <tr>
                <td style={{ textAlign: 'center', padding: '4px 4px' }}>3</td>
                <td style={{ padding: '4px 6px' }}>Đã tham gia tuyên truyền, có minh chứng</td>
                {numCell(report.propagandaYesCount, { padding: '4px 4px' })}
              </tr>
              <tr>
                <td style={{ textAlign: 'center', padding: '4px 4px' }}>4</td>
                <td style={{ padding: '4px 6px' }}>
                  Chưa tham gia tuyên truyền hoặc chưa có minh chứng
                </td>
                {numCell(report.propagandaNoCount, { padding: '4px 4px' })}
              </tr>
            </tbody>
          </table>
        </div>
      ),
    });

    const propParas = splitParagraphs(settings.propagandaSummary);
    if (propParas.length > 0) {
      propParas.forEach((p, idx) => {
        blocks.push({
          key: `p2_prop_p_${idx}`,
          kind: 'paragraph',
          leadBold:
            idx === 0 ? 'Khái quát hình thức, đối tượng và kết quả tuyên truyền:' : undefined,
          text: p,
          spaceBefore: 0,
          spaceAfter: idx === propParas.length - 1 ? 10 : 5,
        });
      });
    } else {
      blocks.push({
        key: 'p2_prop_blank_label',
        kind: 'paragraph',
        keepWithNext: true,
        text: 'Khái quát hình thức, đối tượng và kết quả tuyên truyền:',
        spaceBefore: 0,
        spaceAfter: 2,
      });
      blocks.push({
        key: 'p2_prop_blank_lines',
        kind: 'dottedLines',
        lineCount: 2,
        spaceBefore: 0,
        spaceAfter: 10,
      });
    }

    // III- ĐÁNH GIÁ CHUNG
    blocks.push({
      key: 'p3_head',
      kind: 'sectionHeading',
      keepWithNext: true,
      text: 'III- ĐÁNH GIÁ CHUNG',
      spaceBefore: 10,
      spaceAfter: 6,
    });

    // 1. Kết quả đạt được
    blocks.push({
      key: 'p3_sub1',
      kind: 'subHeading',
      keepWithNext: true,
      text: '1. Kết quả đạt được:',
      spaceBefore: 4,
      spaceAfter: 4,
    });
    const achParas = splitParagraphs(settings.achievements);
    if (achParas.length > 0) {
      achParas.forEach((p, idx) => {
        blocks.push({
          key: `p3_ach_${idx}`,
          kind: 'paragraph',
          text: p,
          spaceBefore: 0,
          spaceAfter: idx === achParas.length - 1 ? 8 : 5,
        });
      });
    } else {
      blocks.push({
        key: 'p3_ach_blank',
        kind: 'dottedLines',
        lineCount: 2,
        spaceBefore: 0,
        spaceAfter: 8,
      });
    }

    // 2. Hạn chế, khó khăn
    blocks.push({
      key: 'p3_sub2',
      kind: 'subHeading',
      keepWithNext: true,
      text: '2. Hạn chế, khó khăn, vướng mắc; nguyên nhân chưa hoàn thành:',
      spaceBefore: 6,
      spaceAfter: 4,
    });
    const limParas = splitParagraphs(settings.limitations);
    if (limParas.length > 0) {
      limParas.forEach((p, idx) => {
        blocks.push({
          key: `p3_lim_${idx}`,
          kind: 'paragraph',
          text: p,
          spaceBefore: 0,
          spaceAfter: idx === limParas.length - 1 ? 8 : 5,
        });
      });
    } else {
      blocks.push({
        key: 'p3_lim_blank',
        kind: 'dottedLines',
        lineCount: 2,
        spaceBefore: 0,
        spaceAfter: 8,
      });
    }

    // 3. Kiến nghị, đề xuất
    blocks.push({
      key: 'p3_sub3',
      kind: 'subHeading',
      keepWithNext: true,
      text: '3. Kiến nghị, đề xuất (nếu có):',
      spaceBefore: 6,
      spaceAfter: 4,
    });
    const recParas = splitParagraphs(settings.recommendations);
    if (recParas.length > 0) {
      recParas.forEach((p, idx) => {
        blocks.push({
          key: `p3_rec_${idx}`,
          kind: 'paragraph',
          text: p,
          spaceBefore: 0,
          spaceAfter: idx === recParas.length - 1 ? 10 : 5,
        });
      });
    } else {
      blocks.push({
        key: 'p3_rec_blank',
        kind: 'dottedLines',
        lineCount: 2,
        spaceBefore: 0,
        spaceAfter: 10,
      });
    }

    // Closing statement + Nơi nhận + Signature block (kept together!)
    blocks.push({
      key: 'p3_closing_sig',
      kind: 'closingSignature',
      spaceBefore: 6,
      spaceAfter: 0,
      node: (
        <div className="doc-keep-together">
          <p
            style={{
              textIndent: '10mm',
              fontSize: '12pt',
              lineHeight: 1.4,
              textAlign: 'justify',
              marginBottom: '16px',
            }}
          >
            Trên đây là Báo cáo kết quả thực hiện của {settings.reportAuthorLabel}.
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '48% 52%',
              alignItems: 'start',
            }}
          >
            <div style={{ fontSize: '11pt', lineHeight: 1.4 }}>
              <div
                style={{
                  fontWeight: 700,
                  fontStyle: 'italic',
                  textDecoration: 'underline',
                  textUnderlineOffset: '2px',
                  marginBottom: '2px',
                }}
              >
                Nơi nhận:
              </div>
              {recipientsLines.map((line, i) => (
                <div key={i}>{line}</div>
              ))}
            </div>
            <div style={{ textAlign: 'center', fontSize: '12pt', lineHeight: 1.3 }}>
              <div style={{ fontWeight: 700 }}>T/M {settings.branchName}</div>
              <div style={{ fontWeight: 700 }}>BÍ THƯ</div>
              <div style={{ height: '22mm' }} />
              <div style={{ fontWeight: 700 }}>
                {(settings.secretaryName || '').trim().toLocaleUpperCase('vi-VN')}
              </div>
            </div>
          </div>
        </div>
      ),
    });

    return blocks;
  }, [report, settings]);

  const measureHostRef = useRef<HTMLDivElement | null>(null);
  const sentenceProbeRef = useRef<HTMLDivElement | null>(null);
  const lastLayoutSigRef = useRef<string>('');
  const lastBlocksRef = useRef<ReportBlock[] | null>(null);
  const [bodyPages, setBodyPages] = useState<ReportBlock[][]>(() => [reportBlocks]);

  useLayoutEffect(() => {
    const runPagination = () => {
      const host = measureHostRef.current;
      if (!host) return;
      const ruler = host.parentElement?.querySelector<HTMLElement>('[data-measure-ruler="true"]');
      if (!ruler) return;

      // Generous 14px (~3.7mm) safety cushion inside the 257mm usable box
      const safePagePx = ruler.getBoundingClientRect().height - 14;
      const heightMap = new Map<string, number>();

      host.querySelectorAll<HTMLElement>('[data-m-r-block]').forEach((el) => {
        const key = el.getAttribute('data-m-r-block');
        if (key) {
          heightMap.set(key, measureOuterHeight(el));
        }
      });

      const probeHost = sentenceProbeRef.current;
      const measureSentenceChunk = (
        block: ReportBlock,
        text: string,
        isContinuation: boolean
      ): number => {
        if (!probeHost) return 24;
        const p = document.createElement('p');
        p.style.fontSize = '12pt';
        p.style.lineHeight = '1.42';
        p.style.textAlign = 'justify';
        p.style.textIndent = isContinuation ? '0mm' : '10mm';
        p.style.marginTop = `${block.spaceBefore ?? 0}px`;
        p.style.marginBottom = `${block.spaceAfter ?? 0}px`;
        p.style.fontFamily = '"Times New Roman", "Noto Serif", Georgia, serif';
        if (block.leadBold) {
          const lead = document.createElement('strong');
          lead.style.fontWeight = '600';
          lead.textContent = `${block.leadBold} `;
          p.appendChild(lead);
        }
        const parts = text.split(/(\*\*[^*\n]+?\*\*)/g);
        for (const part of parts) {
          if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            const strong = document.createElement('strong');
            strong.textContent = part.slice(2, -2);
            p.appendChild(strong);
          } else if (part) {
            p.appendChild(document.createTextNode(part.replace(/\*\*/g, '')));
          }
        }
        probeHost.innerHTML = '';
        probeHost.appendChild(p);
        const h = measureOuterHeight(p);
        probeHost.innerHTML = '';
        return h;
      };

      const pages = paginateBlocks(
        reportBlocks,
        (key) => heightMap.get(key) ?? 24,
        (b) => heightMap.get(b.key) ?? 24,
        measureSentenceChunk,
        safePagePx
      );

      const nextPages = pages.length > 0 ? pages : [reportBlocks];
      const nextSig = nextPages
        .map((pg) => pg.map((b) => `${b.key}:${b.text ? b.text.length : 0}:${b.isContinuation ? 1 : 0}`).join(','))
        .join('|');
      if (nextSig !== lastLayoutSigRef.current || reportBlocks !== lastBlocksRef.current) {
        lastLayoutSigRef.current = nextSig;
        lastBlocksRef.current = reportBlocks;
        setBodyPages(nextPages);
      }
    };

    runPagination();
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) runPagination();
      });
    }
    return () => {
      cancelled = true;
    };
  }, [reportBlocks]);

  const totalPages = 1 + bodyPages.length + 2;
  const appendixPage1 = 1 + bodyPages.length + 1;
  const appendixPage2 = totalPages;

  const getBodyPageLabel = (pageBlocks: ReportBlock[], idx: number): string => {
    const hasP2 = pageBlocks.some((b) => b.key.startsWith('p2_'));
    const hasP3 = pageBlocks.some((b) => b.key.startsWith('p3_'));
    const hasSig = pageBlocks.some((b) => b.key === 'p3_closing_sig');
    if (hasP2 && hasP3 && hasSig) return 'Báo cáo kết quả · Mục II, III & Chữ ký';
    if (hasP2 && hasP3) return 'Báo cáo kết quả · Mục II & III';
    if (hasP2) return 'Báo cáo kết quả · Mục II';
    if (hasP3 && hasSig && idx === bodyPages.length - 1) {
      return 'Báo cáo kết quả · Mục III & Chữ ký';
    }
    if (hasSig) return 'Báo cáo kết quả · Mục III (tiếp) & Chữ ký';
    return 'Báo cáo kết quả · Mục III (tiếp)';
  };

  return (
    <div>
      {/* Off-screen exact DOM measurer */}
      <MeasureHost hostRef={measureHostRef}>
        {reportBlocks.map((block) => (
          <div
            key={block.key}
            data-m-r-block={block.key}
            style={{ display: 'flow-root' }}
          >
            {renderReportBlock(block, false)}
          </div>
        ))}
        <div
          ref={sentenceProbeRef}
          style={{ width: '165mm', display: 'flow-root', boxSizing: 'border-box' }}
        />
      </MeasureHost>

      {/* =================== TRANG 1: BÁO CÁO (MỤC I) =================== */}
      <SheetFrame page={1} total={totalPages} label="Báo cáo kết quả · Mục I">
        <div className="doc-header-grid" style={{ marginBottom: '11px' }}>
          <div style={{ fontSize: '11.5pt', lineHeight: 1.28 }}>
            <div>{settings.parentCommitteeName}</div>
            <div style={{ fontWeight: 700 }}>{settings.branchName}</div>
            <div style={{ fontWeight: 700, lineHeight: 1, marginTop: '1px' }}>*</div>
            <div style={{ marginTop: '3px', fontSize: '11.5pt' }}>
              Số: {settings.reportNumber || '......-BC/......'}
            </div>
          </div>
          <div style={{ fontSize: '11.5pt', lineHeight: 1.3 }}>
            <div className="doc-party-motto">ĐẢNG CỘNG SẢN VIỆT NAM</div>
            <div style={{ fontStyle: 'italic', fontSize: '11.5pt', marginTop: '10px' }}>
              {settings.reportPlace}, ngày {settings.reportDay || '...'} tháng{' '}
              {settings.reportMonth || '01'} năm {settings.reportYear || '2027'}
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'center', marginBottom: '11px' }}>
          <div style={{ fontSize: '14pt', fontWeight: 700, marginBottom: '2px' }}>BÁO CÁO</div>
          <div style={{ fontSize: '12.5pt', fontWeight: 700, lineHeight: 1.28 }}>
            Kết quả đánh giá chất lượng, hiệu quả công tác nghiên cứu, học tập,
            <br />
            quán triệt và tuyên truyền các văn bản của Đảng
          </div>
          <div style={{ fontStyle: 'italic', fontSize: '11.5pt', marginTop: '2px' }}>
            ({settings.studyBatchLabel})
          </div>
          <div className="doc-title-rule" />
        </div>

        <p
          style={{
            textAlign: 'justify',
            textIndent: '10mm',
            fontSize: '12pt',
            lineHeight: 1.38,
            marginBottom: '10px',
          }}
        >
          Thực hiện {settings.dispatchRef}, {settings.reportAuthorLabel} báo cáo kết quả thực hiện
          như sau:
        </p>

        <div
          style={{
            fontWeight: 700,
            fontSize: '12pt',
            marginBottom: '5px',
            textIndent: '10mm',
          }}
        >
          I- KẾT QUẢ HỌC TẬP, QUÁN TRIỆT VÀ ĐÁNH GIÁ
        </div>

        <table style={{ fontSize: '11.2pt', lineHeight: 1.2 }}>
          <colgroup>
            <col style={{ width: '9%' }} />
            <col style={{ width: '71%' }} />
            <col style={{ width: '20%' }} />
          </colgroup>
          <thead>
            <tr>
              <th style={{ padding: '3.6px 4px' }}>STT</th>
              <th style={{ padding: '3.6px 6px' }}>Nội dung</th>
              <th style={{ padding: '3.6px 4px' }}>
                Số lượng
                <br />
                (người)
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ textAlign: 'center', fontWeight: 700, padding: '3.6px 4px' }}>A</td>
              <td colSpan={2} style={{ fontWeight: 700, padding: '3.6px 6px' }}>
                Đối tượng học tập, đánh giá
              </td>
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>1</td>
              <td style={{ padding: '3.6px 6px' }}>Tổng số đảng viên của đảng bộ, chi bộ</td>
              {numCell(report.totalMembers, { padding: '3.6px 4px' })}
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>2</td>
              <td style={{ padding: '3.6px 6px' }}>
                Cán bộ, đảng viên thuộc diện học tập, đánh giá
              </td>
              {numCell(report.eligibleMembers, { padding: '3.6px 4px' })}
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>3</td>
              <td style={{ padding: '3.6px 6px' }}>Số được miễn học tập, đánh giá (nếu có)</td>
              {numCell(report.exemptMembers, { padding: '3.6px 4px' })}
            </tr>

            <tr>
              <td style={{ textAlign: 'center', fontWeight: 700, padding: '3.6px 4px' }}>B</td>
              <td colSpan={2} style={{ fontWeight: 700, padding: '3.6px 6px' }}>
                Kết quả học tập, quán triệt
              </td>
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>4</td>
              <td style={{ padding: '3.6px 6px' }}>Tham gia Hội nghị ngày 24/12/2026</td>
              {numCell(report.participatedProvincial, { padding: '3.6px 4px' })}
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>5</td>
              <td style={{ padding: '3.6px 6px' }}>
                Tham gia hội nghị do cấp ủy cơ quan, địa phương tổ chức
              </td>
              {numCell(report.participatedLocal, { padding: '3.6px 4px' })}
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>6</td>
              <td style={{ padding: '3.6px 6px' }}>
                Tham gia học bù, học bổ sung hoặc hình thức khác
              </td>
              {numCell(report.participatedMakeup, { padding: '3.6px 4px' })}
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>7</td>
              <td style={{ padding: '3.6px 6px' }}>
                Tổng số đã học tập đầy đủ (không tính trùng)
              </td>
              {numCell(report.fullyStudiedCount, { padding: '3.6px 4px' })}
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>8</td>
              <td style={{ padding: '3.6px 6px' }}>Số chưa học tập hoặc học tập chưa đầy đủ</td>
              {numCell(report.notFullyStudiedCount, { padding: '3.6px 4px' })}
            </tr>

            <tr>
              <td style={{ textAlign: 'center', fontWeight: 700, padding: '3.6px 4px' }}>C</td>
              <td colSpan={2} style={{ fontWeight: 700, padding: '3.6px 6px' }}>
                Kết quả kiểm tra, đánh giá và xếp loại
              </td>
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>9</td>
              <td style={{ padding: '3.6px 6px' }}>Số đã kiểm tra, đánh giá nhận thức</td>
              {numCell(report.evaluatedCount, { padding: '3.6px 4px' })}
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>10</td>
              <td style={{ padding: '3.6px 6px' }}>Số chưa kiểm tra, đánh giá nhận thức</td>
              {numCell(report.notEvaluatedCount, { padding: '3.6px 4px' })}
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>11</td>
              <td style={{ padding: '3.6px 6px' }}>Tốt (80–100 điểm)</td>
              {numCell(report.ratedGood, { padding: '3.6px 4px' })}
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>12</td>
              <td style={{ padding: '3.6px 6px' }}>Đạt yêu cầu (70 đến dưới 80 điểm)</td>
              {numCell(report.ratedPass, { padding: '3.6px 4px' })}
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>13</td>
              <td style={{ padding: '3.6px 6px' }}>Chưa đạt yêu cầu (dưới 70 điểm)</td>
              {numCell(report.ratedFail, { padding: '3.6px 4px' })}
            </tr>

            <tr>
              <td style={{ textAlign: 'center', fontWeight: 700, padding: '3.6px 4px' }}>D</td>
              <td colSpan={2} style={{ fontWeight: 700, padding: '3.6px 6px' }}>
                Kết quả xác nhận hoàn thành
              </td>
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>14</td>
              <td style={{ padding: '3.6px 6px' }}>Số được xác nhận hoàn thành</td>
              {numCell(report.confirmedCount, { padding: '3.6px 4px' })}
            </tr>
            <tr>
              <td style={{ textAlign: 'center', padding: '3.6px 4px' }}>15</td>
              <td style={{ padding: '3.6px 6px' }}>Số chưa được xác nhận hoàn thành</td>
              {numCell(report.notConfirmedCount, { padding: '3.6px 4px' })}
            </tr>
          </tbody>
        </table>

        <p
          style={{
            marginTop: '10px',
            textAlign: 'justify',
            textIndent: '10mm',
            fontStyle: 'italic',
            fontSize: '11pt',
            lineHeight: 1.38,
          }}
        >
          <strong>
            <u>Lưu ý:</u>
          </strong>{' '}
          Tổng số đã học tập đầy đủ thống kê theo người, không cộng trùng các hình thức học tập.
          Xếp loại theo tổng điểm và minh chứng; không xác nhận hoàn thành nếu chưa học tập đầy
          đủ. Ghi 0 nếu không phát sinh.
        </p>
      </SheetFrame>

      {/* =================== TRANG 2..K: MỤC II, III & CHỮ KÝ (TỰ ĐỘNG NGẮT TRANG) =================== */}
      {bodyPages.map((pageBlocks, idx) => (
        <SheetFrame
          key={`body-${idx}`}
          page={2 + idx}
          total={totalPages}
          label={getBodyPageLabel(pageBlocks, idx)}
        >
          {pageBlocks.map((block, bIdx) => (
            <div key={block.key}>{renderReportBlock(block, bIdx === 0)}</div>
          ))}
        </SheetFrame>
      ))}

      {/* =================== PHỤ LỤC (BẢNG 1, 2, 3) =================== */}
      <SheetFrame page={appendixPage1} total={totalPages} label="Phụ lục thống kê · Nhóm 1, 2, 3">
        <div style={{ textAlign: 'center', marginBottom: '14px' }}>
          <div style={{ fontWeight: 700, fontSize: '13.5pt', lineHeight: 1.25 }}>PHỤ LỤC</div>
          <div style={{ fontWeight: 700, fontSize: '12.5pt', lineHeight: 1.28 }}>
            THỐNG KÊ CHI TIẾT KẾT QUẢ TRẢ LỜI CÂU HỎI TRẮC NGHIỆM
          </div>
          <div style={{ fontStyle: 'italic', fontSize: '11.5pt', marginTop: '2px' }}>
            (Kèm theo Báo cáo số {settings.reportNumber || '...-BC/...'} ngày{' '}
            {settings.reportDay || '...'}/{settings.reportMonth || '01'}/
            {settings.reportYear || '2027'})
          </div>
          <div className="doc-title-rule" />
        </div>

        <p
          style={{
            textIndent: '10mm',
            textAlign: 'justify',
            fontSize: '12pt',
            lineHeight: 1.42,
            marginBottom: '14px',
          }}
        >
          Ghi số lượng người lựa chọn từng phương án; tổng số trả lời đúng căn cứ đáp án do Ban
          Tuyên giáo Tỉnh ủy cung cấp.
        </p>

        {renderAppendixTable(1, true)}
        {renderAppendixTable(2, true)}
        {renderAppendixTable(3, true, true)}
      </SheetFrame>

      {/* =================== PHỤ LỤC (BẢNG 4, 5) =================== */}
      <SheetFrame page={appendixPage2} total={totalPages} label="Phụ lục thống kê · Nhóm 4, 5">
        <div
          style={{
            fontStyle: 'italic',
            fontSize: '10.5pt',
            textAlign: 'right',
            marginBottom: '14px',
          }}
        >
          (Tiếp theo Phụ lục thống kê chi tiết kết quả trả lời câu hỏi trắc nghiệm)
        </div>
        {renderAppendixTable(4, false)}
        {renderAppendixTable(5, false, true)}
        <p
          style={{
            marginTop: '16px',
            textAlign: 'justify',
            textIndent: '10mm',
            fontStyle: 'italic',
            fontSize: '11.5pt',
            lineHeight: 1.42,
          }}
        >
          Tổng số lượt trả lời trắc nghiệm toàn đợt: <strong>{report.totalQuizResponses}</strong>{' '}
          lượt; số lượt trả lời đúng: <strong>{report.totalQuizCorrect}</strong> lượt (tỷ lệ chung:{' '}
          <strong>{report.overallQuizPercent.toFixed(1)}%</strong>).
        </p>
      </SheetFrame>
    </div>
  );
}
