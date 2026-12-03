import React, { useState } from 'react';
import { Download, FolderArchive, Check, Copy } from 'lucide-react';
import {
  DESIGN_TOKENS_JSON,
  downloadAssetKitZip,
  ESSENTIAL_ASSETS,
} from '../utils/assetKit';

export const AssetKitView: React.FC = () => {
  const [downloading, setDownloading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [folderFilter, setFolderFilter] = useState<
    'all' | 'logos' | 'profile-icons' | 'ui-components'
  >('all');

  const handleDownloadAll = async () => {
    setDownloading(true);
    try {
      await downloadAssetKitZip();
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadSingle = (filename: string, svg: string) => {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopySvg = async (id: string, svg: string) => {
    await navigator.clipboard.writeText(svg);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const visibleAssets =
    folderFilter === 'all'
      ? ESSENTIAL_ASSETS
      : ESSENTIAL_ASSETS.filter((a) => a.folder === folderFilter);

  return (
    <div className="space-y-6">
      {/* Top Download Banner */}
      <div className="bg-[#0A0F1A] text-white rounded-xl p-6 flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-xs font-semibold text-[#EA580C]">
            udsm-presence-asset-kit.zip · Ready for Engineering &amp; Documentation
          </div>
          <h2 className="font-display text-2xl font-bold text-white">
            Downloadable Logos, Profile Icons &amp; UI Component Kit
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Includes vector logos, role-specific profile avatars (Student, Lecturer, Super Admin, Registrar), standardized Blue/Black/Orange UI elements, JSON design tokens, and a standalone HTML component sheet.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadAll}
          disabled={downloading}
          className="min-h-[48px] px-5 py-3 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white font-display font-semibold text-sm flex items-center gap-2.5 shrink-0 cursor-pointer"
        >
          <FolderArchive className="w-5 h-5" aria-hidden="true" />
          <span>{downloading ? 'Packaging ZIP Folder...' : 'Download Full Asset Folder (.zip)'}</span>
        </button>
      </div>

      {/* Folder Filter & Color Token Reference */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl">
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
              onClick={() => setFolderFilter(tab.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                folderFilter === tab.id
                  ? 'bg-[#0056D2] text-white'
                  : 'text-slate-600 hover:text-[#0A0F1A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#0056D2] inline-block" />
            <span className="font-mono-tabular">{DESIGN_TOKENS_JSON.palette.primaryBlue}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#0A0F1A] inline-block" />
            <span className="font-mono-tabular">{DESIGN_TOKENS_JSON.palette.primaryBlack}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#EA580C] inline-block" />
            <span className="font-mono-tabular">{DESIGN_TOKENS_JSON.palette.accentOrange}</span>
          </span>
        </div>
      </div>

      {/* Asset Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {visibleAssets.map((asset) => (
          <div
            key={asset.id}
            className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="text-xs text-slate-500 font-mono-tabular">
                {asset.folder}/{asset.filename}
              </div>
              <div
                className="h-32 rounded-lg bg-[#F6F8FB] border border-slate-200 p-4 flex items-center justify-center overflow-hidden"
                dangerouslySetInnerHTML={{ __html: asset.svg }}
              />
              <div>
                <h3 className="font-display text-sm font-bold text-[#0A0F1A]">{asset.title}</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{asset.description}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => handleDownloadSingle(asset.filename, asset.svg)}
                className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0A0F1A] hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>SVG</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopySvg(asset.id, asset.svg)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-[#0A0F1A] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedId === asset.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#0056D2]" />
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
  );
};
