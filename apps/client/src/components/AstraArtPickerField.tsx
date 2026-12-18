import { useEffect, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { Image as ImageIcon, Search, Upload, X } from 'lucide-react';

interface AstraArtPickerFieldProps {
  label: string;
  value?: string;
  onChange: (url: string) => void;
  onUploadFile: (file: File) => Promise<string | null>;
}

const PAGE_SIZE = 48;

export function AstraArtPickerField({
  label,
  value,
  onChange,
  onUploadFile,
}: AstraArtPickerFieldProps) {
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Array<{ name: string; url: string }>>([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadGallery = async (searchText: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/astra/art-library?q=${encodeURIComponent(searchText.trim())}`
      );
      if (res.ok) {
        const data = (await res.json()) as { items?: Array<{ name: string; url: string }> };
        setItems(data.items ?? []);
        setVisibleCount(PAGE_SIZE);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (galleryOpen) {
      void loadGallery(query);
    }
  }, [galleryOpen]);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await onUploadFile(file);
      if (url) onChange(url);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const visibleItems = items.slice(0, visibleCount);

  const galleryModal =
    galleryOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
            onClick={() => setGalleryOpen(false)}
          >
            <div
              className="grimoire-dialog w-full max-w-4xl h-[82vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="grimoire-dialog-header px-4 py-3 flex items-center justify-between gap-2 shrink-0">
                <h4 className="font-display text-xs uppercase tracking-[0.16em] text-[#FFFDF7]">
                  Galeri Artwork Literary Board ({items.length} tersedia)
                </h4>
                <button
                  type="button"
                  onClick={() => setGalleryOpen(false)}
                  className="p-1 text-[#EFE6D5]/70 hover:text-[#FFFDF7] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 border-b border-[#A6834B]/20 bg-[#141313] flex gap-2 shrink-0">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#C9A66B] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void loadGallery(query);
                      }
                    }}
                    placeholder="Cari nama file artwork..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-sm bg-[#181514] border border-[#A6834B]/30 text-xs text-[#FFFDF7]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void loadGallery(query)}
                  className="wax-seal-btn px-3.5 py-1.5 text-[10px] font-display uppercase tracking-wider cursor-pointer"
                >
                  Cari
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-4">
                {loading ? (
                  <div className="py-12 text-center font-quill italic text-sm text-[#EFE6D5]/60">
                    Memuat koleksi artwork...
                  </div>
                ) : items.length === 0 ? (
                  <div className="py-12 text-center font-quill italic text-sm text-[#EFE6D5]/60">
                    Tidak ada artwork ditemukan.
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                      {visibleItems.map((item) => (
                        <button
                          key={item.url}
                          type="button"
                          onClick={() => {
                            onChange(item.url);
                            setGalleryOpen(false);
                          }}
                          className={`group flex flex-col rounded-sm border overflow-hidden bg-[#141313] text-left cursor-pointer transition ${
                            value === item.url
                              ? 'border-[#C9A66B] ring-1 ring-[#C9A66B]'
                              : 'border-[#A6834B]/25 hover:border-[#C9A66B]'
                          }`}
                        >
                          <div className="w-full h-32 sm:h-36 overflow-hidden bg-black shrink-0">
                            <img
                              src={item.url}
                              alt={item.name}
                              loading="lazy"
                              className="w-full h-full object-cover object-top group-hover:scale-105 transition"
                            />
                          </div>
                          <div className="px-2 py-1.5 text-[10px] font-mono truncate text-[#EFE6D5]/80 bg-[#181514] border-t border-[#A6834B]/15">
                            {item.name}
                          </div>
                        </button>
                      ))}
                    </div>

                    {visibleCount < items.length && (
                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                          className="px-4 py-2 rounded-sm border border-[#A6834B]/45 bg-[#181514] hover:border-[#C9A66B] font-display text-[10px] uppercase tracking-wider text-[#C9A66B] cursor-pointer"
                        >
                          Muat {Math.min(PAGE_SIZE, items.length - visibleCount)} Gambar Lagi ({visibleItems.length}/{items.length})
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="space-y-1.5">
      <div className="text-[10px] font-display uppercase tracking-wider text-[#C9A66B]">
        {label}
      </div>
      <div className="flex items-center gap-2.5">
        <div className="w-12 h-12 rounded-sm border border-[#A6834B]/40 bg-[#141313] overflow-hidden shrink-0 flex items-center justify-center">
          {value ? (
            <img src={value} alt={label} className="w-full h-full object-cover" />
          ) : (
            <ImageIcon className="w-5 h-5 text-[#A6834B]/50" />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          <input
            type="text"
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder="/uploads/art/... atau URL gambar"
            className="w-full px-2 py-1 rounded-sm bg-[#141313] border border-[#A6834B]/30 focus:border-[#C9A66B] outline-none text-[11px] font-mono text-[#FFFDF7]"
          />
          <div className="flex flex-wrap gap-1.5">
            <label className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border border-[#A6834B]/35 bg-[#181514] hover:border-[#C9A66B] text-[10px] font-display uppercase tracking-wider text-[#FFFDF7] cursor-pointer">
              <Upload className="w-3 h-3 text-[#C9A66B]" />
              {uploading ? 'Mengunggah...' : 'Upload'}
              <input type="file" accept="image/*" onChange={handleFile} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() => setGalleryOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border border-[#A6834B]/35 bg-[#181514] hover:border-[#C9A66B] text-[10px] font-display uppercase tracking-wider text-[#C9A66B] cursor-pointer"
            >
              <ImageIcon className="w-3 h-3" />
              Galeri Art
            </button>
            {value && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border border-[#7E2422]/60 bg-[#181514] text-[10px] font-display uppercase text-[#E06D6B] cursor-pointer"
              >
                <X className="w-3 h-3" />
                Hapus
              </button>
            )}
          </div>
        </div>
      </div>

      {galleryModal}
    </div>
  );
}
