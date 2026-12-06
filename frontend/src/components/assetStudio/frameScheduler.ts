/** Coalesce invalidations; request another frame only when the scene needs it. */
export interface FrameClock {
  request(callback: (now: number) => void): number;
  cancel(id: number): void;
}

export function createFrameScheduler(clock: FrameClock, draw: (now: number) => boolean) {
  let pending: number | null = null;
  let visible = true;
  let disposed = false;

  function request() {
    if (disposed || !visible || pending !== null) return;
    pending = clock.request((now) => {
      pending = null;
      if (disposed || !visible) return;
      if (draw(now)) request();
    });
  }

  return {
    request,
    setVisible(next: boolean) {
      visible = next;
      if (!visible && pending !== null) {
        clock.cancel(pending);
        pending = null;
      }
      if (visible) request();
    },
    dispose() {
      disposed = true;
      if (pending !== null) clock.cancel(pending);
      pending = null;
    },
  };
}
