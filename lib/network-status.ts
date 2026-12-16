export type SyncStatus = "idle" | "syncing" | "synced" | "error";

export type SyncStatusTone = "offline" | "error" | "syncing" | "ok";

export interface SyncStatusIndicator {
  visible: boolean;
  tone: SyncStatusTone;
  label: string;
  canRetry: boolean;
}

export function getSyncStatusIndicator(
  isOnline: boolean,
  syncStatus: SyncStatus
): SyncStatusIndicator {
  if (!isOnline) {
    return {
      visible: true,
      tone: "offline",
      label: "Offline — saved locally",
      canRetry: false,
    };
  }

  if (syncStatus === "error") {
    return {
      visible: true,
      tone: "error",
      label: "Sync failed",
      canRetry: true,
    };
  }

  if (syncStatus === "syncing") {
    return {
      visible: false,
      tone: "syncing",
      label: "Syncing…",
      canRetry: false,
    };
  }

  return {
    visible: false,
    tone: "ok",
    label: "Synced",
    canRetry: false,
  };
}
