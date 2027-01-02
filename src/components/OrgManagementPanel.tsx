import { Building2, Calculator, GitBranch, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  AdminSession,
  DEFAULT_SCHOOL_ID,
  PartyBranchConfig,
  PartySchoolUnit,
} from '../types';

interface OrgManagementPanelProps {
  adminSession: AdminSession;
  schools: PartySchoolUnit[];
  branches: PartyBranchConfig[];
  persistedSchoolIds: Set<string>;
  persistedBranchIds: Set<string>;
  onSaveSchool: (
    school: Omit<PartySchoolUnit, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<string>;
  onDeleteSchool: (schoolId: string) => Promise<void>;
  onSaveBranch: (
    branch: Omit<PartyBranchConfig, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<string>;
  onDeleteBranch: (branchId: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export function OrgManagementPanel({
  adminSession,
  schools,
  branches,
  persistedSchoolIds,
  persistedBranchIds,
  onSaveSchool,
  onDeleteSchool,
  onSaveBranch,
  onDeleteBranch,
  onNotify,
  onError,
}: OrgManagementPanelProps) {
  const isSuper = adminSession.role === 'super_admin';
  const isSchoolAdmin = adminSession.role === 'school_admin';
  const isBranchAdmin = adminSession.role === 'branch_admin';

  const visibleSchools = useMemo(() => {
    if (isSuper) return schools;
    return schools.filter((s) => s.id === adminSession.schoolId);
  }, [schools, isSuper, adminSession.schoolId]);

  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(
    () => (isSuper ? schools[0]?.id || DEFAULT_SCHOOL_ID : adminSession.schoolId)
  );
  const [schoolDraft, setSchoolDraft] = useState<PartySchoolUnit | null>(null);
  const [isNewSchool, setIsNewSchool] = useState(false);
  const [savingSchool, setSavingSchool] = useState(false);

  const schoolBranches = useMemo(() => {
    return branches.filter((b) => {
      if (b.schoolId !== selectedSchoolId) return false;
      if (isBranchAdmin) return b.id === adminSession.branchId;
      return true;
    });
  }, [branches, selectedSchoolId, isBranchAdmin, adminSession.branchId]);

  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [branchDraft, setBranchDraft] = useState<PartyBranchConfig | null>(null);
  const [isNewBranch, setIsNewBranch] = useState(false);
  const [savingBranch, setSavingBranch] = useState(false);

  useEffect(() => {
    if (!isSuper && adminSession.schoolId) {
      setSelectedSchoolId(adminSession.schoolId);
    } else if (
      visibleSchools.length > 0 &&
      !visibleSchools.some((s) => s.id === selectedSchoolId) &&
      !isNewSchool
    ) {
      setSelectedSchoolId(visibleSchools[0].id);
    }
  }, [visibleSchools, selectedSchoolId, isSuper, adminSession.schoolId, isNewSchool]);

  useEffect(() => {
    if (isNewSchool) return;
    const found = visibleSchools.find((s) => s.id === selectedSchoolId);
    setSchoolDraft(found ? { ...found } : null);
  }, [selectedSchoolId, visibleSchools, isNewSchool]);

  useEffect(() => {
    if (isNewBranch) return;
    if (isBranchAdmin && adminSession.branchId) {
      const found = schoolBranches.find((b) => b.id === adminSession.branchId);
      setSelectedBranchId(found?.id || '');
      setBranchDraft(found ? { ...found } : null);
      return;
    }
    if (schoolBranches.length > 0) {
      const target =
        schoolBranches.find((b) => b.id === selectedBranchId) || schoolBranches[0];
      setSelectedBranchId(target.id);
      setBranchDraft({ ...target });
    } else {
      setSelectedBranchId('');
      setBranchDraft(null);
    }
  }, [schoolBranches, selectedBranchId, isBranchAdmin, adminSession.branchId, isNewBranch]);

  const sumBranchMembers = useMemo(
    () => branches.filter((b) => b.schoolId === selectedSchoolId).reduce((s, b) => s + (Number(b.totalMembers) || 0), 0),
    [branches, selectedSchoolId]
  );
  const sumBranchExempt = useMemo(
    () => branches.filter((b) => b.schoolId === selectedSchoolId).reduce((s, b) => s + (Number(b.exemptMembers) || 0), 0),
    [branches, selectedSchoolId]
  );

  const handleStartNewSchool = () => {
    setIsNewSchool(true);
    setSchoolDraft({
      id: `sch_${Date.now()}`,
      code: '',
      name: '',
      higherCommitteeName: 'ĐẢNG BỘ PHƯỜNG BUÔN HỒ',
      reportHeaderTitle: 'ĐẢNG ỦY',
      provinceLocation: 'tỉnh Đắk Lắk',
      reportPlace: 'Buôn Hồ',
      reportNumber: '......-BC/ĐU',
      reportDay: '...',
      reportMonth: '01',
      reportYear: '2027',
      dispatchRef: schoolDraft?.dispatchRef || '',
      planRef1: schoolDraft?.planRef1 || '',
      planRef2: schoolDraft?.planRef2 || '',
      studyBatchLabel: schoolDraft?.studyBatchLabel || 'Đợt học tập, quán triệt ngày 24/12/2026',
      totalMembers: 0,
      exemptMembers: 0,
      secretaryName: '',
      reportAuthorLabel: '',
      recipients: '- Ban Xây dựng Đảng;\n- Lưu Đảng ủy.',
      propagandaSummary: '',
      achievements: '',
      limitations: '',
      recommendations: '',
      isActive: true,
    });
  };

  const handleSaveSchoolClick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolDraft || !schoolDraft.name.trim()) {
      onError('Vui lòng nhập tên Đảng bộ trường.');
      return;
    }
    setSavingSchool(true);
    try {
      const exists = !isNewSchool && persistedSchoolIds.has(schoolDraft.id);
      const savedId = await onSaveSchool(
        {
          ...schoolDraft,
          name: schoolDraft.name.trim(),
          reportAuthorLabel: schoolDraft.reportAuthorLabel.trim() || schoolDraft.name.trim(),
        },
        exists
      );
      setIsNewSchool(false);
      setSelectedSchoolId(savedId);
      onNotify(`Đã lưu cấu hình báo cáo cho ${schoolDraft.name.trim()}.`);
    } catch {
      onError('Không thể lưu cấu hình Đảng bộ trường. Vui lòng thử lại.');
    } finally {
      setSavingSchool(false);
    }
  };

  const handleStartNewBranch = () => {
    const parentSchool = visibleSchools.find((s) => s.id === selectedSchoolId);
    setIsNewBranch(true);
    setBranchDraft({
      id: `br_${Date.now()}`,
      schoolId: selectedSchoolId,
      name: '',
      reportNumber: `......-BC/CB${schoolBranches.length + 1}`,
      reportDay: parentSchool?.reportDay || '...',
      reportMonth: parentSchool?.reportMonth || '01',
      reportYear: parentSchool?.reportYear || '2027',
      totalMembers: 0,
      exemptMembers: 0,
      secretaryName: '',
      reportAuthorLabel: '',
      recipients: '- Đảng ủy trường;\n- Lưu Chi bộ.',
      propagandaSummary: '',
      achievements: '',
      limitations: '',
      recommendations: '',
      isActive: true,
    });
  };

  const handleSaveBranchClick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchDraft || !branchDraft.name.trim()) {
      onError('Vui lòng nhập tên Chi bộ.');
      return;
    }
    const parentSchool = visibleSchools.find((s) => s.id === branchDraft.schoolId);
    setSavingBranch(true);
    try {
      const exists = !isNewBranch && persistedBranchIds.has(branchDraft.id);
      const savedId = await onSaveBranch(
        {
          ...branchDraft,
          name: branchDraft.name.trim(),
          reportAuthorLabel:
            branchDraft.reportAuthorLabel.trim() ||
            `${branchDraft.name.trim()} – ${parentSchool?.name || ''}`.trim(),
        },
        exists
      );
      setIsNewBranch(false);
      setSelectedBranchId(savedId);
      onNotify(`Đã lưu cấu hình báo cáo riêng cho ${branchDraft.name.trim()}.`);
    } catch {
      onError('Không thể lưu cấu hình Chi bộ. Vui lòng thử lại.');
    } finally {
      setSavingBranch(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* SCHOOL / ĐẢNG ỦY CONFIGURATION (Visible to super_admin & school_admin) */}
      {(isSuper || isSchoolAdmin) && (
        <section className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5E0D8] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#8F1519]" />
              <div>
                <h2 className="text-base font-bold text-[#1C1917]">
                  Cấu hình Đảng bộ trường (Báo cáo Đảng ủy)
                </h2>
                <p className="text-xs text-[#57534E]">
                  Thiết lập thông tin chung, quân số, tên Bí thư và nội dung hiển thị trên báo cáo toàn Đảng bộ trường.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {visibleSchools.length > 0 && !isNewSchool && (
                <select
                  value={selectedSchoolId}
                  onChange={(e) => setSelectedSchoolId(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-[#D6D0C6] rounded-lg bg-white text-[#1C1917] max-w-[300px]"
                >
                  {visibleSchools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
              {isSuper && (
                <button
                  type="button"
                  onClick={handleStartNewSchool}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm trường / Đảng bộ</span>
                </button>
              )}
            </div>
          </div>

          {schoolDraft && (
            <form onSubmit={handleSaveSchoolClick} className="p-6 space-y-4">
              {isNewSchool && (
                <div className="flex items-center justify-between text-xs bg-[#FFFBEB] border border-[#F59E0B] text-[#92400E] px-3.5 py-2 rounded-lg">
                  <span>Đang thêm mới một đơn vị trường / Đảng bộ cơ sở.</span>
                  <button
                    type="button"
                    onClick={() => setIsNewSchool(false)}
                    className="underline font-semibold cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Tên Đảng bộ trường / Đơn vị *
                  </label>
                  <input
                    type="text"
                    required
                    value={schoolDraft.name}
                    onChange={(e) => setSchoolDraft((p) => (p ? { ...p, name: e.target.value } : p))}
                    placeholder="VD: ĐẢNG BỘ TRƯỜNG THCS NGUYỄN DU"
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Mã đơn vị
                  </label>
                  <input
                    type="text"
                    value={schoolDraft.code}
                    onChange={(e) => setSchoolDraft((p) => (p ? { ...p, code: e.target.value } : p))}
                    placeholder="VD: NK_BH"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Cấp ủy cấp trên
                  </label>
                  <input
                    type="text"
                    value={schoolDraft.higherCommitteeName}
                    onChange={(e) =>
                      setSchoolDraft((p) => (p ? { ...p, higherCommitteeName: e.target.value } : p))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Tiêu đề cơ quan báo cáo toàn trường
                  </label>
                  <input
                    type="text"
                    value={schoolDraft.reportHeaderTitle}
                    onChange={(e) =>
                      setSchoolDraft((p) => (p ? { ...p, reportHeaderTitle: e.target.value } : p))
                    }
                    placeholder="VD: ĐẢNG ỦY"
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Số báo cáo Đảng ủy
                  </label>
                  <input
                    type="text"
                    value={schoolDraft.reportNumber}
                    onChange={(e) =>
                      setSchoolDraft((p) => (p ? { ...p, reportNumber: e.target.value } : p))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Tỉnh / Thành phố
                  </label>
                  <input
                    type="text"
                    value={schoolDraft.provinceLocation}
                    onChange={(e) =>
                      setSchoolDraft((p) => (p ? { ...p, provinceLocation: e.target.value } : p))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Địa danh ký văn bản
                  </label>
                  <input
                    type="text"
                    value={schoolDraft.reportPlace}
                    onChange={(e) =>
                      setSchoolDraft((p) => (p ? { ...p, reportPlace: e.target.value } : p))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-[#1C1917] mb-1">Ngày</label>
                    <input
                      type="text"
                      value={schoolDraft.reportDay}
                      onChange={(e) =>
                        setSchoolDraft((p) => (p ? { ...p, reportDay: e.target.value } : p))
                      }
                      className="w-full px-2.5 py-2 text-sm border border-[#D6D0C6] rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1C1917] mb-1">Tháng</label>
                    <input
                      type="text"
                      value={schoolDraft.reportMonth}
                      onChange={(e) =>
                        setSchoolDraft((p) => (p ? { ...p, reportMonth: e.target.value } : p))
                      }
                      className="w-full px-2.5 py-2 text-sm border border-[#D6D0C6] rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1C1917] mb-1">Năm</label>
                    <input
                      type="text"
                      value={schoolDraft.reportYear}
                      onChange={(e) =>
                        setSchoolDraft((p) => (p ? { ...p, reportYear: e.target.value } : p))
                      }
                      className="w-full px-2.5 py-2 text-sm border border-[#D6D0C6] rounded-md"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Tổng số đảng viên toàn Đảng bộ (A.1)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={schoolDraft.totalMembers}
                    onChange={(e) =>
                      setSchoolDraft((p) =>
                        p ? { ...p, totalMembers: Number(e.target.value) || 0 } : p
                      )
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Số miễn học tập toàn Đảng bộ (A.3)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={schoolDraft.exemptMembers}
                    onChange={(e) =>
                      setSchoolDraft((p) =>
                        p ? { ...p, exemptMembers: Number(e.target.value) || 0 } : p
                      )
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() =>
                      setSchoolDraft((p) =>
                        p
                          ? {
                              ...p,
                              totalMembers: sumBranchMembers,
                              exemptMembers: sumBranchExempt,
                            }
                          : p
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#8F1519] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] rounded-md cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    <span>Cộng từ Chi bộ ({sumBranchMembers} / miễn {sumBranchExempt})</span>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Họ tên Bí thư Đảng ủy ký tên
                  </label>
                  <input
                    type="text"
                    value={schoolDraft.secretaryName}
                    onChange={(e) =>
                      setSchoolDraft((p) => (p ? { ...p, secretaryName: e.target.value } : p))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Tên đơn vị báo cáo (cuối báo cáo)
                  </label>
                  <input
                    type="text"
                    value={schoolDraft.reportAuthorLabel}
                    onChange={(e) =>
                      setSchoolDraft((p) => (p ? { ...p, reportAuthorLabel: e.target.value } : p))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Đánh giá tuyên truyền (Mục II.2)
                  </label>
                  <textarea
                    rows={2}
                    value={schoolDraft.propagandaSummary}
                    onChange={(e) =>
                      setSchoolDraft((p) => (p ? { ...p, propagandaSummary: e.target.value } : p))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    III.1. Kết quả đạt được (toàn Đảng bộ)
                  </label>
                  <textarea
                    rows={2}
                    value={schoolDraft.achievements}
                    onChange={(e) =>
                      setSchoolDraft((p) => (p ? { ...p, achievements: e.target.value } : p))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    III.2. Hạn chế, khó khăn (toàn Đảng bộ)
                  </label>
                  <textarea
                    rows={2}
                    value={schoolDraft.limitations}
                    onChange={(e) =>
                      setSchoolDraft((p) => (p ? { ...p, limitations: e.target.value } : p))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    III.3. Kiến nghị, đề xuất
                  </label>
                  <textarea
                    rows={2}
                    value={schoolDraft.recommendations}
                    onChange={(e) =>
                      setSchoolDraft((p) => (p ? { ...p, recommendations: e.target.value } : p))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Nơi nhận
                  </label>
                  <textarea
                    rows={2}
                    value={schoolDraft.recipients}
                    onChange={(e) =>
                      setSchoolDraft((p) => (p ? { ...p, recipients: e.target.value } : p))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#E5E0D8] flex flex-wrap items-center justify-between gap-3">
                <div>
                  {isSuper &&
                    !isNewSchool &&
                    schoolDraft.id !== DEFAULT_SCHOOL_ID &&
                    persistedSchoolIds.has(schoolDraft.id) && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await onDeleteSchool(schoolDraft.id);
                            onNotify('Đã xóa đơn vị trường.');
                          } catch {
                            onError('Không thể xóa đơn vị trường.');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa đơn vị trường</span>
                      </button>
                    )}
                </div>
                <button
                  type="submit"
                  disabled={savingSchool}
                  className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingSchool ? 'Đang lưu...' : 'Lưu cấu hình Đảng bộ trường'}</span>
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* BRANCH / CHI BỘ CONFIGURATION */}
      <section className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E0D8] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#8F1519]" />
            <div>
              <h2 className="text-base font-bold text-[#1C1917]">
                {isBranchAdmin
                  ? 'Cấu hình báo cáo Chi bộ của đồng chí'
                  : 'Cấu hình các Chi bộ trực thuộc'}
              </h2>
              <p className="text-xs text-[#57534E]">
                Mỗi Chi bộ có quân số đảng viên, số miễn học tập, tên Bí thư và nội dung báo cáo riêng để xuất số liệu chính xác.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isBranchAdmin && schoolBranches.length > 0 && !isNewBranch && (
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="px-3 py-1.5 text-xs border border-[#D6D0C6] rounded-lg bg-white text-[#1C1917]"
              >
                {schoolBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.totalMembers} ĐV)
                  </option>
                ))}
              </select>
            )}
            {(isSuper || isSchoolAdmin) && !isNewSchool && (
              <button
                type="button"
                onClick={handleStartNewBranch}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm Chi bộ</span>
              </button>
            )}
          </div>
        </div>

        {!branchDraft ? (
          <div className="p-8 text-center text-sm text-[#57534E]">
            Chưa có cấu hình Chi bộ nào cho đơn vị này. Nhấn <strong>Thêm Chi bộ</strong> để tạo mới.
          </div>
        ) : (
          <form onSubmit={handleSaveBranchClick} className="p-6 space-y-4">
            {isNewBranch && (
              <div className="flex items-center justify-between text-xs bg-[#FFFBEB] border border-[#F59E0B] text-[#92400E] px-3.5 py-2 rounded-lg">
                <span>Đang thêm Chi bộ mới cho trường đã chọn.</span>
                <button
                  type="button"
                  onClick={() => setIsNewBranch(false)}
                  className="underline font-semibold cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Tên Chi bộ *
                </label>
                <input
                  type="text"
                  required
                  value={branchDraft.name}
                  onChange={(e) => setBranchDraft((p) => (p ? { ...p, name: e.target.value } : p))}
                  placeholder="VD: Chi bộ 1"
                  className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Tổng số đảng viên Chi bộ (A.1)
                </label>
                <input
                  type="number"
                  min={0}
                  value={branchDraft.totalMembers}
                  onChange={(e) =>
                    setBranchDraft((p) =>
                      p ? { ...p, totalMembers: Number(e.target.value) || 0 } : p
                    )
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D6D0C6] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Số miễn học tập Chi bộ (A.3)
                </label>
                <input
                  type="number"
                  min={0}
                  value={branchDraft.exemptMembers}
                  onChange={(e) =>
                    setBranchDraft((p) =>
                      p ? { ...p, exemptMembers: Number(e.target.value) || 0 } : p
                    )
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D6D0C6] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Số báo cáo Chi bộ
                </label>
                <input
                  type="text"
                  value={branchDraft.reportNumber}
                  onChange={(e) =>
                    setBranchDraft((p) => (p ? { ...p, reportNumber: e.target.value } : p))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Họ tên Bí thư Chi bộ ký tên
                </label>
                <input
                  type="text"
                  value={branchDraft.secretaryName}
                  onChange={(e) =>
                    setBranchDraft((p) => (p ? { ...p, secretaryName: e.target.value } : p))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">Ngày</label>
                  <input
                    type="text"
                    value={branchDraft.reportDay}
                    onChange={(e) =>
                      setBranchDraft((p) => (p ? { ...p, reportDay: e.target.value } : p))
                    }
                    className="w-full px-2.5 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">Tháng</label>
                  <input
                    type="text"
                    value={branchDraft.reportMonth}
                    onChange={(e) =>
                      setBranchDraft((p) => (p ? { ...p, reportMonth: e.target.value } : p))
                    }
                    className="w-full px-2.5 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">Năm</label>
                  <input
                    type="text"
                    value={branchDraft.reportYear}
                    onChange={(e) =>
                      setBranchDraft((p) => (p ? { ...p, reportYear: e.target.value } : p))
                    }
                    className="w-full px-2.5 py-2 text-sm border border-[#D6D0C6] rounded-md"
                  />
                </div>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Tên đơn vị báo cáo (cuối báo cáo Chi bộ)
                </label>
                <input
                  type="text"
                  value={branchDraft.reportAuthorLabel}
                  onChange={(e) =>
                    setBranchDraft((p) => (p ? { ...p, reportAuthorLabel: e.target.value } : p))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Nội dung tuyên truyền của Chi bộ (Mục II.2)
                </label>
                <textarea
                  rows={2}
                  value={branchDraft.propagandaSummary}
                  onChange={(e) =>
                    setBranchDraft((p) => (p ? { ...p, propagandaSummary: e.target.value } : p))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  III.1. Kết quả đạt được của Chi bộ
                </label>
                <textarea
                  rows={2}
                  value={branchDraft.achievements}
                  onChange={(e) =>
                    setBranchDraft((p) => (p ? { ...p, achievements: e.target.value } : p))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  III.2. Hạn chế, khó khăn của Chi bộ
                </label>
                <textarea
                  rows={2}
                  value={branchDraft.limitations}
                  onChange={(e) =>
                    setBranchDraft((p) => (p ? { ...p, limitations: e.target.value } : p))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  III.3. Kiến nghị, đề xuất
                </label>
                <textarea
                  rows={2}
                  value={branchDraft.recommendations}
                  onChange={(e) =>
                    setBranchDraft((p) => (p ? { ...p, recommendations: e.target.value } : p))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Nơi nhận
                </label>
                <textarea
                  rows={2}
                  value={branchDraft.recipients}
                  onChange={(e) =>
                    setBranchDraft((p) => (p ? { ...p, recipients: e.target.value } : p))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#E5E0D8] flex flex-wrap items-center justify-between gap-3">
              <div>
                {(isSuper || isSchoolAdmin) &&
                  !isNewBranch &&
                  persistedBranchIds.has(branchDraft.id) && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await onDeleteBranch(branchDraft.id);
                          onNotify('Đã xóa cấu hình Chi bộ.');
                        } catch {
                          onError('Không thể xóa cấu hình Chi bộ.');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa Chi bộ</span>
                    </button>
                  )}
              </div>
              <button
                type="submit"
                disabled={savingBranch}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{savingBranch ? 'Đang lưu...' : 'Lưu cấu hình Chi bộ'}</span>
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
