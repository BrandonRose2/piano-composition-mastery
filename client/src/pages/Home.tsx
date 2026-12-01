/**
 * La Campanella — Piano Mastery Portal
 * Home page: drag-and-drop upload + composition library
 * Design: Nocturne (Dark Velvet Recital Hall)
 */

import { useState, useCallback, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Music, Upload, BookOpen, ChevronRight, Loader2, AlertCircle, CheckCircle2, Clock, Trash2, Youtube, ExternalLink, LogOut, User, Search, FileText, X, Download, Import, Link, Sparkles, ArrowRight, Check, Globe, FolderOpen, Archive, Library, Timer, Info } from "lucide-react";
import { ComposerFolderLibrary } from "@/components/ComposerFolderLibrary";
import Metronome from "@/components/Metronome";
import { useAuth } from "@/_core/hooks/useAuth";
import JSZip from "jszip";

// ── Asset URLs ────────────────────────────────────────────────────────────────
const HERO_BG = "https://d2xsxph8kpxj0f.cloudfront.net/310519663449376037/iyZgf5CgymBq6EtTfh66yp/hero_bg-DDCWpXMzKGFmMUM3oU8SpS.webp";
const LOGO_TREBLE = "https://d2xsxph8kpxj0f.cloudfront.net/310519663449376037/iyZgf5CgymBq6EtTfh66yp/logo_treble-Ys7HU4Ydwkc3JS4KPHV5db.webp";

// ── Sheet Music Search ───────────────────────────────────────────────────
// Platform definitions for streaming links
const STREAMING_PLATFORMS = [
  {
    name: "Spotify",
    color: "#1DB954",
    bg: "oklch(0.42_0.14_145/0.15)",
    border: "oklch(0.42_0.14_145/0.35)",
    textColor: "oklch(0.72_0.14_145)",
    getUrl: (q: string) => `https://open.spotify.com/search/${encodeURIComponent(q)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/>
      </svg>
    ),
  },
  {
    name: "Apple Music",
    color: "#FC3C44",
    bg: "oklch(0.45_0.20_20/0.15)",
    border: "oklch(0.45_0.20_20/0.35)",
    textColor: "oklch(0.72_0.18_20)",
    getUrl: (q: string) => `https://music.apple.com/search?term=${encodeURIComponent(q)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M23.994 6.124a9.23 9.23 0 00-.24-2.19c-.317-1.31-1.062-2.31-2.18-3.043a5.022 5.022 0 00-1.877-.726 10.496 10.496 0 00-1.564-.15c-.04-.003-.083-.01-.124-.013H5.986c-.152.01-.303.017-.455.026C4.786.07 4.043.15 3.34.428 2.004.958 1.04 1.88.475 3.208a5.485 5.485 0 00-.36 1.548c-.06.625-.068 1.252-.078 1.878v9.908c.01.59.013 1.18.06 1.77.124 1.51.73 2.777 1.896 3.758a5.04 5.04 0 002.207.99c.65.12 1.308.148 1.966.15h9.99c.658-.002 1.316-.03 1.966-.15a5.04 5.04 0 002.207-.99c1.166-.98 1.772-2.248 1.896-3.758.047-.59.05-1.18.06-1.77V6.634c0-.17-.003-.34-.008-.51zM12 17.5a5.5 5.5 0 110-11 5.5 5.5 0 010 11zm5.75-9.875a1.375 1.375 0 110-2.75 1.375 1.375 0 010 2.75zM12 8a4 4 0 100 8 4 4 0 000-8z"/>
      </svg>
    ),
  },
  {
    name: "YouTube Music",
    color: "#FF0000",
    bg: "oklch(0.45_0.22_25/0.15)",
    border: "oklch(0.45_0.22_25/0.35)",
    textColor: "oklch(0.68_0.20_25)",
    getUrl: (q: string) => `https://music.youtube.com/search?q=${encodeURIComponent(q)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M12 0C5.376 0 0 5.376 0 12s5.376 12 12 12 12-5.376 12-12S18.624 0 12 0zm0 19.104c-3.924 0-7.104-3.18-7.104-7.104S8.076 4.896 12 4.896s7.104 3.18 7.104 7.104-3.18 7.104-7.104 7.104zm0-13.332c-3.432 0-6.228 2.796-6.228 6.228S8.568 18.228 12 18.228s6.228-2.796 6.228-6.228S15.432 5.772 12 5.772zM9.684 15.54V8.46L15.816 12l-6.132 3.54z"/>
      </svg>
    ),
  },
  {
    name: "SoundCloud",
    color: "#FF5500",
    bg: "oklch(0.48_0.18_40/0.15)",
    border: "oklch(0.48_0.18_40/0.35)",
    textColor: "oklch(0.72_0.16_40)",
    getUrl: (q: string) => `https://soundcloud.com/search?q=${encodeURIComponent(q)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M1.175 12.225c-.015.065-.025.13-.025.2s.01.135.025.2l.65 4.125-.65 4.125c-.015.065-.025.13-.025.2s.01.135.025.2c.075.35.375.6.75.6s.675-.25.75-.6l.75-4.525-.75-4.525c-.075-.35-.375-.6-.75-.6s-.675.25-.75.6zm3.025-.35c-.025.075-.025.15-.025.225s0 .15.025.225l.525 4.25-.525 4.25c-.025.075-.025.15-.025.225s0 .15.025.225c.075.375.4.65.8.65s.725-.275.8-.65l.6-4.7-.6-4.7c-.075-.375-.4-.65-.8-.65s-.725.275-.8.65zm3.1-.525c-.025.075-.025.15-.025.225s0 .15.025.225l.45 4.775-.45 4.775c-.025.075-.025.15-.025.225s0 .15.025.225c.075.4.425.7.85.7s.775-.3.85-.7l.525-5-.525-5c-.075-.4-.425-.7-.85-.7s-.775.3-.85.7zm3.15-.5c-.025.075-.025.15-.025.225s0 .15.025.225l.375 5.275-.375 5.275c-.025.075-.025.15-.025.225s0 .15.025.225c.075.425.45.75.9.75s.825-.325.9-.75l.425-5.5-.425-5.5c-.075-.425-.45-.75-.9-.75s-.825.325-.9.75zM18 7.5c-.55 0-1.075.1-1.575.275C16.15 5.1 13.85 3 11.1 3c-.7 0-1.375.15-1.975.4-.225.1-.275.225-.275.35v13.5c0 .15.1.275.25.3H18c1.65 0 3-1.35 3-3s-1.35-3-3-3z"/>
      </svg>
    ),
  },
  {
    name: "Tidal",
    color: "#00FFFF",
    bg: "oklch(0.75_0.10_195/0.10)",
    border: "oklch(0.75_0.10_195/0.25)",
    textColor: "oklch(0.72_0.08_195)",
    getUrl: (q: string) => `https://tidal.com/search?q=${encodeURIComponent(q)}`,
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M12.012 3.992L8.008 7.996 4.004 3.992 0 7.996l4.004 4.004 4.004-4.004 4.004 4.004 4.004-4.004zM8.008 16.004l4.004-4.004 4.004 4.004L20.02 12l-4.004-4.004-4.004 4.004L8.008 7.996 4.004 12z"/>
      </svg>
    ),
  },
];

// ── Import from URL dialog ────────────────────────────────────────────────────
function ImportFromUrlDialog({
  imslpTitle,
  imslpPageUrl,
  onClose,
  onImported,
}: {
  imslpTitle: string;
  imslpPageUrl: string;
  onClose: () => void;
  onImported: (id: number, title: string) => void;
}) {
  const [pdfUrl, setPdfUrl] = useState("");
  const [titleHint, setTitleHint] = useState(imslpTitle);
  const [, navigate] = useLocation();

  const importMutation = trpc.sheetMusicImport.importFromUrl.useMutation({
    onSuccess: (data) => {
      toast.success(`"${data.title}" added to your library! AI analysis is running…`);
      onImported(data.id, data.title);
      onClose();
      navigate(`/composition/${data.id}`);
    },
    onError: (err) => {
      toast.error(`Import failed: ${err.message}`);
    },
  });

  const handleImport = (e: React.FormEvent) => {
    e.preventDefault();
    const url = pdfUrl.trim();
    if (!url) return;
    importMutation.mutate({ pdfUrl: url, titleHint: titleHint.trim() });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div
        className="relative w-full max-w-lg nocturne-card p-6 rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between mb-5">
          <div>
            <h3 className="font-['Playfair_Display'] font-bold text-[oklch(0.88_0.01_85)] text-lg">
              Import to Library
            </h3>
            <p className="text-xs text-[oklch(0.68_0.012_265)] mt-1">
              Paste the direct PDF download URL from IMSLP
            </p>
          </div>
          <button onClick={onClose} className="text-[oklch(0.40_0.012_265)] hover:text-[oklch(0.65_0.015_265)] transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* IMSLP link helper */}
        <div className="mb-4 p-3 rounded-lg bg-[oklch(0.78_0.12_85/0.08)] border border-[oklch(0.78_0.12_85/0.20)]">
          <p className="text-[0.65rem] font-mono text-[oklch(0.78_0.12_85)] uppercase tracking-wider mb-1">How to get the PDF URL</p>
          <ol className="text-xs text-[oklch(0.72_0.015_265)] space-y-1 list-decimal list-inside">
            <li>Open the IMSLP page for this piece</li>
            <li>Click any score entry to expand it</li>
            <li>Right-click the PDF download button → "Copy link address"</li>
            <li>Paste the URL below</li>
          </ol>
          <a
            href={imslpPageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 mt-2 text-[0.65rem] font-mono text-[oklch(0.78_0.12_85)] hover:underline"
          >
            <ExternalLink size={10} /> Open "{imslpTitle}" on IMSLP
          </a>
        </div>

        <form onSubmit={handleImport} className="space-y-3">
          {/* Title field */}
          <div>
            <label className="block text-[0.65rem] font-mono text-[oklch(0.68_0.012_265)] uppercase tracking-wider mb-1">
              Composition Title
            </label>
            <input
              type="text"
              value={titleHint}
              onChange={(e) => setTitleHint(e.target.value)}
              placeholder="e.g. Chopin Ballade No. 1 in G minor"
              className="w-full px-3 py-2.5 rounded-lg bg-[oklch(0.16_0.018_265)] border border-[oklch(0.26_0.016_265)] text-[oklch(0.88_0.01_85)] placeholder-[oklch(0.35_0.010_265)] text-sm focus:outline-none focus:border-[oklch(0.78_0.12_85/0.6)] transition-all"
            />
          </div>

          {/* PDF URL field */}
          <div>
            <label className="block text-[0.65rem] font-mono text-[oklch(0.68_0.012_265)] uppercase tracking-wider mb-1">
              Direct PDF URL <span className="text-[oklch(0.78_0.12_85)]">(required)</span>
            </label>
            <input
              type="url"
              value={pdfUrl}
              onChange={(e) => setPdfUrl(e.target.value)}
              placeholder="https://imslp.org/images/…/file.pdf"
              className="w-full px-3 py-2.5 rounded-lg bg-[oklch(0.16_0.018_265)] border border-[oklch(0.26_0.016_265)] text-[oklch(0.88_0.01_85)] placeholder-[oklch(0.35_0.010_265)] text-sm focus:outline-none focus:border-[oklch(0.78_0.12_85/0.6)] transition-all font-mono text-xs"
              required
            />
          </div>

          <button
            type="submit"
            disabled={!pdfUrl.trim() || importMutation.isPending}
            className="w-full py-3 rounded-xl bg-[oklch(0.78_0.12_85)] text-[oklch(0.12_0.018_265)] font-mono font-bold text-sm uppercase tracking-wider hover:bg-[oklch(0.85_0.10_85)] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
          >
            {importMutation.isPending ? (
              <><Loader2 size={16} className="animate-spin" /> Importing & Analyzing…</>
            ) : (
              <><Download size={16} /> Import to Library</>  
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

function SheetMusicSearch() {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"scores" | "streaming">("scores");
  const [importDialog, setImportDialog] = useState<{ title: string; pageUrl: string } | null>(null);

  const { data: results = [], isFetching } = trpc.sheetMusic.search.useQuery(
    { query: submitted },
    { enabled: submitted.length > 0 }
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSubmitted(q);
    setOpen(true);
  };

  const handleClear = () => {
    setQuery("");
    setSubmitted("");
    setOpen(false);
  };

  return (
    <div className="mb-16">
      {/* Section header */}
      <div className="flex items-center gap-3 mb-6">
        <span className="text-[oklch(0.78_0.12_85)]">♪</span>
        <div className="flex-1 h-px bg-gradient-to-r from-[oklch(0.78_0.12_85/0.4)] to-transparent" />
        <p className="font-mono text-[0.6rem] text-[oklch(0.78_0.12_85)] uppercase tracking-[0.25em]">Find Music & Sheet Music</p>
        <div className="flex-1 h-px bg-gradient-to-l from-[oklch(0.78_0.12_85/0.4)] to-transparent" />
        <span className="text-[oklch(0.78_0.12_85)]">♪</span>
      </div>

      {/* Search bar */}
      <form onSubmit={handleSearch} className="relative">
        <div className="relative flex items-center">
          <Search size={16} className="absolute left-4 text-[oklch(0.68_0.012_265)] pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any piano composition or composer… e.g. Chopin Ballade No. 1"
            className="w-full pl-10 pr-28 py-3.5 rounded-xl bg-[oklch(0.16_0.018_265)] border border-[oklch(0.26_0.016_265)] text-[oklch(0.88_0.01_85)] placeholder-[oklch(0.40_0.012_265)] text-sm focus:outline-none focus:border-[oklch(0.78_0.12_85/0.6)] focus:ring-1 focus:ring-[oklch(0.78_0.12_85/0.3)] transition-all"
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute right-[5.5rem] text-[oklch(0.40_0.012_265)] hover:text-[oklch(0.65_0.015_265)] transition-colors"
            >
              <X size={14} />
            </button>
          )}
          <button
            type="submit"
            disabled={!query.trim() || isFetching}
            className="absolute right-2 px-4 py-2 rounded-lg bg-[oklch(0.78_0.12_85)] text-[oklch(0.12_0.018_265)] text-xs font-mono font-bold uppercase tracking-wider hover:bg-[oklch(0.85_0.10_85)] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-1.5"
          >
            {isFetching ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />}
            Search
          </button>
        </div>
      </form>

      {/* Results panel */}
      {open && submitted && (
        <div className="mt-5">
          {/* Tab switcher */}
          <div className="flex gap-1 mb-4 p-1 rounded-lg bg-[oklch(0.14_0.016_265)] border border-[oklch(0.22_0.014_265)] w-fit">
            <button
              onClick={() => setActiveTab("scores")}
              className={`px-4 py-1.5 rounded-md text-xs font-mono uppercase tracking-wider transition-all ${
                activeTab === "scores"
                  ? "bg-[oklch(0.78_0.12_85)] text-[oklch(0.12_0.018_265)] font-bold"
                  : "text-[oklch(0.68_0.012_265)] hover:text-[oklch(0.70_0.012_265)]"
              }`}
            >
              📄 Sheet Music
            </button>
            <button
              onClick={() => setActiveTab("streaming")}
              className={`px-4 py-1.5 rounded-md text-xs font-mono uppercase tracking-wider transition-all ${
                activeTab === "streaming"
                  ? "bg-[oklch(0.78_0.12_85)] text-[oklch(0.12_0.018_265)] font-bold"
                  : "text-[oklch(0.68_0.012_265)] hover:text-[oklch(0.70_0.012_265)]"
              }`}
            >
              🎵 Stream
            </button>
          </div>

          {/* Sheet music tab */}
          {activeTab === "scores" && (
            isFetching ? (
              <div className="nocturne-card p-8 text-center">
                <Loader2 size={24} className="text-[oklch(0.78_0.12_85)] animate-spin mx-auto mb-3" />
                <p className="text-sm text-[oklch(0.72_0.015_265)]">Searching IMSLP for "{submitted}"…</p>
              </div>
            ) : results.length === 0 ? (
              <div className="nocturne-card p-8 text-center border-dashed">
                <FileText size={28} className="text-[oklch(0.35_0.010_265)] mx-auto mb-3" />
                <p className="text-sm text-[oklch(0.72_0.015_265)]">No results found for "{submitted}" on IMSLP.</p>
                <p className="text-xs text-[oklch(0.38_0.010_265)] mt-1">Try a different spelling or search by composer name only.</p>
              </div>
            ) : (
              <div className="grid gap-2">
                <p className="text-[0.65rem] font-mono text-[oklch(0.68_0.012_265)] uppercase tracking-wider mb-1">
                  {results.length} result{results.length !== 1 ? "s" : ""} from IMSLP — free PDF download
                </p>
                {results.map((r, i) => (
                  <div
                    key={i}
                    className="nocturne-card p-4 flex items-start gap-4 hover:border-[oklch(0.78_0.12_85/0.50)] hover:bg-[oklch(0.17_0.016_265)] transition-all duration-150 group/result"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[oklch(0.78_0.12_85/0.10)] border border-[oklch(0.78_0.12_85/0.20)] flex items-center justify-center shrink-0 mt-0.5">
                      <FileText size={14} className="text-[oklch(0.78_0.12_85)]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-['Playfair_Display'] font-semibold text-[oklch(0.88_0.01_85)] text-sm truncate group-hover/result:text-[oklch(0.78_0.12_85)] transition-colors">
                        {r.title}
                      </p>
                      {r.snippet && (
                        <p className="text-xs text-[oklch(0.68_0.012_265)] line-clamp-2 leading-relaxed mt-0.5">
                          {r.snippet}
                        </p>
                      )}
                      <div className="flex items-center gap-3 mt-2">
                        <a
                          href={r.pageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[0.6rem] font-mono text-[oklch(0.78_0.12_85/0.7)] flex items-center gap-1 hover:text-[oklch(0.78_0.12_85)] transition-colors"
                        >
                          <ExternalLink size={9} /> Open on IMSLP
                        </a>
                        <button
                          onClick={() => setImportDialog({ title: r.title, pageUrl: r.pageUrl })}
                          className="text-[0.6rem] font-mono font-bold text-[oklch(0.78_0.12_85)] uppercase tracking-wider flex items-center gap-1 px-2 py-1 rounded-md bg-[oklch(0.78_0.12_85/0.12)] border border-[oklch(0.78_0.12_85/0.25)] hover:bg-[oklch(0.78_0.12_85/0.22)] transition-all"
                        >
                          <Download size={9} /> Import to Library
                        </button>
                      </div>
                    </div>
                    <ExternalLink size={14} className="text-[oklch(0.35_0.010_265)] group-hover/result:text-[oklch(0.78_0.12_85)] transition-colors shrink-0 mt-1" />
                  </div>
                ))}
              </div>
            )
          )}

          {/* Streaming tab */}
          {activeTab === "streaming" && (
            <div>
              <p className="text-[0.65rem] font-mono text-[oklch(0.68_0.012_265)] uppercase tracking-wider mb-3">
                Listen to "{submitted}" on your platform
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {STREAMING_PLATFORMS.map((platform) => (
                  <a
                    key={platform.name}
                    href={platform.getUrl(submitted)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="nocturne-card p-4 flex items-center gap-3 hover:scale-[1.02] transition-all duration-150 group/platform"
                    style={{
                      background: `${platform.bg}`,
                      borderColor: `${platform.border}`,
                    }}
                  >
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                      style={{ color: platform.textColor, background: `${platform.bg}`, border: `1px solid ${platform.border}` }}
                    >
                      {platform.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-mono font-bold text-xs" style={{ color: platform.textColor }}>
                        {platform.name}
                      </p>
                      <p className="text-[0.6rem] text-[oklch(0.40_0.010_265)] mt-0.5">Search &amp; stream</p>
                    </div>
                    <ExternalLink size={12} className="text-[oklch(0.35_0.010_265)] group-hover/platform:opacity-100 opacity-50 transition-opacity shrink-0" />
                  </a>
                ))}
              </div>
              <p className="text-[0.6rem] text-[oklch(0.32_0.008_265)] mt-3 ml-1">
                Links open each platform's search for "{submitted}". A subscription may be required to stream on some platforms.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Import from URL dialog */}
      {importDialog && (
        <ImportFromUrlDialog
          imslpTitle={importDialog.title}
          imslpPageUrl={importDialog.pageUrl}
          onClose={() => setImportDialog(null)}
          onImported={() => setImportDialog(null)}
        />
      )}
    </div>
  );
}

// ── Nav Bar ──────────────────────────────────────────────────────────────────
function NavBar() {
  const { user, logout } = useAuth();
  const [metronomeOpen, setMetronomeOpen] = useState(false);
  return (
    <>
    <nav className="flex items-center justify-between mb-10 sm:mb-16 gap-2">
      <div className="flex items-center gap-3">
        <img src={LOGO_TREBLE} alt="Treble clef" className="h-9 w-auto" />
        <span className="font-['Playfair_Display'] font-semibold text-[oklch(0.78_0.12_85)] text-xs sm:text-sm tracking-wide hidden xs:inline">
          Piano Mastery Portal
        </span>
      </div>
      {user && (
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-[oklch(0.68_0.012_265)]">
            <User size={12} className="text-[oklch(0.78_0.12_85)]" />
            <span>{user.username ?? user.name ?? user.email ?? "Pianist"}</span>
          </div>
          <a
            href="/auto-import"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono
              text-[oklch(0.68_0.012_265)] border border-[oklch(0.22_0.016_265)]
              hover:text-[oklch(0.78_0.12_85)] hover:border-[oklch(0.78_0.12_85)/40]
              transition-all duration-150 active:scale-95"
            title="Auto-Import Settings"
          >
            <FolderOpen size={11} /><span className="ml-1">Auto-Import</span>
          </a>
          <button
            onClick={() => setMetronomeOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold bg-[oklch(0.78_0.12_85)] text-[oklch(0.12_0.018_265)] border border-[oklch(0.86_0.12_85)] shadow-[0_0_18px_oklch(0.78_0.12_85/0.18)] hover:brightness-110 transition-all duration-150 active:scale-95"
            title="Open the practice metronome"
          >
            <Timer size={13} /><span>Metronome</span>
          </button>
          <button
            onClick={() => logout()}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono
              text-[oklch(0.68_0.012_265)] border border-[oklch(0.22_0.016_265)]
              hover:text-[oklch(0.70_0.012_265)] hover:border-[oklch(0.35_0.016_265)]
              transition-all duration-150 active:scale-95"
            title="Sign out"
          >
            <LogOut size={11} /><span className="hidden sm:inline ml-1">Sign out</span>
          </button>
        </div>
      )}
    </nav>
    {metronomeOpen && (
      <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6" onClick={() => setMetronomeOpen(false)}>
        <section className="w-full max-w-sm rounded-2xl border border-[oklch(0.78_0.12_85/0.45)] bg-[oklch(0.14_0.018_265)] shadow-2xl p-5" role="dialog" aria-modal="true" aria-label="Practice metronome" onClick={(event) => event.stopPropagation()}>
          <div className="flex items-start justify-between gap-4 mb-2">
            <div>
              <p className="font-mono text-[0.62rem] uppercase tracking-[0.18em] text-[oklch(0.78_0.12_85)]">Practice tool</p>
              <h2 className="font-['Playfair_Display'] text-xl font-bold text-[oklch(0.92_0.01_85)]">Metronome</h2>
            </div>
            <button onClick={() => setMetronomeOpen(false)} className="p-2 text-[oklch(0.65_0.015_265)] hover:text-[oklch(0.92_0.01_85)]" aria-label="Close metronome"><X size={18} /></button>
          </div>
          <p className="text-xs leading-relaxed text-[oklch(0.62_0.015_265)] mb-4">Set a BPM, use <strong className="text-[oklch(0.78_0.12_85)]">Test Sound</strong> to confirm audio, then press Start.</p>
          <Metronome />
        </section>
      </div>
    )}
    </>
  );
}

// ── PDF text extraction (client-side, best-effort) ───────────────────────────
async function extractTextFromFile(file: File): Promise<string> {
  // Text extraction from PDF/images is now done server-side via pdftotext.
  // For plain text files and HTML files, we can still read them directly.
  if (file.type === "text/plain" || file.type === "text/html") {
    try { return await file.text(); } catch { /* ignore */ }
  }
  return "";
}

// ── File to base64 ────────────────────────────────────────────────────────────
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Strip the data URL prefix (e.g. "data:application/pdf;base64,")
      const base64 = result.split(",")[1] ?? "";
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ── Status badge ──────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  if (status === "complete") {
    return (
      <span className="inline-flex items-center gap-1 text-[0.65rem] font-mono text-emerald-400 bg-emerald-400/10 border border-emerald-400/20 rounded-full px-2 py-0.5">
        <CheckCircle2 size={10} /> Ready
      </span>
    );
  }
  if (status === "analyzing") {
    return (
      <span className="inline-flex items-center gap-1 text-[0.65rem] font-mono text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded-full px-2 py-0.5">
        <Loader2 size={10} className="animate-spin" /> Analyzing…
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="inline-flex items-center gap-1 text-[0.65rem] font-mono text-red-400 bg-red-400/10 border border-red-400/20 rounded-full px-2 py-0.5">
        <AlertCircle size={10} /> Error
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[0.65rem] font-mono text-slate-400 bg-slate-400/10 border border-slate-400/20 rounded-full px-2 py-0.5">
      <Clock size={10} /> Pending
    </span>
  );
}

// ── Unified "Find Any Piece" Finder ─────────────────────────────────────────
type FinderResult = {
  videoId: string;
  videoTitle: string;
  compositionName: string;
  composer: string;
  sourceSearchOrder?: string[];
  sources: Array<{
    source: string;
    title: string;
    url: string;
    pdfUrl?: string;
    previewUrl?: string;
    canImportDirectly?: boolean;
    confidence: string;
    notes?: string;
  }>;
  acquisition?: {
    status: "available" | "manual_source_required";
    message: string;
    candidate: { pdfUrl: string; title: string; source: string } | null;
  };
};

function sourceLabel(source: string) {
  if (source === "scribd_saved") return { label: "Your Scribd Library ★", color: "oklch(0.82_0.18_85)", bg: "oklch(0.50_0.18_85/0.20)", border: "oklch(0.60_0.18_85/0.50)" };
  if (source === "scribd") return { label: "Scribd Catalog · First", color: "oklch(0.82_0.18_85)", bg: "oklch(0.50_0.18_85/0.20)", border: "oklch(0.60_0.18_85/0.50)" };
  if (source === "youtube_description") return { label: "YouTube Description", color: "oklch(0.68_0.20_25)", bg: "oklch(0.45_0.22_25/0.15)", border: "oklch(0.45_0.22_25/0.35)" };
  if (source === "youtube_comments") return { label: "YouTube Comments", color: "oklch(0.68_0.20_25)", bg: "oklch(0.45_0.22_25/0.15)", border: "oklch(0.45_0.22_25/0.35)" };
  if (source === "imslp") return { label: "IMSLP (Free)", color: "oklch(0.72_0.14_220)", bg: "oklch(0.42_0.14_220/0.15)", border: "oklch(0.42_0.14_220/0.35)" };
  if (source === "mutopia") return { label: "Mutopia Project (Free)", color: "oklch(0.74_0.14_180)", bg: "oklch(0.42_0.14_180/0.15)", border: "oklch(0.42_0.14_180/0.35)" };
  if (source === "musopen") return { label: "Musopen (Free Catalog)", color: "oklch(0.73_0.13_205)", bg: "oklch(0.42_0.13_205/0.15)", border: "oklch(0.42_0.13_205/0.35)" };
  if (source === "free_scores") return { label: "Free-scores (Free)", color: "oklch(0.72_0.14_235)", bg: "oklch(0.42_0.14_235/0.15)", border: "oklch(0.42_0.14_235/0.35)" };
  if (source === "public_pdf") return { label: "Verified Free PDF", color: "oklch(0.72_0.14_180)", bg: "oklch(0.42_0.14_180/0.15)", border: "oklch(0.42_0.14_180/0.35)" };
  if (source === "musescore" || source === "web") return { label: "Subscription · Last Resort", color: "oklch(0.72_0.12_260)", bg: "oklch(0.42_0.12_260/0.15)", border: "oklch(0.42_0.12_260/0.35)" };
  return { label: "Source", color: "oklch(0.65_0.015_265)", bg: "oklch(0.22_0.010_265/0.15)", border: "oklch(0.30_0.010_265/0.35)" };
}

function isSpotifyLink(url: string) {
  return /open\.spotify\.com\/(track|album|playlist|artist)\//i.test(url) ||
    /spotify\.link\//i.test(url);
}

function FindAnyPiece() {
  const utils = trpc.useUtils();
  const [inputUrl, setInputUrl] = useState("");
  const [result, setResult] = useState<FinderResult | null>(null);
  const [importingUrl, setImportingUrl] = useState<string | null>(null);
  const [importedUrls, setImportedUrls] = useState<Set<string>>(new Set());

  // Detect input type for icon/label
  const isSpotify = isSpotifyLink(inputUrl);
  const isYouTube = /youtu\.be\/|youtube\.com\/watch/i.test(inputUrl);
  const isUrl = /^https?:\/\//i.test(inputUrl.trim());

  const findMutation = trpc.findSheetMusic.useMutation({
    onSuccess: (data) => {
      const finderResult = data as FinderResult;
      setResult(finderResult);
      if (finderResult.sources.length === 0) {
        toast.info("No sheet music found. Try a different link or search manually.");
        return;
      }

      const candidate = finderResult.acquisition?.candidate;
      if (!candidate) return;

      setImportingUrl(candidate.pdfUrl);
      toast.info("Verified PDF found — importing it into your library now.");
      importMutation.mutate(
        {
          pdfUrl: candidate.pdfUrl,
          titleHint: `${finderResult.compositionName} — ${finderResult.composer}`,
          sourceLabel: candidate.source.replace(/_/g, " "),
        },
        {
          onSuccess: (imported) => {
            setImportedUrls((current) => new Set(Array.from(current).concat(candidate.pdfUrl)));
            toast.success(`"${imported.title}" has been added to your library.`);
          },
          onSettled: () => setImportingUrl(null),
        },
      );
    },
    onError: (err) => {
      toast.error("Search failed: " + err.message);
    },
  });

  const importMutation = trpc.importSheetMusicResult.useMutation({
    onSuccess: (data) => {
      utils.compositions.list.invalidate();
      toast.success(`"${data.title}" imported! AI analysis will be ready in ~30 seconds.`);
    },
    onError: (err) => {
      toast.error("Import failed: " + err.message);
      setImportingUrl(null);
    },
  });

  const handleFind = () => {
    const url = inputUrl.trim();
    if (!url) return;
    setResult(null);
    findMutation.mutate({ url });
  };

  const handleImport = async (src: FinderResult["sources"][0]) => {
    const urlToFetch = src.pdfUrl ?? src.url;
    setImportingUrl(urlToFetch);
    try {
      await importMutation.mutateAsync({
        pdfUrl: urlToFetch,
        titleHint: result ? `${result.compositionName} — ${result.composer}` : src.title,
        isScribd: src.source === "scribd",
        sourceLabel: sourceLabel(src.source).label,
      });
      setImportedUrls(prev => new Set(Array.from(prev).concat(urlToFetch)));
    } finally {
      setImportingUrl(null);
    }
  };

  const isSearching = findMutation.isPending;
  const sourceGroups = result ? [
    {
      id: "saved-scribd",
      title: "Your Saved Scribd Library",
      description: "Already saved to your Scribd account.",
      sources: result.sources.filter((source) => source.source === "scribd_saved"),
    },
    {
      id: "scribd-catalog",
      title: "Scribd Catalog — Checked First",
      description: "Your primary Scribd subscription search.",
      sources: result.sources.filter((source) => source.source === "scribd"),
    },
    {
      id: "free-sources",
      title: "Free Score Sources",
      description: "Public-domain, openly licensed, or direct public-score links.",
      sources: result.sources.filter((source) => ["imslp", "mutopia", "musopen", "free_scores", "public_pdf", "youtube_description", "youtube_comments"].includes(source.source)),
    },
    {
      id: "last-resort",
      title: "Subscription Sources — Last Resort",
      description: "MuseScore and any other subscription source appear here only after Scribd and every free-score source have been checked.",
      sources: result.sources.filter((source) => source.source === "musescore" || source.source === "web"),
    },
  ].filter((group) => group.sources.length > 0) : [];

  return (
    <div className="mb-16">
      {/* Section header */}
      <div className="flex items-center gap-3 mb-6">
        <span className="text-[oklch(0.78_0.12_85)]">♪</span>
        <div className="flex-1 h-px bg-gradient-to-r from-[oklch(0.78_0.12_85/0.4)] to-transparent" />
        <p className="font-mono text-[0.6rem] text-[oklch(0.78_0.12_85)] uppercase tracking-[0.25em]">Find Any Piece — Sheet Music &amp; More</p>
        <div className="flex-1 h-px bg-gradient-to-l from-[oklch(0.78_0.12_85/0.4)] to-transparent" />
        <span className="text-[oklch(0.78_0.12_85)]">♪</span>
      </div>

      {/* Input row */}
      <div className="flex items-center gap-2 mb-3">
        <div
          className="flex-1 flex items-center gap-2 rounded-xl border border-[oklch(0.28_0.016_265)] bg-[oklch(0.14_0.010_265)] px-3 py-2.5 focus-within:border-[oklch(0.55_0.08_85)] transition-colors"
          onDrop={(e) => {
            e.preventDefault();
            const text = e.dataTransfer.getData("text/plain") || e.dataTransfer.getData("text/uri-list");
            if (text) setInputUrl(text.trim());
          }}
          onDragOver={(e) => e.preventDefault()}
        >
          {isSpotify
            ? <span className="shrink-0 text-[oklch(0.65_0.20_145)] text-xs font-bold">♫</span>
            : isYouTube
            ? <Youtube size={14} className="shrink-0 text-[oklch(0.68_0.20_25)]" />
            : isUrl
            ? <Globe size={14} className="shrink-0 text-[oklch(0.55_0.12_220)]" />
            : <Search size={14} className="shrink-0 text-[oklch(0.55_0.08_85)]" />}
          <input
            type="text"
            value={inputUrl}
            onChange={(e) => setInputUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleFind()}
            placeholder="Paste a Spotify link, YouTube URL, or type a composition name…"
            className="flex-1 bg-transparent text-sm text-[oklch(0.88_0.01_85)] placeholder:text-[oklch(0.38_0.012_265)] outline-none min-w-0"
          />
          {inputUrl && (
            <button onClick={() => { setInputUrl(""); setResult(null); }} className="shrink-0 text-[oklch(0.40_0.012_265)] hover:text-[oklch(0.65_0.015_265)] transition-colors">
              <X size={13} />
            </button>
          )}
        </div>
        <button
          onClick={handleFind}
          disabled={!inputUrl.trim() || isSearching}
          className="shrink-0 flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[oklch(0.78_0.12_85)] text-[oklch(0.12_0.018_265)] text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[oklch(0.85_0.12_85)] active:scale-[0.97] transition-all duration-150"
        >
          {isSearching ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
          {isSearching ? "Searching…" : "Find Sheet Music"}
        </button>
      </div>
      <p className="text-xs text-[oklch(0.38_0.012_265)] text-center mb-4">
        Search order: <span className="text-[oklch(0.78_0.12_85)]">Scribd first</span> → free score databases → subscription sources only as a last resort
      </p>

      {/* Progress steps while searching */}
      {isSearching && (
        <div className="nocturne-card p-5 mb-4">
          <p className="text-xs font-mono text-[oklch(0.78_0.12_85)] uppercase tracking-widest mb-4">Searching…</p>
          <div className="space-y-2.5">
            {[
              { label: isSpotify ? "Fetching Spotify track info" : isYouTube ? "Fetching YouTube video info" : "Identifying the composition", icon: Music },
              { label: "Checking your saved Scribd library", icon: Search },
              { label: "Searching the Scribd catalog first", icon: Library },
              { label: "Searching free score databases (IMSLP, Mutopia, Musopen, Free-scores)", icon: Globe },
              ...(isYouTube ? [{ label: "Checking direct public links in the video", icon: Youtube }] : []),
              { label: "Checking MuseScore only as the final fallback", icon: Music },
            ].map(({ label, icon: Icon }, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="w-5 h-5 rounded-full border border-[oklch(0.78_0.12_85/0.4)] flex items-center justify-center">
                  <Loader2 size={10} className="text-[oklch(0.78_0.12_85)] animate-spin" />
                </div>
                <span className="text-sm text-[oklch(0.65_0.015_265)]">{label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      {result && !isSearching && (
        <div className="space-y-3">
          {/* Identified piece banner */}
          <div className="nocturne-card p-4 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-[oklch(0.78_0.12_85/0.15)] border border-[oklch(0.78_0.12_85/0.3)] flex items-center justify-center shrink-0">
              <Music size={14} className="text-[oklch(0.78_0.12_85)]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-mono text-[oklch(0.78_0.12_85)] uppercase tracking-widest mb-0.5">Identified Composition</p>
              <p className="font-['Playfair_Display'] font-semibold text-[oklch(0.92_0.01_85)] truncate">{result.compositionName}</p>
              <p className="text-sm text-[oklch(0.65_0.015_265)]">{result.composer}</p>
            </div>
            {result.videoId ? (
              <a
                href={`https://www.youtube.com/watch?v=${result.videoId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto shrink-0 flex items-center gap-1 text-xs text-[oklch(0.68_0.20_25)] hover:text-[oklch(0.78_0.20_25)] transition-colors"
              >
                <Youtube size={12} /> View
              </a>
            ) : result.videoTitle && (
              <span className="ml-auto shrink-0 text-xs text-[oklch(0.65_0.20_145)] flex items-center gap-1">
                <span className="text-[0.65rem]">♫</span> Spotify
              </span>
            )}
          </div>

          <div className="rounded-xl border border-[oklch(0.78_0.12_85/0.24)] bg-[oklch(0.78_0.12_85/0.06)] px-4 py-3">
            <div className="flex items-center gap-2 mb-1.5">
              <Library size={13} className="text-[oklch(0.78_0.12_85)]" />
              <p className="text-[0.65rem] font-mono uppercase tracking-widest text-[oklch(0.78_0.12_85)]">Source order used for this search</p>
            </div>
            <p className="text-xs text-[oklch(0.65_0.015_265)] leading-relaxed">
              {(result.sourceSearchOrder?.length ? result.sourceSearchOrder : ["1. Scribd catalog and your saved Scribd library", "2. Free public score databases", "3. MuseScore only as the last resort"]).join("  ·  ")}
            </p>
          </div>

          {result.acquisition && (
            <div className={`rounded-xl border px-4 py-3 ${
              result.acquisition.status === "available"
                ? "border-emerald-400/25 bg-emerald-400/5"
                : "border-[oklch(0.30_0.018_265)] bg-[oklch(0.14_0.016_265)]"
            }`}>
              <div className="flex items-start gap-2">
                {result.acquisition.status === "available"
                  ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-400" />
                  : <Info size={15} className="mt-0.5 shrink-0 text-[oklch(0.78_0.12_85)]" />}
                <div>
                  <p className="text-xs font-mono font-bold uppercase tracking-wider text-[oklch(0.78_0.12_85)]">
                    {result.acquisition.status === "available" ? "PDF acquisition in progress" : "No direct PDF available yet"}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[oklch(0.62_0.015_265)]">{result.acquisition.message}</p>
                </div>
              </div>
            </div>
          )}

          {result.sources.length === 0 ? (
            <div className="nocturne-card p-6 text-center">
              <p className="text-[oklch(0.65_0.015_265)] text-sm">No sheet music found automatically.</p>
              <p className="text-[oklch(0.45_0.012_265)] text-xs mt-1">Try searching manually below using the composition name.</p>
            </div>
          ) : (
            <div className="space-y-4">
            {sourceGroups.map((group) => (
              <section key={group.id} className="space-y-2" aria-label={group.title}>
                <div className="flex items-center gap-3 px-1">
                  <div className="h-px flex-1 bg-[oklch(0.30_0.018_265)]" />
                  <div className="text-center">
                    <p className="text-[0.62rem] font-mono uppercase tracking-[0.16em] text-[oklch(0.78_0.12_85)]">{group.title}</p>
                    <p className="text-[0.65rem] text-[oklch(0.45_0.012_265)] mt-0.5">{group.description}</p>
                  </div>
                  <div className="h-px flex-1 bg-[oklch(0.30_0.018_265)]" />
                </div>
                <div className="space-y-3">
                {group.sources.map((src, i) => {
              const badge = sourceLabel(src.source);
              const urlKey = src.pdfUrl ?? src.url;
              const isImported = importedUrls.has(urlKey);
              const isImporting = importingUrl === urlKey;
              const canImport = src.canImportDirectly === true;

              return (
                <div key={i} className="nocturne-card p-4 flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <span
                        className="text-[0.6rem] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full border"
                        style={{ color: badge.color, background: badge.bg, borderColor: badge.border }}
                      >
                        {badge.label}
                      </span>
                      {src.confidence === "high" && (
                        <span className="text-[0.6rem] font-mono text-emerald-400 bg-emerald-400/10 border border-emerald-400/20 rounded-full px-2 py-0.5 uppercase tracking-wider">Best Match</span>
                      )}
                    </div>
                    <p className="text-sm text-[oklch(0.88_0.01_85)] font-medium truncate mb-0.5">{src.title}</p>
                    {src.notes && <p className="text-xs text-[oklch(0.50_0.012_265)]">{src.notes}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <div className="flex items-center gap-2">
                      {/* Prominent gold CTA for user's own Scribd library */}
                      {src.source === "scribd_saved" ? (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-xs font-semibold bg-[oklch(0.78_0.18_85)] text-[oklch(0.12_0.018_265)] px-3 py-1.5 rounded-lg hover:bg-[oklch(0.85_0.18_85)] active:scale-[0.97] transition-all duration-150"
                        >
                          <ExternalLink size={11} />
                          Open in Scribd
                        </a>
                      ) : (
                        <a
                          href={src.previewUrl ?? src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-xs text-[oklch(0.55_0.015_265)] hover:text-[oklch(0.78_0.12_85)] transition-colors px-2 py-1.5 rounded-lg border border-[oklch(0.25_0.012_265)] hover:border-[oklch(0.78_0.12_85/0.4)]"
                        >
                          <ExternalLink size={11} />
                          {src.source === "scribd" ? "Open in Scribd" :
                           src.source === "imslp" ? "Open IMSLP" :
                           src.source === "mutopia" ? "Search Mutopia" :
                           src.source === "musopen" ? "Search Musopen" :
                           src.source === "free_scores" ? "Search Free-scores" :
                           src.source === "musescore" ? "Browse MuseScore" : "Open"}
                        </a>
                      )}
                      {isImported ? (
                        <span className="flex items-center gap-1 text-xs text-emerald-400 px-2 py-1.5">
                          <Check size={11} /> Imported
                        </span>
                      ) : canImport ? (
                        <button
                          onClick={() => handleImport(src)}
                          disabled={isImporting}
                          className="flex items-center gap-1 text-xs bg-[oklch(0.78_0.12_85)] text-[oklch(0.12_0.018_265)] font-semibold px-3 py-1.5 rounded-lg hover:bg-[oklch(0.85_0.12_85)] active:scale-[0.97] disabled:opacity-50 transition-all duration-150"
                        >
                          {isImporting ? <Loader2 size={11} className="animate-spin" /> : <Download size={11} />}
                          {isImporting ? "Importing…" : "Import"}
                        </button>
                      ) : null}
                    </div>
                    {/* Scribd / IMSLP / MuseScore: guide user to download then drag back */}
                    {(src.source === "scribd" || src.source === "imslp" || src.source === "mutopia" || src.source === "musopen" || src.source === "free_scores" || src.source === "musescore") && !isImported && (
                      <p className="text-[0.6rem] text-[oklch(0.38_0.012_265)] text-right leading-tight max-w-[160px]">
                        Download the PDF, then drag it into the upload zone above
                      </p>
                    )}
                  </div>
                </div>
              );
                })}
                </div>
              </section>
            ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── My Scribd Library ─────────────────────────────────────────────────────────
function MyScribdLibrary() {
  const [searchQuery, setSearchQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [isExpanded, setIsExpanded] = useState(false);

  const { data: allDocs = [], isLoading } = trpc.scribd.getSavedDocs.useQuery();
  const { data: searchResults = [], isFetching: isSearching } = trpc.scribd.searchSaved.useQuery(
    { query: submittedQuery },
    { enabled: submittedQuery.length > 0 }
  );

  const docs = submittedQuery.length > 0 ? searchResults : allDocs;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(searchQuery.trim());
  };

  const handleClear = () => {
    setSearchQuery("");
    setSubmittedQuery("");
  };

  if (isLoading) return null;
  if (allDocs.length === 0) return null; // Don't show section if no docs cached yet

  return (
    <div className="mb-16">
      {/* Section header */}
      <div className="flex items-center gap-3 mb-4">
        <span className="text-[oklch(0.78_0.12_85)]">♪</span>
        <div className="flex-1 h-px bg-gradient-to-r from-[oklch(0.78_0.12_85/0.4)] to-transparent" />
        <div className="flex items-center gap-2">
          <Library size={12} className="text-[oklch(0.78_0.18_85)]" />
          <p className="font-mono text-[0.6rem] text-[oklch(0.78_0.12_85)] uppercase tracking-[0.25em]">My Scribd Library</p>
          <span className="font-mono text-[0.55rem] text-[oklch(0.55_0.012_265)] bg-[oklch(0.18_0.016_265)] border border-[oklch(0.26_0.014_265)] rounded-full px-2 py-0.5">
            {allDocs.length} saved
          </span>
        </div>
        <div className="flex-1 h-px bg-gradient-to-l from-[oklch(0.78_0.12_85/0.4)] to-transparent" />
        <button
          type="button"
          onClick={() => setIsExpanded((expanded) => !expanded)}
          aria-expanded={isExpanded}
          className="shrink-0 flex items-center gap-1.5 rounded-lg border border-[oklch(0.78_0.18_85/0.35)] bg-[oklch(0.78_0.18_85/0.08)] px-3 py-1.5 text-[0.65rem] font-mono font-bold text-[oklch(0.78_0.18_85)] hover:bg-[oklch(0.78_0.18_85/0.16)] transition-all"
        >
          {isExpanded ? "Collapse" : "Browse & Search"}
          <ChevronRight size={13} className={`transition-transform duration-150 ${isExpanded ? "rotate-90" : ""}`} />
        </button>
      </div>

      {!isExpanded ? (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          className="w-full nocturne-card p-4 flex items-center justify-between gap-4 text-left hover:border-[oklch(0.78_0.18_85/0.45)] hover:bg-[oklch(0.17_0.016_265)] transition-all"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[oklch(0.78_0.18_85/0.12)] border border-[oklch(0.78_0.18_85/0.25)] flex items-center justify-center shrink-0">
              <Library size={15} className="text-[oklch(0.78_0.18_85)]" />
            </div>
            <div>
              <p className="text-sm font-medium text-[oklch(0.88_0.01_85)]">Scribd is ready when you need it</p>
              <p className="text-xs text-[oklch(0.52_0.012_265)] mt-0.5">Browse or search your {allDocs.length} saved documents without cluttering your practice library.</p>
            </div>
          </div>
          <ChevronRight size={16} className="shrink-0 text-[oklch(0.78_0.18_85)]" />
        </button>
      ) : (
        <>
      {/* Search bar */}
      <form onSubmit={handleSearch} className="flex items-center gap-2 mb-4">
        <div className="flex-1 flex items-center gap-2 rounded-xl border border-[oklch(0.28_0.016_265)] bg-[oklch(0.14_0.010_265)] px-3 py-2.5 focus-within:border-[oklch(0.55_0.08_85)] transition-colors">
          <Search size={13} className="shrink-0 text-[oklch(0.45_0.012_265)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search your Scribd library… e.g. Chopin, Idea 25, Liszt"
            className="flex-1 bg-transparent text-sm text-[oklch(0.88_0.01_85)] placeholder:text-[oklch(0.38_0.012_265)] outline-none min-w-0"
          />
          {searchQuery && (
            <button type="button" onClick={handleClear} className="shrink-0 text-[oklch(0.40_0.012_265)] hover:text-[oklch(0.65_0.015_265)] transition-colors">
              <X size={12} />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={!searchQuery.trim() || isSearching}
          className="shrink-0 px-4 py-2.5 rounded-xl bg-[oklch(0.78_0.12_85)] text-[oklch(0.12_0.018_265)] text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[oklch(0.85_0.12_85)] active:scale-[0.97] transition-all duration-150"
        >
          {isSearching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
        </button>
      </form>

      {/* Results grid */}
      {docs.length === 0 && submittedQuery ? (
        <div className="nocturne-card p-6 text-center border-dashed">
          <p className="text-sm text-[oklch(0.65_0.015_265)]">No results for "{submittedQuery}" in your Scribd library.</p>
          <p className="text-xs text-[oklch(0.40_0.012_265)] mt-1">Try a shorter keyword or browse all {allDocs.length} saved docs below.</p>
          <button onClick={handleClear} className="mt-3 text-xs font-mono text-[oklch(0.78_0.12_85)] hover:underline">Show all</button>
        </div>
      ) : (
        <div className="grid gap-2">
          {docs.map((doc: any) => (
            <div key={doc.docId} className="nocturne-card p-3.5 flex items-center gap-3 hover:border-[oklch(0.78_0.18_85/0.5)] hover:bg-[oklch(0.17_0.016_265)] transition-all duration-150 group">
              <div className="w-8 h-8 rounded-lg bg-[oklch(0.78_0.18_85/0.12)] border border-[oklch(0.78_0.18_85/0.25)] flex items-center justify-center shrink-0">
                <FileText size={13} className="text-[oklch(0.78_0.18_85)]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-[oklch(0.88_0.01_85)] font-medium truncate">{doc.title}</p>
                <p className="text-[0.6rem] font-mono text-[oklch(0.45_0.012_265)] truncate mt-0.5">{doc.url}</p>
              </div>
              <a
                href={doc.url}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 flex items-center gap-1.5 text-xs font-semibold bg-[oklch(0.78_0.18_85)] text-[oklch(0.12_0.018_265)] px-3 py-1.5 rounded-lg hover:bg-[oklch(0.85_0.18_85)] active:scale-[0.97] transition-all duration-150"
              >
                <ExternalLink size={11} />
                Open in Scribd
              </a>
            </div>
          ))}
          {allDocs.length > 12 && !submittedQuery && (
            <p className="text-center text-xs text-[oklch(0.40_0.012_265)] pt-1">
              {allDocs.length} saved docs — use search above to filter
            </p>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}

// ── Upload Zone ───────────────────────────────────────────────────────────────
function UploadZone({ onUpload }: { onUpload: (file: File) => void }) {
  const [dragging, setDragging] = useState(false);
  const [pasting, setPasting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) onUpload(file);
    },
    [onUpload]
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUpload(file);
    e.target.value = "";
  };

  // Handle paste from clipboard (Ctrl/Cmd+V)
  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      // Check for files first (e.g. a file copied in Finder)
      const file = e.clipboardData.files[0];
      if (file) {
        onUpload(file);
        return;
      }
      // Check for HTML content pasted from browser/editor
      const html = e.clipboardData.getData("text/html");
      if (html && html.trim().length > 0) {
        setPasting(true);
        const blob = new Blob([html], { type: "text/html" });
        const htmlFile = new File([blob], "pasted-score.html", { type: "text/html" });
        onUpload(htmlFile);
        setTimeout(() => setPasting(false), 1500);
        return;
      }
      // Fall back to plain text
      const text = e.clipboardData.getData("text/plain");
      if (text && text.trim().length > 0) {
        setPasting(true);
        const blob = new Blob([text], { type: "text/plain" });
        const textFile = new File([blob], "pasted-score.txt", { type: "text/plain" });
        onUpload(textFile);
        setTimeout(() => setPasting(false), 1500);
      }
    },
    [onUpload]
  );

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onPaste={handlePaste}
      onClick={() => inputRef.current?.click()}
      tabIndex={0}
        className={`relative cursor-pointer rounded-2xl border-2 border-dashed transition-all duration-300 p-6 sm:p-12 text-center group outline-none focus:ring-2 focus:ring-[oklch(0.78_0.12_85/0.5)]
        ${dragging || pasting
          ? "border-[oklch(0.78_0.12_85)] bg-[oklch(0.78_0.12_85/0.06)] scale-[1.01]"
          : "border-[oklch(0.30_0.018_265)] hover:border-[oklch(0.55_0.08_85)] hover:bg-[oklch(0.78_0.12_85/0.03)]"
        }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp,.tiff,.bmp,.html,.htm,.zip"
        className="hidden"
        onChange={handleChange}
      />

      {/* Animated glow ring when dragging */}
      {dragging && (
        <div className="absolute inset-0 rounded-2xl bg-[oklch(0.78_0.12_85/0.04)] pointer-events-none" />
      )}

          <div className="flex flex-col items-center gap-3 sm:gap-5">
          <div className={`w-14 h-14 sm:w-20 sm:h-20 rounded-full border-2 flex items-center justify-center transition-all duration-300
          ${dragging
            ? "border-[oklch(0.78_0.12_85)] bg-[oklch(0.78_0.12_85/0.12)]"
            : "border-[oklch(0.30_0.018_265)] group-hover:border-[oklch(0.55_0.08_85)] group-hover:bg-[oklch(0.78_0.12_85/0.06)]"
          }`}>
          <Upload
            size={24}
            className={`transition-colors duration-300 ${dragging ? "text-[oklch(0.78_0.12_85)]" : "text-[oklch(0.40_0.012_265)] group-hover:text-[oklch(0.65_0.08_85)]"}`}
          />
        </div>

          <div>
            <p className="font-['Playfair_Display'] text-base sm:text-xl font-semibold text-[oklch(0.88_0.01_85)] mb-1.5 sm:mb-2">
              {pasting ? "Pasting…" : dragging ? "Release to upload" : "Drop your piano score or ZIP folder here"}
            </p>
            <p className="text-sm text-[oklch(0.72_0.015_265)] mb-1">
              or <span className="text-[oklch(0.78_0.12_85)] underline underline-offset-2">click to browse</span>
            </p>
            <p className="text-xs text-[oklch(0.40_0.012_265)]">
              PDF, PNG, JPG, WEBP, HTML · <span className="text-[oklch(0.78_0.12_85)] font-semibold">ZIP</span> (batch import all PDFs inside)
            </p>
            <p className="text-xs text-[oklch(0.35_0.012_265)] mt-1">
              or <kbd className="px-1.5 py-0.5 rounded text-[0.65rem] border border-[oklch(0.28_0.016_265)] bg-[oklch(0.14_0.010_265)] font-mono">⌘V</kbd> / <kbd className="px-1.5 py-0.5 rounded text-[0.65rem] border border-[oklch(0.28_0.016_265)] bg-[oklch(0.14_0.010_265)] font-mono">Ctrl+V</kbd> to paste
            </p>
          </div>

        <div className="hidden sm:flex flex-wrap justify-center gap-2 mt-2">
          {["Beethoven Sonatas", "Chopin Études", "Bach Inventions", "Mozart Variations", "Schubert Impromptus"].map((ex) => (
            <span key={ex} className="text-[0.65rem] font-mono text-[oklch(0.65_0.010_265)] border border-[oklch(0.24_0.016_265)] rounded-full px-2.5 py-1">
              {ex}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Composition Card ──────────────────────────────────────────────────────────
function CompositionCard({ composition, progressSummary }: { composition: any; progressSummary: { completedDays: number; totalDays: number; percentage: number } | null }) {
  const [, navigate] = useLocation();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const titleInputRef = useRef<HTMLInputElement>(null);
  const analysis = composition.analysis as any;
  const utils = trpc.useUtils();

  const renameMutation = trpc.compositions.rename.useMutation({
    onSuccess: () => {
      utils.compositions.list.invalidate();
      setEditingTitle(false);
      toast.success("Title updated.");
    },
    onError: (err) => {
      toast.error("Failed to rename: " + err.message);
    },
  });

  const startEditing = (e: React.MouseEvent) => {
    e.stopPropagation();
    const current = analysis?.title ?? composition.title;
    setTitleDraft(current);
    setEditingTitle(true);
    setTimeout(() => titleInputRef.current?.focus(), 50);
  };

  const commitRename = () => {
    const trimmed = titleDraft.trim();
    if (!trimmed) { setEditingTitle(false); return; }
    if (trimmed === (analysis?.title ?? composition.title)) { setEditingTitle(false); return; }
    renameMutation.mutate({ id: composition.id, title: trimmed });
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation(); // keep typing (space, arrows…) from reaching the card
    if (e.key === "Enter") { e.preventDefault(); commitRename(); }
    if (e.key === "Escape") { setEditingTitle(false); }
  };

  // Poll while pending or analyzing; also poll once on error to get the message
  const { data: statusData } = trpc.compositions.status.useQuery(
    { id: composition.id },
    {
      enabled: composition.status === "analyzing" || composition.status === "pending" || composition.status === "error",
      refetchInterval: (query) => {
        const s = (query.state.data as any)?.status;
        return (s === "analyzing" || s === "pending") ? 3000 : false;
      },
    }
  );

  const deleteMutation = trpc.compositions.delete.useMutation({
    onSuccess: () => {
      utils.compositions.list.invalidate();
      toast.success("Composition removed from your library.");
    },
    onError: (err) => {
      toast.error("Failed to remove: " + err.message);
      setConfirmDelete(false);
    },
  });

  const retryMutation = trpc.compositions.retryAnalysis.useMutation({
    onSuccess: () => {
      utils.compositions.list.invalidate();
      toast.success("Re-running AI analysis… this takes about 30 seconds.");
    },
    onError: (err) => {
      toast.error("Retry failed: " + err.message);
    },
  });

  const handleRetry = (e: React.MouseEvent) => {
    e.stopPropagation();
    retryMutation.mutate({ id: composition.id });
  };

  const currentStatus = statusData?.status ?? composition.status;
  const errorMsg = statusData?.errorMessage ?? null;

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirmDelete) {
      deleteMutation.mutate({ id: composition.id });
    } else {
      setConfirmDelete(true);
      setTimeout(() => setConfirmDelete(false), 3000);
    }
  };

  return (
    <div className="relative group/card">
      {/* A div, not a <button>: the rename <input> lives inside this card, and an input
          inside a button turns the space bar into a "click" that navigates away. */}
      <div
        role="button"
        tabIndex={currentStatus === "complete" ? 0 : -1}
        aria-disabled={currentStatus !== "complete"}
        onClick={() => !editingTitle && currentStatus === "complete" && navigate(`/composition/${composition.id}`)}
        onKeyDown={(e) => {
          // Only react to keys pressed on the card itself, never inside the rename box
          if (e.target !== e.currentTarget || currentStatus !== "complete") return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            navigate(`/composition/${composition.id}`);
          }
        }}
        className={`w-full text-left nocturne-card p-5 transition-all duration-200 group
          ${currentStatus === "complete"
            ? "hover:border-[oklch(0.50_0.06_85)] hover:bg-[oklch(0.17_0.016_265)] cursor-pointer"
            : "cursor-default opacity-80"
          }`}
      >
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-[oklch(0.78_0.12_85/0.10)] border border-[oklch(0.78_0.12_85/0.20)] flex items-center justify-center shrink-0">
            <Music size={18} className="text-[oklch(0.78_0.12_85)]" />
          </div>
          <div className="flex-1 min-w-0 pr-8">
            <div className="flex items-center gap-2 mb-1">
              {editingTitle ? (
                <input
                  ref={titleInputRef}
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={handleTitleKeyDown}
                  onClick={(e) => e.stopPropagation()}
                  className="flex-1 font-['Playfair_Display'] font-semibold text-[oklch(0.88_0.01_85)] bg-[oklch(0.18_0.018_265)] border border-[oklch(0.78_0.12_85/0.5)] rounded px-2 py-0.5 text-sm focus:outline-none focus:ring-1 focus:ring-[oklch(0.78_0.12_85/0.4)] min-w-0"
                />
              ) : (
                <p
                  className="font-['Playfair_Display'] font-semibold text-[oklch(0.88_0.01_85)] truncate cursor-text hover:text-[oklch(0.78_0.12_85)] transition-colors group/title"
                  title="Click to rename"
                  onClick={startEditing}
                >
                  {analysis?.title ?? composition.title}
                  <span className="ml-1.5 opacity-0 group-hover/title:opacity-60 text-[0.6rem] font-mono text-[oklch(0.78_0.12_85)] transition-opacity">✎</span>
                </p>
              )}
              <StatusBadge status={currentStatus} />
            </div>
            {analysis?.composer && (
              <p className="text-xs text-[oklch(0.72_0.015_265)] mb-1">{analysis.composer}</p>
            )}
            {analysis?.overview ? (
              <p className="text-xs text-[oklch(0.68_0.012_265)] line-clamp-2 leading-relaxed">
                {analysis.overview}
              </p>
            ) : currentStatus === "analyzing" ? (
              <p className="text-xs text-amber-400/70 italic">AI is generating your analysis and 30-day framework…</p>
            ) : currentStatus === "error" ? (
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs text-red-400/70 italic flex-1 min-w-0">
                  {errorMsg ? `Error: ${errorMsg.slice(0, 100)}` : "Analysis failed."}
                </p>
                <button
                  onClick={handleRetry}
                  disabled={retryMutation.isPending}
                  className="shrink-0 flex items-center gap-1 text-[0.65rem] font-mono uppercase tracking-wider px-2 py-1 rounded-md bg-[oklch(0.78_0.12_85/0.15)] border border-[oklch(0.78_0.12_85/0.4)] text-[oklch(0.78_0.12_85)] hover:bg-[oklch(0.78_0.12_85/0.25)] active:scale-[0.97] disabled:opacity-50 transition-all duration-150"
                >
                  {retryMutation.isPending ? <Loader2 size={10} className="animate-spin" /> : <ArrowRight size={10} />}
                  {retryMutation.isPending ? "Retrying…" : "Retry"}
                </button>
              </div>
            ) : (
              <p className="text-xs text-[oklch(0.40_0.012_265)] italic">Queued for analysis…</p>
            )}
            {/* Progress bar — only shown for complete compositions that have been started */}
            {currentStatus === "complete" && progressSummary && progressSummary.completedDays > 0 && (
              <div className="mt-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[0.6rem] font-mono text-[oklch(0.78_0.12_85)] uppercase tracking-wider">30-Day Progress</span>
                  <span className="text-[0.6rem] font-mono text-[oklch(0.78_0.12_85)]">
                    {progressSummary.completedDays}/30 days · {progressSummary.percentage}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[oklch(0.20_0.016_265)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[oklch(0.65_0.10_85)] to-[oklch(0.78_0.12_85)] transition-all duration-500"
                    style={{ width: `${progressSummary.percentage}%` }}
                  />
                </div>
              </div>
            )}
            <div className="flex items-center gap-3 mt-2">
              {analysis?.difficulty && (
                <span className="text-[0.6rem] font-mono text-[oklch(0.68_0.012_265)] border border-[oklch(0.24_0.016_265)] rounded px-1.5 py-0.5">
                  {analysis.difficulty}
                </span>
              )}
              {analysis?.key && (
                <span className="text-[0.6rem] font-mono text-[oklch(0.68_0.012_265)]">{analysis.key}</span>
              )}
              <span className="text-[0.6rem] font-mono text-[oklch(0.35_0.010_265)]">
                {new Date(composition.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>
          {currentStatus === "complete" && (
            <ChevronRight size={16} className="text-[oklch(0.40_0.012_265)] group-hover:text-[oklch(0.78_0.12_85)] transition-colors shrink-0 mt-1" />
          )}
        </div>
      </div>

      {/* Delete button — appears on hover */}
      <button
        onClick={handleDelete}
        disabled={deleteMutation.isPending}
        title={confirmDelete ? "Click again to confirm removal" : "Remove from library"}
        className={`absolute top-3 right-3 p-1.5 rounded-md transition-all duration-150
          opacity-0 group-hover/card:opacity-100 focus:opacity-100
          ${
            confirmDelete
              ? "bg-red-500/20 border border-red-500/50 text-red-400 opacity-100"
              : "bg-[oklch(0.18_0.016_265)] border border-[oklch(0.26_0.016_265)] text-[oklch(0.68_0.012_265)] hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10"
          }
        `}
      >
        {deleteMutation.isPending ? (
          <Loader2 size={13} className="animate-spin" />
        ) : (
          <Trash2 size={13} />
        )}
      </button>

      {/* Confirm tooltip */}
      {confirmDelete && (
        <div className="absolute top-10 right-3 z-20 bg-[oklch(0.16_0.018_265)] border border-red-500/30 rounded-md px-2.5 py-1.5 text-[0.65rem] text-red-300 whitespace-nowrap shadow-lg pointer-events-none">
          Click again to confirm
        </div>
      )}
    </div>
  );
}

// ── La Campanella built-in card ───────────────────────────────────────────────
function LaCampanellaCard() {
  const [, navigate] = useLocation();
  return (
    <button
      onClick={() => navigate("/composition/la-campanella")}
      className="w-full text-left nocturne-card p-5 border-[oklch(0.78_0.12_85/0.30)] hover:border-[oklch(0.78_0.12_85/0.60)] hover:bg-[oklch(0.17_0.016_265)] transition-all duration-200 group cursor-pointer"
    >
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-lg bg-[oklch(0.78_0.12_85/0.15)] border border-[oklch(0.78_0.12_85/0.35)] flex items-center justify-center shrink-0">
          <span className="text-[oklch(0.78_0.12_85)] text-lg font-['Playfair_Display']">♪</span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <p className="font-['Playfair_Display'] font-semibold text-[oklch(0.88_0.01_85)]">La Campanella</p>
            <span className="inline-flex items-center gap-1 text-[0.65rem] font-mono text-[oklch(0.78_0.12_85)] bg-[oklch(0.78_0.12_85/0.10)] border border-[oklch(0.78_0.12_85/0.25)] rounded-full px-2 py-0.5">
              <CheckCircle2 size={10} /> Featured
            </span>
          </div>
          <p className="text-xs text-[oklch(0.72_0.015_265)] mb-1">Franz Liszt · S. 141 No. 3</p>
          <p className="text-xs text-[oklch(0.68_0.012_265)] line-clamp-2 leading-relaxed">
            The definitive 1851 G-sharp minor version — one of the most celebrated and technically demanding works in the piano repertoire.
          </p>
          <div className="flex items-center gap-3 mt-2">
            <span className="text-[0.6rem] font-mono text-[oklch(0.68_0.012_265)] border border-[oklch(0.24_0.016_265)] rounded px-1.5 py-0.5">Advanced</span>
            <span className="text-[0.6rem] font-mono text-[oklch(0.68_0.012_265)]">G-sharp minor</span>
          </div>
        </div>
        <ChevronRight size={16} className="text-[oklch(0.40_0.012_265)] group-hover:text-[oklch(0.78_0.12_85)] transition-colors shrink-0 mt-1" />
      </div>
    </button>
  );
}

// ── Featured composition (an uploaded piece, matched by title) ───────────────
const FEATURED_TITLE = /nuvole\s+bianche/i;

function FeaturedCompositionCard({ compositions }: { compositions: any[] }) {
  const [, navigate] = useLocation();
  const comp = compositions.find(c =>
    FEATURED_TITLE.test(((c.analysis as any)?.title ?? c.title ?? "") as string)
  );
  // Fall back to the built-in La Campanella card until the featured piece is in the library
  if (!comp) return <LaCampanellaCard />;
  const a = (comp.analysis as any) ?? {};
  return (
    <button
      onClick={() => navigate(`/composition/${comp.id}`)}
      className="w-full text-left nocturne-card p-5 border-[oklch(0.78_0.12_85/0.30)] hover:border-[oklch(0.78_0.12_85/0.60)] hover:bg-[oklch(0.17_0.016_265)] transition-all duration-200 group cursor-pointer"
    >
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-lg bg-[oklch(0.78_0.12_85/0.15)] border border-[oklch(0.78_0.12_85/0.35)] flex items-center justify-center shrink-0">
          <span className="text-[oklch(0.78_0.12_85)] text-lg font-['Playfair_Display']">♪</span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <p className="font-['Playfair_Display'] font-semibold text-[oklch(0.88_0.01_85)]">{a.title ?? comp.title}</p>
            <span className="inline-flex items-center gap-1 text-[0.65rem] font-mono text-[oklch(0.78_0.12_85)] bg-[oklch(0.78_0.12_85/0.10)] border border-[oklch(0.78_0.12_85/0.25)] rounded-full px-2 py-0.5">
              <CheckCircle2 size={10} /> Featured
            </span>
          </div>
          {a.composer && <p className="text-xs text-[oklch(0.72_0.015_265)] mb-1">{a.composer}</p>}
          {a.overview && (
            <p className="text-xs text-[oklch(0.68_0.012_265)] line-clamp-2 leading-relaxed">{a.overview}</p>
          )}
          <div className="flex items-center gap-3 mt-2">
            {a.difficulty && (
              <span className="text-[0.6rem] font-mono text-[oklch(0.68_0.012_265)] border border-[oklch(0.24_0.016_265)] rounded px-1.5 py-0.5">{a.difficulty}</span>
            )}
            {a.key && <span className="text-[0.6rem] font-mono text-[oklch(0.68_0.012_265)]">{a.key}</span>}
          </div>
        </div>
        <ChevronRight size={16} className="text-[oklch(0.40_0.012_265)] group-hover:text-[oklch(0.78_0.12_85)] transition-colors shrink-0 mt-1" />
      </div>
    </button>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function Home() {
  const [uploading, setUploading] = useState(false);
  const [zipBatch, setZipBatch] = useState<{ name: string; status: 'pending' | 'uploading' | 'done' | 'skipped' | 'error'; error?: string }[]>([]);
  const [zipBatchDone, setZipBatchDone] = useState(false);
  const utils = trpc.useUtils();

  const [retryingAll, setRetryingAll] = useState(false);
  const retryAllMutation = trpc.compositions.retryAnalysis.useMutation();
  const moveToComposerMutation = trpc.compositions.moveToComposer.useMutation();

  const { data: compositions = [], isLoading } = trpc.compositions.list.useQuery();
  const { data: progressSummaries = [] } = trpc.progress.summaryAll.useQuery();

  const errorCompositions = compositions.filter((c: any) => c.status === "error");

  const handleRetryAll = useCallback(async () => {
    if (errorCompositions.length === 0 || retryingAll) return;
    setRetryingAll(true);
    let successCount = 0;
    for (const comp of errorCompositions) {
      try {
        await retryAllMutation.mutateAsync({ id: comp.id });
        successCount++;
      } catch {
        // individual failures are fine — keep going
      }
    }
    utils.compositions.list.invalidate();
    toast.success(`Re-running analysis on ${successCount} composition${successCount !== 1 ? "s" : ""}…`);
    setRetryingAll(false);
  }, [errorCompositions, retryingAll, retryAllMutation, utils]);

  const [clearingFailed, setClearingFailed] = useState(false);
  const clearFailedMutation = trpc.compositions.delete.useMutation();

  const handleClearFailed = useCallback(async () => {
    if (errorCompositions.length === 0 || clearingFailed || retryingAll) return;
    const n = errorCompositions.length;
    if (!window.confirm(`Delete ${n} failed composition${n !== 1 ? "s" : ""}? This can't be undone.`)) return;
    setClearingFailed(true);
    let deleted = 0;
    for (const comp of errorCompositions) {
      try {
        await clearFailedMutation.mutateAsync({ id: comp.id });
        deleted++;
      } catch {
        // keep going — one bad record shouldn't stop the rest
      }
    }
    await utils.compositions.list.invalidate();
    toast.success(`Removed ${deleted} failed composition${deleted !== 1 ? "s" : ""}`);
    setClearingFailed(false);
  }, [errorCompositions, clearingFailed, retryingAll, clearFailedMutation, utils]);

  const handleMoveToComposer = useCallback(async (compositionId: number, composer: string) => {
    await moveToComposerMutation.mutateAsync({ id: compositionId, composer });
    await utils.compositions.list.invalidate();
    toast.success(`Moved to ${composer}.`);
  }, [moveToComposerMutation, utils]);

  // Build a lookup map: compositionId → { completedDays, percentage }
  const progressMap = Object.fromEntries(
    progressSummaries.map((s) => [s.compositionId, s])
  );

  const fetchFromUrlMutation = trpc.fetchFromUrl.useMutation({
    onSuccess: () => {
      utils.compositions.list.invalidate();
      toast.success("Page fetched! AI analysis is running — it will be ready in about 30 seconds.");
    },
    onError: (err) => {
      toast.error("URL fetch failed: " + err.message);
    },
  });

  const scribdImportMutation = trpc.scribd.importByUrl.useMutation({
    onSuccess: (res) => {
      utils.compositions.list.invalidate();
      utils.scribd.getSavedDocs.invalidate();
      if (res.duplicate) toast.info(`"${res.title}" is already in your library.`);
      else toast.success(`Downloaded "${res.title}" from Scribd — AI analysis is running.`);
    },
    onError: (err) => {
      toast.error(err.message, { duration: 10000 });
    },
  });

  const [urlInput, setUrlInput] = useState("");
  const [fetchingUrl, setFetchingUrl] = useState(false);

  const handleFetchUrl = useCallback(async () => {
    const raw = urlInput.trim();
    if (!raw) return;
    // Scribd link or Scribd share text ("I'm reading … Check it out: https://www.scribd.com/document/123")
    if (/scribd\.com\//i.test(raw)) {
      setFetchingUrl(true);
      try {
        await scribdImportMutation.mutateAsync({ text: raw });
        setUrlInput("");
      } catch {
        // error handled by onError
      } finally {
        setFetchingUrl(false);
      }
      return;
    }
    // Auto-prepend https:// if missing
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    setFetchingUrl(true);
    try {
      await fetchFromUrlMutation.mutateAsync({ url });
      setUrlInput("");
    } catch {
      // error handled by onError
    } finally {
      setFetchingUrl(false);
    }
  }, [urlInput, fetchFromUrlMutation, scribdImportMutation]);

  const uploadMutation = trpc.compositions.upload.useMutation({
    onSuccess: () => {
      utils.compositions.list.invalidate();
    },
    onError: () => {},
  });

  // Upload a single PDF file (used both standalone and from ZIP batch)
  const uploadSingleFile = useCallback(async (file: File): Promise<{ duplicate?: boolean }> => {
    const [base64Data, extractedText] = await Promise.all([
      fileToBase64(file),
      extractTextFromFile(file),
    ]);
    const result = await uploadMutation.mutateAsync({
      fileName: file.name,
      mimeType: file.type || "application/pdf",
      base64Data,
      extractedText,
    });
    utils.compositions.list.invalidate();
    return { duplicate: Boolean((result as { duplicate?: boolean }).duplicate) };
  }, [uploadMutation, utils]);

  const handleUpload = useCallback(async (file: File) => {
    const MAX_SIZE = 50 * 1024 * 1024; // 50MB

    // ── ZIP batch import ──────────────────────────────────────────────────
    const isZip = file.type === 'application/zip' ||
      file.type === 'application/x-zip-compressed' ||
      file.name.toLowerCase().endsWith('.zip');

    if (isZip) {
      try {
        const zip = await JSZip.loadAsync(file);
        // Collect all PDF entries (skip __MACOSX and hidden files)
        const pdfEntries: { name: string; entry: JSZip.JSZipObject }[] = [];
        zip.forEach((relativePath, entry) => {
          if (entry.dir) return;
          const lower = relativePath.toLowerCase();
          if (lower.includes('__macosx') || lower.includes('/._')) return;
          if (!lower.endsWith('.pdf')) return;
          // Use just the filename, not the full path
          const fileName = relativePath.split('/').pop() ?? relativePath;
          pdfEntries.push({ name: fileName, entry });
        });

        if (pdfEntries.length === 0) {
          toast.error('No PDF files found inside the ZIP.');
          return;
        }

        // Initialize batch state
        setZipBatch(pdfEntries.map(e => ({ name: e.name, status: 'pending' as const })));
        setZipBatchDone(false);

        let successCount = 0;
        let errorCount = 0;
        let skippedCount = 0;

        for (let i = 0; i < pdfEntries.length; i++) {
          const { name, entry } = pdfEntries[i];
          setZipBatch(prev => prev.map((item, idx) =>
            idx === i ? { ...item, status: 'uploading' } : item
          ));
          try {
            const arrayBuffer = await entry.async('arraybuffer');
            if (arrayBuffer.byteLength > MAX_SIZE) {
              setZipBatch(prev => prev.map((item, idx) =>
                idx === i ? { ...item, status: 'error', error: 'File too large (>50MB)' } : item
              ));
              errorCount++;
              continue;
            }
            const pdfFile = new File([arrayBuffer], name, { type: 'application/pdf' });
            const outcome = await uploadSingleFile(pdfFile);
            setZipBatch(prev => prev.map((item, idx) =>
              idx === i ? { ...item, status: outcome.duplicate ? 'skipped' : 'done', error: outcome.duplicate ? 'Already in library' : undefined } : item
            ));
            if (outcome.duplicate) skippedCount++;
            else successCount++;
          } catch (err: any) {
            setZipBatch(prev => prev.map((item, idx) =>
              idx === i ? { ...item, status: 'error', error: err?.message ?? 'Upload failed' } : item
            ));
            errorCount++;
          }
        }

        setZipBatchDone(true);
        if (successCount > 0) {
          toast.success(`ZIP import complete: ${successCount} score${successCount !== 1 ? 's' : ''} imported${skippedCount > 0 ? `, ${skippedCount} duplicate${skippedCount !== 1 ? 's' : ''} skipped` : ''}${errorCount > 0 ? `, ${errorCount} failed` : ''}.`);
        } else {
          toast.error(`ZIP import failed: all ${errorCount} files had errors.`);
        }
        utils.compositions.list.invalidate();
      } catch (err: any) {
        toast.error('Could not read ZIP file: ' + (err?.message ?? 'Unknown error'));
      }
      return;
    }

    // ── Single file upload ────────────────────────────────────────────────
    if (file.size > MAX_SIZE) {
      toast.error("File is too large. Please upload a file under 50MB.");
      return;
    }

    setUploading(true);
    try {
      const outcome = await uploadSingleFile(file);
      toast[outcome.duplicate ? "info" : "success"](outcome.duplicate ? "That score is already in your library — no duplicate was added." : "Score uploaded! AI analysis is running — it will be ready in about 30 seconds.");
    } catch (err: any) {
      toast.error("Upload failed: " + (err?.message ?? 'Unknown error'));
    } finally {
      setUploading(false);
    }
  }, [uploadSingleFile, utils]);

  return (
    <div className="min-h-screen bg-[oklch(0.12_0.018_265)] text-[oklch(0.92_0.01_85)]">

      {/* ── HERO ──────────────────────────────────────────────────────────── */}
      <header className="relative overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-30"
          style={{ backgroundImage: `url(${HERO_BG})` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[oklch(0.12_0.018_265/0.6)] to-[oklch(0.12_0.018_265)]" />

        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-24">
          {/* Nav */}
          <NavBar />

          {/* Hero text */}
          <div className="max-w-3xl">
            <p className="font-mono text-[0.65rem] text-[oklch(0.78_0.12_85)] uppercase tracking-[0.25em] mb-4">
              AI-Powered Practice Framework Generator
            </p>
            <h1 className="font-['Playfair_Display'] font-black text-3xl sm:text-5xl lg:text-7xl leading-tight sm:leading-none mb-4 sm:mb-6">
              <span className="text-[oklch(0.92_0.01_85)]">Master Any</span>
              <br />
              <span className="text-[oklch(0.78_0.12_85)] italic">Piano Composition</span>
            </h1>
            <p className="text-[oklch(0.65_0.015_265)] text-sm sm:text-lg max-w-xl leading-relaxed">
              Upload any piano score — PDF or image — and receive a complete technical analysis, targeted Hanon exercise mapping, and a personalized 30-day practice framework generated by AI.
            </p>
          </div>
        </div>
      </header>

      {/* ── MAIN CONTENT ──────────────────────────────────────────────────── */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 pb-24">

        {/* How it works */}
        <div className="grid sm:grid-cols-3 gap-4 mb-16">
          {[
            { step: "01", title: "Upload Your Score", desc: "Drag and drop any piano score as a PDF or image file." },
            { step: "02", title: "AI Analyzes the Piece", desc: "Our AI identifies technical challenges, key, difficulty, and relevant Hanon exercises." },
            { step: "03", title: "Get Your 30-Day Plan", desc: "Receive a personalized daily practice schedule with milestones and goals." },
          ].map(({ step, title, desc }) => (
            <div key={step} className="nocturne-card p-5">
              <p className="font-mono text-[oklch(0.78_0.12_85)] text-2xl font-bold mb-3">{step}</p>
              <h3 className="font-['Playfair_Display'] font-semibold text-[oklch(0.88_0.01_85)] mb-2">{title}</h3>
              <p className="text-sm text-[oklch(0.72_0.015_265)] leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>

        {/* Upload zone */}
        <div className="mb-16">
          <div className="flex items-center gap-3 mb-6">
            <span className="text-[oklch(0.78_0.12_85)]">♪</span>
            <div className="flex-1 h-px bg-gradient-to-r from-[oklch(0.78_0.12_85/0.4)] to-transparent" />
            <p className="font-mono text-[0.6rem] text-[oklch(0.78_0.12_85)] uppercase tracking-[0.25em]">Upload a Score or ZIP Folder</p>
            <div className="flex-1 h-px bg-gradient-to-l from-[oklch(0.78_0.12_85/0.4)] to-transparent" />
            <span className="text-[oklch(0.78_0.12_85)]">♪</span>
          </div>

          {/* ZIP batch progress panel */}
          {zipBatch.length > 0 && (
            <div className="nocturne-card p-5 mb-4">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Archive size={14} className="text-[oklch(0.78_0.12_85)]" />
                  <p className="text-sm font-semibold text-[oklch(0.88_0.01_85)]">
                    ZIP Import — {zipBatch.filter(f => f.status === 'done').length}/{zipBatch.length} imported
                  </p>
                </div>
                {zipBatchDone && (
                  <button
                    onClick={() => { setZipBatch([]); setZipBatchDone(false); }}
                    className="text-xs font-mono text-[oklch(0.55_0.012_265)] hover:text-[oklch(0.78_0.12_85)] transition-colors"
                  >
                    Dismiss
                  </button>
                )}
              </div>
              {/* Progress bar */}
              <div className="h-1.5 w-full rounded-full bg-[oklch(0.20_0.016_265)] overflow-hidden mb-4">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[oklch(0.65_0.10_85)] to-[oklch(0.78_0.12_85)] transition-all duration-500"
                  style={{ width: `${Math.round((zipBatch.filter(f => f.status === 'done' || f.status === 'skipped' || f.status === 'error').length / zipBatch.length) * 100)}%` }}
                />
              </div>
              {/* Per-file list */}
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {zipBatch.map((item, i) => (
                  <div key={i} className="flex items-center gap-2.5 text-xs">
                    <span className="shrink-0 w-4 h-4 flex items-center justify-center">
                      {item.status === 'pending' && <span className="w-2 h-2 rounded-full bg-[oklch(0.35_0.010_265)]" />}
                      {item.status === 'uploading' && <Loader2 size={12} className="text-[oklch(0.78_0.12_85)] animate-spin" />}
                      {item.status === 'done' && <CheckCircle2 size={12} className="text-emerald-400" />}
                      {item.status === 'skipped' && <Check size={12} className="text-amber-300" />}
                      {item.status === 'error' && <AlertCircle size={12} className="text-red-400" />}
                    </span>
                    <span className={`flex-1 truncate font-mono ${
                      item.status === 'done' ? 'text-[oklch(0.72_0.015_265)]' :
                      item.status === 'skipped' ? 'text-amber-300/80' :
                      item.status === 'error' ? 'text-red-400' :
                      item.status === 'uploading' ? 'text-[oklch(0.88_0.01_85)]' :
                      'text-[oklch(0.45_0.012_265)]'
                    }`}>{item.name}</span>
                    {item.status === 'error' && item.error && (
                      <span className="shrink-0 text-[0.6rem] text-red-400/70">{item.error}</span>
                    )}
                    {item.status === 'skipped' && item.error && (
                      <span className="shrink-0 text-[0.6rem] text-amber-300/70">{item.error}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {uploading || fetchingUrl ? (
            <div className="rounded-2xl border-2 border-dashed border-[oklch(0.78_0.12_85/0.4)] p-12 text-center">
              <div className="flex flex-col items-center gap-4">
                <Loader2 size={40} className="text-[oklch(0.78_0.12_85)] animate-spin" />
                <p className="font-['Playfair_Display'] text-xl text-[oklch(0.88_0.01_85)]">
                  {fetchingUrl ? "Fetching page…" : "Uploading your score…"}
                </p>
                <p className="text-sm text-[oklch(0.72_0.015_265)]">
                  {fetchingUrl ? "Reading the page and sending to AI" : "Sending to AI for analysis"}
                </p>
              </div>
            </div>
          ) : (
            <>
              <UploadZone onUpload={handleUpload} />

              {/* URL input row */}
              <div className="mt-4 flex items-center gap-2">
                <div className="flex-1 flex items-center gap-2 rounded-xl border border-[oklch(0.28_0.016_265)] bg-[oklch(0.14_0.010_265)] px-3 py-2.5 focus-within:border-[oklch(0.55_0.08_85)] transition-colors">
                  <Link size={14} className="shrink-0 text-[oklch(0.45_0.015_265)]" />
                  <input
                    type="text"
                    inputMode="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleFetchUrl()}
                    placeholder="Paste a Scribd share link or any sheet-music URL (e.g. https://www.scribd.com/document/…)"
                    className="flex-1 bg-transparent text-sm text-[oklch(0.88_0.01_85)] placeholder:text-[oklch(0.38_0.012_265)] outline-none min-w-0"
                  />
                  {urlInput && (
                    <button
                      onClick={() => setUrlInput("")}
                      className="shrink-0 text-[oklch(0.40_0.012_265)] hover:text-[oklch(0.65_0.015_265)] transition-colors"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
                <button
                  onClick={handleFetchUrl}
                  disabled={!urlInput.trim()}
                  className="shrink-0 px-4 py-2.5 rounded-xl bg-[oklch(0.78_0.12_85)] text-[oklch(0.12_0.018_265)] text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[oklch(0.85_0.12_85)] active:scale-[0.97] transition-all duration-150"
                >
                  Analyze URL
                </button>
              </div>
              <p className="mt-2 text-xs text-[oklch(0.38_0.012_265)] text-center">
                Or paste a link to any public webpage — the portal will fetch and analyze its content
              </p>
            </>
          )}
        </div>

        {/* Unified Find Any Piece */}
        <FindAnyPiece />

        {/* My Scribd Library */}
        <MyScribdLibrary />

        {/* Composition library */}
        <div>
          <div className="flex items-center gap-3 mb-6">
            <span className="text-[oklch(0.78_0.12_85)]">♪</span>
            <div className="flex-1 h-px bg-gradient-to-r from-[oklch(0.78_0.12_85/0.4)] to-transparent" />
            <p className="font-mono text-[0.6rem] text-[oklch(0.78_0.12_85)] uppercase tracking-[0.25em]">Your Library</p>
            <div className="flex-1 h-px bg-gradient-to-l from-[oklch(0.78_0.12_85/0.4)] to-transparent" />
            <span className="text-[oklch(0.78_0.12_85)]">♪</span>
          </div>

          {/* Retry All Errors button — only shown when there are error compositions */}
          {errorCompositions.length > 0 && (
            <div className="mb-4 flex items-center justify-between nocturne-card px-4 py-3">
              <p className="text-xs text-[oklch(0.72_0.015_265)]">
                <span className="text-red-400 font-semibold">{errorCompositions.length}</span> composition{errorCompositions.length !== 1 ? "s" : ""} failed analysis
              </p>
              <div className="flex items-center gap-2">
              <button
                onClick={handleRetryAll}
                disabled={retryingAll || clearingFailed}
                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-[oklch(0.78_0.12_85/0.15)] border border-[oklch(0.78_0.12_85/0.4)] text-[oklch(0.78_0.12_85)] hover:bg-[oklch(0.78_0.12_85/0.25)] active:scale-[0.97] disabled:opacity-50 transition-all duration-150"
              >
                {retryingAll ? <Loader2 size={11} className="animate-spin" /> : <ArrowRight size={11} />}
                {retryingAll ? "Retrying all…" : `Retry All ${errorCompositions.length} Errors`}
              </button>
              <button
                onClick={handleClearFailed}
                disabled={clearingFailed || retryingAll}
                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/40 text-red-400 hover:bg-red-500/20 active:scale-[0.97] disabled:opacity-50 transition-all duration-150"
              >
                {clearingFailed ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
                {clearingFailed ? "Clearing…" : "Clear Failed"}
              </button>
            </div>
            </div>
          )}

          <ComposerFolderLibrary
            compositions={compositions}
            progressMap={progressMap}
            isLoading={isLoading}
            renderFeatured={() => <FeaturedCompositionCard compositions={compositions} />}
            renderCard={(comp, ps) => (
              <CompositionCard composition={comp} progressSummary={ps} />
            )}
            onMoveToComposer={handleMoveToComposer}
          />
        </div>

      </main>

      {/* ── FOOTER ────────────────────────────────────────────────────────── */}
      <footer className="border-t border-[oklch(0.20_0.014_265)] py-8">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center gap-2 sm:justify-between">
          <div className="flex items-center gap-3">
            <img src={LOGO_TREBLE} alt="" className="h-6 w-auto" />
            <p className="text-xs text-[oklch(0.40_0.012_265)]">Piano Mastery Portal</p>
          </div>
          <p className="text-xs text-[oklch(0.30_0.010_265)]">Powered by AI · Hanon 60 Exercises</p>
        </div>
      </footer>
    </div>
  );
}
