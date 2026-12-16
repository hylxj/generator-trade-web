import React, { useEffect, useMemo, useState } from 'react';
import { Search, X, ImageIcon, Check, RefreshCw } from 'lucide-react';
import { fetchStudioLibraryImages, type StudioLibraryItem } from '../api';

interface Props {
  open: boolean;
  title?: string;
  onSelectDataUrl: (dataUrl: string, item: StudioLibraryItem) => void;
  onClose: () => void;
}

const PAGE_SIZE = 12;

async function thumbUrlToCompressedDataUrl(thumbUrl: string): Promise<string> {
  const res = await fetch(thumbUrl, { credentials: 'same-origin' });
  if (!res.ok) throw new Error('拉取素材缩略图失败');
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

export const LibraryImagePickerModal: React.FC<Props> = ({
  open,
  title = '从共享素材库带图挑选实拍图',
  onSelectDataUrl,
  onClose,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [folders, setFolders] = useState<string[]>([]);
  const [files, setFiles] = useState<StudioLibraryItem[]>([]);
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [pickingRel, setPickingRel] = useState('');
  const [zoomItem, setZoomItem] = useState<StudioLibraryItem | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchStudioLibraryImages();
      setFolders(data.folders);
      setFiles(data.files);
    } catch (err: any) {
      setError(err?.message || '读取共享素材库失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && files.length === 0 && !loading) {
      load();
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const terms = q ? q.split(/\s+/).filter(Boolean) : [];
    return files.filter((f) => {
      if (folder && f.folder !== folder) return false;
      if (terms.length) {
        const hay = `${f.name} ${f.folder} ${f.rel_path}`.toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
  }, [files, query, folder]);

  if (!open) return null;

  const shown = filtered.slice(0, visibleLimit);
  const remaining = filtered.length - shown.length;

  const handleChoose = async (item: StudioLibraryItem) => {
    setPickingRel(item.rel_path);
    try {
      // 直接复用 360px 轻量缩略图（约 15KB，已命中浏览器缓存，零额外出网流量，且完美兼容 PDF 打印与独立站发布）
      const dataUrl = await thumbUrlToCompressedDataUrl(item.thumb_url);
      onSelectDataUrl(dataUrl, item);
      onClose();
    } catch (err: any) {
      alert(err?.message || '选取图片失败');
    } finally {
      setPickingRel('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-blue-600" />
              {title}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              与视频工作台共用同一套高清实拍图库；省流按需加载（每次仅拉取 12 张约 15KB 缩略图），选中后自动适配报价单与独立站。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center gap-2 shrink-0">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleLimit(PAGE_SIZE);
              }}
              placeholder="搜机型或样式（如：静音箱、康明斯、上柴1200、玉柴、拖车、开架）"
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={folder}
            onChange={(e) => {
              setFolder(e.target.value);
              setVisibleLimit(PAGE_SIZE);
            }}
            className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white max-w-[260px]"
          >
            <option value="">全部图片目录 ({folders.length})</option>
            {folders.map((f) => (
              <option key={f} value={f}>
                {f.replace(/^图片素材\//, '')}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-1">
            已加载 {shown.length} / 匹配 {filtered.length} 张
          </span>
        </div>

        {zoomItem && (
          <div className="px-5 py-3 bg-slate-900 text-white flex flex-wrap sm:flex-nowrap items-center gap-4 shrink-0 border-b border-slate-700">
            <img
              src={zoomItem.thumb_url}
              alt={zoomItem.name}
              className="w-44 h-28 object-contain rounded-lg bg-black/50 border border-slate-700 shrink-0"
            />
            <div className="flex-1 min-w-0 space-y-1">
              <div className="text-sm font-semibold break-all">{zoomItem.name}</div>
              <div className="text-xs text-slate-300">
                {zoomItem.width}×{zoomItem.height} · 目录：{zoomItem.folder.replace(/^图片素材\//, '') || '根目录'}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={pickingRel === zoomItem.rel_path}
                  onClick={() => handleChoose(zoomItem)}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" /> 就用这张图
                </button>
                <button
                  type="button"
                  onClick={() => setZoomItem(null)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-slate-200 cursor-pointer"
                >
                  收起预览
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="py-14 text-center text-sm text-slate-400 inline-flex items-center justify-center w-full gap-2">
              <RefreshCw className="w-4 h-4 animate-spin" /> 正在读取共享素材库…
            </div>
          ) : error ? (
            <div className="py-12 text-center space-y-2">
              <div className="text-sm text-red-600">{error}</div>
              <button
                type="button"
                onClick={load}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                重试
              </button>
            </div>
          ) : shown.length === 0 ? (
            <div className="py-14 text-center text-sm text-slate-400">没有匹配的图片，试试换个关键词或目录。</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {shown.map((item) => {
                const busy = pickingRel === item.rel_path;
                return (
                  <div
                    key={item.rel_path}
                    onClick={() => !busy && handleChoose(item)}
                    className="rounded-xl border-2 border-slate-200 hover:border-blue-500 overflow-hidden bg-white cursor-pointer flex flex-col transition hover:shadow-md"
                  >
                    <div className="relative h-32 bg-slate-900 overflow-hidden shrink-0">
                      <img
                        src={item.thumb_url}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setZoomItem(zoomItem?.rel_path === item.rel_path ? null : item);
                        }}
                        className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-slate-900/80 hover:bg-blue-600 text-white text-[10px] font-medium cursor-pointer"
                      >
                        {zoomItem?.rel_path === item.rel_path ? '收起' : '大图'}
                      </button>
                      {busy && (
                        <div className="absolute inset-0 bg-slate-900/60 text-white text-xs flex items-center justify-center">
                          载入中…
                        </div>
                      )}
                    </div>
                    <div className="p-2 space-y-0.5">
                      <div className="text-xs font-semibold text-slate-800 line-clamp-2 leading-snug" title={item.name}>
                        {item.name}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {item.folder ? item.folder.replace(/^图片素材\//, '') : '根目录'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {remaining > 0 && (
            <div className="pt-4 pb-1 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((v) => v + PAGE_SIZE)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:border-blue-500 hover:text-blue-600 text-xs font-medium text-slate-700 cursor-pointer"
              >
                按需加载更多（再看 {Math.min(PAGE_SIZE, remaining)} 张 · 剩余 {remaining} 张）
              </button>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            取消
          </button>
        </div>
      </div>
    </div>
  );
};
