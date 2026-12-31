import { useMemo } from 'react';
import { getQuestionsByGroup, QUESTION_GROUPS, QuestionItem } from '../../data/questions';

interface QuestionBankPrintProps {
  showAnswers: boolean;
}

interface QuestionBlock {
  type: 'group-header' | 'question';
  groupTitle?: string;
  question?: QuestionItem;
  estimatedUnits: number;
}

interface QuestionPage {
  pageNum: number;
  blocks: QuestionBlock[];
}

// Conservative height estimate in "line units" inside printable A4 box (170mm x ~252mm body).
// At 11.5pt Times New Roman / line-height 1.32 (~5.3mm per line), ~45 line units fit comfortably.
const PAGE_LINE_CAPACITY = 42;
const CHARS_PER_LINE = 74;

function estimateLines(text: string, charsPerLine = CHARS_PER_LINE): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / charsPerLine));
}

function estimateQuestionUnits(q: QuestionItem, showAnswers: boolean): number {
  let units = 0;
  if (q.subPart) {
    units += estimateLines(q.subPart, 62) + 1.2;
  }
  units += estimateLines(`Câu ${q.number}. ${q.prompt}`, CHARS_PER_LINE);
  units += estimateLines(`A. ${q.options.A}`, CHARS_PER_LINE - 6);
  units += estimateLines(`B. ${q.options.B}`, CHARS_PER_LINE - 6);
  units += estimateLines(`C. ${q.options.C}`, CHARS_PER_LINE - 6);
  if (showAnswers) {
    const note = q.answerNote || q.options[q.correct];
    units += estimateLines(`Đáp án đúng: ${q.correct}. ${note}`, CHARS_PER_LINE - 6);
  }
  // Visual gap between questions
  units += 0.9;
  return units;
}

function paginateQuestions(showAnswers: boolean): QuestionPage[] {
  const pages: QuestionPage[] = [];
  let currentBlocks: QuestionBlock[] = [];
  let usedUnits = 0;

  const pushPage = () => {
    if (currentBlocks.length > 0) {
      pages.push({ pageNum: pages.length + 1, blocks: currentBlocks });
      currentBlocks = [];
      usedUnits = 0;
    }
  };

  for (const group of QUESTION_GROUPS) {
    // Always start each document group on a clean new A4 sheet
    if (currentBlocks.length > 0) {
      pushPage();
    }

    const headerUnits = 2.4 + estimateLines(group.fullDocTitle, 64) + 1;
    currentBlocks.push({
      type: 'group-header',
      groupTitle: group.fullDocTitle,
      estimatedUnits: headerUnits,
    });
    usedUnits += headerUnits;

    const qs = getQuestionsByGroup(group.id);
    for (const q of qs) {
      const qUnits = estimateQuestionUnits(q, showAnswers);
      if (usedUnits + qUnits > PAGE_LINE_CAPACITY && currentBlocks.length > 1) {
        pushPage();
      }
      currentBlocks.push({
        type: 'question',
        question: q,
        estimatedUnits: qUnits,
      });
      usedUnits += qUnits;
    }

    pushPage();
  }

  return pages;
}

export function QuestionBankPrint({ showAnswers }: QuestionBankPrintProps) {
  const pages = useMemo(() => paginateQuestions(showAnswers), [showAnswers]);
  const totalPages = pages.length;

  return (
    <div>
      {pages.map((page) => (
        <div key={page.pageNum} className="doc-sheet-item">
          <div className="doc-sheet-label no-print">
            <span>{showAnswers ? 'Bộ câu hỏi & đáp án' : 'Bộ câu hỏi trắc nghiệm'}</span>
            <span>
              Trang {page.pageNum} / {totalPages} · Khổ A4
            </span>
          </div>
          <section className="doc-sheet">
            {page.pageNum > 1 && <div className="doc-page-num">{page.pageNum}</div>}
            <div className="doc-sheet-body" style={{ fontSize: '11.5pt', lineHeight: 1.32 }}>
              {page.blocks.map((block, idx) => {
                if (block.type === 'group-header') {
                  return (
                    <div
                      key={`hdr-${idx}`}
                      style={{ textAlign: 'center', marginBottom: '12px' }}
                    >
                      <div style={{ fontSize: '13pt', fontWeight: 700, marginBottom: '3px' }}>
                        {showAnswers ? 'BỘ CÂU HỎI - ĐÁP ÁN' : 'BỘ CÂU HỎI TRẮC NGHIỆM'}
                      </div>
                      <div
                        style={{
                          fontSize: '11.5pt',
                          fontWeight: 700,
                          fontStyle: 'italic',
                          lineHeight: 1.3,
                          maxWidth: '158mm',
                          margin: '0 auto',
                        }}
                      >
                        {block.groupTitle}
                      </div>
                      <div className="doc-title-rule" />
                    </div>
                  );
                }

                const q = block.question!;
                return (
                  <div
                    key={q.id}
                    className="doc-keep-together"
                    style={{ marginBottom: '9px' }}
                  >
                    {q.subPart && (
                      <div
                        style={{
                          textAlign: 'center',
                          fontWeight: 700,
                          margin: '8px 0 6px 0',
                          fontSize: '11.5pt',
                        }}
                      >
                        {q.subPart}
                      </div>
                    )}
                    <div style={{ textAlign: 'justify' }}>
                      <strong>Câu {q.number}.</strong> {q.prompt}
                    </div>
                    <div style={{ paddingLeft: '7mm', marginTop: '2px', textAlign: 'justify' }}>
                      <div>
                        <strong>A.</strong> {q.options.A}
                      </div>
                      <div>
                        <strong>B.</strong> {q.options.B}
                      </div>
                      <div>
                        <strong>C.</strong> {q.options.C}
                      </div>
                    </div>
                    {showAnswers && (
                      <div
                        style={{
                          paddingLeft: '7mm',
                          marginTop: '2px',
                          fontStyle: 'italic',
                          textAlign: 'justify',
                        }}
                      >
                        <strong>
                          <u>Đáp án đúng:</u> {q.correct}.
                        </strong>{' '}
                        {q.answerNote || q.options[q.correct]}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ))}
    </div>
  );
}
