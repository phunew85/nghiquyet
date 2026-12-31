/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AdminPasswordModal } from './components/AdminPasswordModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamView } from './components/ExamView';
import { Footer } from './components/Footer';
import { MySubmissionView } from './components/MySubmissionView';
import { PrintCenterView, PrintDocType } from './components/PrintCenterView';
import { AppView, TopBar } from './components/TopBar';
import {
  createPaperSubmission,
  fetchAllSubmissionsAdmin,
  fetchReportSettings,
  fetchSubmissionById,
  GradeUpdateInput,
  OnlineSubmissionInput,
  removeSubmission,
  returnSubmission,
  savePublicSubmission,
  saveReportSettings,
  saveSubmissionGrade,
} from './lib/firestoreService';
import { DEFAULT_REPORT_SETTINGS, EvaluationSubmission, ReportSettings } from './types';

const MY_SUB_ID_KEY = 'cb1_nk_my_submission_id_v1';
const ADMIN_SESSION_KEY = 'cb1_nk_admin_unlocked_v1';

function MainApp() {
  const [activeView, setActiveView] = useState<AppView>('exam');
  const [settings, setSettings] = useState<ReportSettings>(DEFAULT_REPORT_SETTINGS);

  // Member's own submission (tracked locally by submission ID — no login required)
  const [mySubId, setMySubId] = useState<string>(() => {
    try {
      return localStorage.getItem(MY_SUB_ID_KEY) || '';
    } catch {
      return '';
    }
  });
  const [mySubmission, setMySubmission] = useState<EvaluationSubmission | null>(null);
  const [myLoading, setMyLoading] = useState(false);

  // Admin password-protected state
  const [isAdminUnlocked, setIsAdminUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [pendingViewAfterLogin, setPendingViewAfterLogin] = useState<AppView | null>(null);
  const [allSubmissions, setAllSubmissions] = useState<EvaluationSubmission[]>([]);
  const [adminLoadError, setAdminLoadError] = useState<string | null>(null);

  // Print target shortcuts
  const [printDocType, setPrintDocType] = useState<PrintDocType>('evaluation');
  const [printSubId, setPrintSubId] = useState<string | null>(null);

  // Load shared unit/report settings on mount (public read)
  useEffect(() => {
    fetchReportSettings().then((s) => setSettings(s));
  }, []);

  // Load member's own submission if ID exists
  const refreshMySubmission = useCallback(async (id: string) => {
    if (!id) {
      setMySubmission(null);
      return;
    }
    setMyLoading(true);
    try {
      const sub = await fetchSubmissionById(id);
      setMySubmission(sub);
      if (!sub) {
        try {
          localStorage.removeItem(MY_SUB_ID_KEY);
        } catch {
          // ignore
        }
        setMySubId('');
      }
    } finally {
      setMyLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mySubId) refreshMySubmission(mySubId);
  }, [mySubId, refreshMySubmission]);

  // Load all submissions when admin is unlocked
  const refreshAdminData = useCallback(async () => {
    if (!isAdminUnlocked) return;
    setAdminLoadError(null);
    try {
      const [list, freshSettings] = await Promise.all([
        fetchAllSubmissionsAdmin(),
        fetchReportSettings(),
      ]);
      setAllSubmissions(list);
      setSettings(freshSettings);
    } catch (error) {
      setAdminLoadError(
        error instanceof Error
          ? 'Không thể tải danh sách bài thi từ cơ sở dữ liệu. Vui lòng thử lại.'
          : 'Không thể tải dữ liệu quản trị.'
      );
    }
  }, [isAdminUnlocked]);

  useEffect(() => {
    if (isAdminUnlocked) {
      void refreshAdminData();
    }
  }, [isAdminUnlocked, refreshAdminData]);

  // Sync HTML document title with configured unit
  useEffect(() => {
    document.title = `Thi Trắc Nghiệm & Báo Cáo · ${settings.branchName}`;
  }, [settings.branchName]);

  const navigateTo = (view: AppView) => {
    if ((view === 'admin' || view === 'print') && !isAdminUnlocked) {
      setPendingViewAfterLogin(view);
      setShowAdminModal(true);
      return;
    }
    setActiveView(view);
  };

  const handleAdminUnlockSuccess = () => {
    setIsAdminUnlocked(true);
    try {
      sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    setShowAdminModal(false);
    if (pendingViewAfterLogin) {
      setActiveView(pendingViewAfterLogin);
      setPendingViewAfterLogin(null);
    }
  };

  const handleAdminLogout = () => {
    setIsAdminUnlocked(false);
    try {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
    setAllSubmissions([]);
    if (activeView === 'admin' || activeView === 'print') {
      setActiveView('exam');
    }
  };

  const handlePublicSubmit = async (input: OnlineSubmissionInput) => {
    const savedId = await savePublicSubmission(
      mySubId,
      input,
      Boolean(mySubmission),
      mySubmission?.status === 'returned'
    );
    setMySubId(savedId);
    try {
      localStorage.setItem(MY_SUB_ID_KEY, savedId);
    } catch {
      // ignore
    }
    await refreshMySubmission(savedId);
    if (isAdminUnlocked) await refreshAdminData();
  };

  const handleStartNew = () => {
    setMySubId('');
    setMySubmission(null);
    try {
      localStorage.removeItem(MY_SUB_ID_KEY);
    } catch {
      // ignore
    }
    setActiveView('exam');
  };

  const handleSaveGrade = async (submissionId: string, grade: GradeUpdateInput) => {
    await saveSubmissionGrade(submissionId, grade);
    await refreshAdminData();
    if (submissionId === mySubId) await refreshMySubmission(submissionId);
  };

  const handleReturnSubmission = async (
    submissionId: string,
    reason: string,
    currentReturnCount = 0
  ) => {
    await returnSubmission(submissionId, reason, currentReturnCount);
    await refreshAdminData();
    if (submissionId === mySubId) await refreshMySubmission(submissionId);
  };

  const handleCreatePaper = async (input: OnlineSubmissionInput & { isExempt?: boolean }) => {
    await createPaperSubmission(input);
    await refreshAdminData();
  };

  const handleDeleteSubmission = async (submissionId: string) => {
    await removeSubmission(submissionId);
    await refreshAdminData();
    if (submissionId === mySubId) {
      setMySubId('');
      setMySubmission(null);
    }
  };

  const handleSaveSettings = async (next: ReportSettings) => {
    await saveReportSettings(next);
    setSettings(next);
  };

  return (
    <div className="print-app-shell min-h-screen flex flex-col bg-[#FAF8F5] text-[#1C1917]">
      <TopBar
        activeView={activeView}
        onChangeView={navigateTo}
        settings={settings}
        isAdminUnlocked={isAdminUnlocked}
        mySubmissionReturned={mySubmission?.status === 'returned'}
        onRequestAdminLogin={() => {
          setPendingViewAfterLogin('admin');
          setShowAdminModal(true);
        }}
        onAdminLogout={handleAdminLogout}
      />

      <main className="print-main flex-1">
        {activeView === 'exam' && (
          <ExamView
            settings={settings}
            existingSubmission={mySubmission}
            onSubmit={handlePublicSubmit}
            onStartNew={handleStartNew}
            onGoMine={() => setActiveView('mine')}
          />
        )}

        {activeView === 'mine' && (
          <MySubmissionView
            settings={settings}
            submission={mySubmission}
            loading={myLoading}
            onEdit={() => setActiveView('exam')}
            onStartNew={handleStartNew}
            onRequestAdminPrint={() => {
              if (mySubmission) {
                setPrintDocType('evaluation');
                setPrintSubId(mySubmission.id);
              }
              navigateTo('print');
            }}
          />
        )}

        {(activeView === 'admin' || activeView === 'print') && isAdminUnlocked && adminLoadError && (
          <div className="max-w-5xl mx-auto px-4 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <span>{adminLoadError}</span>
              <button
                type="button"
                onClick={() => void refreshAdminData()}
                className="px-3 py-1.5 rounded border border-red-300 bg-white font-medium text-red-800 hover:bg-red-100"
              >
                Thử lại
              </button>
            </div>
          </div>
        )}

        {activeView === 'admin' && isAdminUnlocked && (
          <AdminDashboardView
            submissions={allSubmissions}
            settings={settings}
            onSaveGrade={handleSaveGrade}
            onReturnSubmission={handleReturnSubmission}
            onCreatePaper={handleCreatePaper}
            onDeleteSubmission={handleDeleteSubmission}
            onSaveSettings={handleSaveSettings}
            onPrintSubmission={(id) => {
              setPrintDocType('evaluation');
              setPrintSubId(id);
              setActiveView('print');
            }}
            onGoPrintReport={() => {
              setPrintDocType('report');
              setActiveView('print');
            }}
            onGoPrintRoster={() => {
              setPrintDocType('roster');
              setActiveView('print');
            }}
          />
        )}

        {activeView === 'print' && isAdminUnlocked && (
          <PrintCenterView
            submissions={allSubmissions}
            settings={settings}
            initialDocType={printDocType}
            initialSubmissionId={printSubId}
          />
        )}
      </main>

      <Footer
        settings={settings}
        onChangeView={navigateTo}
        isAdminUnlocked={isAdminUnlocked}
      />

      {showAdminModal && (
        <AdminPasswordModal
          storedHash={settings.adminPasswordHash}
          onSuccess={handleAdminUnlockSuccess}
          onClose={() => {
            setShowAdminModal(false);
            setPendingViewAfterLogin(null);
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
