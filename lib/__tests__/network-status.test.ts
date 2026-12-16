import { describe, expect, it } from "vitest";
import {
  getSyncStatusIndicator,
  type SyncStatus,
} from "@/lib/network-status";

describe("getSyncStatusIndicator", () => {
  describe("when offline (isOnline = false)", () => {
    const statuses: SyncStatus[] = ["idle", "syncing", "synced", "error"];

    it.each(statuses)(
      "returns visible offline indicator with canRetry=false when syncStatus is %s",
      (syncStatus) => {
        expect(getSyncStatusIndicator(false, syncStatus)).toEqual({
          visible: true,
          tone: "offline",
          label: "Offline — saved locally",
          canRetry: false,
        });
      }
    );
  });

  describe("when online (isOnline = true)", () => {
    it("returns visible error indicator with retry enabled when syncStatus is error", () => {
      expect(getSyncStatusIndicator(true, "error")).toEqual({
        visible: true,
        tone: "error",
        label: "Sync failed",
        canRetry: true,
      });
    });

    it("returns hidden syncing indicator when syncStatus is syncing", () => {
      expect(getSyncStatusIndicator(true, "syncing")).toEqual({
        visible: false,
        tone: "syncing",
        label: "Syncing…",
        canRetry: false,
      });
    });

    it("returns hidden ok indicator when syncStatus is idle", () => {
      expect(getSyncStatusIndicator(true, "idle")).toEqual({
        visible: false,
        tone: "ok",
        label: "Synced",
        canRetry: false,
      });
    });

    it("returns hidden ok indicator when syncStatus is synced", () => {
      expect(getSyncStatusIndicator(true, "synced")).toEqual({
        visible: false,
        tone: "ok",
        label: "Synced",
        canRetry: false,
      });
    });
  });
});
