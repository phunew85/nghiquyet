import {
  CheckCircle2,
  Copy,
  Edit3,
  Lock,
  Plus,
  Save,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  buildDefaultPartySections,
  buildSampleCustomContest,
  countContestQuestions,
  FORM_TEMPLATE_LABELS,
  QUESTION_TYPE_LABELS,
} from '../lib/contests';
import {
  Contest,
  ContestQuestion,
  ContestSection,
  DEFAULT_CONTEST_ID,
  FormTemplateType,
  QuestionType,
} from '../types';

interface ContestManagerPanelProps {
  contests: Contest[];
  activeContestId: string;
  onSaveContest: (contest: Omit<Contest, 'createdAt' | 'updatedAt'>, isExisting: boolean) => Promise<void>;
  onDeleteContest: (contestId: string) => Promise<void>;
  onSetActiveContest: (contestId: string) => Promise<void>;
  onToggleContestOpen: (contest: Contest) => Promise<void>;
}

function makeUid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function renumberSections(sections: ContestSection[]): ContestSection[] {
  let num = 1;
  return sections.map((sec) => ({
    ...sec,
    questions: sec.questions.map((q) => ({ ...q, number: num++ })),
  }));
}

export function ContestManagerPanel({
  contests,
  activeContestId,
  onSaveContest,
  onDeleteContest,
  onSetActiveContest,
  onToggleContestOpen,
}: ContestManagerPanelProps) {
  const [editing, setEditing] = useState<Omit<Contest, 'createdAt' | 'updatedAt'> | null>(null);
  const [isExisting, setIsExisting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCreateNew = () => {
    const sample = buildSampleCustomContest();
    setEditing({ ...sample, id: makeUid('ct') });
    setIsExisting(false);
  };

  const openEdit = (c: Contest) => {
    setEditing({
      id: c.id,
      code: c.code,
      title: c.title,
      subtitle: c.subtitle,
      launchSummary: c.launchSummary,
      rulesText: c.rulesText,
      documentRefs: c.documentRefs,
      startDateLabel: c.startDateLabel,
      endDateLabel: c.endDateLabel,
      formTemplate: c.formTemplate,
      durationMinutes: c.durationMinutes,
      isOpen: c.isOpen,
      isArchived: c.isArchived,
      lockMessage: c.lockMessage,
      maxScore: c.maxScore,
      passScore: c.passScore,
      goodScore: c.goodScore,
      totalQuestions: c.totalQuestions,
      sections: JSON.parse(JSON.stringify(c.sections || [])),
    });
    setIsExisting(c.id !== DEFAULT_CONTEST_ID || contests.some((x) => x.id === DEFAULT_CONTEST_ID));
  };

  const handleDuplicate = (c: Contest) => {
    setEditing({
      id: makeUid('ct'),
      code: `${c.code || 'CT'}-COPY`,
      title: `${c.title} (Bản sao)`,
      subtitle: c.subtitle,
      launchSummary: c.launchSummary,
      rulesText: c.rulesText,
      documentRefs: c.documentRefs,
      startDateLabel: c.startDateLabel,
      endDateLabel: c.endDateLabel,
      formTemplate: c.formTemplate === 'party_awareness_36' ? 'standard_exam' : c.formTemplate,
      durationMinutes: c.durationMinutes,
      isOpen: false,
      isArchived: false,
      lockMessage: c.lockMessage,
      maxScore: c.maxScore,
      passScore: c.passScore,
      goodScore: c.goodScore,
      totalQuestions: c.totalQuestions,
      sections: JSON.parse(JSON.stringify(c.sections || [])),
    });
    setIsExisting(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaveError(null);
    if (!editing.title.trim()) {
      setSaveError('Tên cuộc thi không được để trống.');
      return;
    }
    setSaving(true);
    try {
      const normalizedSections = renumberSections(editing.sections);
      await onSaveContest(
        {
          ...editing,
          sections: normalizedSections,
          totalQuestions: countContestQuestions(normalizedSections),
        },
        isExisting
      );
      setEditing(null);
    } catch (err) {
      console.error('Save contest failed:', err);
      setSaveError('Không thể lưu cuộc thi lên hệ thống. Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const addSection = () => {
    if (!editing) return;
    setEditing({
      ...editing,
      sections: [
        ...editing.sections,
        {
          id: makeUid('sec'),
          title: `Phần ${editing.sections.length + 1}`,
          description: '',
          questions: [],
        },
      ],
    });
  };

  const removeSection = (secId: string) => {
    if (!editing) return;
    setEditing({
      ...editing,
      sections: renumberSections(editing.sections.filter((s) => s.id !== secId)),
    });
  };

  const addQuestion = (secId: string, qType: QuestionType) => {
    if (!editing) return;
    const defaultOptions =
      qType === 'single_choice' || qType === 'multiple_choice'
        ? [
            { key: 'A', text: 'Phương án A' },
            { key: 'B', text: 'Phương án B' },
            { key: 'C', text: 'Phương án C' },
          ]
        : qType === 'true_false'
          ? [
              { key: 'TRUE', text: 'Đúng' },
              { key: 'FALSE', text: 'Sai' },
            ]
          : [];

    const newQ: ContestQuestion = {
      id: makeUid('q'),
      number: 1,
      type: qType,
      prompt: 'Nhập nội dung câu hỏi tại đây...',
      options: defaultOptions,
      correctAnswer: qType === 'single_choice' ? 'A' : qType === 'true_false' ? 'TRUE' : '',
      points: 10,
      required: true,
    };

    setEditing({
      ...editing,
      sections: renumberSections(
        editing.sections.map((s) =>
          s.id === secId ? { ...s, questions: [...s.questions, newQ] } : s
        )
      ),
    });
  };

  const updateQuestion = (secId: string, qId: string, patch: Partial<ContestQuestion>) => {
    if (!editing) return;
    setEditing({
      ...editing,
      sections: editing.sections.map((s) =>
        s.id === secId
          ? {
              ...s,
              questions: s.questions.map((q) => (q.id === qId ? { ...q, ...patch } : q)),
            }
          : s
      ),
    });
  };

  const removeQuestion = (secId: string, qId: string) => {
    if (!editing) return;
    setEditing({
      ...editing,
      sections: renumberSections(
        editing.sections.map((s) =>
          s.id === secId ? { ...s, questions: s.questions.filter((q) => q.id !== qId) } : s
        )
      ),
    });
  };

  const loadParty36Template = () => {
    if (!editing) return;
    const secs = buildDefaultPartySections();
    setEditing({
      ...editing,
      formTemplate: 'party_awareness_36',
      maxScore: 100,
      passScore: 70,
      goodScore: 80,
      sections: secs,
      totalQuestions: countContestQuestions(secs),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#1C1917]">
            Quản lý nhiều cuộc thi, bộ câu hỏi & biểu mẫu
          </h2>
          <p className="text-xs text-[#57534E] mt-0.5">
            Tạo cuộc thi mới, tùy biến nội dung triển khai trên Trang chủ, chọn dạng câu hỏi (1
            đáp án, nhiều đáp án, đúng/sai, trả lời ngắn, tự luận) và mẫu phiếu in A4.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo cuộc thi mới</span>
        </button>
      </div>

      {/* Contest cards list */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {contests.map((c) => {
          const isActive = c.id === activeContestId;
          return (
            <div
              key={c.id}
              className={`bg-white rounded-xl border p-5 flex flex-col justify-between gap-4 ${
                isActive ? 'border-[#8F1519]' : 'border-[#E5E0D8]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-[#78716C]">{c.code || 'CUỘC THI'}</span>
                  <span
                    className={`font-semibold ${
                      c.isOpen ? 'text-[#166534]' : 'text-[#991B1B]'
                    }`}
                  >
                    {c.isOpen ? 'Đang mở thi' : 'Đã khóa'}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[#1C1917] leading-snug">{c.title}</h3>
                <div className="text-xs text-[#57534E] space-y-0.5">
                  <div>{FORM_TEMPLATE_LABELS[c.formTemplate]}</div>
                  <div className="tabular-nums">
                    {c.totalQuestions} câu hỏi · {c.durationMinutes} phút · Thang {c.maxScore} điểm
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#F0ECE4] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {isActive ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#166534]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Đang hiển thị Trang chủ</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onSetActiveContest(c.id)}
                      className="text-xs font-semibold text-[#8F1519] hover:underline cursor-pointer"
                    >
                      Đặt làm hiện hành
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onToggleContestOpen(c)}
                    title={c.isOpen ? 'Khóa cuộc thi' : 'Mở cuộc thi'}
                    className="p-1.5 text-[#44403C] hover:bg-[#F5F2ED] rounded border border-[#E5E0D8] cursor-pointer"
                  >
                    {c.isOpen ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1C1917] bg-[#F5F2ED] hover:bg-[#EAE5DC] rounded cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Sửa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(c)}
                    title="Nhân bản cuộc thi"
                    className="p-1.5 text-[#44403C] hover:bg-[#F5F2ED] rounded border border-[#E5E0D8] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {c.id !== DEFAULT_CONTEST_ID && (
                    confirmDeleteId === c.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDeleteContest(c.id);
                          }}
                          className="px-2 py-1 text-[11px] font-semibold text-white bg-[#991B1B] rounded cursor-pointer"
                        >
                          Xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 text-[11px] text-[#44403C] bg-[#F5F2ED] rounded cursor-pointer"
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(c.id)}
                        title="Xóa cuộc thi"
                        className="p-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded border border-[#FECACA] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* CONTEST EDITOR MODAL */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-xl border border-[#E5E0D8] w-full max-w-4xl my-6 overflow-hidden shadow-2xl"
          >
            <div className="px-6 py-4 border-b border-[#E5E0D8] bg-[#FAF8F5] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#1C1917]">
                  {isExisting ? 'Chỉnh sửa cuộc thi & đề thi' : 'Tạo cuộc thi mới'}
                </h3>
                <p className="text-xs text-[#57534E]">
                  Tổng số câu hỏi hiện tại: <strong>{countContestQuestions(editing.sections)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSaveError(null);
                  setEditing(null);
                }}
                className="p-1.5 text-[#57534E] hover:text-[#1C1917] rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {saveError && (
              <div className="mx-6 mt-4 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 rounded-md">
                {saveError}
              </div>
            )}

            <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              {/* General Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                    Tên cuộc thi / Đợt kiểm tra *
                  </label>
                  <input
                    required
                    type="text"
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                    Mã cuộc thi
                  </label>
                  <input
                    type="text"
                    value={editing.code}
                    onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#D6D0C6] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                    Biểu mẫu / Mẫu phiếu in A4
                  </label>
                  <select
                    value={editing.formTemplate}
                    onChange={(e) =>
                      setEditing({ ...editing, formTemplate: e.target.value as FormTemplateType })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-lg bg-white"
                  >
                    {(Object.keys(FORM_TEMPLATE_LABELS) as FormTemplateType[]).map((k) => (
                      <option key={k} value={k}>
                        {FORM_TEMPLATE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                    Thời gian làm bài (phút)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={360}
                    value={editing.durationMinutes}
                    onChange={(e) =>
                      setEditing({ ...editing, durationMinutes: Number(e.target.value) || 60 })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#D6D0C6] rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#1C1917] mb-1">Tối đa</label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={editing.maxScore}
                      onChange={(e) =>
                        setEditing({ ...editing, maxScore: Number(e.target.value) || 100 })
                      }
                      className="w-full px-2.5 py-2 text-sm font-mono border border-[#D6D0C6] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1C1917] mb-1">Đạt</label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={editing.passScore}
                      onChange={(e) =>
                        setEditing({ ...editing, passScore: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-2 text-sm font-mono border border-[#D6D0C6] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1C1917] mb-1">Tốt</label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={editing.goodScore}
                      onChange={(e) =>
                        setEditing({ ...editing, goodScore: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-2 text-sm font-mono border border-[#D6D0C6] rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                    Ngày bắt đầu (hiển thị)
                  </label>
                  <input
                    type="text"
                    value={editing.startDateLabel}
                    onChange={(e) => setEditing({ ...editing, startDateLabel: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                    Ngày kết thúc (hiển thị)
                  </label>
                  <input
                    type="text"
                    value={editing.endDateLabel}
                    onChange={(e) => setEditing({ ...editing, endDateLabel: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                    Nội dung triển khai trên Trang chủ
                  </label>
                  <textarea
                    rows={3}
                    value={editing.launchSummary}
                    onChange={(e) => setEditing({ ...editing, launchSummary: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                    Căn cứ văn bản (mỗi dòng 1 văn bản)
                  </label>
                  <textarea
                    rows={2}
                    value={editing.documentRefs}
                    onChange={(e) => setEditing({ ...editing, documentRefs: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                    Thể lệ & Quy định làm bài (mỗi dòng 1 ý)
                  </label>
                  <textarea
                    rows={3}
                    value={editing.rulesText}
                    onChange={(e) => setEditing({ ...editing, rulesText: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editing.isOpen}
                      onChange={(e) => setEditing({ ...editing, isOpen: e.target.checked })}
                      className="w-4 h-4 accent-[#8F1519]"
                    />
                    <span>Mở cổng nhận bài thi cho cuộc thi này</span>
                  </label>
                </div>
              </div>

              {/* Sections & Multi-type Question Builder */}
              <div className="pt-5 border-t border-[#E5E0D8] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#1C1917]">
                    Cấu trúc đề thi & ngân hàng câu hỏi đa dạng
                  </h4>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={loadParty36Template}
                      className="px-3 py-1.5 text-xs font-medium text-[#8F1519] bg-[#FEF2F2] border border-[#FECACA] rounded-md cursor-pointer"
                    >
                      Nạp mẫu 36 câu QĐ 353
                    </button>
                    <button
                      type="button"
                      onClick={addSection}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#1C1917] rounded-md cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm phần thi</span>
                    </button>
                  </div>
                </div>

                {editing.sections.map((sec) => (
                  <div
                    key={sec.id}
                    className="rounded-xl border border-[#E5E0D8] bg-[#FAF8F5] p-4 space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={sec.title}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            sections: editing.sections.map((s) =>
                              s.id === sec.id ? { ...s, title: e.target.value } : s
                            ),
                          })
                        }
                        className="flex-1 px-3 py-1.5 text-sm font-semibold bg-white border border-[#D6D0C6] rounded-md"
                      />
                      <button
                        type="button"
                        onClick={() => removeSection(sec.id)}
                        className="p-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {sec.questions.map((q) => (
                        <div
                          key={q.id}
                          className="bg-white border border-[#E5E0D8] rounded-lg p-3.5 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center gap-2 justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold font-mono text-[#8F1519]">
                                Câu {q.number}
                              </span>
                              <select
                                value={q.type}
                                onChange={(e) => {
                                  const nextType = e.target.value as QuestionType;
                                  updateQuestion(sec.id, q.id, {
                                    type: nextType,
                                    options:
                                      nextType === 'true_false'
                                        ? [
                                            { key: 'TRUE', text: 'Đúng' },
                                            { key: 'FALSE', text: 'Sai' },
                                          ]
                                        : nextType === 'short_answer' || nextType === 'essay'
                                          ? []
                                          : q.options.length > 0
                                            ? q.options
                                            : [
                                                { key: 'A', text: 'Phương án A' },
                                                { key: 'B', text: 'Phương án B' },
                                                { key: 'C', text: 'Phương án C' },
                                              ],
                                    correctAnswer:
                                      nextType === 'true_false'
                                        ? 'TRUE'
                                        : nextType === 'essay'
                                          ? ''
                                          : q.correctAnswer,
                                  });
                                }}
                                className="px-2 py-1 text-xs border border-[#D6D0C6] rounded bg-white"
                              >
                                {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((qt) => (
                                  <option key={qt} value={qt}>
                                    {QUESTION_TYPE_LABELS[qt]}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="flex items-center gap-2">
                              <label className="text-[11px] text-[#57534E] flex items-center gap-1">
                                Điểm:
                                <input
                                  type="number"
                                  min={0}
                                  max={500}
                                  value={q.points}
                                  onChange={(e) =>
                                    updateQuestion(sec.id, q.id, {
                                      points: Number(e.target.value) || 0,
                                    })
                                  }
                                  className="w-16 px-2 py-1 text-xs font-mono border border-[#D6D0C6] rounded"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => removeQuestion(sec.id, q.id)}
                                className="p-1 text-[#991B1B] hover:bg-[#FEF2F2] rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            value={q.prompt}
                            onChange={(e) =>
                              updateQuestion(sec.id, q.id, { prompt: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-[#D6D0C6] rounded"
                          />

                          {(q.type === 'single_choice' || q.type === 'multiple_choice') && (
                            <div className="space-y-1.5">
                              {q.options.map((opt, optIdx) => (
                                <div key={opt.key} className="flex items-center gap-2">
                                  <span className="w-5 text-xs font-bold font-mono text-[#57534E]">
                                    {opt.key}
                                  </span>
                                  <input
                                    type="text"
                                    value={opt.text}
                                    onChange={(e) => {
                                      const nextOpts = q.options.map((o, i) =>
                                        i === optIdx ? { ...o, text: e.target.value } : o
                                      );
                                      updateQuestion(sec.id, q.id, { options: nextOpts });
                                    }}
                                    className="flex-1 px-2.5 py-1 text-xs border border-[#D6D0C6] rounded"
                                  />
                                </div>
                              ))}
                              <div className="flex items-center gap-2 pt-1">
                                <span className="text-[11px] text-[#57534E]">
                                  Đáp án đúng ({q.type === 'multiple_choice' ? 'vd: A,C' : 'vd: A'}):
                                </span>
                                <input
                                  type="text"
                                  value={q.correctAnswer}
                                  onChange={(e) =>
                                    updateQuestion(sec.id, q.id, {
                                      correctAnswer: e.target.value.toUpperCase(),
                                    })
                                  }
                                  className="w-28 px-2 py-1 text-xs font-mono border border-[#D6D0C6] rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextKey = String.fromCharCode(65 + q.options.length);
                                    updateQuestion(sec.id, q.id, {
                                      options: [...q.options, { key: nextKey, text: `Phương án ${nextKey}` }],
                                    });
                                  }}
                                  className="text-[11px] text-[#8F1519] hover:underline cursor-pointer"
                                >
                                  + Thêm đáp án
                                </button>
                              </div>
                            </div>
                          )}

                          {q.type === 'true_false' && (
                            <div className="flex items-center gap-3 text-xs">
                              <span className="text-[#57534E]">Đáp án đúng:</span>
                              <select
                                value={q.correctAnswer || 'TRUE'}
                                onChange={(e) =>
                                  updateQuestion(sec.id, q.id, { correctAnswer: e.target.value })
                                }
                                className="px-2 py-1 border border-[#D6D0C6] rounded bg-white"
                              >
                                <option value="TRUE">Đúng</option>
                                <option value="FALSE">Sai</option>
                              </select>
                            </div>
                          )}

                          {q.type === 'short_answer' && (
                            <div className="flex items-center gap-2 text-xs">
                              <span className="text-[#57534E] shrink-0">Đáp án chuẩn:</span>
                              <input
                                type="text"
                                value={q.correctAnswer}
                                onChange={(e) =>
                                  updateQuestion(sec.id, q.id, { correctAnswer: e.target.value })
                                }
                                placeholder="Ngăn cách bằng dấu | nếu nhiều đáp án chấp nhận"
                                className="flex-1 px-2.5 py-1 border border-[#D6D0C6] rounded"
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] text-[#57534E] mr-1">+ Thêm câu hỏi:</span>
                      {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((qt) => (
                        <button
                          key={qt}
                          type="button"
                          onClick={() => addQuestion(sec.id, qt)}
                          className="px-2.5 py-1 text-[11px] font-medium bg-white border border-[#D6D0C6] hover:border-[#8F1519] rounded cursor-pointer"
                        >
                          {QUESTION_TYPE_LABELS[qt]}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#E5E0D8] bg-[#FAF8F5] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-xs font-medium text-[#44403C] bg-white border border-[#D6D0C6] rounded-lg cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Đang lưu...' : 'Lưu cuộc thi'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
