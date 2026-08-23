/** Signal/Room: Analog Afterglow interactive receiver. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  Disc3,
  Download,
  ExternalLink,
  Heart,
  History,
  House,
  LibraryBig,
  ListMusic,
  LoaderCircle,
  Maximize2,
  Music2,
  Pause,
  Play,
  Radio,
  Repeat2,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { secondsToClock, type DiscoveryItem, type DiscoveryResult, type Track } from "@/services/saavn";
import { trpc } from "@/lib/trpc";

const exportAssetBase = import.meta.env.VITE_SIGNAL_ROOM_ASSET_BASE;
const signalAsset = (filename: string, hostedPath: string) => exportAssetBase ? `${exportAssetBase.replace(/\/$/, "")}/${filename}` : hostedPath;
const HERO_IMAGE = signalAsset("signal-room-hero.jpg", "/manus-storage/signal-room-hero_063637bb.jpg");
const NIGHT_IMAGE = signalAsset("signal-room-night-shift.jpg", "/manus-storage/signal-room-night-shift_83eb8759.jpg");
const SUNRISE_IMAGE = signalAsset("signal-room-sunrise.jpg", "/manus-storage/signal-room-sunrise_b1133400.jpg");
const STATIC_IMAGE = signalAsset("signal-room-static.jpg", "/manus-storage/signal-room-static_83831610.jpg");
const LOGO_IMAGE = signalAsset("signal-room-mark.png", "/manus-storage/signal-room-mark_6f0ec0d5.png");
const signalBars = [22, 44, 30, 62, 35, 76, 48, 88, 57, 31, 69, 42, 83, 55, 29, 63, 45, 75, 38, 58];

type View = "home" | "search" | "library" | "history" | "playlist";
type SearchTab = "all" | "songs" | "albums" | "artists" | "playlists";
type DownloadRecord = { id: string; track: Track; quality: string; downloadedAt: string };
const EMPTY_DISCOVERY: DiscoveryResult = { topResults: [], artists: [], songs: [], albums: [], playlists: [] };

const programmes = [
  { id: "fresh", channel: "CH 01", title: "Fresh finds", detail: "Today’s top entry and new release pulse", image: SUNRISE_IMAGE, frequency: 89.7, trackIndex: 0 },
  { id: "flow", channel: "CH 02", title: "Bollywood flow", detail: "A continuous run of the daily chart", image: NIGHT_IMAGE, frequency: 96.4, trackIndex: 2 },
  { id: "after", channel: "CH 03", title: "After hours", detail: "The late-night stretch of your queue", image: STATIC_IMAGE, frequency: 104.8, trackIndex: 5 },
];

function readStored<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const stored = window.localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as T) : fallback;
  } catch {
    return fallback;
  }
}

function TrackArtwork({ track, className = "" }: { track?: Track | null; className?: string }) {
  if (track?.image) return <img src={track.image} alt={`${track.title} cover artwork`} className={`object-cover ${className}`} />;
  return <img src={STATIC_IMAGE} alt="Signal texture" className={`object-cover ${className}`} />;
}

export default function Home() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blockAutoAdvanceRef = useRef(false);
  const [view, setView] = useState<View>("home");
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [activeSearchTab, setActiveSearchTab] = useState<SearchTab>("all");
  const [isSearchTransitioning, setIsSearchTransitioning] = useState(false);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [mediaDuration, setMediaDuration] = useState<number | null>(null);
  const [volume, setVolume] = useState(0.82);
  const [frequency, setFrequency] = useState(96.4);
  const [activeProgramme, setActiveProgramme] = useState("night");
  const [isShuffled, setIsShuffled] = useState(false);
  const [isRepeated, setIsRepeated] = useState(false);
  const [isPlayerOpen, setIsPlayerOpen] = useState(false);
  const [downloadTarget, setDownloadTarget] = useState<Track | null>(null);
  const [collectionTarget, setCollectionTarget] = useState<DiscoveryItem | null>(null);
  const [playlistDetail, setPlaylistDetail] = useState<DiscoveryItem | null>(null);
  const [artistTarget, setArtistTarget] = useState<DiscoveryItem | null>(null);
  const [artistQueue, setArtistQueue] = useState<Track[]>([]);
  const openedCollectionRef = useRef("");
  const [savedTracks, setSavedTracks] = useState<Record<string, Track>>(() => readStored("signal-room:saved", {}));
  const [historyTracks, setHistoryTracks] = useState<Track[]>(() => readStored("signal-room:history", []));
  const [downloads, setDownloads] = useState<DownloadRecord[]>(() => readStored("signal-room:downloads", []));

  const archiveSearch = trpc.archive.search.useQuery(
    { query: submittedSearch, limit: 14, tab: activeSearchTab },
    { enabled: Boolean(submittedSearch), staleTime: 5 * 60_000, gcTime: 30 * 60_000, retry: 1, retryDelay: 250, refetchOnWindowFocus: false },
  );
  const collectionSearch = trpc.archive.collection.useQuery(
    { type: collectionTarget?.type === "playlist" ? "playlist" : "album", id: collectionTarget?.id ?? "unselected" },
    { enabled: Boolean(collectionTarget), staleTime: 5 * 60_000, retry: 1, refetchOnWindowFocus: false },
  );
  const dailyTop10 = trpc.trending.dailyTop10.useQuery(undefined, { staleTime: 60 * 60 * 1000, retry: 1, refetchOnWindowFocus: false });
  const discovery: DiscoveryResult = submittedSearch && !isSearchTransitioning ? archiveSearch.data ?? EMPTY_DISCOVERY : EMPTY_DISCOVERY;
  const tracks = discovery.songs;
  const collectionTracks: Track[] = collectionSearch.data ?? [];
  const trendingTracks: Track[] = dailyTop10.data ?? [];
  const isSearching = Boolean(submittedSearch) && (isSearchTransitioning || (!archiveSearch.data && (archiveSearch.isLoading || archiveSearch.isFetching)));
  const searchError = !isSearchTransitioning && submittedSearch ? archiveSearch.error?.message ?? "" : "";
  const activeSource = view === "home" ? trendingTracks : view === "library" ? Object.values(savedTracks) : view === "history" ? historyTracks : collectionTracks.length ? collectionTracks : artistQueue.length ? artistQueue : tracks;
  const queue = useMemo(() => activeSource, [activeSource]);
  const activeIndex = queue.findIndex(track => track.id === currentTrack?.id);
  const trackDuration = currentTrack?.duration || 0;
  const playbackDuration = trackDuration;
  const progress = playbackDuration ? Math.min(100, (elapsed / playbackDuration) * 100) : 0;
  const downloadChoices = currentTrack?.downloadUrls ?? [];
  const rememberMediaDuration = (event: React.SyntheticEvent<HTMLAudioElement>) => {
    const nextDuration = event.currentTarget.duration;
    if (Number.isFinite(nextDuration) && nextDuration > 0) setMediaDuration(nextDuration);
  };
  const seekWithinTrack = (next: number) => {
    const audioDuration = audioRef.current?.duration;
    const actualDuration = mediaDuration ?? (Number.isFinite(audioDuration) && (audioDuration ?? 0) > 0 ? audioDuration : playbackDuration);
    if (!actualDuration) return;
    const endBuffer = Math.max(0.25, Math.min(1, actualDuration * 0.02));
    const safeEnd = Math.max(0, actualDuration - endBuffer);
    const bounded = Math.max(0, Math.min(next, safeEnd));
    blockAutoAdvanceRef.current = next >= safeEnd;
    setElapsed(bounded);
    if (audioRef.current) audioRef.current.currentTime = bounded;
  };

  useEffect(() => { window.localStorage.setItem("signal-room:saved", JSON.stringify(savedTracks)); }, [savedTracks]);
  useEffect(() => { window.localStorage.setItem("signal-room:history", JSON.stringify(historyTracks)); }, [historyTracks]);
  useEffect(() => { window.localStorage.setItem("signal-room:downloads", JSON.stringify(downloads)); }, [downloads]);
  useEffect(() => {
    if (!submittedSearch || (!archiveSearch.isLoading && !archiveSearch.isFetching)) setIsSearchTransitioning(false);
  }, [archiveSearch.isFetching, archiveSearch.isLoading, submittedSearch]);

  useEffect(() => {
    const term = search.trim();
    if (!term) {
      if (submittedSearch) {
        clearReceiver();
        setSubmittedSearch("");
        setCollectionTarget(null);
        setPlaylistDetail(null);
        setArtistTarget(null);
        setArtistQueue([]);
      }
      setIsSearchTransitioning(false);
      return;
    }
    if (term === submittedSearch) return;
    const timer = window.setTimeout(() => startSearch(term), 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!collectionTarget || !collectionTracks.length) return;
    const collectionKey = `${collectionTarget.type}:${collectionTarget.id}`;
    if (openedCollectionRef.current === collectionKey) return;
    openedCollectionRef.current = collectionKey;
    selectTrack(collectionTracks[0], collectionTarget.type !== "playlist");
    if (collectionTarget.type !== "playlist") setIsPlayerOpen(true);
  }, [collectionTarget, collectionTracks]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack?.audioUrl) return;
    blockAutoAdvanceRef.current = false;
    setMediaDuration(null);
    audio.src = currentTrack.audioUrl;
    audio.volume = volume;
    setElapsed(0);
    if (isPlaying) audio.play().catch(() => setIsPlaying(false));
  }, [currentTrack]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  function rememberTrack(track: Track) {
    setHistoryTracks(existing => [track, ...existing.filter(item => item.id !== track.id)].slice(0, 50));
  }

  function selectTrack(track: Track, shouldPlay = true) {
    setCurrentTrack(track);
    rememberTrack(track);
    setIsPlaying(shouldPlay);
  }

  function selectTrackFromRow(track: Track) {
    if (currentTrack?.id === track.id) {
      setIsPlayerOpen(true);
      return;
    }
    selectTrack(track);
  }

  function togglePlay() {
    const audio = audioRef.current;
    if (!currentTrack) {
      const firstAvailable = view === "home" ? trendingTracks[0] : view === "search" ? tracks[0] : activeSource[0];
      if (firstAvailable) selectTrack(firstAvailable);
      return;
    }
    if (!audio) return;
    if (audio.paused) {
      blockAutoAdvanceRef.current = false;
      audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
    else { audio.pause(); setIsPlaying(false); }
  }

  function moveTrack(direction: 1 | -1) {
    if (!queue.length) return;
    const nextIndex = isShuffled
      ? Math.floor(Math.random() * queue.length)
      : activeIndex < 0
        ? (direction > 0 ? 0 : queue.length - 1)
        : (activeIndex + direction + queue.length) % queue.length;
    selectTrack(queue[nextIndex]);
  }

  function onTrackEnded() {
    if (blockAutoAdvanceRef.current) {
      blockAutoAdvanceRef.current = false;
      const audio = audioRef.current;
      const observedDuration = audio?.duration ?? 0;
      const finalDuration = Number.isFinite(observedDuration) && observedDuration > 0 ? observedDuration : playbackDuration;
      const pausedAt = Math.max(0, finalDuration - Math.max(0.25, Math.min(1, finalDuration * 0.02)));
      if (audio) {
        audio.pause();
        audio.currentTime = pausedAt;
      }
      setElapsed(pausedAt);
      setIsPlaying(false);
      return;
    }
    if (isRepeated && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => setIsPlaying(false));
      return;
    }
    moveTrack(1);
  }

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const term = search.trim();
    if (!term) return;
    startSearch(term);
  }

  function startSearch(term: string) {
    if (term === submittedSearch) return;
    clearReceiver();
    setCollectionTarget(null);
    setPlaylistDetail(null);
    setArtistTarget(null);
    setArtistQueue([]);
    openedCollectionRef.current = "";
    setActiveSearchTab("all");
    setIsSearchTransitioning(true);
    setView("search");
    setSubmittedSearch(term);
  }

  function clearReceiver() {
    audioRef.current?.pause();
    setCurrentTrack(null);
    setIsPlaying(false);
    setElapsed(0);
    setIsPlayerOpen(false);
  }

  function openCollection(item: DiscoveryItem) {
    clearReceiver();
    openedCollectionRef.current = "";
    setArtistTarget(null);
    setArtistQueue([]);
    setPlaylistDetail(item.type === "playlist" ? item : null);
    if (item.type === "playlist") setView("playlist");
    setCollectionTarget(item);
  }

  function openArtist(item: DiscoveryItem) {
    clearReceiver();
    setCollectionTarget(null);
    openedCollectionRef.current = "";
    const normalizedArtist = item.title.toLocaleLowerCase();
    const matchingTracks = tracks.filter(track => track.artist.toLocaleLowerCase().includes(normalizedArtist));
    const nextQueue = matchingTracks.length ? matchingTracks : tracks;
    setArtistTarget(item);
    setArtistQueue(nextQueue);
    if (nextQueue[0]) selectTrack(nextQueue[0]);
  }

  function toggleSave(track: Track) {
    setSavedTracks(existing => {
      const next = { ...existing };
      if (next[track.id]) delete next[track.id];
      else next[track.id] = track;
      return next;
    });
  }

  function activateProgramme(programme: (typeof programmes)[number]) {
    const candidate = trendingTracks[programme.trackIndex] ?? tracks[programme.trackIndex] ?? currentTrack;
    setActiveProgramme(programme.id);
    setFrequency(programme.frequency);
    setView("home");
    if (candidate) selectTrack(candidate);
  }

  function tuneFrequency(nextFrequency: number) {
    setFrequency(nextFrequency);
    const nearest = programmes.reduce((closest, programme) => (
      Math.abs(programme.frequency - nextFrequency) < Math.abs(closest.frequency - nextFrequency) ? programme : closest
    ));
    if (Math.abs(nearest.frequency - nextFrequency) <= 1.4) activateProgramme(nearest);
  }

  function retrySearch() { void archiveSearch.refetch(); }

  async function downloadTrack(track: Track, quality: string, url: string) {
    const suffix = quality === "Preview" ? "m4a" : "mp3";
    const name = `${track.title} - ${track.artist}`.replace(/[/\\?%*:|"<>]/g, "").slice(0, 120);
    const filename = `${name} (${quality}).${suffix}`;
    try {
      // Large 320kbps tracks can exceed a serverless function response limit.
      // Saavn's media host exposes CORS, so fetch the listener-authorized source
      // directly and turn it into a same-origin blob download instead.
      const response = await fetch(url, { headers: { Accept: "audio/mpeg,audio/*;q=0.9,*/*;q=0.1" } });
      if (!response.ok) throw new Error("Audio transfer failed");
      const blobUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch {
      // Preserve a usable route for a source host that does not permit CORS.
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.target = "_blank";
      anchor.rel = "noreferrer";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    }
    setDownloads(existing => [{ id: `${track.id}-${quality}-${Date.now()}`, track, quality, downloadedAt: new Date().toLocaleString() }, ...existing].slice(0, 30));
    setDownloadTarget(null);
  }

  function goTo(nextView: View) {
    if (nextView !== view) clearReceiver();
    if (nextView !== "search") {
      setCollectionTarget(null);
      setPlaylistDetail(null);
      setArtistTarget(null);
      setArtistQueue([]);
      openedCollectionRef.current = "";
    }
    if (nextView === "search") {
      setSearch("");
      setSubmittedSearch("");
    }
    setView(nextView);
  }

  return (
    <div className="signal-app min-h-screen overflow-x-hidden pb-[12.5rem] text-[#f5efe3] sm:pb-[13.5rem] lg:pb-36">
      <audio ref={audioRef} onLoadedMetadata={rememberMediaDuration} onDurationChange={rememberMediaDuration} onTimeUpdate={event => setElapsed(event.currentTarget.currentTime)} onEnded={onTrackEnded} onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} />
      <div className="noise-layer pointer-events-none fixed inset-0 z-0" />

      <aside className="station-rail fixed inset-y-0 left-0 z-30 hidden w-[92px] flex-col items-center border-r border-white/10 bg-[#121312]/85 px-3 py-7 backdrop-blur-xl lg:flex">
        <img src={LOGO_IMAGE} alt="Signal/Room" className="h-12 w-12 object-contain" />
        <div className="mt-9 h-px w-8 bg-white/15" />
        <nav className="mt-6 flex flex-col gap-2" aria-label="Primary navigation">
          <RailButton label="Home" active={view === "home"} onClick={() => goTo("home")}><House size={18} /></RailButton>
          <RailButton label="Search" active={view === "search"} onClick={() => goTo("search")}><Search size={18} /></RailButton>
          <RailButton label="Library" active={view === "library"} onClick={() => goTo("library")}><LibraryBig size={18} /></RailButton>
          <RailButton label="History" active={view === "history"} onClick={() => goTo("history")}><History size={18} /></RailButton>
        </nav>
        <div className="mt-auto flex flex-col items-center gap-4"><span className="rail-live-dot" /><p className="vertical-meta">EST. 2026</p></div>
      </aside>

      <nav className="mobile-station-nav fixed inset-x-0 bottom-0 z-50 grid grid-cols-4 border-t border-white/10 bg-[#11120f]/95 px-2 py-2 backdrop-blur-xl lg:hidden" aria-label="Mobile navigation">
        <MobileNavButton label="Home" active={view === "home"} onClick={() => goTo("home")}><House size={18} /></MobileNavButton>
        <MobileNavButton label="Search" active={view === "search"} onClick={() => goTo("search")}><Search size={18} /></MobileNavButton>
        <MobileNavButton label="Library" active={view === "library"} onClick={() => goTo("library")}><LibraryBig size={18} /></MobileNavButton>
        <MobileNavButton label="History" active={view === "history"} onClick={() => goTo("history")}><History size={18} /></MobileNavButton>
      </nav>

      <main className="relative z-10 lg:ml-[92px]">
        <header className="border-b border-white/10 px-5 py-4 sm:px-8 lg:px-10">
          <div className="mx-auto flex max-w-[1540px] items-center gap-3">
            <img src={LOGO_IMAGE} alt="" className="h-10 w-10 object-contain lg:hidden" />
            <form onSubmit={submitSearch} className="search-console group mx-auto flex w-full max-w-[620px] items-center gap-3 px-4 py-3">
              <Search size={18} className="text-[#ee6b3a]" />
              <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search artists, songs, albums" aria-label="Search the music archive" className="min-w-0 flex-1 bg-transparent font-mono text-sm text-[#f5efe3] outline-none placeholder:text-[#9f998d]" />
              <kbd className="hidden border border-white/15 px-1.5 py-0.5 font-mono text-[10px] text-[#a8b59a] sm:block">↵</kbd>
            </form>
            <div className="brand-plate hidden items-center gap-2 md:flex"><img src={LOGO_IMAGE} alt="" className="h-7 w-7 object-contain" /><span className="font-mono text-[11px] font-medium uppercase tracking-[.2em] text-[#f5efe3]">Signal<span className="mx-1.5 text-[#ee6b3a]">/</span>Room</span></div>
          </div>
        </header>

        <div className="mx-auto max-w-[1540px] px-5 py-7 sm:px-8 lg:px-10 lg:py-10">
          {view === "home" && (
            <HomeSection
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              saved={currentTrack ? Boolean(savedTracks[currentTrack.id]) : false}
              frequency={frequency}
              activeProgramme={activeProgramme}
              programmes={programmes}
              trending={trendingTracks}
              dailyError={dailyTop10.error?.message ?? ""}
              isDailyLoading={dailyTop10.isLoading}
              onTogglePlay={togglePlay}
              onToggleSave={() => currentTrack && toggleSave(currentTrack)}
              onFrequency={tuneFrequency}
              onProgramme={activateProgramme}
              onPlayTrack={selectTrackFromRow}
              onShowHistory={() => goTo("history")}
              onShowPlayer={() => setIsPlayerOpen(true)}
            />
          )}
          {view === "search" && <ZipSearchSection query={submittedSearch} discovery={discovery} isSearching={isSearching} error={searchError} savedTracks={savedTracks} currentTrack={currentTrack} activeTab={activeSearchTab} onTabChange={setActiveSearchTab} onRetry={retrySearch} onPlay={selectTrackFromRow} onSave={toggleSave} onOpenCollection={openCollection} onOpenArtist={openArtist} />}
          {view === "playlist" && playlistDetail && <PlaylistDetail playlist={playlistDetail} tracks={collectionTracks} currentTrack={currentTrack} savedTracks={savedTracks} isLoading={collectionSearch.isLoading || collectionSearch.isFetching} error={collectionSearch.error?.message ?? ""} onBack={() => { setView("search"); setPlaylistDetail(null); }} onRetry={() => void collectionSearch.refetch()} onPlayAll={() => collectionTracks[0] && selectTrack(collectionTracks[0])} onPlayTrack={selectTrackFromRow} onSave={toggleSave} />}
          {view === "library" && <LibrarySection tracks={Object.values(savedTracks)} downloads={downloads} onPlay={selectTrackFromRow} onRemove={toggleSave} />}
          {view === "history" && <HistorySection tracks={historyTracks} onPlay={selectTrackFromRow} onClear={() => setHistoryTracks([])} />}
        </div>
      </main>

      <PlayerDeck currentTrack={currentTrack} isPlaying={isPlaying} saved={currentTrack ? Boolean(savedTracks[currentTrack.id]) : false} elapsed={elapsed} duration={playbackDuration} progress={progress} volume={volume} isShuffled={isShuffled} isRepeated={isRepeated} onPlay={togglePlay} onPrevious={() => moveTrack(-1)} onNext={() => moveTrack(1)} onSave={() => currentTrack && toggleSave(currentTrack)} onShuffle={() => setIsShuffled(value => !value)} onRepeat={() => setIsRepeated(value => !value)} onProgress={seekWithinTrack} onVolume={setVolume} onExpand={() => setIsPlayerOpen(true)} />

      {isPlayerOpen && <FullPlayer currentTrack={currentTrack} queue={queue} isPlaying={isPlaying} elapsed={elapsed} duration={playbackDuration} progress={progress} volume={volume} onClose={() => setIsPlayerOpen(false)} onPlay={togglePlay} onPrevious={() => moveTrack(-1)} onNext={() => moveTrack(1)} onSelectTrack={selectTrack} onProgress={seekWithinTrack} onVolume={setVolume} onOpenDownload={() => currentTrack && setDownloadTarget(currentTrack)} />}
      {downloadTarget && <DownloadDialog track={downloadTarget} onClose={() => setDownloadTarget(null)} onDownload={downloadTrack} />}
    </div>
  );
}

function HomeSection({ currentTrack, isPlaying, saved, frequency, activeProgramme, programmes: programmeList, trending, dailyError, isDailyLoading, onTogglePlay, onToggleSave, onFrequency, onProgramme, onPlayTrack, onShowHistory, onShowPlayer }: { currentTrack: Track | null; isPlaying: boolean; saved: boolean; frequency: number; activeProgramme: string; programmes: typeof programmes; trending: Track[]; dailyError: string; isDailyLoading: boolean; onTogglePlay: () => void; onToggleSave: () => void; onFrequency: (value: number) => void; onProgramme: (programme: (typeof programmes)[number]) => void; onPlayTrack: (track: Track) => void; onShowHistory: () => void; onShowPlayer: () => void }) {
  return <>
    <section className="home-hero-grid mb-9 gap-6">
      <div className="on-air-panel relative min-h-[340px] overflow-hidden border border-white/10 p-6 sm:min-h-[390px] sm:p-9">
        <img src={HERO_IMAGE} alt="Vintage studio receiver" className="absolute inset-0 h-full w-full object-cover object-center opacity-65" /><div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(18,19,18,.96)_0%,rgba(18,19,18,.76)_48%,rgba(18,19,18,.1)_100%)]" />
        <div className="relative flex h-full flex-col items-start"><div className="onair-console"><span className="pulse-live" /><div className="split-flap"><span>ON</span><span>AIR</span></div><div className="font-mono text-[9px] leading-[1.45] uppercase tracking-[.16em] text-[#d2c4af]"><span className="block">Room 01</span><span className="text-[#a8b59a]">Live transmission</span></div></div>
          <div className="mt-auto max-w-[560px] pt-20"><p className="eyebrow">Now receiving</p><h1 className="mt-3 font-display text-4xl font-semibold leading-[.94] tracking-[-0.05em] text-[#f7f1e5] sm:text-6xl">{currentTrack?.title || "Tune into something worth keeping."}</h1><p className="mt-4 text-base text-[#d9d0c0] sm:text-lg">{currentTrack ? `${currentTrack.artist} · ${currentTrack.album}` : "The daily programme is tuning in."}</p></div>
          <div className="mt-8 flex flex-wrap items-center gap-3"><button onClick={onTogglePlay} className="signal-button" disabled={!currentTrack && !trending.length}>{isPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}{isPlaying ? "Pause signal" : "Play signal"}</button><button onClick={onToggleSave} className="secondary-button" disabled={!currentTrack}><Heart size={16} fill={saved ? "currentColor" : "none"} />{saved ? "Saved to shelf" : "Save to shelf"}</button><button onClick={onShowPlayer} className="secondary-button" disabled={!currentTrack}><Maximize2 size={16} />Open player</button></div>
          <FrequencyRuler frequency={frequency} onFrequency={onFrequency} />
        </div>
      </div>
      <aside className="program-panel p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="eyebrow">Choose a channel</p><h2 className="mt-2 font-display text-2xl font-semibold tracking-[-0.04em]">Listening stations</h2></div><Radio size={21} className="text-[#ee6b3a]" /></div><p className="mt-3 text-sm leading-5 text-[#aaa396]">Each station retunes the receiver and starts a different point in today’s active queue.</p><div className="mt-5 space-y-3">{programmeList.map(programme => <ProgramCard key={programme.id} {...programme} active={activeProgramme === programme.id} onClick={() => onProgramme(programme)} />)}</div><button onClick={onShowHistory} className="mt-6 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#a8b59a] transition hover:text-[#f6bf9f]">View station log <ChevronRight size={14} /></button></aside>
    </section>
    <section className="content-grid gap-8"><div><div className="section-head"><div><p className="eyebrow">Daily programme</p><h2 className="mt-2 font-display text-3xl font-semibold tracking-[-0.045em]">India top 10</h2></div><p className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-[#a8b59a] sm:block">Source: iTunes India · refreshed hourly</p></div><div className="archive-panel mt-5 overflow-hidden border-y border-white/10">{isDailyLoading ? <LoadingLine label="Receiving today’s ten" /> : dailyError ? <EmptyLine text={dailyError} /> : trending.map((track, index) => <TrackRow key={track.id} track={track} index={index} active={currentTrack?.id === track.id} saved={false} showCatalog onPlay={() => onPlayTrack(track)} onSave={() => undefined} />)}</div></div><aside className="queue-sidecar h-fit border-t border-white/10 pt-5"><p className="eyebrow">Artist / collection</p><h2 className="mt-2 font-display text-2xl font-semibold tracking-[-0.04em]">Programme notes</h2><div className="mt-5 space-y-3">{trending.slice(0, 4).map(track => <button key={track.id} onClick={() => onPlayTrack(track)} className="queue-track w-full text-left"><TrackArtwork track={track} className="h-10 w-10" /><span className="min-w-0"><span className="block truncate text-sm text-[#e5ddcf]">{track.artist}</span><span className="block truncate text-xs text-[#938d82]">{track.album}</span></span></button>)}</div><div className="mt-7 border-t border-white/10 pt-5"><p className="eyebrow">Metering</p><Meter isPlaying={isPlaying} /></div></aside></section>
  </>;
}

function SearchSection({ query, discovery, isSearching, error, savedTracks, currentTrack, collectionTarget, artistTarget, isCollectionLoading, onRetry, onPlay, onSave, onOpenCollection, onOpenArtist }: { query: string; discovery: DiscoveryResult; isSearching: boolean; error: string; savedTracks: Record<string, Track>; currentTrack: Track | null; collectionTarget: DiscoveryItem | null; artistTarget: DiscoveryItem | null; isCollectionLoading: boolean; onRetry: () => void; onPlay: (track: Track) => void; onSave: (track: Track) => void; onOpenCollection: (item: DiscoveryItem) => void; onOpenArtist: (item: DiscoveryItem) => void }) {
  const playTopResult = (item: DiscoveryItem) => {
    const track = discovery.songs.find(candidate => candidate.id === item.id);
    if (track) onPlay(track);
  };
  const hasResults = discovery.topResults.length || discovery.artists.length || discovery.songs.length || discovery.albums.length || discovery.playlists.length;
  return <section><div className="section-head"><div><p className="eyebrow">Live archive scan</p><h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.045em]">{query ? `Results for “${query}”` : "Start typing to search"}</h1></div><p className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-[#a8b59a] sm:block">Songs · artists · albums · playlists</p></div>{collectionTarget && <p className="mt-4 border-l-2 border-[#ee6b3a] bg-[#ee6b3a]/8 px-3 py-2 font-mono text-[10px] uppercase tracking-[.12em] text-[#f6bf9f]">{isCollectionLoading ? `Loading ${collectionTarget.type} queue: ${collectionTarget.title}` : `Playing ${collectionTarget.type} queue: ${collectionTarget.title}`}</p>}{artistTarget && <p className="mt-4 border-l-2 border-[#a8b59a] bg-white/[.03] px-3 py-2 font-mono text-[10px] uppercase tracking-[.12em] text-[#d9d0c0]">Playing artist queue: {artistTarget.title}</p>}{isSearching ? <div className="archive-panel mt-5 overflow-hidden border-y border-white/10"><LoadingLine label="Tuning the receiver" /></div> : error ? <div className="archive-panel mt-5 flex min-h-48 flex-col items-start justify-center gap-3 border-y border-white/10 px-5 text-[#d9d0c0]"><Radio size={22} className="text-[#ee6b3a]" /><p>{error}</p><button onClick={onRetry} className="signal-button">Retry archive</button></div> : !query ? <div className="archive-panel mt-5 overflow-hidden border-y border-white/10"><EmptyLine text="Type an artist, song, album, or playlist name to explore the archive live." /></div> : !hasResults ? <div className="archive-panel mt-5 overflow-hidden border-y border-white/10"><EmptyLine text="No matching music, artist, album, or playlist signals found." /></div> : <div className="mt-6 space-y-9">{discovery.topResults.length > 0 && <DiscoverySection title="Top results" items={discovery.topResults} onSongClick={playTopResult} onCollectionOpen={onOpenCollection} onArtistOpen={onOpenArtist} />}{discovery.artists.length > 0 && <DiscoverySection title="Artists" items={discovery.artists} onSongClick={playTopResult} onCollectionOpen={onOpenCollection} onArtistOpen={onOpenArtist} />}{discovery.songs.length > 0 && <div><p className="eyebrow mb-3">Songs</p><div className="archive-panel overflow-hidden border-y border-white/10">{discovery.songs.map((track, index) => <TrackRow key={track.id} track={track} index={index} active={currentTrack?.id === track.id} saved={Boolean(savedTracks[track.id])} onPlay={() => onPlay(track)} onSave={() => onSave(track)} />)}</div></div>}{discovery.albums.length > 0 && <DiscoverySection title="Albums" items={discovery.albums} onSongClick={playTopResult} onCollectionOpen={onOpenCollection} onArtistOpen={onOpenArtist} />}{discovery.playlists.length > 0 && <DiscoverySection title="Playlists" items={discovery.playlists} onSongClick={playTopResult} onCollectionOpen={onOpenCollection} onArtistOpen={onOpenArtist} />}</div>}</section>;
}

function ZipSearchSection({ query, discovery, isSearching, error, savedTracks, currentTrack, activeTab, onTabChange, onRetry, onPlay, onSave, onOpenCollection, onOpenArtist }: { query: string; discovery: DiscoveryResult; isSearching: boolean; error: string; savedTracks: Record<string, Track>; currentTrack: Track | null; activeTab: SearchTab; onTabChange: (tab: SearchTab) => void; onRetry: () => void; onPlay: (track: Track) => void; onSave: (track: Track) => void; onOpenCollection: (item: DiscoveryItem) => void; onOpenArtist: (item: DiscoveryItem) => void }) {
  const tabs: Array<{ id: SearchTab; label: string }> = [
    { id: "all", label: "All results" },
    { id: "songs", label: "Songs" },
    { id: "albums", label: "Albums" },
    { id: "artists", label: "Artists" },
    { id: "playlists", label: "Playlists" },
  ];
  const hasResults = discovery.songs.length || discovery.albums.length || discovery.artists.length || discovery.playlists.length;
  const renderTracks = (title: string, tracks: Track[]) => <div className="space-y-3"><p className="eyebrow">{title}</p><div className="archive-panel overflow-hidden border-y border-white/10">{tracks.map((track, index) => <TrackRow key={track.id} track={track} index={index} active={currentTrack?.id === track.id} saved={Boolean(savedTracks[track.id])} onPlay={() => onPlay(track)} onSave={() => onSave(track)} />)}</div></div>;
  return <section><div className="section-head"><div><p className="eyebrow">JioSaavn archive</p><h1 className="mt-2 font-display text-3xl font-semibold tracking-[-.045em]">Search music &amp; download</h1></div>{query && <p className="hidden font-mono text-[10px] uppercase tracking-[.16em] text-[#a8b59a] sm:block">Results for “{query}”</p>}</div><div className="mt-5 flex gap-2 overflow-x-auto pb-2" aria-label="Search result filters">{tabs.map(tab => <button key={tab.id} onClick={() => onTabChange(tab.id)} className={`shrink-0 border px-3 py-2 font-mono text-[10px] uppercase tracking-[.12em] transition ${activeTab === tab.id ? "border-[#ee6b3a] bg-[#ee6b3a] text-[#171815]" : "border-white/10 bg-white/[.03] text-[#a8b59a] hover:border-white/25 hover:text-[#f5efe3]"}`}>{tab.label}</button>)}</div>{!query ? <div className="archive-panel mt-5 overflow-hidden border-y border-white/10"><EmptyLine text="Search for songs, artists, albums, or playlists." /></div> : isSearching ? <div className="archive-panel mt-5 overflow-hidden border-y border-white/10"><LoadingLine label={`Searching JioSaavn database for “${query}”`} /></div> : error ? <div className="archive-panel mt-5 flex min-h-48 flex-col items-start justify-center gap-3 border-y border-white/10 px-5 text-[#d9d0c0]"><Radio size={22} className="text-[#ee6b3a]" /><p>{error}</p><button onClick={onRetry} className="signal-button">Retry archive</button></div> : !hasResults ? <div className="archive-panel mt-5 overflow-hidden border-y border-white/10"><EmptyLine text="No matching results found in the archive." /></div> : <div className="mt-7 space-y-8">{activeTab === "all" && <>{discovery.songs.length > 0 && renderTracks("Top song matches", discovery.songs.slice(0, 5))}{discovery.songs.length > 5 && renderTracks("More track downloads", discovery.songs.slice(5, 10))}</>}{activeTab === "songs" && renderTracks(`Song results (${discovery.songs.length})`, discovery.songs)}{activeTab === "albums" && <DiscoverySection title="Albums" items={discovery.albums} onSongClick={() => undefined} onCollectionOpen={onOpenCollection} onArtistOpen={onOpenArtist} />}{activeTab === "artists" && <DiscoverySection title="Artists" items={discovery.artists} onSongClick={() => undefined} onCollectionOpen={onOpenCollection} onArtistOpen={onOpenArtist} />}{activeTab === "playlists" && <DiscoverySection title="Playlists" items={discovery.playlists} onSongClick={() => undefined} onCollectionOpen={onOpenCollection} onArtistOpen={onOpenArtist} />}</div>}</section>;
}

function DiscoverySection({ title, items, onSongClick, onCollectionOpen, onArtistOpen }: { title: string; items: DiscoveryItem[]; onSongClick: (item: DiscoveryItem) => void; onCollectionOpen: (item: DiscoveryItem) => void; onArtistOpen: (item: DiscoveryItem) => void }) { return <div><p className="eyebrow mb-3">{title}</p><div className="discovery-grid">{items.map(item => <DiscoveryCard key={`${item.type}-${item.id}`} item={item} onSongClick={onSongClick} onCollectionOpen={onCollectionOpen} onArtistOpen={onArtistOpen} />)}</div></div>; }
function DiscoveryCard({ item, onSongClick, onCollectionOpen, onArtistOpen }: { item: DiscoveryItem; onSongClick: (item: DiscoveryItem) => void; onCollectionOpen: (item: DiscoveryItem) => void; onArtistOpen: (item: DiscoveryItem) => void }) { const content = <><TrackArtwork track={{ id: item.id, title: item.title, artist: item.subtitle, album: "", image: item.image, duration: 0, language: item.language, year: item.year, audioUrl: "" }} className="h-12 w-12 rounded-full" /><span className="min-w-0"><span className="block truncate text-sm font-medium text-[#f3ecde]">{item.title}</span><span className="mt-0.5 block truncate text-xs text-[#a8b59a]">{item.subtitle || item.type}</span><span className="mt-1 block font-mono text-[9px] uppercase tracking-[.14em] text-[#ee6b3a]">{item.type}</span></span></>; if (item.type === "song") return <button onClick={() => onSongClick(item)} className="discovery-card text-left">{content}</button>; if (item.type === "artist") return <button onClick={() => onArtistOpen(item)} className="discovery-card text-left" aria-label={`Open artist ${item.title}`}>{content}</button>; return <button onClick={() => onCollectionOpen(item)} className="discovery-card text-left" aria-label={`Open ${item.type} ${item.title}`}>{content}</button>; }

function PlaylistDetail({ playlist, tracks, currentTrack, savedTracks, isLoading, error, onBack, onRetry, onPlayAll, onPlayTrack, onSave }: { playlist: DiscoveryItem; tracks: Track[]; currentTrack: Track | null; savedTracks: Record<string, Track>; isLoading: boolean; error: string; onBack: () => void; onRetry: () => void; onPlayAll: () => void; onPlayTrack: (track: Track) => void; onSave: (track: Track) => void }) {
  const totalDuration = tracks.reduce((sum, track) => sum + track.duration, 0);
  const artwork = { id: playlist.id, title: playlist.title, artist: playlist.subtitle || "Signal/Room collection", album: "", image: playlist.image, duration: 0, language: playlist.language, year: playlist.year, audioUrl: "" };
  return <section className="playlist-detail"><button onClick={onBack} className="mb-6 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[.16em] text-[#a8b59a] transition hover:text-[#f6bf9f]"><ChevronLeft size={15} />Back to results</button><div className="playlist-hero relative overflow-hidden border border-white/10 bg-[radial-gradient(circle_at_78%_22%,rgba(238,107,58,.2),transparent_34%),linear-gradient(135deg,#242521_0%,#161714_57%,#11120f_100%)] p-5 sm:p-8"><div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#ee6b3a]/70 to-transparent" /><div className="relative flex flex-col gap-6 sm:flex-row sm:items-end"><TrackArtwork track={artwork} className="h-44 w-44 shrink-0 border border-white/15 shadow-2xl sm:h-52 sm:w-52" /><div className="min-w-0 flex-1"><p className="eyebrow">Playlist transmission</p><h1 className="mt-3 max-w-4xl font-display text-4xl font-semibold leading-[.9] tracking-[-.055em] text-[#f7f1e5] sm:text-6xl">{playlist.title}</h1><p className="mt-4 max-w-2xl text-sm leading-6 text-[#c8c1b4]">{playlist.subtitle || "A live Signal/Room sequence selected from the archive."}</p><p className="mt-3 font-mono text-[10px] uppercase tracking-[.14em] text-[#a8b59a]">Source: JioSaavn archive · {tracks.length || "…"} tracks{tracks.length ? ` · ${secondsToClock(totalDuration)}` : ""}</p><div className="mt-6 flex flex-wrap items-center gap-3"><button onClick={onPlayAll} disabled={!tracks.length} className="signal-button"><Play size={17} fill="currentColor" />Play playlist</button><button onClick={() => tracks[0] && onSave(tracks[0])} disabled={!tracks.length} className="secondary-button"><Heart size={16} />Save first signal</button><span className="font-mono text-[10px] uppercase tracking-[.14em] text-[#a8b59a]">{currentTrack ? `Now receiving: ${currentTrack.title}` : "Receiver standing by"}</span></div></div></div></div><div className="mt-8"><div className="flex items-end justify-between border-b border-white/10 pb-4"><div><p className="eyebrow">Playlist contents</p><h2 className="mt-2 font-display text-2xl font-semibold tracking-[-.04em]">Full track list</h2></div><span className="font-mono text-[10px] uppercase tracking-[.14em] text-[#a8b59a]">{tracks.length} signals</span></div><div className="mt-4 overflow-hidden border-y border-white/10 bg-[#151613]/60">{isLoading ? <LoadingLine label="Loading playlist tracks" /> : error ? <div className="flex min-h-48 flex-col items-start justify-center gap-3 px-5"><p className="text-sm text-[#d9d0c0]">{error}</p><button onClick={onRetry} className="signal-button">Retry playlist</button></div> : tracks.length ? tracks.map((track, index) => <TrackRow key={track.id} track={track} index={index} active={currentTrack?.id === track.id} saved={Boolean(savedTracks[track.id])} onPlay={() => onPlayTrack(track)} onSave={() => onSave(track)} />) : <EmptyLine text="This playlist did not return any playable tracks. Please retry the archive." />}</div></div></section>;
}

function LibrarySection({ tracks, downloads, onPlay, onRemove }: { tracks: Track[]; downloads: DownloadRecord[]; onPlay: (track: Track) => void; onRemove: (track: Track) => void }) {
  return <section className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_310px]"><div><div className="section-head"><div><p className="eyebrow">Personal shelf</p><h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.045em]">Saved signals</h1></div><span className="font-mono text-xs text-[#a8b59a]">{tracks.length} saved</span></div><div className="archive-panel mt-5 overflow-hidden border-y border-white/10">{tracks.length ? tracks.map((track, index) => <TrackRow key={track.id} track={track} index={index} saved onPlay={() => onPlay(track)} onSave={() => onRemove(track)} />) : <EmptyLine text="Save a track from Home or Search to build your listening shelf." />}</div></div><aside className="program-panel p-6"><p className="eyebrow">Download history</p><h2 className="mt-2 font-display text-2xl font-semibold">Recent transfers</h2><div className="mt-5 space-y-3">{downloads.slice(0, 5).map(item => <div key={item.id} className="flex gap-3 border-b border-white/10 pb-3"><TrackArtwork track={item.track} className="h-10 w-10" /><div className="min-w-0"><p className="truncate text-sm">{item.track.title}</p><p className="mt-0.5 font-mono text-[10px] text-[#a8b59a]">{item.quality} · {item.downloadedAt}</p></div></div>)}{!downloads.length && <p className="text-sm text-[#a8a196]">No transfers logged yet.</p>}</div></aside></section>;
}

function HistorySection({ tracks, onPlay, onClear }: { tracks: Track[]; onPlay: (track: Track) => void; onClear: () => void }) {
  return <section><div className="section-head"><div><p className="eyebrow">Station log</p><h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.045em]">Listening history</h1></div><button onClick={onClear} disabled={!tracks.length} className="secondary-button"><Trash2 size={15} />Clear log</button></div><div className="archive-panel mt-5 overflow-hidden border-y border-white/10">{tracks.length ? tracks.map((track, index) => <TrackRow key={`${track.id}-${index}`} track={track} index={index} onPlay={() => onPlay(track)} onSave={() => undefined} />) : <EmptyLine text="Tracks you play from the archive or daily programme will appear here." />}</div></section>;
}

function TrackRow({ track, index, active = false, saved = false, showCatalog = false, onPlay, onSave }: { track: Track; index: number; active?: boolean; saved?: boolean; showCatalog?: boolean; onPlay: () => void; onSave: () => void }) {
  const playFromRow = (event: React.MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("[data-track-row-control]")) return;
    onPlay();
  };
  return <article data-testid={`track-row-${track.id}`} onClick={playFromRow} className={`track-row group cursor-pointer ${active ? "is-active" : ""}`}><span className="w-6 font-mono text-[11px] text-[#8d887e]">{String(index + 1).padStart(2, "0")}</span><button data-track-row-control onClick={onPlay} className="relative h-12 w-12 shrink-0 overflow-hidden bg-[#242521]" aria-label={`Play ${track.title}`}><TrackArtwork track={track} className="h-full w-full transition duration-300 group-hover:scale-105" /><span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition group-hover:opacity-100"><Play size={17} fill="white" /></span></button><div className="min-w-0 flex-1"><p className="truncate font-medium text-[#f5efe3]">{track.title}</p><p className="mt-0.5 truncate text-sm text-[#aaa396]">{track.artist}</p></div><p className="hidden w-[20%] truncate text-sm text-[#aaa396] md:block">{track.album}</p><p className="hidden w-16 font-mono text-[10px] uppercase tracking-[.1em] text-[#a8b59a] sm:block">{track.language || track.year || "—"}</p><span className="w-11 text-right font-mono text-xs text-[#b9b2a6]">{secondsToClock(track.duration)}</span><button data-track-row-control onClick={onSave} className="track-action" aria-label={`Save ${track.title}`}><Heart size={16} fill={saved ? "currentColor" : "none"} className={saved ? "text-[#ee6b3a]" : ""} /></button>{showCatalog && track.catalogUrl ? <a data-track-row-control href={track.catalogUrl} target="_blank" rel="noreferrer" className="track-action" aria-label={`View ${track.title} in iTunes`}><ExternalLink size={16} /></a> : <button data-track-row-control onClick={onPlay} className="track-action" aria-label={`Open ${track.title} player`}><Maximize2 size={16} /></button>}</article>;
}

function PlayerDeck({ currentTrack, isPlaying, saved, elapsed, duration, progress, volume, isShuffled, isRepeated, onPlay, onPrevious, onNext, onSave, onShuffle, onRepeat, onProgress, onVolume, onExpand }: { currentTrack: Track | null; isPlaying: boolean; saved: boolean; elapsed: number; duration: number; progress: number; volume: number; isShuffled: boolean; isRepeated: boolean; onPlay: () => void; onPrevious: () => void; onNext: () => void; onSave: () => void; onShuffle: () => void; onRepeat: () => void; onProgress: (next: number) => void; onVolume: (next: number) => void; onExpand: () => void }) {
  return <footer className="player-deck fixed inset-x-0 z-40 border-t border-white/10 bg-[#161714]/95 px-3 py-2 backdrop-blur-xl lg:left-[92px] lg:px-7"><div className="player-layout mx-auto max-w-[1540px]"><div className="player-trackgroup"><button onClick={onExpand} className="player-track flex min-w-0 items-center gap-2.5 text-left"><div className="relative h-10 w-10 shrink-0 overflow-hidden border border-white/10"><TrackArtwork track={currentTrack} className="h-full w-full" /></div><div className="min-w-0"><p className="truncate text-sm font-medium text-[#f3ecde]">{currentTrack?.title || "Receiver idle"}</p><p className="mt-0.5 truncate text-xs text-[#9e978b]">{currentTrack?.artist || "Search the archive to begin"}</p></div></button><div className="player-actions"><button onClick={onSave} className="track-action" aria-label="Save playing track"><Heart size={16} fill={saved ? "currentColor" : "none"} className={saved ? "text-[#ee6b3a]" : ""} /></button><button onClick={onExpand} className="track-action" aria-label="Open full-screen player"><Maximize2 size={17} /></button></div></div><div className="player-controls"><button onClick={onShuffle} className={`player-extended transport-icon ${isShuffled ? "is-enabled" : ""}`} aria-label="Toggle shuffle"><Shuffle size={16} /></button><button onClick={onPrevious} className="transport-icon" aria-label="Previous track"><SkipBack size={18} fill="currentColor" /></button><button onClick={onPlay} className="play-dial" aria-label={isPlaying ? "Pause" : "Play"} disabled={!currentTrack}>{isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button><button onClick={onNext} className="transport-icon" aria-label="Next track"><SkipForward size={18} fill="currentColor" /></button><button onClick={onRepeat} className={`player-extended transport-icon ${isRepeated ? "is-enabled" : ""}`} aria-label="Toggle repeat"><Repeat2 size={16} /></button><span className="player-time font-mono text-[10px] text-[#9d968a]">{secondsToClock(elapsed)}</span><input aria-label="Track progress" className="player-progress signal-range min-w-0 flex-1" type="range" min="0" max={duration || 1} value={elapsed} style={{ "--range-progress": `${progress}%` } as React.CSSProperties} onChange={event => onProgress(Number(event.target.value))} /><span className="player-time font-mono text-[10px] text-[#9d968a]">{secondsToClock(duration)}</span></div><div className="player-volume"><button onClick={() => onVolume(volume > 0 ? 0 : 0.82)} className="transport-icon" aria-label="Mute">{volume > 0 ? <Volume2 size={17} /> : <VolumeX size={17} />}</button><input aria-label="Volume" className="signal-range w-24" type="range" min="0" max="1" step="0.01" value={volume} style={{ "--range-progress": `${volume * 100}%` } as React.CSSProperties} onChange={event => onVolume(Number(event.target.value))} /></div></div></footer>;
}

function FullPlayer({ currentTrack, queue, isPlaying, elapsed, duration, progress, volume, onClose, onPlay, onPrevious, onNext, onSelectTrack, onProgress, onVolume, onOpenDownload }: { currentTrack: Track | null; queue: Track[]; isPlaying: boolean; elapsed: number; duration: number; progress: number; volume: number; onClose: () => void; onPlay: () => void; onPrevious: () => void; onNext: () => void; onSelectTrack: (track: Track) => void; onProgress: (next: number) => void; onVolume: (next: number) => void; onOpenDownload: () => void }) {
  const choices = currentTrack?.downloadUrls ?? [];
  const activeQueueIndex = queue.findIndex(track => track.id === currentTrack?.id);
  const upNext = activeQueueIndex >= 0 ? queue.slice(activeQueueIndex + 1, activeQueueIndex + 4) : queue.slice(0, 3);
  return <div className="full-player fixed inset-0 z-[60] overflow-y-auto bg-[#11120f]/98 px-5 py-6 backdrop-blur-2xl sm:p-10"><div className="mx-auto flex min-h-full max-w-5xl flex-col"><header className="flex items-center justify-between border-b border-white/10 pb-5"><div className="flex items-center gap-3"><img src={LOGO_IMAGE} alt="" className="h-8 w-8 object-contain" /><p className="font-mono text-xs uppercase tracking-[.16em] text-[#d8c4ad]">Signal/Room · Full receiver</p></div><button onClick={onClose} className="icon-button border border-white/10" aria-label="Close full-screen player"><X size={20} /></button></header><div className="grid flex-1 items-center gap-10 py-10 md:grid-cols-[minmax(0,1fr)_minmax(320px,.86fr)]"><div className="relative aspect-square overflow-hidden border border-white/10 bg-[#242521] shadow-2xl"><TrackArtwork track={currentTrack} className="h-full w-full" /><div className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" /><span className="absolute bottom-5 left-5 font-mono text-[10px] uppercase tracking-[.18em] text-[#f6bf9f]">On air · {currentTrack?.source || "JioSaavn archive"}</span></div><div><p className="eyebrow">Now playing</p><h2 className="mt-3 font-display text-4xl font-semibold leading-[.94] tracking-[-.05em] sm:text-6xl">{currentTrack?.title || "No active signal"}</h2><p className="mt-4 text-lg text-[#d7cfc1]">{currentTrack ? `${currentTrack.artist} · ${currentTrack.album}` : "Choose a track from the archive or daily programme."}</p><div className="mt-9 flex items-center gap-4"><button onClick={onPrevious} className="transport-icon border border-white/10"><SkipBack size={20} fill="currentColor" /></button><button onClick={onPlay} className="grid h-16 w-16 place-items-center rounded-full bg-[#ee6b3a] text-[#171815] transition hover:bg-[#f48d63]" disabled={!currentTrack}>{isPlaying ? <Pause size={25} fill="currentColor" /> : <Play size={25} fill="currentColor" />}</button><button onClick={onNext} className="transport-icon border border-white/10"><SkipForward size={20} fill="currentColor" /></button></div><div className="mt-7 flex items-center gap-3"><span className="font-mono text-xs text-[#b9b2a6]">{secondsToClock(elapsed)}</span><input aria-label="Full player progress" className="signal-range flex-1" type="range" min="0" max={duration || 1} value={elapsed} style={{ "--range-progress": `${progress}%` } as React.CSSProperties} onChange={event => onProgress(Number(event.target.value))} /><span className="font-mono text-xs text-[#b9b2a6]">{secondsToClock(duration)}</span></div><div className="mt-5 flex items-center gap-3"><Volume2 size={17} className="text-[#a8b59a]" /><input aria-label="Full player volume" className="signal-range w-40" type="range" min="0" max="1" step="0.01" value={volume} style={{ "--range-progress": `${volume * 100}%` } as React.CSSProperties} onChange={event => onVolume(Number(event.target.value))} /></div><div className="mt-8 border-t border-white/10 pt-5" aria-label="Up next queue"><p className="eyebrow">Up next</p><div className="mt-3 space-y-1">{upNext.map((track, index) => <button key={track.id} onClick={() => onSelectTrack(track)} className="queue-track w-full text-left"><span className="font-mono text-[10px] text-[#746f65]">0{index + 1}</span><TrackArtwork track={track} className="h-8 w-8" /><span className="min-w-0 flex-1"><span className="block truncate text-sm text-[#e5ddcf]">{track.title}</span><span className="block truncate text-xs text-[#938d82]">{track.artist}</span></span></button>)}{!upNext.length && <p className="text-sm text-[#a8a196]">Choose another signal to extend the queue.</p>}</div></div><div className="mt-8 border-t border-white/10 pt-6"><p className="eyebrow">Transfer</p>{choices.length ? <div className="mt-4"><button onClick={onOpenDownload} className="signal-button w-full justify-center"><Download size={17} />Download</button><p className="mt-3 text-xs text-[#a8a196]">Choose audio quality in the next step.</p></div> : <p className="mt-4 text-sm text-[#a8a196]">No downloadable source was supplied for this track.</p>}{currentTrack?.catalogUrl && <a href={currentTrack.catalogUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[.12em] text-[#f6bf9f] hover:text-white">Open official catalog <ExternalLink size={14} /></a>}</div></div></div></div></div>;
}

function DownloadDialog({ track, onClose, onDownload }: { track: Track; onClose: () => void; onDownload: (track: Track, quality: string, url: string) => void }) {
  const choices = track.downloadUrls ?? [];
  return <div className="fixed inset-0 z-[80] grid place-items-center bg-black/70 px-5 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Choose download quality"><div className="w-full max-w-md border border-white/15 bg-[#171815] p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between gap-4"><div><p className="eyebrow">Download signal</p><h2 className="mt-2 font-display text-2xl font-semibold tracking-[-.04em]">Choose quality</h2><p className="mt-2 truncate text-sm text-[#b9b2a6]">{track.title}</p></div><button onClick={onClose} className="icon-button border border-white/10" aria-label="Close download options"><X size={18} /></button></div><div className="mt-6 space-y-2">{choices.map(choice => <button key={choice.quality} onClick={() => onDownload(track, choice.quality, choice.url)} className="flex w-full items-center justify-between border border-white/10 bg-white/[.025] px-4 py-3 text-left transition hover:border-[#ee6b3a] hover:bg-[#ee6b3a]/10"><span><span className="block font-mono text-sm text-[#f4edde]">{choice.quality}</span><span className="mt-1 block text-xs text-[#a8a196]">{choice.quality === "Preview" ? "Official catalog preview" : "Direct MP3 transfer"}</span></span><Download size={17} className="text-[#ee6b3a]" /></button>)}</div></div></div>;
}

function RailButton({ children, label, active, onClick }: { children: React.ReactNode; label: string; active: boolean; onClick: () => void }) { return <button onClick={onClick} className={`rail-button ${active ? "is-active" : ""}`} aria-label={label}>{children}<span className="mt-1 font-mono text-[8px] uppercase tracking-[.1em]">{label}</span></button>; }
function MobileNavButton({ children, label, active, onClick }: { children: React.ReactNode; label: string; active: boolean; onClick: () => void }) { return <button onClick={onClick} className={`mobile-nav-button ${active ? "is-active" : ""}`} aria-label={`${label} tab`}>{children}<span>{label}</span></button>; }
function ProgramCard({ channel, title, detail, image, frequency, active, onClick }: { channel: string; title: string; detail: string; image: string; frequency: number; active: boolean; onClick: () => void }) { return <button onClick={onClick} className={`program-card w-full text-left ${active ? "is-active" : ""}`}><img src={image} alt="" className="h-12 w-12 object-cover opacity-75" /><span className="min-w-0 flex-1"><span className="block font-mono text-[10px] tracking-[.12em] text-[#a8b59a]">{channel} · FM {frequency.toFixed(1)}</span><span className="mt-0.5 block truncate text-sm font-medium text-[#f1eade]">{title}</span><span className="block truncate text-xs text-[#999286]">{detail}</span></span>{active && <span className="pulse-live" />}</button>; }
function FrequencyRuler({ frequency, onFrequency }: { frequency: number; onFrequency: (value: number) => void }) { return <div className="frequency-ruler mt-7" aria-label={`Tuned to ${frequency.toFixed(1)} megahertz`}><div className="frequency-reading"><span>FM</span><strong>{frequency.toFixed(1)}</strong><span>MHz</span></div><div className="frequency-scale">{Array.from({ length: 25 }).map((_, index) => <i key={index} className={index % 4 === 0 ? "major-tick" : ""} />)}<b className="tuner-needle" style={{ left: `${((frequency - 87.2) / (108 - 87.2)) * 100}%` }} /></div><input aria-label="Tune frequency" className="signal-range mt-3 w-full" type="range" min="87.2" max="108" step="0.1" value={frequency} style={{ "--range-progress": `${((frequency - 87.2) / (108 - 87.2)) * 100}%` } as React.CSSProperties} onChange={event => onFrequency(Number(event.target.value))} /><div className="frequency-labels"><span>87.2</span><span>92.6</span><span>96.4</span><span>101.8</span><span>108.0</span></div></div>; }
function LoadingLine({ label }: { label: string }) { return <div className="flex h-48 items-center justify-center gap-3 font-mono text-xs uppercase tracking-[0.18em] text-[#a8b59a]"><LoaderCircle size={18} className="animate-spin text-[#ee6b3a]" />{label}</div>; }
function EmptyLine({ text }: { text: string }) { return <div className="flex min-h-48 items-center px-5 text-sm text-[#aaa396]">{text}</div>; }
function Meter({ isPlaying }: { isPlaying: boolean }) { return <div className={`meter-bars mt-4 ${isPlaying ? "is-playing" : ""}`} aria-label="Audio level indicator">{signalBars.map((height, index) => <span key={index} style={{ height: `${height}%`, animationDelay: `${index * -0.11}s` }} />)}</div>; }
