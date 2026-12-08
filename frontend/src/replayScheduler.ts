export interface ReplayRequestKey {
  model: string;
  cursorIdx: number;
  lookback: number;
}

export function sameReplayKey(a: ReplayRequestKey | null, b: ReplayRequestKey | null): boolean {
  return Boolean(
    a &&
      b &&
      a.model === b.model &&
      a.cursorIdx === b.cursorIdx &&
      a.lookback === b.lookback,
  );
}

/**
 * Compute bounded delay before advancing the next playback step after a request settles.
 * Ensures slow API responses (> intervalMs) yield a brief frame gap without overlapping ticks
 * or starvation, while fast responses maintain target cadence.
 */
export function nextPlaybackDelayMs(
  elapsedSinceDispatchMs: number,
  targetIntervalMs = 650,
  minFrameGapMs = 80,
): number {
  return Math.max(minFrameGapMs, targetIntervalMs - Math.max(0, elapsedSinceDispatchMs));
}

export interface PlaybackSchedulerTimers {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
  now: () => number;
}

export interface BoundedReplayControllerOptions {
  timers?: PlaybackSchedulerTimers;
  targetIntervalMs?: number;
  debounceMs?: number;
  minFrameGapMs?: number;
  onDispatch: (req: ReplayRequestKey, seq: number, isPlaybackStep: boolean) => void;
  onAdvancePlayback: () => void;
}

/**
 * Pure coordinator separating manual coalesced requests (which supersede slow in-flight requests)
 * from active playback advances (which wait under backpressure until the active request settles).
 */
export function createBoundedReplayController(options: BoundedReplayControllerOptions) {
  const timers: PlaybackSchedulerTimers = options.timers ?? {
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (id) => window.clearTimeout(id as number),
    now: () => performance.now(),
  };
  const targetIntervalMs = options.targetIntervalMs ?? 650;
  const debounceMs = options.debounceMs ?? 80;
  const minFrameGapMs = options.minFrameGapMs ?? 80;

  let seq = 0;
  let playing = false;
  let inFlightSeq: number | null = null;
  let lastDispatchMs = 0;
  let debounceTimer: unknown = null;
  let playbackTimer: unknown = null;
  let currentReq: ReplayRequestKey | null = null;

  const clearDebounce = () => {
    if (debounceTimer !== null) {
      timers.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  };

  const clearPlaybackTimer = () => {
    if (playbackTimer !== null) {
      timers.clearTimeout(playbackTimer);
      playbackTimer = null;
    }
  };

  const schedulePlaybackNext = () => {
    clearPlaybackTimer();
    if (!playing || inFlightSeq !== null) return;
    const elapsed = lastDispatchMs > 0 ? timers.now() - lastDispatchMs : targetIntervalMs;
    const delay = nextPlaybackDelayMs(elapsed, targetIntervalMs, minFrameGapMs);
    playbackTimer = timers.setTimeout(() => {
      playbackTimer = null;
      if (!playing || inFlightSeq !== null) return;
      options.onAdvancePlayback();
    }, delay);
  };

  const dispatchNow = (req: ReplayRequestKey, isPlaybackStep: boolean) => {
    clearDebounce();
    seq += 1;
    const mySeq = seq;
    inFlightSeq = mySeq;
    lastDispatchMs = timers.now();
    options.onDispatch(req, mySeq, isPlaybackStep);
    return mySeq;
  };

  return {
    /**
     * Request a slice for the target key.
     * Manual interactions debounce by 80ms and supersede older requests cleanly.
     * Single-step playback dispatches immediately under backpressure without waiting debounce.
     */
    requestSlice(req: ReplayRequestKey, isPlaybackStep = false): number {
      currentReq = req;
      clearPlaybackTimer();
      if (isPlaybackStep) {
        return dispatchNow(req, true);
      }
      clearDebounce();
      const pendingSeq = seq + 1;
      debounceTimer = timers.setTimeout(() => {
        debounceTimer = null;
        if (!currentReq || !sameReplayKey(currentReq, req)) return;
        dispatchNow(req, false);
      }, debounceMs);
      return pendingSeq;
    },

    setPlaying(nextPlaying: boolean) {
      playing = nextPlaying;
      if (!playing) {
        clearPlaybackTimer();
        return;
      }
      if (inFlightSeq === null && debounceTimer === null) {
        schedulePlaybackNext();
      }
    },

    notifySettled(settledSeq: number) {
      if (settledSeq !== inFlightSeq) return;
      inFlightSeq = null;
      if (playing && debounceTimer === null) {
        schedulePlaybackNext();
      }
    },

    getState() {
      return {
        seq,
        playing,
        inFlightSeq,
        hasDebounce: debounceTimer !== null,
        hasPlaybackTimer: playbackTimer !== null,
      };
    },

    dispose() {
      playing = false;
      clearDebounce();
      clearPlaybackTimer();
      inFlightSeq = null;
    },
  };
}
