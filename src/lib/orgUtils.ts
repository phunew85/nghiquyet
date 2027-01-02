import {
  AdminRole,
  DEFAULT_SCHOOL_ID,
  EvaluationSubmission,
  parseBranchList,
  PartyBranchConfig,
  PartySchoolUnit,
  ReportSettings,
} from '../types';

export function normalizeOrgText(text: string): string {
  return (text || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function slugifyOrgId(raw: string, fallback = 'unit'): string {
  const ascii = (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return ascii || fallback;
}

export function getAdminRoleLabel(role: AdminRole): string {
  switch (role) {
    case 'super_admin':
      return 'Quản trị hệ thống';
    case 'school_admin':
      return 'Bí thư Đảng ủy trường';
    case 'branch_admin':
      return 'Bí thư Chi bộ';
  }
}

export function buildDefaultSchoolFromSettings(settings: ReportSettings): PartySchoolUnit {
  return {
    id: DEFAULT_SCHOOL_ID,
    code: 'TRUONG_01',
    name:
      settings.parentCommitteeName?.trim() ||
      'ĐẢNG BỘ TRƯỜNG TIỂU HỌC VÀ THCS NGUYỄN KHUYẾN',
    higherCommitteeName: settings.higherCommitteeName?.trim() || 'ĐẢNG BỘ PHƯỜNG BUÔN HỒ',
    reportHeaderTitle: 'ĐẢNG ỦY',
    provinceLocation: settings.provinceLocation?.trim() || 'tỉnh Đắk Lắk',
    reportPlace: settings.reportPlace?.trim() || 'Buôn Hồ',
    reportNumber: settings.reportNumber?.trim() || '......-BC/ĐU',
    reportDay: settings.reportDay?.trim() || '...',
    reportMonth: settings.reportMonth?.trim() || '01',
    reportYear: settings.reportYear?.trim() || '2027',
    dispatchRef: settings.dispatchRef || '',
    planRef1: settings.planRef1 || '',
    planRef2: settings.planRef2 || '',
    studyBatchLabel: settings.studyBatchLabel || '',
    totalMembers: Number(settings.totalMembers) || 0,
    exemptMembers: Number(settings.exemptMembers) || 0,
    secretaryName: settings.secretaryName || '',
    reportAuthorLabel:
      settings.reportAuthorLabel ||
      settings.parentCommitteeName ||
      'Đảng bộ Trường Tiểu học và THCS Nguyễn Khuyến',
    recipients: settings.recipients || '- Ban Xây dựng Đảng;\n- Lưu Đảng ủy.',
    propagandaSummary: settings.propagandaSummary || '',
    achievements: settings.achievements || '',
    limitations: settings.limitations || '',
    recommendations: settings.recommendations || '',
    isActive: true,
  };
}

export function buildDefaultBranchesFromSettings(
  settings: ReportSettings,
  schoolId = DEFAULT_SCHOOL_ID
): PartyBranchConfig[] {
  const names = parseBranchList(settings);
  const schoolName =
    settings.parentCommitteeName?.trim() ||
    'ĐẢNG BỘ TRƯỜNG TIỂU HỌC VÀ THCS NGUYỄN KHUYẾN';

  return names.map((name, idx) => ({
    id: `default_br_${slugifyOrgId(name, `cb_${idx + 1}`)}`,
    schoolId,
    name: name.trim(),
    reportNumber: names.length === 1 ? settings.reportNumber || '......-BC/CB' : `......-BC/CB${idx + 1}`,
    reportDay: settings.reportDay || '...',
    reportMonth: settings.reportMonth || '01',
    reportYear: settings.reportYear || '2027',
    // When only 1 branch exists in legacy settings, inherit its count directly.
    // When multiple branches exist, leave 0 so admin sets each branch's real count accurately.
    totalMembers: names.length === 1 ? Number(settings.totalMembers) || 0 : 0,
    exemptMembers: names.length === 1 ? Number(settings.exemptMembers) || 0 : 0,
    secretaryName: names.length === 1 ? settings.secretaryName || '' : '',
    reportAuthorLabel: `${name.trim()} – ${schoolName}`,
    recipients: settings.recipients || '- Đảng ủy trường;\n- Lưu Chi bộ.',
    propagandaSummary: names.length === 1 ? settings.propagandaSummary || '' : '',
    achievements: names.length === 1 ? settings.achievements || '' : '',
    limitations: names.length === 1 ? settings.limitations || '' : '',
    recommendations: names.length === 1 ? settings.recommendations || '' : '',
    isActive: true,
  }));
}

export function resolveSubmissionSchoolId(sub: EvaluationSubmission): string {
  return (sub.schoolId || '').trim() || DEFAULT_SCHOOL_ID;
}

export function submissionMatchesSchool(
  sub: EvaluationSubmission,
  schoolId: string
): boolean {
  return resolveSubmissionSchoolId(sub) === (schoolId || DEFAULT_SCHOOL_ID);
}

export function submissionMatchesBranch(
  sub: EvaluationSubmission,
  branch: PartyBranchConfig,
  schoolId?: string
): boolean {
  const targetSchoolId = schoolId || branch.schoolId || DEFAULT_SCHOOL_ID;
  if (!submissionMatchesSchool(sub, targetSchoolId)) return false;
  if (sub.branchId && sub.branchId.trim() === branch.id) return true;
  if (sub.branchId && sub.branchId.trim() && sub.branchId.trim() !== branch.id) return false;
  return normalizeOrgText(sub.partyCell || '') === normalizeOrgText(branch.name);
}

export function buildEffectiveReportSettings(
  baseSettings: ReportSettings,
  school: PartySchoolUnit,
  branch: PartyBranchConfig | null,
  schoolBranches: PartyBranchConfig[] = []
): ReportSettings {
  if (branch) {
    return {
      ...baseSettings,
      higherCommitteeName: school.higherCommitteeName || baseSettings.higherCommitteeName,
      parentCommitteeName: school.name || baseSettings.parentCommitteeName,
      branchName: branch.name.toUpperCase(),
      provinceLocation: school.provinceLocation || baseSettings.provinceLocation,
      reportPlace: school.reportPlace || baseSettings.reportPlace,
      reportNumber: branch.reportNumber || school.reportNumber || '......-BC/CB',
      reportDay: branch.reportDay || school.reportDay || baseSettings.reportDay,
      reportMonth: branch.reportMonth || school.reportMonth || baseSettings.reportMonth,
      reportYear: branch.reportYear || school.reportYear || baseSettings.reportYear,
      dispatchRef: school.dispatchRef || baseSettings.dispatchRef,
      planRef1: school.planRef1 || baseSettings.planRef1,
      planRef2: school.planRef2 || baseSettings.planRef2,
      studyBatchLabel: school.studyBatchLabel || baseSettings.studyBatchLabel,
      // Strictly branch's own counts & narratives — never leak school totals!
      totalMembers: Number(branch.totalMembers) || 0,
      exemptMembers: Number(branch.exemptMembers) || 0,
      secretaryName: branch.secretaryName || '',
      reportAuthorLabel: branch.reportAuthorLabel || `${branch.name} – ${school.name}`,
      recipients: branch.recipients || '- Đảng ủy trường;\n- Lưu Chi bộ.',
      propagandaSummary: branch.propagandaSummary || '',
      achievements: branch.achievements || '',
      limitations: branch.limitations || '',
      recommendations: branch.recommendations || '',
    };
  }

  // Whole-school Đảng ủy report: auto-sum branches if school totalMembers is 0
  const sumMembers = schoolBranches.reduce((acc, b) => acc + (Number(b.totalMembers) || 0), 0);
  const sumExempt = schoolBranches.reduce((acc, b) => acc + (Number(b.exemptMembers) || 0), 0);
  const totalMembers =
    Number(school.totalMembers) > 0 ? Number(school.totalMembers) : sumMembers;
  const exemptMembers =
    Number(school.exemptMembers) > 0 ? Number(school.exemptMembers) : sumExempt;

  return {
    ...baseSettings,
    higherCommitteeName: school.higherCommitteeName || baseSettings.higherCommitteeName,
    parentCommitteeName: school.name || baseSettings.parentCommitteeName,
    branchName: (school.reportHeaderTitle || 'ĐẢNG ỦY').toUpperCase(),
    provinceLocation: school.provinceLocation || baseSettings.provinceLocation,
    reportPlace: school.reportPlace || baseSettings.reportPlace,
    reportNumber: school.reportNumber || baseSettings.reportNumber || '......-BC/ĐU',
    reportDay: school.reportDay || baseSettings.reportDay,
    reportMonth: school.reportMonth || baseSettings.reportMonth,
    reportYear: school.reportYear || baseSettings.reportYear,
    dispatchRef: school.dispatchRef || baseSettings.dispatchRef,
    planRef1: school.planRef1 || baseSettings.planRef1,
    planRef2: school.planRef2 || baseSettings.planRef2,
    studyBatchLabel: school.studyBatchLabel || baseSettings.studyBatchLabel,
    totalMembers,
    exemptMembers,
    secretaryName: school.secretaryName || '',
    reportAuthorLabel: school.reportAuthorLabel || school.name,
    recipients: school.recipients || '- Ban Xây dựng Đảng;\n- Lưu Đảng ủy.',
    propagandaSummary: school.propagandaSummary || '',
    achievements: school.achievements || '',
    limitations: school.limitations || '',
    recommendations: school.recommendations || '',
  };
}
