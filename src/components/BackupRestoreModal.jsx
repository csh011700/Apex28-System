import React, { useState, useMemo, useRef } from 'react';
import {
  Database,
  X,
  Download,
  Upload,
  Check,
  Copy,
  AlertCircle,
} from 'lucide-react';
import { getKstToday } from '../utils/constants';
import {
  buildBackupPayload,
  parseAndValidateBackupJson,
} from '../utils/progressEngine';

export default function BackupRestoreModal({ state, onClose, onRestoreState }) {
  const [mode, setMode] = useState('export'); // 'export' | 'import'
  const [copied, setCopied] = useState(false);
  const [downloadMsg, setDownloadMsg] = useState('');

  const [importText, setImportText] = useState('');
  const [importFileName, setImportFileName] = useState('');
  const [restoreSuccess, setRestoreSuccess] = useState(false);
  const fileInputRef = useRef(null);

  const backupJsonString = useMemo(
    () => JSON.stringify(buildBackupPayload(state), null, 2),
    [state]
  );

  const parsedPreview = useMemo(() => {
    if (!importText.trim()) return { valid: null, error: '', parsed: null };
    try {
      const res = parseAndValidateBackupJson(importText);
      return { valid: true, error: '', parsed: res };
    } catch (err) {
      return { valid: false, error: err.message || '백업 데이터 오류', parsed: null };
    }
  }, [importText]);

  const handleDownloadJson = () => {
    const fileName = `apex28_backup_${getKstToday()}.json`;
    try {
      const blob = new Blob([backupJsonString], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDownloadMsg(`${fileName} 파일 다운로드를 시작했습니다.`);
      setTimeout(() => setDownloadMsg(''), 3500);
    } catch {
      setDownloadMsg('브라우저에서 파일 다운로드가 제한되었습니다. 아래 백업 코드 복사를 이용해 주세요.');
    }
  };

  const handleCopyBackup = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(backupJsonString);
      } else {
        throw new Error('clipboard fallback');
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = backupJsonString;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleSelectFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    setRestoreSuccess(false);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setImportText(String(ev.target?.result || ''));
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleConfirmRestore = () => {
    if (!parsedPreview.valid || !parsedPreview.parsed) return;
    onRestoreState(parsedPreview.parsed.data);
    setRestoreSuccess(true);
    setTimeout(() => {
      onClose();
    }, 900);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* 헤더 */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">학습 데이터 백업 · 복원</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 탭 전환 */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setMode('export')}
              className={`h-8 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'export'
                  ? 'bg-white text-blue-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>백업하기 (내보내기)</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('import')}
              className={`h-8 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'import'
                  ? 'bg-white text-emerald-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>복원하기 (불러오기)</span>
            </button>
          </div>
        </div>

        {/* 본문 */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {mode === 'export' ? (
            <>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                <div className="font-semibold text-slate-800">현재 브라우저에 저장된 데이터 요약</div>
                <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                    과목 {state.subjects.length}개
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                    강좌 {state.courses.length}개
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-indigo-700">
                    교재 {state.textbooks.length}권
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-blue-700">
                    할 일 {state.studyTasks.length}건
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-emerald-700">
                    공부기록 {state.studySessions.length}건
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs"
                >
                  <Download className="w-4 h-4" />
                  <span>JSON 파일 다운로드</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyBackup}
                  className={`h-10 px-4 rounded-xl border font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    copied
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? '백업 코드 복사 완료!' : '백업 코드(텍스트) 복사'}</span>
                </button>
              </div>

              {downloadMsg && (
                <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-blue-800 font-medium">
                  {downloadMsg}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>백업 JSON 미리보기 (메모장·카톡 나에게 보내기로 보관 가능)</span>
                  <span className="font-mono">{Math.round(backupJsonString.length / 1024 * 10) / 10} KB</span>
                </div>
                <textarea
                  readOnly
                  value={backupJsonString}
                  onFocus={(e) => e.target.select()}
                  rows={6}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-600 focus:outline-none"
                />
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleSelectFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-11 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:border-emerald-500 hover:bg-emerald-50/40 text-slate-700 font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Upload className="w-4 h-4 text-emerald-600" />
                  <span>
                    {importFileName ? `선택된 파일: ${importFileName}` : '백업 파일(.json) 선택하기'}
                  </span>
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>또는 복사해 둔 백업 코드(JSON) 붙여넣기</span>
                  {importText && (
                    <button
                      type="button"
                      onClick={() => {
                        setImportText('');
                        setImportFileName('');
                        setRestoreSuccess(false);
                      }}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      입력 지우기
                    </button>
                  )}
                </div>
                <textarea
                  placeholder='{"app": "APEX28", ...} 형식의 백업 데이터를 여기에 붙여넣으세요.'
                  value={importText}
                  onChange={(e) => {
                    setImportText(e.target.value);
                    setRestoreSuccess(false);
                  }}
                  rows={5}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-mono text-[11px] text-slate-800 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {parsedPreview.valid === false && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-start gap-2 text-rose-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{parsedPreview.error}</span>
                </div>
              )}

              {parsedPreview.valid === true && parsedPreview.parsed && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-900">유효한 백업 데이터 확인됨</span>
                    {parsedPreview.parsed.exportedAt && (
                      <span className="font-mono text-[10.5px] text-emerald-700">
                        백업 시각: {parsedPreview.parsed.exportedAt}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-white text-slate-700">
                      과목 {parsedPreview.parsed.data.subjects.length}개
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white text-slate-700">
                      강좌 {parsedPreview.parsed.data.courses.length}개
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white text-indigo-700">
                      교재 {parsedPreview.parsed.data.textbooks.length}권
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white text-blue-700">
                      할 일 {parsedPreview.parsed.data.studyTasks.length}건
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white text-emerald-700">
                      공부기록 {parsedPreview.parsed.data.studySessions.length}건
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    복원을 실행하면 현재 브라우저의 학습 데이터가 위 백업 데이터로 교체됩니다.
                  </p>
                </div>
              )}

              {restoreSuccess && (
                <div className="rounded-xl bg-blue-600 text-white px-3.5 py-2.5 text-center font-semibold">
                  데이터 복원이 완료되었습니다!
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-4 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50"
                >
                  닫기
                </button>
                <button
                  type="button"
                  disabled={!parsedPreview.valid || restoreSuccess}
                  onClick={handleConfirmRestore}
                  className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>이 데이터로 복원하기</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}