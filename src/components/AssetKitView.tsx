import React, { useState } from 'react';
import { Download, FolderArchive, Check, Copy, FileCode2 } from 'lucide-react';
import {
  DESIGN_TOKENS_JSON,
  downloadAssetKitZip,
  ESSENTIAL_ASSETS,
} from '../utils/assetKit';
import {
  downloadSeparatedCodeZip,
  SEPARATED_CODE_FILES,
  SeparatedCodeFile,
} from '../utils/separatedCodeKit';

interface AssetKitViewProps {
  isSuperAdmin: boolean;
}

export const AssetKitView: React.FC<AssetKitViewProps> = ({ isSuperAdmin }) => {
  const [downloadingAssets, setDownloadingAssets] = useState(false);
  const [downloadingCode, setDownloadingCode] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<'code' | 'assets'>('code');
  const [codeFolderFilter, setCodeFolderFilter] = useState<
    'all' | 'html' | 'css' | 'javascript' | 'backend' | 'springboot' | 'database' | 'assets'
  >('all');
  const [assetFolderFilter, setAssetFolderFilter] = useState<
    'all' | 'logos' | 'profile-icons' | 'ui-components'
  >('all');

  if (!isSuperAdmin) {
    return (
      <div className="bg-[#1C0D06]/40 backdrop-blur-md border border-[#FB923C]/35 text-white rounded-2xl p-8 max-w-xl mx-auto text-center space-y-2">
        <h2 className="font-display text-xl font-bold text-white">
          Super Admin Access Required
        </h2>
        <p className="text-sm text-slate-200">
          Code and Assets are restricted strictly to the Super Admin account.
        </p>
      </div>
    );
  }

  const handleDownloadAssets = async () => {
    setDownloadingAssets(true);
    try {
      await downloadAssetKitZip();
    } finally {
      setDownloadingAssets(false);
    }
  };

  const handleDownloadCode = async () => {
    setDownloadingCode(true);
    try {
      await downloadSeparatedCodeZip();
    } finally {
      setDownloadingCode(false);
    }
  };

  const handleDownloadTextFile = (filename: string, content: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyText = async (id: string, content: string) => {
    await navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const visibleAssets =
    assetFolderFilter === 'all'
      ? ESSENTIAL_ASSETS
      : ESSENTIAL_ASSETS.filter((a) => a.folder === assetFolderFilter);

  const visibleCodeFiles: SeparatedCodeFile[] =
    codeFolderFilter === 'all'
      ? SEPARATED_CODE_FILES
      : SEPARATED_CODE_FILES.filter((f) => f.folder === codeFolderFilter);

  return (
    <div className="space-y-6">
      {/* Top Download Banner */}
      <div className="bg-[#0A0F1A]/40 backdrop-blur-md border border-white/20 text-white rounded-2xl p-6 flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-xs font-semibold text-[#FB923C]">
            udsm-presence-separated-code.zip · html/ · css/ · javascript/ · backend/ · springboot/ · database/ · assets/
          </div>
          <h2 className="font-display text-2xl font-bold text-white">
            Separated Code Folders &amp; Essential Asset Kit
          </h2>
          <p className="text-sm text-slate-200 leading-relaxed">
            Download the complete source organized into separate <code>html/</code>, <code>css/</code>, <code>javascript/</code>, <code>backend/</code>, <code>springboot/</code>, <code>database/</code>, and <code>assets/</code> folders, or download the vector logos, profile icons, and UI elements bundle.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleDownloadCode}
            disabled={downloadingCode}
            className="min-h-[48px] px-5 py-3 rounded-lg bg-[#EA580C]/95 hover:bg-[#EA580C] text-white font-display font-semibold text-sm flex items-center gap-2.5 cursor-pointer"
          >
            <FileCode2 className="w-5 h-5" aria-hidden="true" />
            <span>
              {downloadingCode
                ? 'Packaging Code ZIP...'
                : 'Download HTML/CSS/JS Folder (.zip)'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownloadAssets}
            disabled={downloadingAssets}
            className="min-h-[48px] px-5 py-3 rounded-lg bg-[#0056D2]/90 hover:bg-[#0056D2] text-white font-display font-semibold text-sm flex items-center gap-2.5 cursor-pointer"
          >
            <FolderArchive className="w-5 h-5" aria-hidden="true" />
            <span>
              {downloadingAssets ? 'Packaging Assets...' : 'Download Asset Kit (.zip)'}
            </span>
          </button>

          <a
            href="/assets/aistudio/Attendance-verified_191847fe.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[48px] px-4 py-3 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white font-display font-semibold text-sm flex items-center gap-2"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Architecture Brief (PDF)</span>
          </a>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#0A0F1A]/35 backdrop-blur-md border border-white/20 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveMode('code')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeMode === 'code'
                ? 'bg-[#0056D2]/90 text-white'
                : 'text-slate-200 hover:bg-white/10 hover:text-white'
            }`}
          >
            Separated Code ({SEPARATED_CODE_FILES.length} files)
          </button>
          <button
            type="button"
            onClick={() => setActiveMode('assets')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeMode === 'assets'
                ? 'bg-[#0056D2]/90 text-white'
                : 'text-slate-200 hover:bg-white/10 hover:text-white'
            }`}
          >
            SVG Logos &amp; UI Assets ({ESSENTIAL_ASSETS.length})
          </button>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-200">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#0056D2] inline-block" />
            <span className="font-mono-tabular">{DESIGN_TOKENS_JSON.palette.primaryBlue}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#0A0F1A] border border-white/30 inline-block" />
            <span className="font-mono-tabular">{DESIGN_TOKENS_JSON.palette.primaryBlack}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#EA580C] inline-block" />
            <span className="font-mono-tabular">{DESIGN_TOKENS_JSON.palette.accentOrange}</span>
          </span>
        </div>
      </div>

      {activeMode === 'code' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0A0F1A]/35 backdrop-blur-md border border-white/20 rounded-xl w-fit">
            {(
              [
                { id: 'all', label: `All Folders (${SEPARATED_CODE_FILES.length})` },
                { id: 'html', label: 'html/' },
                { id: 'css', label: 'css/' },
                { id: 'javascript', label: 'javascript/' },
                { id: 'backend', label: 'backend/' },
                { id: 'springboot', label: 'springboot/' },
                { id: 'database', label: 'database/' },
                { id: 'assets', label: 'assets/' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCodeFolderFilter(tab.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  codeFolderFilter === tab.id
                    ? 'bg-[#0056D2]/90 text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleCodeFiles.map((file) => (
              <div
                key={file.id}
                className="bg-[#0A0F1A]/35 backdrop-blur-md rounded-2xl border border-white/20 p-5 flex flex-col justify-between gap-4 text-white"
              >
                <div className="space-y-2.5">
                  <div className="text-xs text-[#38BDF8] font-mono-tabular font-semibold">
                    {file.path}
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{file.description}</p>
                  <pre className="h-32 rounded-lg bg-[#0A0F1A]/65 border border-white/15 text-slate-200 p-3 text-[11px] leading-relaxed font-mono-tabular overflow-hidden whitespace-pre-wrap">
                    {file.content.slice(0, 320)}
                  </pre>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-white/15">
                  <button
                    type="button"
                    onClick={() => handleDownloadTextFile(file.filename, file.content)}
                    className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0056D2]/90 hover:bg-[#0056D2] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download {file.filename}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyText(file.id, file.content)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-white/25 bg-white/[0.06] hover:bg-white/15 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === file.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#34D399]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0A0F1A]/35 backdrop-blur-md border border-white/20 rounded-xl w-fit">
            {(
              [
                { id: 'all', label: `All Assets (${ESSENTIAL_ASSETS.length})` },
                { id: 'logos', label: 'logos/' },
                { id: 'profile-icons', label: 'profile-icons/' },
                { id: 'ui-components', label: 'ui-components/' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAssetFolderFilter(tab.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  assetFolderFilter === tab.id
                    ? 'bg-[#0056D2]/90 text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleAssets.map((asset) => (
              <div
                key={asset.id}
                className="bg-[#0A0F1A]/35 backdrop-blur-md rounded-2xl border border-white/20 p-5 flex flex-col justify-between gap-4 text-white"
              >
                <div className="space-y-3">
                  <div className="text-xs text-slate-300 font-mono-tabular">
                    {asset.folder}/{asset.filename}
                  </div>
                  <div
                    className="h-32 rounded-lg bg-white/90 border border-white/25 p-4 flex items-center justify-center overflow-hidden"
                    dangerouslySetInnerHTML={{ __html: asset.svg }}
                  />
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">{asset.title}</h3>
                    <p className="text-xs text-slate-200 mt-1 leading-relaxed">{asset.description}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-white/15">
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadTextFile(asset.filename, asset.svg, 'image/svg+xml;charset=utf-8')
                    }
                    className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0056D2]/90 hover:bg-[#0056D2] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>SVG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyText(asset.id, asset.svg)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-white/25 bg-white/[0.06] hover:bg-white/15 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === asset.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#34D399]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
