import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  BookOpen,
  Cable,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  Eraser,
  Guitar,
  LayoutGrid,
  Lightbulb,
  Music2,
  Plus,
  Settings2,
  Sliders,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BeatPatternId } from './audio/beatPatterns';
import {
  GuitarTone,
  PlayStyle,
  SampleLoadState,
  guitarSynth,
} from './audio/guitarSynth';
import { midiOut } from './audio/midiOutput';
import { AudioMidiModal } from './components/AudioMidiModal';
import { ChordBookPanel } from './components/ChordBookPanel';
import { ChordSelectorMenu } from './components/ChordSelectorMenu';
import { Fretboard } from './components/Fretboard';
import { PianoMiniView } from './components/PianoMiniView';
import { ProgressionAdvisorPage } from './components/ProgressionAdvisorPage';
import { ProgressionPanel } from './components/ProgressionPanel';
import { VoicingSidebar } from './components/VoicingSidebar';
import {
  analyzeChord,
  formatChordName,
  getActiveNotes,
} from './theory/chordEngine';
import {
  CHORD_FORMULAS,
  FORMULA_MAP,
  MOBILE_EXTRA_FORMULAS,
  POPULAR_FORMULAS,
} from './theory/chordFormulas';
import {
  AccidentalMode,
  PitchClass,
  SCALE_DEFINITIONS,
  SHARP_NAMES,
  SlashStyle,
  TUNING_PRESETS,
  formatMidiNote,
  formatPitchClass,
  formatRootName,
  preferFlatForRoot,
} from './theory/musicData';
import {
  ChordProgressionPreset,
  PROGRESSION_PRESETS,
  ResolvedProgressionStep,
} from './theory/progressions';
import { generateVoicings } from './theory/voicingGenerator';
import {
  ChordBookExportData,
  FretLabelMode,
  FretTouchMode,
  GhostMode,
  SavedChordEntry,
} from './types';
import { exportChordBookToPng } from './utils/diagramCanvas';
import { exportProgressionToMidiFile } from './utils/midiExport';

const STORAGE_KEY = 'chordcraft_book_v2';
const FINGER_CYCLE: (string | null)[] = [null, '1', '2', '3', '4', 'T'];

type AppPageId = 'studio' | 'advisor';
type MobileTabId = 'fretboard' | 'selector' | 'voicings' | 'progressions' | 'book';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function makeId(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export const App: React.FC = () => {
  // 左上コード選択メニューの状態 (初期状態は C メジャー・分数なし)
  const [menuRootPc, setMenuRootPc] = useState<PitchClass>(0); // C
  const [menuFormulaId, setMenuFormulaId] = useState<string>('maj');
  const [menuSlashBassPc, setMenuSlashBassPc] = useState<PitchClass | null>(null);
  const [activeVoicingIndex, setActiveVoicingIndex] = useState<number>(0);

  // 指板状態 (初期状態は C ローコード = x-3-2-0-1-0)
  const [frets, setFrets] = useState<(number | null)[]>([null, 3, 2, 0, 1, 0]);
  const [fingers, setFingers] = useState<(string | null)[]>([
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  const [tuningId, setTuningId] = useState<string>('standard');
  const [capo, setCapo] = useState<number>(0);

  // 表示・理論設定
  const [accidentalMode, setAccidentalMode] = useState<AccidentalMode>('auto');
  const [slashStyle, setSlashStyle] = useState<SlashStyle>('slash');
  const [labelMode, setLabelMode] = useState<FretLabelMode>('both');
  const [ghostMode, setGhostMode] = useState<GhostMode>('chord');
  const [scaleRoot, setScaleRoot] = useState<PitchClass>(0);
  const [scaleId, setScaleId] = useState<string>('major');
  const [fretCount, setFretCount] = useState<number>(15);
  const [invertStrings, setInvertStrings] = useState<boolean>(false);

  // 指板のタップ操作モード (デフォルト: 'edit' = 押弦編集)
  const [fretTouchMode, setFretTouchMode] = useState<FretTouchMode>('edit');
  const [lastPluckedCell, setLastPluckedCell] = useState<{
    stringIndex: number;
    fret: number;
  } | null>(null);
  const [lastEarNoteLabel, setLastEarNoteLabel] = useState<string>('');
  const earFlashTimerRef = useRef<number | null>(null);

  // オーディオ・MIDI設定
  const [tone, setTone] = useState<GuitarTone>('acoustic');
  const [sampleState, setSampleState] = useState<SampleLoadState>(() =>
    guitarSynth.getLoadState('acoustic')
  );
  const [isAudioModalOpen, setIsAudioModalOpen] = useState<boolean>(false);
  const [midiActiveName, setMidiActiveName] = useState<string>('');
  const [autoAudition, setAutoAudition] = useState<boolean>(true);
  const [pluckedStrings, setPluckedStrings] = useState<Set<number>>(new Set());

  // 音色切り替え時に生収録マルチサンプルを自動プリロード
  useEffect(() => {
    setSampleState(guitarSynth.getLoadState(tone));
    void guitarSynth.preloadTone(tone);
    const unsub = guitarSynth.subscribeState(() => {
      setSampleState(guitarSynth.getLoadState(tone));
    });
    return unsub;
  }, [tone]);

  // MIDI接続状態の監視
  useEffect(() => {
    const syncMidi = () => {
      const id = midiOut.getSelectedPortId();
      const port = midiOut.getOutputs().find((p) => p.id === id);
      setMidiActiveName(port ? port.name : '');
    };
    syncMidi();
    return midiOut.subscribe(syncMidi);
  }, []);

  // 選択されたコード解釈ID
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);

  // ページ切替 ('studio' = 指板＆コードブック / 'advisor' = コード進行推測ラボ)
  const [appPage, setAppPage] = useState<AppPageId>(() =>
    typeof window !== 'undefined' && window.location.hash === '#advisor'
      ? 'advisor'
      : 'studio'
  );

  const switchPage = useCallback((next: AppPageId) => {
    guitarSynth.stopAll();
    setAppPage(next);
    if (typeof window !== 'undefined') {
      const nextHash = next === 'advisor' ? '#advisor' : '';
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash || window.location.pathname + window.location.search);
      }
    }
  }, []);

  // 下部ワークスペースタブ ('progressions' | 'book')
  const [activeTab, setActiveTab] = useState<'progressions' | 'book'>('progressions');

  // スマホ専用 UI 状態（ボトムナビ・ヘッダー設定ドロワー・PWAインストール）
  const [mobileTab, setMobileTab] = useState<MobileTabId>('fretboard');
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState<boolean>(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  // モバイル初回タッチ時のオーディオ自動アンロック
  useEffect(() => {
    const unlock = () => {
      guitarSynth.unlockAudio();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
  }, []);

  // Android Chrome 等の PWA インストールプロンプトを捕捉
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // 定番コード進行（ディグリー）の選択キー＆試聴状態
  const [progKeyRoot, setProgKeyRoot] = useState<PitchClass>(0); // Key = C
  const [playingProgId, setPlayingProgId] = useState<string | null>(null);
  const [playingProgStepIdx, setPlayingProgStepIdx] = useState<number | null>(null);
  const progTimerRef = useRef<number | null>(null);

  // マイコードブック状態（初期状態は空！ユーザーが「ブックに追加」を押したものだけ保存）
  const [bookTitle, setBookTitle] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { bookTitle?: string };
        if (parsed.bookTitle) return parsed.bookTitle;
      }
    } catch {
      // ignore
    }
    return 'マイコードブック';
  });

  const [bookEntries, setBookEntries] = useState<SavedChordEntry[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { entries?: SavedChordEntry[] };
        if (Array.isArray(parsed.entries)) {
          return parsed.entries;
        }
      }
    } catch {
      // ignore
    }
    return [];
  });

  // 自動演奏・試奏ビート状態
  const [isPlayingSeq, setIsPlayingSeq] = useState<boolean>(false);
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  const [bpm, setBpm] = useState<number>(105);
  const [loopSeq, setLoopSeq] = useState<boolean>(true);
  const [beatPattern, setBeatPattern] = useState<BeatPatternId>('eight-pop');
  const [withDrums, setWithDrums] = useState<boolean>(false);
  const seqTimerRef = useRef<number | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // 試奏・自動演奏中にビート/BPM/ドラム/音色を変えても次の小節から即反映するためのRef
  const playbackCfgRef = useRef({ bpm, beatPattern, withDrums, tone, loopSeq });
  useEffect(() => {
    playbackCfgRef.current = { bpm, beatPattern, withDrums, tone, loopSeq };
  }, [bpm, beatPattern, withDrums, tone, loopSeq]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const handleInstallPwa = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setInstallPrompt(null);
      showToast('ホーム画面にインストールしました！');
    }
  }, [installPrompt, showToast]);

  const handleSwitchMobileTab = useCallback((tab: MobileTabId) => {
    setMobileTab(tab);
    if (tab === 'progressions') setActiveTab('progressions');
    if (tab === 'book') setActiveTab('book');
  }, []);

  // localStorage自動保存
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ bookTitle, entries: bookEntries })
      );
    } catch {
      // ignore quota error
    }
  }, [bookTitle, bookEntries]);

  const currentTuning = useMemo(
    () => TUNING_PRESETS.find((t) => t.id === tuningId) ?? TUNING_PRESETS[0],
    [tuningId]
  );

  // 左上メニューで選択中のコードに対するボイシング候補
  const menuFormula = useMemo(
    () => FORMULA_MAP.get(menuFormulaId) ?? CHORD_FORMULAS[0],
    [menuFormulaId]
  );

  const menuVoicings = useMemo(
    () =>
      generateVoicings(
        menuRootPc,
        menuFormula,
        currentTuning.strings,
        capo,
        menuSlashBassPc,
        14
      ),
    [menuRootPc, menuFormula, currentTuning.strings, capo, menuSlashBassPc]
  );

  const activeNotes = useMemo(
    () => getActiveNotes(frets, currentTuning.strings, capo),
    [frets, currentTuning.strings, capo]
  );

  const chordMatches = useMemo(() => analyzeChord(activeNotes), [activeNotes]);

  const selectedMatch = useMemo(() => {
    if (chordMatches.length === 0) return null;
    if (selectedMatchId) {
      const found = chordMatches.find((m) => m.id === selectedMatchId);
      if (found) return found;
    }
    return chordMatches[0];
  }, [chordMatches, selectedMatchId]);

  const primaryChordName = selectedMatch
    ? formatChordName(selectedMatch, accidentalMode, slashStyle)
    : '---';

  // 現在表示中のコード（selectedMatch）に対するボイシング一覧 (代表4択 & 右サイドバー共通)
  const activeVoicingContext = useMemo(() => {
    if (
      selectedMatch &&
      selectedMatch.kind !== 'dynamic' &&
      selectedMatch.kind !== 'rootless' &&
      selectedMatch.formula.id !== 'single'
    ) {
      const slashPc = selectedMatch.isSlash ? selectedMatch.bassPc : null;
      const list = generateVoicings(
        selectedMatch.rootPc,
        selectedMatch.formula,
        currentTuning.strings,
        capo,
        slashPc,
        14
      );
      if (list.length > 0) {
        return {
          rootPc: selectedMatch.rootPc,
          formulaId: selectedMatch.formula.id,
          slashBassPc: slashPc,
          voicings: list,
        };
      }
    }
    return {
      rootPc: menuRootPc,
      formulaId: menuFormulaId,
      slashBassPc: menuSlashBassPc,
      voicings: menuVoicings,
    };
  }, [
    selectedMatch,
    currentTuning.strings,
    capo,
    menuRootPc,
    menuFormulaId,
    menuSlashBassPc,
    menuVoicings,
  ]);

  const heroVoicings = activeVoicingContext.voicings;

  const currentFretKey = useMemo(
    () => frets.map((f) => (f === null ? 'x' : String(f))).join('-'),
    [frets]
  );

  const triggerPluckVisual = useCallback((stringIndices: number[]) => {
    setPluckedStrings(new Set(stringIndices));
    window.setTimeout(() => {
      setPluckedStrings(new Set());
    }, 420);
  }, []);

  const playCurrentChord = useCallback(
    (style: PlayStyle = 'strum-down') => {
      if (activeNotes.length === 0) return;
      const midis = activeNotes.map((n) => n.midi);
      guitarSynth.playChord(midis, {
        style,
        tone,
        onStringPluck: (idx) => {
          const sIdx = activeNotes[idx]?.stringIndex;
          if (sIdx !== undefined) {
            setPluckedStrings((prev) => {
              const next = new Set(prev);
              next.add(sIdx);
              return next;
            });
            window.setTimeout(() => {
              setPluckedStrings((prev) => {
                const next = new Set(prev);
                next.delete(sIdx);
                return next;
              });
            }, 340);
          }
        },
      });
    },
    [activeNotes, tone]
  );

  const handlePluckSingleNote = useCallback(
    (stringIndex: number, fret: number, midi: number) => {
      guitarSynth.playNote(midi, tone, 2.0);
      triggerPluckVisual([stringIndex]);
      setLastPluckedCell({ stringIndex, fret });
      const noteText = formatMidiNote(midi, accidentalMode, false);
      const fretText = fret === 0 ? '開放' : `${fret}F`;
      setLastEarNoteLabel(`${6 - stringIndex}弦 ${fretText} • ${noteText}`);
      if (earFlashTimerRef.current !== null) {
        window.clearTimeout(earFlashTimerRef.current);
      }
      earFlashTimerRef.current = window.setTimeout(() => {
        setLastPluckedCell(null);
      }, 650);
    },
    [tone, triggerPluckVisual, accidentalMode]
  );

  const handleApplyVoicing = useCallback(
    (newFrets: (number | null)[], autoPlay: boolean) => {
      setFrets([...newFrets]);
      setFingers([null, null, null, null, null, null]);
      setSelectedMatchId(null);
      if (autoPlay) {
        const notes = getActiveNotes(newFrets, currentTuning.strings, capo);
        guitarSynth.playChord(
          notes.map((n) => n.midi),
          { style: 'strum-down', tone }
        );
        triggerPluckVisual(notes.map((n) => n.stringIndex));
      }
    },
    [currentTuning.strings, capo, tone, triggerPluckVisual]
  );

  // 左上コード選択メニューでコードを切り替えたとき即座に指板へ反映
  const handleSelectChordFromMenu = useCallback(
    (
      nextRoot: PitchClass,
      nextFormulaId: string,
      nextSlashBass: PitchClass | null
    ) => {
      setMenuRootPc(nextRoot);
      setMenuFormulaId(nextFormulaId);
      setMenuSlashBassPc(nextSlashBass);
      setActiveVoicingIndex(0);

      const f = FORMULA_MAP.get(nextFormulaId) ?? CHORD_FORMULAS[0];
      const generated = generateVoicings(
        nextRoot,
        f,
        currentTuning.strings,
        capo,
        nextSlashBass,
        14
      );
      if (generated.length > 0) {
        handleApplyVoicing(generated[0].frets, autoAudition);
      }
    },
    [currentTuning.strings, capo, handleApplyVoicing, autoAudition]
  );

  const handleSelectVoicingIndex = useCallback(
    (index: number) => {
      const target = activeVoicingContext.voicings[index];
      if (!target) return;
      setActiveVoicingIndex(index);
      handleApplyVoicing(target.frets, true);
    },
    [activeVoicingContext.voicings, handleApplyVoicing]
  );

  const handleToggleFret = useCallback(
    (stringIndex: number, fretNum: number) => {
      setFrets((prev) => {
        const next = [...prev];
        if (next[stringIndex] === fretNum) {
          next[stringIndex] = null;
        } else {
          next[stringIndex] = fretNum;
          if (autoAudition) {
            const midi = currentTuning.strings[stringIndex] + capo + fretNum;
            guitarSynth.playNote(midi, tone, 1.8);
            triggerPluckVisual([stringIndex]);
          }
        }
        return next;
      });
      setSelectedMatchId(null);
    },
    [autoAudition, currentTuning.strings, capo, tone, triggerPluckVisual]
  );

  const handleToggleOpenMute = useCallback(
    (stringIndex: number) => {
      setFrets((prev) => {
        const next = [...prev];
        if (next[stringIndex] === 0) {
          next[stringIndex] = null;
        } else {
          next[stringIndex] = 0;
          if (autoAudition) {
            const midi = currentTuning.strings[stringIndex] + capo;
            guitarSynth.playNote(midi, tone, 1.8);
            triggerPluckVisual([stringIndex]);
          }
        }
        return next;
      });
      setSelectedMatchId(null);
    },
    [autoAudition, currentTuning.strings, capo, tone, triggerPluckVisual]
  );

  const handleCycleFinger = useCallback((stringIndex: number) => {
    setFingers((prev) => {
      const next = [...prev];
      const idx = FINGER_CYCLE.indexOf(next[stringIndex]);
      next[stringIndex] = FINGER_CYCLE[(idx + 1) % FINGER_CYCLE.length];
      return next;
    });
  }, []);

  const handleShiftFrets = useCallback(
    (delta: -1 | 1) => {
      setFrets((prev) => {
        const activeFrets = prev.filter((f): f is number => f !== null);
        if (activeFrets.length === 0) return prev;
        if (delta === -1 && Math.min(...activeFrets) <= 0) return prev;
        if (delta === 1 && Math.max(...activeFrets) >= fretCount) return prev;
        const shifted = prev.map((f) => (f === null ? null : f + delta));
        if (autoAudition) {
          const notes = getActiveNotes(shifted, currentTuning.strings, capo);
          guitarSynth.playChord(
            notes.map((n) => n.midi),
            { style: 'strum-down', tone }
          );
        }
        return shifted;
      });
      setSelectedMatchId(null);
    },
    [fretCount, autoAudition, currentTuning.strings, capo, tone]
  );

  const handleAddToBook = useCallback(() => {
    if (activeNotes.length === 0) {
      showToast('先に指板上で音を押さえてください');
      return;
    }
    const newEntry: SavedChordEntry = {
      id: makeId(),
      title: selectedMatch
        ? formatChordName(selectedMatch, accidentalMode, slashStyle)
        : 'Custom',
      frets: [...frets],
      fingers: [...fingers],
      tuningId,
      capo,
      selectedMatchId: selectedMatch?.id,
      beats: 4,
      memo: '',
      createdAt: Date.now(),
    };
    setBookEntries((prev) => [...prev, newEntry]);
    showToast(`「${newEntry.title}」をマイコードブックに追加しました`);
  }, [
    activeNotes.length,
    selectedMatch,
    accidentalMode,
    slashStyle,
    frets,
    fingers,
    tuningId,
    capo,
    showToast,
  ]);

  // スペースキーでコード試聴
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        playCurrentChord('strum-down');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playCurrentChord]);

  // 定番コード進行（ディグリー）試聴の停止
  const stopProgressionPreview = useCallback(() => {
    if (progTimerRef.current !== null) {
      window.clearTimeout(progTimerRef.current);
      progTimerRef.current = null;
    }
    setPlayingProgId(null);
    setPlayingProgStepIdx(null);
  }, []);

  // コード進行シーケンサー再生
  const stopSequence = useCallback(() => {
    if (seqTimerRef.current !== null) {
      window.clearTimeout(seqTimerRef.current);
      seqTimerRef.current = null;
    }
    guitarSynth.stopAll();
    setIsPlayingSeq(false);
    setPlayingIndex(null);
  }, []);

  const handleTogglePlayProgression = useCallback(
    (
      preset: ChordProgressionPreset,
      resolvedSteps: ResolvedProgressionStep[]
    ) => {
      if (playingProgId === preset.id) {
        stopProgressionPreview();
        guitarSynth.stopAll();
        return;
      }

      stopSequence();
      stopProgressionPreview();
      if (resolvedSteps.length === 0) return;

      setPlayingProgId(preset.id);

      const playProgStep = (idx: number, scheduledAtMs: number) => {
        if (idx >= resolvedSteps.length) {
          stopProgressionPreview();
          return;
        }
        const item = resolvedSteps[idx];
        setPlayingProgStepIdx(idx);
        setMenuRootPc(item.rootPc);
        setMenuFormulaId(item.formulaId);
        setMenuSlashBassPc(item.bassPc);
        setActiveVoicingIndex(0);

        const f = FORMULA_MAP.get(item.formulaId) ?? CHORD_FORMULAS[0];
        const generated = generateVoicings(
          item.rootPc,
          f,
          currentTuning.strings,
          capo,
          item.bassPc,
          6
        );
        const targetFrets = generated[0]?.frets ?? [null, null, null, null, null, null];
        setFrets([...targetFrets]);
        setFingers([null, null, null, null, null, null]);
        setSelectedMatchId(null);

        const notes = getActiveNotes(targetFrets, currentTuning.strings, capo);
        const cfg = playbackCfgRef.current;
        const durationMs = (60 / cfg.bpm) * item.step.beats * 1000;
        guitarSynth.playBeatSpan(
          notes.map((n) => n.midi),
          {
            patternId: cfg.beatPattern,
            bpm: cfg.bpm,
            beats: item.step.beats,
            tone: cfg.tone,
            withDrums: cfg.withDrums,
            onVisualPulse: () => triggerPluckVisual(notes.map((n) => n.stringIndex)),
          }
        );

        const nextTargetMs = scheduledAtMs + durationMs;
        const waitMs = Math.max(10, nextTargetMs - performance.now());
        progTimerRef.current = window.setTimeout(() => {
          playProgStep(idx + 1, nextTargetMs);
        }, waitMs);
      };

      playProgStep(0, performance.now());
    },
    [
      playingProgId,
      stopProgressionPreview,
      stopSequence,
      currentTuning.strings,
      capo,
      triggerPluckVisual,
    ]
  );

  const playStepAt = useCallback(
    (index: number, scheduledAtMs: number) => {
      const cfg = playbackCfgRef.current;
      if (index >= bookEntries.length) {
        if (cfg.loopSeq && bookEntries.length > 0) {
          playStepAt(0, scheduledAtMs);
        } else {
          stopSequence();
        }
        return;
      }

      const entry = bookEntries[index];
      setPlayingIndex(index);

      setFrets([...entry.frets]);
      setTuningId(entry.tuningId);
      setCapo(entry.capo);
      setSelectedMatchId(entry.selectedMatchId ?? null);

      const tPreset =
        TUNING_PRESETS.find((t) => t.id === entry.tuningId) ?? TUNING_PRESETS[0];
      const notes = getActiveNotes(entry.frets, tPreset.strings, entry.capo);
      const durationMs = (60 / cfg.bpm) * entry.beats * 1000;

      guitarSynth.playBeatSpan(
        notes.map((n) => n.midi),
        {
          patternId: cfg.beatPattern,
          bpm: cfg.bpm,
          beats: entry.beats,
          tone: cfg.tone,
          withDrums: cfg.withDrums,
          onVisualPulse: () => triggerPluckVisual(notes.map((n) => n.stringIndex)),
        }
      );

      const nextTargetMs = scheduledAtMs + durationMs;
      const waitMs = Math.max(10, nextTargetMs - performance.now());
      seqTimerRef.current = window.setTimeout(() => {
        playStepAt(index + 1, nextTargetMs);
      }, waitMs);
    },
    [bookEntries, stopSequence, triggerPluckVisual]
  );

  const handleTogglePlaySequence = useCallback(() => {
    if (isPlayingSeq) {
      stopSequence();
    } else if (bookEntries.length > 0) {
      stopProgressionPreview();
      setIsPlayingSeq(true);
      playStepAt(0, performance.now());
    }
  }, [isPlayingSeq, bookEntries.length, stopSequence, stopProgressionPreview, playStepAt]);

  useEffect(() => {
    return () => {
      if (seqTimerRef.current !== null) window.clearTimeout(seqTimerRef.current);
      if (progTimerRef.current !== null) window.clearTimeout(progTimerRef.current);
    };
  }, []);

  const handlePlayEntry = useCallback(
    (entry: SavedChordEntry) => {
      const tPreset =
        TUNING_PRESETS.find((t) => t.id === entry.tuningId) ?? TUNING_PRESETS[0];
      const notes = getActiveNotes(entry.frets, tPreset.strings, entry.capo);
      guitarSynth.playChord(
        notes.map((n) => n.midi),
        { style: 'strum-down', tone }
      );
    },
    [tone]
  );

  const handleLoadEntry = useCallback(
    (entry: SavedChordEntry) => {
      stopSequence();
      setTuningId(entry.tuningId);
      setCapo(entry.capo);
      setFrets([...entry.frets]);
      setFingers([...entry.fingers]);
      setSelectedMatchId(entry.selectedMatchId ?? null);
      handlePlayEntry(entry);
      showToast(`「${entry.title || 'コード'}」を指板に読み込みました`);
    },
    [stopSequence, handlePlayEntry, showToast]
  );

  const handleExportBookMidi = useCallback(() => {
    if (bookEntries.length === 0) return;
    const bars = bookEntries.map((entry) => {
      const tPreset =
        TUNING_PRESETS.find((t) => t.id === entry.tuningId) ?? TUNING_PRESETS[0];
      const notes = getActiveNotes(entry.frets, tPreset.strings, entry.capo);
      return {
        label: entry.title || 'Chord',
        midis: notes.map((n) => n.midi),
        beats: entry.beats,
      };
    });
    exportProgressionToMidiFile(bookTitle || 'my-chord-book', bars, bpm, beatPattern);
    showToast('MIDIファイル (.mid) を書き出しました — LUNA等にドロップできます');
  }, [bookEntries, bookTitle, bpm, beatPattern, showToast]);

  const handleExportProgressionMidi = useCallback(
    (
      preset: ChordProgressionPreset,
      resolvedSteps: ResolvedProgressionStep[]
    ) => {
      const bars = resolvedSteps.map((item) => {
        const f = FORMULA_MAP.get(item.formulaId) ?? CHORD_FORMULAS[0];
        const generated = generateVoicings(
          item.rootPc,
          f,
          currentTuning.strings,
          capo,
          item.bassPc,
          4
        );
        const targetFrets = generated[0]?.frets ?? [];
        const notes = getActiveNotes(targetFrets, currentTuning.strings, capo);
        return {
          label: item.chordName,
          midis: notes.map((n) => n.midi),
          beats: item.step.beats,
        };
      });
      exportProgressionToMidiFile(
        `${preset.id}_${SHARP_NAMES[progKeyRoot]}`,
        bars,
        bpm,
        beatPattern
      );
      showToast(`「${preset.name}」の MIDI (.mid) を書き出しました`);
    },
    [currentTuning.strings, capo, progKeyRoot, bpm, beatPattern, showToast]
  );

  const handleExportJson = useCallback(() => {
    const payload: ChordBookExportData = {
      version: 1,
      bookTitle,
      exportedAt: new Date().toISOString(),
      accidentalMode,
      slashStyle,
      entries: bookEntries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (bookTitle || 'my-chord-book').replace(/[\\/:*?"<>|]/g, '_');
    a.href = url;
    a.download = `${safeName}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('JSONファイルを保存しました');
  }, [bookTitle, accidentalMode, slashStyle, bookEntries, showToast]);

  const handleImportJson = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result)) as ChordBookExportData;
          if (!Array.isArray(parsed.entries)) {
            showToast('JSON形式が正しくありません');
            return;
          }
          setBookTitle(parsed.bookTitle || '読み込んだコードブック');
          setBookEntries(parsed.entries);
          if (parsed.accidentalMode) setAccidentalMode(parsed.accidentalMode);
          if (parsed.slashStyle) setSlashStyle(parsed.slashStyle);
          showToast(`${parsed.entries.length}件のコードを読み込みました`);
        } catch {
          showToast('JSONの読み込みに失敗しました');
        }
      };
      reader.readAsText(file);
    },
    [showToast]
  );

  return (
    <div className={`app-shell mobile-tab-${mobileTab} page-${appPage}`}>
      {/* トップバー */}
      <header className="top-bar no-print">
        <div className="top-bar-head-row">
          <div className="brand-group">
            <div className="brand-logo">
              <Guitar size={22} />
            </div>
            <div>
              <h1 className="brand-title">ChordCraft</h1>
              <p className="brand-sub">
                分数コード・テンション完全対応 ギター指板解析＆マイコードブック
              </p>
            </div>
          </div>

          {/* ページ切替ナビ（指板スタジオ / コード進行推測ラボ） */}
          <nav className="page-switch-nav" aria-label="ページ切替">
            <button
              type="button"
              className={`page-switch-btn ${appPage === 'studio' ? 'is-active' : ''}`}
              onClick={() => switchPage('studio')}
            >
              <Guitar size={14} /> <span>指板スタジオ</span>
            </button>
            <button
              type="button"
              className={`page-switch-btn advisor ${appPage === 'advisor' ? 'is-active' : ''}`}
              onClick={() => switchPage('advisor')}
            >
              <Lightbulb size={14} /> <span>進行推測ラボ</span>
            </button>
          </nav>

          {/* スマホ用クイックヘッダーボタン */}
          <div className="mobile-header-quick">
            {installPrompt && (
              <button
                type="button"
                className="pwa-install-btn"
                onClick={handleInstallPwa}
                title="ホーム画面にアプリとしてインストール"
              >
                <Download size={14} /> <span>アプリ追加</span>
              </button>
            )}
            <button
              type="button"
              className={`mobile-settings-toggle ${mobileSettingsOpen ? 'is-open' : ''}`}
              onClick={() => setMobileSettingsOpen((v) => !v)}
              title="チューニング・カポ・音色設定を開閉"
            >
              <Settings2 size={15} />
              <span>設定</span>
            </button>
          </div>
        </div>

        <div className={`header-controls ${mobileSettingsOpen ? 'is-mobile-open' : ''}`}>
          {installPrompt && (
            <button
              type="button"
              className="pwa-install-btn desktop-only-install"
              onClick={handleInstallPwa}
              title="アプリとしてインストール"
            >
              <Download size={14} /> アプリ追加
            </button>
          )}
          <div className="ctrl-pill">
            <span className="ctrl-label">チューニング</span>
            <select
              value={tuningId}
              onChange={(e) => {
                setTuningId(e.target.value);
                setSelectedMatchId(null);
              }}
            >
              {TUNING_PRESETS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="ctrl-pill">
            <span className="ctrl-label">カポ</span>
            <select
              value={capo}
              onChange={(e) => {
                setCapo(Number(e.target.value));
                setSelectedMatchId(null);
              }}
            >
              {Array.from({ length: 13 }, (_, i) => (
                <option key={i} value={i}>
                  {i === 0 ? 'なし' : `${i}F`}
                </option>
              ))}
            </select>
          </div>

          <div className="ctrl-pill">
            <span className="ctrl-label">表記</span>
            <select
              value={accidentalMode}
              onChange={(e) => setAccidentalMode(e.target.value as AccidentalMode)}
            >
              <option value="auto">♯/♭自動</option>
              <option value="sharp">♯ 優先</option>
              <option value="flat">♭ 優先</option>
            </select>
          </div>

          <div className="ctrl-pill">
            <span className="ctrl-label">分数</span>
            <select
              value={slashStyle}
              onChange={(e) => setSlashStyle(e.target.value as SlashStyle)}
            >
              <option value="slash">C/E 形式</option>
              <option value="on">C on E 形式</option>
            </select>
          </div>

          <div className="ctrl-pill">
            <span className="ctrl-label">音色</span>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value as GuitarTone)}
            >
              <option value="acoustic">生録アコギ (Steel)</option>
              <option value="nylon">生録ガット (Nylon)</option>
              <option value="clean">生録クリーンエレキ</option>
              <option value="jazz">生録ジャズフルアコ</option>
              <option value="piano">生録グランドピアノ</option>
            </select>
            <span
              className={`sample-dot state-${sampleState}`}
              title={
                sampleState === 'ready'
                  ? '生収録サンプル読み込み完了'
                  : sampleState === 'loading'
                  ? '生収録サンプル読み込み中...'
                  : 'オフライン内蔵シンセ'
              }
            />
          </div>

          <button
            type="button"
            className={`midi-header-btn ${midiActiveName ? 'is-connected' : ''}`}
            onClick={() => setIsAudioModalOpen(true)}
            title="Web MIDI 出力（LUNA・外部音源連携）とリバーブ設定"
          >
            <Cable size={14} />
            <span>{midiActiveName ? `MIDI: ${midiActiveName}` : 'MIDI / LUNA連携'}</span>
          </button>

          <button
            type="button"
            className={`icon-toggle-btn ${autoAudition ? 'is-on' : ''}`}
            onClick={() => setAutoAudition((v) => !v)}
            title="指板・メニュークリック時の試聴 ON/OFF"
          >
            {autoAudition ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
        </div>
      </header>

      {/* モバイル用：指板以外のタブを見ているときに常駐する現在コード＆試聴ミニバー */}
      {appPage === 'studio' && mobileTab !== 'fretboard' && (
        <div className="mobile-now-bar no-print">
          <button
            type="button"
            className="mnb-chord-btn"
            onClick={() => setMobileTab('fretboard')}
            title="指板ビューへ戻る"
          >
            <span className="mnb-name">{primaryChordName}</span>
            <span className="mnb-tag">{selectedMatch?.tag ?? '指板を見る'}</span>
          </button>
          <div className="mnb-actions">
            <button
              type="button"
              className="mnb-play"
              onClick={() => playCurrentChord('strum-down')}
              disabled={activeNotes.length === 0}
            >
              <Volume2 size={15} /> 鳴らす
            </button>
            <button
              type="button"
              className="mnb-add"
              onClick={handleAddToBook}
              disabled={activeNotes.length === 0}
              title="マイコードブックに追加"
            >
              <Plus size={15} />
            </button>
          </div>
        </div>
      )}

      {appPage === 'advisor' ? (
        <ProgressionAdvisorPage
          tuningStrings={currentTuning.strings}
          capo={capo}
          accidentalMode={accidentalMode}
          slashStyle={slashStyle}
          tone={tone}
          beatPattern={beatPattern}
          bpm={bpm}
          withDrums={withDrums}
          onChangeBeatPattern={setBeatPattern}
          onChangeBpm={setBpm}
          onToggleDrums={() => setWithDrums((v) => !v)}
          onInspectChordOnFretboard={(r, fid, bass) => {
            handleSelectChordFromMenu(r, fid, bass);
            setMobileTab('fretboard');
            switchPage('studio');
          }}
          onNotify={showToast}
        />
      ) : (
        <main className="studio-3col-layout">
        {/* 左サイドバー：コード選択メニュー */}
        <ChordSelectorMenu
          rootPc={menuRootPc}
          formulaId={menuFormulaId}
          slashBassPc={menuSlashBassPc}
          accidentalMode={accidentalMode}
          slashStyle={slashStyle}
          onSelectChord={handleSelectChordFromMenu}
        />

        {/* 中央カラム：指板解析 ＋ 下部（定番コード進行 / マイコードブック） */}
        <div className="studio-center-col">
          <section className="analyzer-card no-print">
            {/* スマホ版：指板ページのまま直接コードを変更できる3連クイック選択バー */}
            <div className="vs-mobile-chord-picker analyzer-mobile-picker">
              <label className="vs-picker-field">
                <span>Root</span>
                <select
                  value={activeVoicingContext.rootPc}
                  onChange={(e) => {
                    const nextRoot = Number(e.target.value) as PitchClass;
                    handleSelectChordFromMenu(
                      nextRoot,
                      activeVoicingContext.formulaId,
                      activeVoicingContext.slashBassPc === nextRoot
                        ? null
                        : activeVoicingContext.slashBassPc
                    );
                  }}
                >
                  {([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as PitchClass[]).map((pc) => {
                    const f =
                      FORMULA_MAP.get(activeVoicingContext.formulaId) ?? CHORD_FORMULAS[0];
                    return (
                      <option key={`fb-r-${pc}`} value={pc}>
                        {formatRootName(pc, accidentalMode, f.isMinorLike)}
                      </option>
                    );
                  })}
                </select>
              </label>

              <label className="vs-picker-field vs-picker-type">
                <span>Type</span>
                <select
                  value={activeVoicingContext.formulaId}
                  onChange={(e) =>
                    handleSelectChordFromMenu(
                      activeVoicingContext.rootPc,
                      e.target.value,
                      activeVoicingContext.slashBassPc
                    )
                  }
                >
                  <optgroup label="基本コード">
                    {POPULAR_FORMULAS.map((f) => (
                      <option key={`fb-p-${f.id}`} value={f.id}>
                        {f.id === 'maj'
                          ? 'Maj (メジャー)'
                          : f.id === 'min'
                          ? 'm (マイナー)'
                          : f.id === 'dim7'
                          ? 'dim7 (基本)'
                          : f.symbol}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="主要テンション">
                    {MOBILE_EXTRA_FORMULAS.map((f) => (
                      <option key={`fb-e-${f.id}`} value={f.id}>
                        {f.symbol}
                      </option>
                    ))}
                  </optgroup>
                  {!POPULAR_FORMULAS.some((f) => f.id === activeVoicingContext.formulaId) &&
                    !MOBILE_EXTRA_FORMULAS.some(
                      (f) => f.id === activeVoicingContext.formulaId
                    ) && (
                      <optgroup label="選択中">
                        <option value={activeVoicingContext.formulaId}>
                          {(
                            FORMULA_MAP.get(activeVoicingContext.formulaId) ??
                            CHORD_FORMULAS[0]
                          ).symbol || 'Maj'}
                        </option>
                      </optgroup>
                    )}
                </select>
              </label>

              <label className="vs-picker-field">
                <span>/Bass</span>
                <select
                  value={
                    activeVoicingContext.slashBassPc === null ||
                    activeVoicingContext.slashBassPc === activeVoicingContext.rootPc
                      ? 'none'
                      : String(activeVoicingContext.slashBassPc)
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'none') {
                      handleSelectChordFromMenu(
                        activeVoicingContext.rootPc,
                        activeVoicingContext.formulaId,
                        null
                      );
                    } else {
                      const bass = Number(val) as PitchClass;
                      handleSelectChordFromMenu(
                        activeVoicingContext.rootPc,
                        activeVoicingContext.formulaId,
                        bass === activeVoicingContext.rootPc ? null : bass
                      );
                    }
                  }}
                >
                  <option value="none">通常</option>
                  {([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as PitchClass[]).map((pc) => {
                    const f =
                      FORMULA_MAP.get(activeVoicingContext.formulaId) ?? CHORD_FORMULAS[0];
                    const useFlat = preferFlatForRoot(
                      activeVoicingContext.rootPc,
                      f.isMinorLike
                    );
                    return (
                      <option key={`fb-b-${pc}`} value={pc}>
                        /{formatPitchClass(pc, accidentalMode, useFlat)}
                      </option>
                    );
                  })}
                </select>
              </label>
            </div>

            <div className="analyzer-top-row">
              <div className="chord-hero-left">
                <div className="chord-hero-title-line">
                  <span className="chord-hero-name">{primaryChordName}</span>
                  {selectedMatch && (
                    <span
                      className={`match-kind-badge kind-${selectedMatch.kind}`}
                    >
                      {selectedMatch.tag}
                    </span>
                  )}
                </div>
                <p className="chord-hero-desc">
                  {selectedMatch
                    ? selectedMatch.formula.description
                    : '左のコード選択メニューから呼び出すか、指板をクリックして自由にコード解析できます。'}
                </p>
              </div>

              {/* コード名（ルート表記）のすぐ右：代表的な押さえ方セレクター */}
              {heroVoicings.length > 0 && (
                <div className="hero-voicings-box">
                  <div className="hero-voicings-label">
                    代表的な押さえ方 ({Math.min(4, heroVoicings.length)}パターン)
                  </div>
                  <div className="hero-voicings-grid">
                    {heroVoicings.slice(0, 4).map((v, idx) => {
                      const isCurrent = v.id === currentFretKey;
                      return (
                        <button
                          type="button"
                          key={v.id}
                          className={`hero-voicing-btn ${isCurrent ? 'is-active' : ''}`}
                          onClick={() => {
                            setActiveVoicingIndex(idx);
                            handleApplyVoicing(v.frets, true);
                          }}
                          title={`${v.positionLabel} (${v.id}) — クリックで指板に適用＆試聴`}
                        >
                          <div className="hv-top">
                            <span className="hv-idx">#{idx + 1}</span>
                            <span className="hv-name">{v.positionLabel}</span>
                          </div>
                          <div className="hv-tab">{v.id}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="chord-hero-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => playCurrentChord('strum-down')}
                  disabled={activeNotes.length === 0}
                  title="Spaceキーでも再生可能"
                >
                  <Volume2 size={16} /> ジャラーン ▼
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => playCurrentChord('strum-up')}
                  disabled={activeNotes.length === 0}
                >
                  アップ ▲
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => playCurrentChord('arpeggio')}
                  disabled={activeNotes.length === 0}
                >
                  <Music2 size={15} /> アルペジオ
                </button>
                <button
                  type="button"
                  className="btn-accent"
                  onClick={handleAddToBook}
                  disabled={activeNotes.length === 0}
                >
                  <Plus size={16} /> ブックに追加
                </button>
              </div>
            </div>

            {/* 複数のコード解釈候補 */}
            {chordMatches.length > 0 && (
              <div className="candidates-bar">
                <span className="candidates-label">
                  判定候補 ({chordMatches.length}) — クリックで度数基準を切替:
                </span>
                <div className="candidates-list">
                  {chordMatches.map((m, i) => {
                    const isSelected = selectedMatch?.id === m.id;
                    const name = formatChordName(m, accidentalMode, slashStyle);
                    return (
                      <button
                        type="button"
                        key={m.id}
                        className={`candidate-chip ${isSelected ? 'is-selected' : ''} kind-${m.kind}`}
                        onClick={() => setSelectedMatchId(m.id)}
                        title={`${m.formula.displayName} (${m.tag})`}
                      >
                        {i === 0 && <span className="cand-star">★</span>}
                        <span className="cand-name">{name}</span>
                        <span className="cand-tag">
                          {m.kind === 'hybrid'
                            ? '分数'
                            : m.kind === 'inversion'
                            ? '転回'
                            : m.kind === 'rootless'
                            ? 'R省'
                            : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 指板コントロールツールバー */}
            <div className="fretboard-toolbar">
              <div className="tb-group">
                <span className="tb-label">表示:</span>
                {(
                  [
                    ['both', '音名＋度数'],
                    ['degree', '度数のみ'],
                    ['note', '音名のみ'],
                    ['finger', '指番号'],
                  ] as [FretLabelMode, string][]
                ).map(([mode, text]) => (
                  <button
                    type="button"
                    key={mode}
                    className={`seg-btn ${labelMode === mode ? 'is-active' : ''}`}
                    onClick={() => setLabelMode(mode)}
                  >
                    {text}
                  </button>
                ))}
              </div>

              <div className="tb-group">
                <span className="tb-label">ガイド:</span>
                <button
                  type="button"
                  className={`seg-btn ${ghostMode === 'off' ? 'is-active' : ''}`}
                  onClick={() => setGhostMode('off')}
                >
                  なし
                </button>
                <button
                  type="button"
                  className={`seg-btn ${ghostMode === 'chord' ? 'is-active' : ''}`}
                  onClick={() => setGhostMode('chord')}
                  title="押さえていないポジションにも現在のコード構成音を薄く表示"
                >
                  コード構成音
                </button>
                <button
                  type="button"
                  className={`seg-btn ${ghostMode === 'scale' ? 'is-active' : ''}`}
                  onClick={() => setGhostMode('scale')}
                >
                  スケール
                </button>

                {ghostMode === 'scale' && (
                  <div className="scale-inline-picker">
                    <select
                      value={scaleRoot}
                      onChange={(e) => setScaleRoot(Number(e.target.value) as PitchClass)}
                    >
                      {SHARP_NAMES.map((n, i) => (
                        <option key={n} value={i}>
                          {n}
                        </option>
                      ))}
                    </select>
                    <select
                      value={scaleId}
                      onChange={(e) => setScaleId(e.target.value)}
                    >
                      {SCALE_DEFINITIONS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="tb-group tb-right">
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() => handleShiftFrets(-1)}
                  title="フォーム全体を半音下げる (-1F)"
                >
                  <ChevronLeft size={14} /> -1F
                </button>
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() => handleShiftFrets(1)}
                  title="フォーム全体を半音上げる (+1F)"
                >
                  +1F <ChevronRight size={14} />
                </button>
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() => setFretCount((c) => (c === 15 ? 22 : 15))}
                  title="表示フレット数を切替 (15F / 22F)"
                >
                  <Sliders size={13} /> {fretCount}F
                </button>
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() => setInvertStrings((v) => !v)}
                  title="弦の上下順序を切替 (1弦が上 / 6弦が上)"
                >
                  <ArrowDownUp size={13} /> {invertStrings ? '6弦上' : '1弦上'}
                </button>
                <button
                  type="button"
                  className="mini-tool-btn danger"
                  onClick={() => {
                    setFrets([null, null, null, null, null, null]);
                    setFingers([null, null, null, null, null, null]);
                    setSelectedMatchId(null);
                  }}
                  title="すべてミュートしてクリア"
                >
                  <Eraser size={13} /> クリア
                </button>
              </div>
            </div>

            {/* 指板タップ動作モード切替（コード演奏 / 耳コピ単音弾き / 押弦編集） */}
            <div className="fret-mode-bar">
              <div className="fret-mode-pills">
                <button
                  type="button"
                  className={`fret-mode-btn mode-strum ${
                    fretTouchMode === 'strum' ? 'is-active' : ''
                  }`}
                  onClick={() => setFretTouchMode('strum')}
                  title="指板のどこをタップしても現在のコードをジャラーンと演奏します"
                >
                  <Volume2 size={13} /> コード演奏
                </button>
                <button
                  type="button"
                  className={`fret-mode-btn mode-pluck ${
                    fretTouchMode === 'pluck' ? 'is-active' : ''
                  }`}
                  onClick={() => setFretTouchMode('pluck')}
                  title="押弦を変えずに、タップしたフレットの音を単音で鳴らして耳コピできます"
                >
                  <Music2 size={13} /> 単音弾き (耳コピ)
                </button>
                <button
                  type="button"
                  className={`fret-mode-btn mode-edit ${
                    fretTouchMode === 'edit' ? 'is-active' : ''
                  }`}
                  onClick={() => setFretTouchMode('edit')}
                  title="指板をタップして押弦を自由に編集・逆引きコード判定します"
                >
                  <Guitar size={13} /> 押弦編集
                </button>
              </div>
              <div className="fret-mode-status">
                {fretTouchMode === 'pluck' && lastEarNoteLabel ? (
                  <span className="ear-note-pill">♪ {lastEarNoteLabel}</span>
                ) : fretTouchMode === 'strum' ? (
                  <span className="mode-hint-text">指板タップでコードを鳴らせます</span>
                ) : fretTouchMode === 'pluck' ? (
                  <span className="mode-hint-text">好きなフレットをタップして音探し</span>
                ) : (
                  <span className="mode-hint-text">タップで押弦を追加・解除</span>
                )}
              </div>
            </div>

            {/* メイン指板 */}
            <Fretboard
              frets={frets}
              fingers={fingers}
              tuningStrings={currentTuning.strings}
              capo={capo}
              fretCount={fretCount}
              selectedMatch={selectedMatch}
              activeNotes={activeNotes}
              labelMode={labelMode}
              accidentalMode={accidentalMode}
              ghostMode={ghostMode}
              scaleRoot={scaleRoot}
              scaleId={scaleId}
              invertStrings={invertStrings}
              pluckedStrings={pluckedStrings}
              touchMode={fretTouchMode}
              lastPluckedCell={lastPluckedCell}
              onStrumChord={() => playCurrentChord('strum-down')}
              onPluckSingleNote={handlePluckSingleNote}
              onToggleFret={handleToggleFret}
              onToggleOpenMute={handleToggleOpenMute}
              onCycleFinger={handleCycleFinger}
            />

            {/* 構成音・MIDI＆ピアノミニビュー */}
            <PianoMiniView
              activeNotes={activeNotes}
              selectedMatch={selectedMatch}
              accidentalMode={accidentalMode}
              onPlayNote={(midi) => guitarSynth.playNote(midi, tone, 1.8)}
            />
          </section>

          {/* 下部ワークスペース切替タブ（定番コード進行 ＆ マイコードブック） */}
          <section className="workspace-section">
            <div className="workspace-tabs no-print">
              <button
                type="button"
                className={`ws-tab ${activeTab === 'progressions' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('progressions')}
              >
                <Compass size={16} /> 定番コード進行（キー＆ディグリー）
                <span className="tab-count-badge neutral">{PROGRESSION_PRESETS.length}</span>
              </button>
              <button
                type="button"
                className={`ws-tab ${activeTab === 'book' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('book')}
              >
                <BookOpen size={16} /> マイコードブック＆進行チャート
                <span className="tab-count-badge">{bookEntries.length}</span>
              </button>
            </div>

            <div className="workspace-body">
              {activeTab === 'progressions' ? (
                <ProgressionPanel
                  keyRoot={progKeyRoot}
                  currentChordRoot={selectedMatch?.rootPc ?? menuRootPc}
                  accidentalMode={accidentalMode}
                  slashStyle={slashStyle}
                  playingProgId={playingProgId}
                  playingStepIndex={playingProgStepIdx}
                  beatPattern={beatPattern}
                  bpm={bpm}
                  withDrums={withDrums}
                  onChangeBeatPattern={setBeatPattern}
                  onChangeBpm={setBpm}
                  onToggleDrums={() => setWithDrums((v) => !v)}
                  onChangeKeyRoot={(k) => {
                    stopProgressionPreview();
                    setProgKeyRoot(k);
                  }}
                  onSelectStepChord={(r, fid, bass) => {
                    stopProgressionPreview();
                    handleSelectChordFromMenu(r, fid, bass);
                  }}
                  onTogglePlayProgression={handleTogglePlayProgression}
                  onExportProgressionMidi={handleExportProgressionMidi}
                />
              ) : (
                <ChordBookPanel
                  bookTitle={bookTitle}
                  entries={bookEntries}
                  accidentalMode={accidentalMode}
                  slashStyle={slashStyle}
                  showDegreeOnDiagrams={labelMode !== 'note'}
                  isPlayingSeq={isPlayingSeq}
                  playingIndex={playingIndex}
                  bpm={bpm}
                  loopSeq={loopSeq}
                  beatPattern={beatPattern}
                  withDrums={withDrums}
                  onChangeBookTitle={setBookTitle}
                  onChangeBpm={setBpm}
                  onToggleLoop={() => setLoopSeq((v) => !v)}
                  onChangeBeatPattern={setBeatPattern}
                  onToggleDrums={() => setWithDrums((v) => !v)}
                  onTogglePlaySequence={handleTogglePlaySequence}
                  onLoadEntry={handleLoadEntry}
                  onPlayEntry={handlePlayEntry}
                  onUpdateEntry={(id, patch) => {
                    setBookEntries((prev) =>
                      prev.map((e) => (e.id === id ? { ...e, ...patch } : e))
                    );
                  }}
                  onMoveEntry={(idx, delta) => {
                    setBookEntries((prev) => {
                      const target = idx + delta;
                      if (target < 0 || target >= prev.length) return prev;
                      const copy = [...prev];
                      const [item] = copy.splice(idx, 1);
                      copy.splice(target, 0, item);
                      return copy;
                    });
                  }}
                  onDuplicateEntry={(entry) => {
                    const copy: SavedChordEntry = {
                      ...entry,
                      id: makeId(),
                      createdAt: Date.now(),
                    };
                    setBookEntries((prev) => [...prev, copy]);
                    showToast(`「${entry.title}」を複製しました`);
                  }}
                  onDeleteEntry={(id) => {
                    setBookEntries((prev) => prev.filter((e) => e.id !== id));
                  }}
                  onClearAll={() => {
                    stopSequence();
                    setBookEntries([]);
                    showToast('コードブックをクリアしました');
                  }}
                  onExportPng={() => {
                    exportChordBookToPng(
                      bookTitle,
                      bookEntries,
                      accidentalMode,
                      slashStyle,
                      labelMode !== 'note'
                    );
                    showToast('高解像度PNG画像を書き出しました');
                  }}
                  onExportMidi={handleExportBookMidi}
                  onExportJson={handleExportJson}
                  onImportJson={handleImportJson}
                />
              )}
            </div>
          </section>
        </div>

        {/* 右サイドバー：選択中コードのボイシング図一覧 */}
        <VoicingSidebar
          rootPc={activeVoicingContext.rootPc}
          formulaId={activeVoicingContext.formulaId}
          slashBassPc={activeVoicingContext.slashBassPc}
          voicings={activeVoicingContext.voicings}
          activeVoicingIndex={activeVoicingIndex}
          currentFretKey={currentFretKey}
          tuningStrings={currentTuning.strings}
          capo={capo}
          accidentalMode={accidentalMode}
          slashStyle={slashStyle}
          showDegreeOnDiagrams={labelMode !== 'note'}
          onSelectChord={handleSelectChordFromMenu}
          onSelectVoicingIndex={handleSelectVoicingIndex}
        />
      </main>
      )}

      <AudioMidiModal
        isOpen={isAudioModalOpen}
        tone={tone}
        sampleState={sampleState}
        onClose={() => setIsAudioModalOpen(false)}
      />

      {/* スマホ用ボトムナビゲーションバー（スタジオページのみ表示） */}
      {appPage === 'studio' && (
        <nav className="mobile-bottom-nav no-print" aria-label="モバイルナビゲーション">
        <button
          type="button"
          className={`mbn-item ${mobileTab === 'fretboard' ? 'is-active' : ''}`}
          onClick={() => handleSwitchMobileTab('fretboard')}
        >
          <Guitar size={18} />
          <span>指板</span>
        </button>
        <button
          type="button"
          className={`mbn-item ${mobileTab === 'selector' ? 'is-active' : ''}`}
          onClick={() => handleSwitchMobileTab('selector')}
        >
          <SlidersHorizontal size={18} />
          <span>コード選択</span>
        </button>
        <button
          type="button"
          className={`mbn-item ${mobileTab === 'voicings' ? 'is-active' : ''}`}
          onClick={() => handleSwitchMobileTab('voicings')}
        >
          <LayoutGrid size={18} />
          <span>ボイシング</span>
          {activeVoicingContext.voicings.length > 0 && (
            <em className="mbn-badge neutral">{activeVoicingContext.voicings.length}</em>
          )}
        </button>
        <button
          type="button"
          className={`mbn-item ${mobileTab === 'progressions' ? 'is-active' : ''}`}
          onClick={() => handleSwitchMobileTab('progressions')}
        >
          <Compass size={18} />
          <span>定番進行</span>
        </button>
        <button
          type="button"
          className={`mbn-item ${mobileTab === 'book' ? 'is-active' : ''}`}
          onClick={() => handleSwitchMobileTab('book')}
        >
          <BookOpen size={18} />
          <span>ブック</span>
          {bookEntries.length > 0 && (
            <em className="mbn-badge">{bookEntries.length}</em>
          )}
        </button>
      </nav>
      )}

      {toastMsg && <div className="toast-banner no-print">{toastMsg}</div>}
    </div>
  );
};
