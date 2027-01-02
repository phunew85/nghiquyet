import { KeyRound, Plus, Shield, Trash2, UserCheck, UserX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getAdminRoleLabel } from '../lib/orgUtils';
import {
  AdminAccount,
  AdminSession,
  DEFAULT_SCHOOL_ID,
  PartyBranchConfig,
  PartySchoolUnit,
} from '../types';

interface AdminAccountsPanelProps {
  adminSession: AdminSession;
  accounts: AdminAccount[];
  schools: PartySchoolUnit[];
  branches: PartyBranchConfig[];
  onSaveAccount: (
    account: Omit<AdminAccount, 'createdAt' | 'updatedAt' | 'passwordHash'> & {
      newPassword?: string;
      existingPasswordHash?: string;
    },
    isExisting: boolean
  ) => Promise<void>;
  onDeleteAccount: (accountId: string) => Promise<void>;
  onChangeMasterPassword: (newPwd: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminAccountsPanel({
  adminSession,
  accounts,
  schools,
  branches,
  onSaveAccount,
  onDeleteAccount,
  onChangeMasterPassword,
  onNotify,
  onError,
}: AdminAccountsPanelProps) {
  const isSuper = adminSession.role === 'super_admin';
  const isSchoolAdmin = adminSession.role === 'school_admin';

  // Self password change state
  const [selfPwd, setSelfPwd] = useState('');
  const [selfPwdConfirm, setSelfPwdConfirm] = useState('');
  const [savingSelfPwd, setSavingSelfPwd] = useState(false);

  // Create / edit scoped account form
  const availableSchools = isSuper
    ? schools
    : schools.filter((s) => s.id === adminSession.schoolId);

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<'school_admin' | 'branch_admin'>(
    isSuper ? 'school_admin' : 'branch_admin'
  );
  const [schoolId, setSchoolId] = useState(
    isSuper ? schools[0]?.id || DEFAULT_SCHOOL_ID : adminSession.schoolId
  );
  const [branchId, setBranchId] = useState('');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [resetTarget, setResetTarget] = useState<AdminAccount | null>(null);
  const [resetPwd, setResetPwd] = useState('');

  const schoolBranches = useMemo(
    () => branches.filter((b) => b.schoolId === schoolId),
    [branches, schoolId]
  );

  const visibleAccounts = useMemo(() => {
    if (isSuper) return accounts;
    if (isSchoolAdmin) {
      return accounts.filter(
        (a) => a.schoolId === adminSession.schoolId && a.role === 'branch_admin'
      );
    }
    return [];
  }, [accounts, isSuper, isSchoolAdmin, adminSession.schoolId]);

  const schoolNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of schools) m.set(s.id, s.name);
    return m;
  }, [schools]);

  const branchNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const b of branches) m.set(b.id, b.name);
    return m;
  }, [branches]);

  const handleSelfPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selfPwd.trim().length < 6) {
      onError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (selfPwd !== selfPwdConfirm) {
      onError('Xác nhận mật khẩu không khớp.');
      return;
    }
    setSavingSelfPwd(true);
    try {
      if (adminSession.isMaster) {
        await onChangeMasterPassword(selfPwd.trim());
      } else {
        const myAcc = accounts.find((a) => a.id === adminSession.accountId);
        if (!myAcc) throw new Error('ACCOUNT_NOT_FOUND');
        await onSaveAccount(
          {
            id: myAcc.id,
            username: myAcc.username,
            displayName: myAcc.displayName,
            role: myAcc.role,
            schoolId: myAcc.schoolId,
            branchId: myAcc.branchId,
            isActive: myAcc.isActive,
            newPassword: selfPwd.trim(),
            existingPasswordHash: myAcc.passwordHash,
          },
          true
        );
      }
      setSelfPwd('');
      setSelfPwdConfirm('');
      onNotify('Đã cập nhật mật khẩu đăng nhập thành công.');
    } catch {
      onError('Không thể cập nhật mật khẩu. Vui lòng thử lại.');
    } finally {
      setSavingSelfPwd(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUser = username.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,40}$/.test(cleanedUser)) {
      onError('Tên đăng nhập chỉ gồm chữ thường không dấu, số, dấu chấm/gạch ngang (3–40 ký tự).');
      return;
    }
    if (cleanedUser === 'admin') {
      onError('Không thể dùng tên đăng nhập "admin" vì đã dành riêng cho quản trị tổng.');
      return;
    }
    if (accounts.some((a) => a.username.toLowerCase() === cleanedUser)) {
      onError(`Tên đăng nhập "${cleanedUser}" đã tồn tại. Vui lòng chọn tên khác.`);
      return;
    }
    if (!displayName.trim()) {
      onError('Vui lòng nhập họ tên / chức danh hiển thị.');
      return;
    }
    if (password.trim().length < 6) {
      onError('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    const targetBranch = role === 'branch_admin' ? branchId || schoolBranches[0]?.id || '' : '';
    if (role === 'branch_admin' && !targetBranch) {
      onError('Vui lòng tạo ít nhất 1 Chi bộ trước khi cấp tài khoản Bí thư Chi bộ.');
      return;
    }
    setCreating(true);
    try {
      await onSaveAccount(
        {
          id: '',
          username: cleanedUser,
          displayName: displayName.trim(),
          role: isSuper ? role : 'branch_admin',
          schoolId: isSuper ? schoolId : adminSession.schoolId,
          branchId: targetBranch,
          isActive: true,
          newPassword: password.trim(),
        },
        false
      );
      setUsername('');
      setDisplayName('');
      setPassword('');
      onNotify(`Đã cấp tài khoản quản trị "${cleanedUser}".`);
    } catch {
      onError('Không thể tạo tài khoản quản trị. Vui lòng thử lại.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Create & Manage Scoped Accounts */}
      {(isSuper || isSchoolAdmin) && (
        <section className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5E0D8] bg-[#FAF8F5] flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#8F1519]" />
            <div>
              <h2 className="text-base font-bold text-[#1C1917]">
                Quản lý tài khoản Bí thư Đảng ủy trường & Bí thư Chi bộ
              </h2>
              <p className="text-xs text-[#57534E]">
                {isSuper
                  ? 'Cấp tài khoản quản trị riêng cho từng Bí thư Đảng ủy trường hoặc Bí thư Chi bộ.'
                  : 'Đồng chí được cấp, khóa/mở và đặt lại mật khẩu cho các tài khoản Bí thư Chi bộ trong trường mình.'}
              </p>
            </div>
          </div>

          <div className="p-6 space-y-6">
            <form
              onSubmit={handleCreateAccount}
              className="rounded-lg border border-[#E5E0D8] bg-[#FAF8F5]/70 p-4 space-y-4"
            >
              <div className="text-sm font-bold text-[#1C1917] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#8F1519]" />
                <span>Cấp tài khoản mới</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Tên đăng nhập *
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="vd: bithu.cb1"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Họ tên / Chức danh *
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="vd: Bí thư Chi bộ 1 - Nguyễn Văn A"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Mật khẩu ban đầu *
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Ít nhất 6 ký tự"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md"
                  />
                </div>

                {isSuper && (
                  <div>
                    <label className="block text-xs font-medium text-[#1C1917] mb-1">
                      Quyền quản trị
                    </label>
                    <select
                      value={role}
                      onChange={(e) =>
                        setRole(e.target.value as 'school_admin' | 'branch_admin')
                      }
                      className="w-full px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md"
                    >
                      <option value="school_admin">Bí thư Đảng ủy trường</option>
                      <option value="branch_admin">Bí thư Chi bộ</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Đơn vị trường / Đảng bộ
                  </label>
                  <select
                    value={schoolId}
                    disabled={!isSuper}
                    onChange={(e) => {
                      setSchoolId(e.target.value);
                      setBranchId('');
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md disabled:bg-[#F5F2ED]"
                  >
                    {availableSchools.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                {(role === 'branch_admin' || !isSuper) && (
                  <div>
                    <label className="block text-xs font-medium text-[#1C1917] mb-1">
                      Chi bộ được phân quyền *
                    </label>
                    <select
                      value={branchId || schoolBranches[0]?.id || ''}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md"
                    >
                      {schoolBranches.length === 0 ? (
                        <option value="">-- Chưa có Chi bộ --</option>
                      ) : (
                        schoolBranches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{creating ? 'Đang tạo...' : 'Cấp tài khoản'}</span>
                </button>
              </div>
            </form>

            {/* Account list */}
            <div className="overflow-x-auto border border-[#E5E0D8] rounded-lg">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#FAF8F5] text-left text-[#57534E] border-b border-[#E5E0D8]">
                    <th className="py-2.5 px-4 font-semibold">Tên đăng nhập</th>
                    <th className="py-2.5 px-4 font-semibold">Họ tên / Chức danh</th>
                    <th className="py-2.5 px-4 font-semibold">Quyền</th>
                    <th className="py-2.5 px-4 font-semibold">Phạm vi quản lý</th>
                    <th className="py-2.5 px-4 font-semibold">Trạng thái</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D8]">
                  {visibleAccounts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-[#78716C]">
                        Chưa có tài khoản cấp dưới nào được cấp.
                      </td>
                    </tr>
                  ) : (
                    visibleAccounts.map((acc) => (
                      <tr key={acc.id} className="hover:bg-[#FAF8F5]/60">
                        <td className="py-3 px-4 font-mono font-semibold text-[#1C1917]">
                          {acc.username}
                        </td>
                        <td className="py-3 px-4 text-[#1C1917]">{acc.displayName}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block px-2 py-0.5 rounded font-medium ${
                              acc.role === 'school_admin'
                                ? 'bg-[#FEF2F2] text-[#8F1519]'
                                : 'bg-[#EFF6FF] text-[#1E40AF]'
                            }`}
                          >
                            {getAdminRoleLabel(acc.role)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[#44403C]">
                          {schoolNameMap.get(acc.schoolId) || acc.schoolId}
                          {acc.role === 'branch_admin' && acc.branchId
                            ? ` · ${branchNameMap.get(acc.branchId) || acc.branchId}`
                            : ' (Toàn Đảng bộ)'}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-semibold ${
                              acc.isActive ? 'text-[#166534]' : 'text-[#991B1B]'
                            }`}
                          >
                            {acc.isActive ? 'Hoạt động' : 'Đã khóa'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget(acc);
                              setResetPwd('');
                            }}
                            className="px-2.5 py-1 border border-[#D6D0C6] bg-white hover:bg-[#F5F2ED] rounded text-[#1C1917] cursor-pointer"
                          >
                            Đặt lại MK
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await onSaveAccount(
                                  {
                                    id: acc.id,
                                    username: acc.username,
                                    displayName: acc.displayName,
                                    role: acc.role,
                                    schoolId: acc.schoolId,
                                    branchId: acc.branchId,
                                    isActive: !acc.isActive,
                                    existingPasswordHash: acc.passwordHash,
                                  },
                                  true
                                );
                                onNotify(
                                  !acc.isActive
                                    ? `Đã mở khóa tài khoản ${acc.username}.`
                                    : `Đã tạm khóa tài khoản ${acc.username}.`
                                );
                              } catch {
                                onError('Không thể cập nhật trạng thái tài khoản.');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#D6D0C6] bg-white hover:bg-[#F5F2ED] rounded text-[#44403C] cursor-pointer"
                          >
                            {acc.isActive ? (
                              <>
                                <UserX className="w-3 h-3" />
                                <span>Khóa</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3 h-3" />
                                <span>Mở</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await onDeleteAccount(acc.id);
                                onNotify(`Đã xóa tài khoản ${acc.username}.`);
                              } catch {
                                onError('Không thể xóa tài khoản.');
                              }
                            }}
                            className="p-1 text-[#991B1B] hover:bg-[#FEF2F2] rounded cursor-pointer align-middle"
                            title="Xóa tài khoản"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {resetTarget && (
              <div className="rounded-lg border border-[#F59E0B] bg-[#FFFBEB] p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="text-xs text-[#92400E] flex-1">
                  Đặt lại mật khẩu mới cho tài khoản <strong>{resetTarget.username}</strong>:
                </div>
                <input
                  type="password"
                  value={resetPwd}
                  onChange={(e) => setResetPwd(e.target.value)}
                  placeholder="Mật khẩu mới (>= 6 ký tự)"
                  className="px-3 py-1.5 text-xs bg-white border border-[#D6D0C6] rounded-md"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="px-3 py-1.5 text-xs bg-white border border-[#D6D0C6] rounded-md cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (resetPwd.trim().length < 6) {
                        onError('Mật khẩu mới phải có ít nhất 6 ký tự.');
                        return;
                      }
                      try {
                        await onSaveAccount(
                          {
                            id: resetTarget.id,
                            username: resetTarget.username,
                            displayName: resetTarget.displayName,
                            role: resetTarget.role,
                            schoolId: resetTarget.schoolId,
                            branchId: resetTarget.branchId,
                            isActive: resetTarget.isActive,
                            newPassword: resetPwd.trim(),
                            existingPasswordHash: resetTarget.passwordHash,
                          },
                          true
                        );
                        onNotify(`Đã đặt lại mật khẩu cho ${resetTarget.username}.`);
                        setResetTarget(null);
                        setResetPwd('');
                      } catch {
                        onError('Không thể đặt lại mật khẩu.');
                      }
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#8F1519] rounded-md cursor-pointer"
                  >
                    Lưu mật khẩu mới
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Own Password Change */}
      <form
        onSubmit={handleSelfPasswordSubmit}
        className="bg-white border border-[#E5E0D8] rounded-xl p-6 max-w-lg space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-5 h-5 text-[#8F1519]" />
          <h2 className="text-base font-bold text-[#1C1917]">
            {adminSession.isMaster
              ? 'Đổi mật khẩu quản trị tổng'
              : `Đổi mật khẩu tài khoản (${adminSession.username})`}
          </h2>
        </div>
        <p className="text-xs text-[#57534E] leading-relaxed">
          Khuyến nghị đổi mật khẩu mặc định để bảo đảm an toàn dữ liệu của đơn vị và Chi bộ.
        </p>

        <div>
          <label className="block text-xs font-medium text-[#1C1917] mb-1">Mật khẩu mới</label>
          <input
            type="password"
            value={selfPwd}
            onChange={(e) => setSelfPwd(e.target.value)}
            placeholder="Ít nhất 6 ký tự"
            className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
            required
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#1C1917] mb-1">
            Xác nhận mật khẩu mới
          </label>
          <input
            type="password"
            value={selfPwdConfirm}
            onChange={(e) => setSelfPwdConfirm(e.target.value)}
            placeholder="Nhập lại mật khẩu mới"
            className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
            required
          />
        </div>
        <button
          type="submit"
          disabled={savingSelfPwd}
          className="px-5 py-2.5 text-sm font-medium text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md cursor-pointer disabled:opacity-60"
        >
          {savingSelfPwd ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
        </button>
      </form>
    </div>
  );
}
