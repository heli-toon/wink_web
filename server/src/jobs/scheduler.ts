type EnqueueAutoReleaseFn = (escrowId: string, runAt: Date) => Promise<void>;

let autoReleaseEnqueuer: EnqueueAutoReleaseFn | null = null;

export function registerAutoReleaseEnqueuer(fn: EnqueueAutoReleaseFn): void {
  autoReleaseEnqueuer = fn;
}

export async function scheduleEscrowAutoRelease(escrowId: string, runAt: Date): Promise<void> {
  if (autoReleaseEnqueuer) {
    await autoReleaseEnqueuer(escrowId, runAt);
  }
}
