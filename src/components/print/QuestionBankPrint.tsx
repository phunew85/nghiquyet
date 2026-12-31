import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getQuestionsByGroup, QUESTION_GROUPS, QuestionItem } from '../../data/questions';
import { MeasureHost, measureOuterHeight, SheetFrame } from './printUtils';

interface QuestionBankPrintProps {
  showAnswers: boolean;
}

interface QuestionBlock {
  type: 'group-header' | 'question';
  key: string;
  groupTitle?: string;
  question?: QuestionItem;
}

function renderQuestionBlock(q: QuestionItem, showAnswers: boolean) {
  return (
    <div className="doc-keep-together" style={{ marginBottom: '9px', fontSize: '11.5pt', lineHeight: 1.32 }}>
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
}

export function QuestionBankPrint({ showAnswers }: QuestionBankPrintProps) {
  const allGroups = useMemo(() => {
    return QUESTION_GROUPS.map((group) => ({
      group,
      blocks: [
        {
          type: 'group-header' as const,
          key: `hdr-${group.id}`,
          groupTitle: group.fullDocTitle,
        },
        ...getQuestionsByGroup(group.id).map((q) => ({
          type: 'question' as const,
          key: q.id,
          question: q,
        })),
      ],
    }));
  }, []);

  const measureHostRef = useRef<HTMLDivElement | null>(null);
  const [pages, setPages] = useState<QuestionBlock[][]>([]);

  useLayoutEffect(() => {
    const compute = () => {
      const host = measureHostRef.current;
      if (!host) return;
      const ruler = host.parentElement?.querySelector<HTMLElement>('[data-measure-ruler="true"]');
      if (!ruler) return;
      const safePagePx = ruler.getBoundingClientRect().height - 10;

      const built: QuestionBlock[][] = [];
      for (const { blocks } of allGroups) {
        let current: QuestionBlock[] = [];
        let used = 0;
        for (const block of blocks) {
          const el = host.querySelector<HTMLElement>(`[data-m-qb="${block.key}"]`);
          const h = el ? measureOuterHeight(el) : 48;
          if (current.length > 0 && used + h > safePagePx) {
            built.push(current);
            current = [];
            used = 0;
          }
          current.push(block);
          used += h;
        }
        if (current.length > 0) built.push(current);
      }
      setPages(built);
    };

    compute();
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) compute();
      });
    }
    return () => {
      cancelled = true;
    };
  }, [allGroups, showAnswers]);

  const activePages = pages.length > 0 ? pages : allGroups.map((g) => g.blocks);
  const totalPages = activePages.length;

  return (
    <div>
      {/* Off-screen exact DOM measurer */}
      <MeasureHost hostRef={measureHostRef}>
        {allGroups.flatMap(({ blocks }) =>
          blocks.map((block) => (
            <div key={block.key} data-m-qb={block.key} style={{ display: 'flow-root' }}>
              {block.type === 'group-header' ? (
                <div style={{ textAlign: 'center', marginBottom: '12px' }}>
                  <div style={{ fontSize: '13pt', fontWeight: 700, marginBottom: '3px' }}>
                    {showAnswers ? 'BỘ CÂU HỎI - ĐÁP ÁN' : 'BỘ CÂU HỎI TRẮC NGHIỆM'}
                  </div>
                  <div
                    style={{
                      fontSize: '11.5pt',
                      fontWeight: 700,
                      fontStyle: 'italic',
                      lineHeight: 1.3,
                      maxWidth: '156mm',
                      margin: '0 auto',
                    }}
                  >
                    {block.groupTitle}
                  </div>
                  <div className="doc-title-rule" />
                </div>
              ) : (
                renderQuestionBlock(block.question!, showAnswers)
              )}
            </div>
          ))
        )}
      </MeasureHost>

      {activePages.map((blocks, idx) => {
        const pageNum = idx + 1;
        return (
          <SheetFrame
            key={pageNum}
            page={pageNum}
            total={totalPages}
            label={showAnswers ? 'Bộ câu hỏi & đáp án' : 'Bộ câu hỏi trắc nghiệm'}
          >
            {blocks.map((block) =>
              block.type === 'group-header' ? (
                <div key={block.key} style={{ textAlign: 'center', marginBottom: '12px' }}>
                  <div style={{ fontSize: '13pt', fontWeight: 700, marginBottom: '3px' }}>
                    {showAnswers ? 'BỘ CÂU HỎI - ĐÁP ÁN' : 'BỘ CÂU HỎI TRẮC NGHIỆM'}
                  </div>
                  <div
                    style={{
                      fontSize: '11.5pt',
                      fontWeight: 700,
                      fontStyle: 'italic',
                      lineHeight: 1.3,
                      maxWidth: '156mm',
                      margin: '0 auto',
                    }}
                  >
                    {block.groupTitle}
                  </div>
                  <div className="doc-title-rule" />
                </div>
              ) : (
                <div key={block.key}>{renderQuestionBlock(block.question!, showAnswers)}</div>
              )
            )}
          </SheetFrame>
        );
      })}
    </div>
  );
}
