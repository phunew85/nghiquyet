import { Lock, LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { formatBranchTitle, ReportSettings } from '../types';
import { PartyFlag } from './PartyEmblem';

export type AppView = 'exam' | 'mine' | 'admin' | 'print';

interface TopBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  settings: ReportSettings;
  isAdminUnlocked: boolean;
  mySubmissionReturned?: boolean;
  onRequestAdminLogin: () => void;
  onAdminLogout: () => void;
}

export function TopBar({
  activeView,
  onChangeView,
  settings,
  isAdminUnlocked,
  mySubmissionReturned = false,
  onRequestAdminLogin,
  onAdminLogout,
}: TopBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { id: AppView; label: string; locked?: boolean }[] = [
    { id: 'exam', label: 'Làm bài thi' },
    { id: 'mine', label: 'Phiếu của tôi' },
    { id: 'admin', label: 'Thống kê & Chấm điểm', locked: !isAdminUnlocked },
    { id: 'print', label: 'In biểu mẫu', locked: !isAdminUnlocked },
  ];

  const handleSelect = (id: AppView) => {
    onChangeView(id);
    setMobileOpen(false);
  };

  const todayStr = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date());

  const shortBranch = formatBranchTitle(settings.branchName);

  return (
    <div className="no-print">
      {/* Level 1: Slim authoritative micro-bar */}
      <div className="bg-[#4B070A] text-[#FDE68A]/90 border-b border-[#D4AF37]/30">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-8 flex items-center justify-between gap-4 text-[11px] tracking-[0.04em]">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="font-semibold uppercase text-[#FDE68A]">
              Đảng Cộng sản Việt Nam
            </span>
            {settings.higherCommitteeName && (
              <>
                <span aria-hidden="true" className="text-[#D4AF37]/60">
                  ·
                </span>
                <span className="truncate text-[#F5EFE6]/90 uppercase">
                  {settings.higherCommitteeName}
                </span>
              </>
            )}
          </div>
          <div className="hidden sm:flex items-center gap-2 text-[#F5EFE6]/80 shrink-0 capitalize">
            <span>{todayStr}</span>
            <span aria-hidden="true" className="text-[#D4AF37]/60">
              ·
            </span>
            <span className="normal-case">{settings.provinceLocation || 'tỉnh Đắk Lắk'}</span>
          </div>
        </div>
      </div>

      {/* Level 2: Ceremonial institutional masthead */}
      <div className="relative bg-[#6E0B0F] text-white border-b-2 border-[#D4AF37] overflow-hidden">
        {/* Background artwork layer with graceful Đông Sơn drum & lotus motif */}
        <img
          src="/src/assets/images/party_banner_bg_1798714716871.jpg"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-right opacity-95"
        />

        {/* Measured gradient scrim ensuring sharp WCAG AA legibility + top gold trim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#4B0508]/88 via-[#6E0B0F]/55 to-[#3D0407]/35 border-t-[2px] border-[#FDE047]"
        />

        {/* Main banner content container */}
        <div
          className="relative max-w-[1280px] mx-auto px-4 sm:px-6 py-7 sm:py-9 lg:py-10"
          style={{ fontFamily: 'var(--font-roboto)' }}
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="flex items-center gap-4 sm:gap-6 min-w-0">
              {/* Party Flag inside crisp double-accent gold frame */}
              <div className="shrink-0 p-1.5 bg-[#460508]/85 border border-[#EAB308]/85 rounded-[4px] shadow-[0_6px_22px_rgba(0,0,0,0.42)]">
                <div className="border border-[#FDE68A]/40 p-[1px] rounded-[2px]">
                  <PartyFlag className="w-[68px] h-[45px] sm:w-[92px] sm:h-[61px] block" />
                </div>
              </div>

              {/* Vertical architectural separator */}
              <div
                aria-hidden="true"
                className="hidden sm:block w-px h-[72px] shrink-0 bg-gradient-to-b from-transparent via-[#FDE68A]/70 to-transparent"
              />

              <div className="min-w-0">
                <h1 className="text-[18px] sm:text-[24px] lg:text-[28px] font-bold tracking-[0.015em] text-white leading-[1.22] uppercase text-balance drop-shadow-[0_2px_4px_rgba(0,0,0,0.38)]">
                  {settings.parentCommitteeName}
                </h1>

                {/* Subtle executive gold accent divider */}
                <div
                  aria-hidden="true"
                  className="w-24 sm:w-32 h-[2px] bg-gradient-to-r from-[#FDE047] via-[#D4AF37] to-transparent my-2.5"
                />

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="text-[13px] sm:text-[15px] font-bold tracking-[0.1em] text-[#FDE047] uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
                    {settings.branchName}
                  </span>
                  <span aria-hidden="true" className="hidden sm:inline text-[#FDE68A]/65">
                    |
                  </span>
                  <span className="text-[12.5px] sm:text-[13.5px] font-normal text-[#FEF3C7]/95 leading-snug drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]">
                    Cổng thi trắc nghiệm, đánh giá nhận thức và tổng hợp báo cáo văn bản của Đảng
                  </span>
                </div>
              </div>
            </div>

            {/* Right refined institutional event block */}
            <div className="hidden lg:flex flex-col items-end text-right shrink-0 bg-[#3B0407]/55 backdrop-blur-[2px] border border-[#D4AF37]/50 px-5 py-3.5 rounded-[4px] shadow-[0_4px_16px_rgba(0,0,0,0.22)]">
              <div className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-[#FDE68A]">
                Kỳ kiểm tra, đánh giá
              </div>
              <div className="text-[15px] font-bold text-white mt-1 max-w-[260px] leading-snug">
                {settings.studyBatchLabel || 'Đợt học tập ngày 24/12/2026'}
              </div>
              <div className="text-[12px] font-normal text-[#FECACA] mt-1 tabular-nums">
                {settings.reportPlace} · Năm {settings.reportYear || '2027'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Level 3: Slim sticky 3-zone navigation strip (mobile sticky height = 48px < 15%) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#DED8CE] shadow-[0_1px_3px_rgba(28,25,23,0.04)]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand mark */}
          <button
            type="button"
            onClick={() => handleSelect('exam')}
            className="text-sm font-bold tracking-tight text-[#8F1519] whitespace-nowrap shrink-0 cursor-pointer max-w-[200px] truncate focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8F1519]"
          >
            {shortBranch}
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Điều hướng chính">
            {navItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`relative py-1 inline-flex items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive ? 'text-[#8F1519]' : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {item.locked && <Lock className="w-3.5 h-3.5 text-[#A8A29E]" />}
                  <span>{item.label}</span>
                  {item.id === 'mine' && mySubmissionReturned && (
                    <span
                      title="Phiếu bị trả lại, cần bổ sung và nộp lại"
                      className="w-2 h-2 rounded-full bg-[#B45309] shrink-0"
                    />
                  )}
                  {isActive && (
                    <span className="absolute left-0 right-0 -bottom-[10px] h-[2px] bg-[#8F1519]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            {isAdminUnlocked ? (
              <button
                type="button"
                onClick={onAdminLogout}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#166534] bg-[#F0FDF4] hover:bg-[#DCFCE7] border border-[#BBF7D0] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Quản trị</span>
                <LogOut className="w-3.5 h-3.5 shrink-0 ml-1 text-[#15803D]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestAdminLogin}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Quản trị</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Mở thực đơn"
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-md text-[#1C1917] hover:bg-[#F5F2ED] cursor-pointer"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="md:hidden border-t border-[#E5E0D8] bg-white px-4 py-3 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`flex w-full items-center gap-2 text-left px-3 py-2.5 rounded-md text-sm font-medium ${
                  activeView === item.id
                    ? 'bg-[#FEF2F2] text-[#8F1519]'
                    : 'text-[#44403C] hover:bg-[#F5F2ED]'
                }`}
              >
                {item.locked && <Lock className="w-3.5 h-3.5 text-[#A8A29E]" />}
                <span>{item.label}</span>
                {item.id === 'mine' && mySubmissionReturned && (
                  <span
                    title="Phiếu bị trả lại, cần bổ sung và nộp lại"
                    className="w-2 h-2 rounded-full bg-[#B45309] shrink-0"
                  />
                )}
              </button>
            ))}
            <div className="pt-2 mt-2 border-t border-[#E5E0D8]">
              {isAdminUnlocked ? (
                <button
                  type="button"
                  onClick={() => {
                    onAdminLogout();
                    setMobileOpen(false);
                  }}
                  className="w-full py-2.5 text-sm font-medium text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-md"
                >
                  Đăng xuất quản trị
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onRequestAdminLogin();
                    setMobileOpen(false);
                  }}
                  className="w-full py-2.5 text-sm font-medium text-white bg-[#8F1519] rounded-md"
                >
                  Đăng nhập quản trị
                </button>
              )}
            </div>
          </div>
        )}
      </header>
    </div>
  );
}
