import { useQueryClient } from "@tanstack/react-query";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { ConfirmDialogHost } from "@/components/confirm-dialog-host";
import { LazyDialogFallback } from "@/components/lazy-dialog-fallback";
import { LazyPanelFallback } from "@/components/lazy-panel-fallback";
import { Spinner } from "@/components/ui/spinner";
import { ActivityStrip } from "@/features/activity/ActivityDock";
import { useMacAppMenu } from "@/features/app-menu/useMacAppMenu";
import { RepoNotificationsDialogHost } from "@/features/notifications/RepoNotificationsDialog";
import { useBatchSync } from "@/features/repository/batch-sync-store";
import { RepositoryView } from "@/features/repository/repository-view-loader";
import { usePickAndOpenRepo } from "@/features/repository/useOpenRepoByPath";
import { UpdateChecker } from "@/features/updates/UpdateChecker";
import { WhatsNew } from "@/features/updates/WhatsNew";
import { GitMissingScreen } from "@/features/welcome/GitMissingScreen";
import { useRepoDrop } from "@/features/welcome/useRepoDrop";
import { WelcomeScreen } from "@/features/welcome/WelcomeScreen";
import { analyticsConfigured, syncAnalytics, track } from "@/lib/analytics";
import {
  invalidateRepoOnFocus,
  useGitInstalled,
  usePrefetchMyWorkSources,
} from "@/lib/git/queries";
import { useHotkeyAction, useHotkeysListener } from "@/lib/hotkeys/hotkeys";
import { useModalGateOpen } from "@/lib/hotkeys/modal-gate";
import { setInterfaceZoom } from "@/lib/interface-zoom";
import { MCP_WRITABLE_STORES } from "@/lib/mcp-writable-stores";
import {
  notificationsDraftOutOfSync,
  useNotificationsDraft,
  useRepoNotificationsDialog,
} from "@/lib/notifications/matrix";
import { useQuitGuard } from "@/lib/parked-writes";
import {
  useApplyTheme,
  useSaveSettings,
  useSettings,
} from "@/lib/settings/queries";
import { useUiStore } from "@/lib/stores/ui";
import { COLD_INSTANCE_ID, COLD_START } from "@/lib/test-mode";
import { nextTheme, THEME_LABELS } from "@/lib/theme";
import { toastError } from "@/lib/toast";
import { useLatestRef } from "@/lib/use-latest-ref";

// Overlay screens and secondary dialogs load on demand: the welcome screen and
// the always-mounted hosts stay in the boot chunk, everything else splits out.
const SettingsScreen = lazy(() =>
  import("@/features/settings/SettingsScreen").then((m) => ({
    default: m.SettingsScreen,
  })),
);
const HelpScreen = lazy(() =>
  import("@/features/help/HelpScreen").then((m) => ({
    default: m.HelpScreen,
  })),
);
const ExploreScreen = lazy(() =>
  import("@/features/explore/ExploreScreen").then((m) => ({
    default: m.ExploreScreen,
  })),
);
const MyWorkScreen = lazy(() =>
  import("@/features/mywork/MyWorkScreen").then((m) => ({
    default: m.MyWorkScreen,
  })),
);
const FolderManager = lazy(() =>
  import("@/features/repository-folders/FolderManager").then((m) => ({
    default: m.FolderManager,
  })),
);
const BatchSyncDialog = lazy(() =>
  import("@/features/repository/BatchSyncDialog").then((m) => ({
    default: m.BatchSyncDialog,
  })),
);
const CloneRepoDialog = lazy(() =>
  import("@/features/welcome/CloneRepoDialog").then((m) => ({
    default: m.CloneRepoDialog,
  })),
);
const CreateRepoDialog = lazy(() =>
  import("@/features/welcome/CreateRepoDialog").then((m) => ({
    default: m.CreateRepoDialog,
  })),
);
const ReconnectDialog = lazy(() =>
  import("@/features/accounts/ReconnectDialog").then((m) => ({
    default: m.ReconnectDialog,
  })),
);
const CommandPalette = lazy(() =>
  import("@/features/shortcuts/CommandPalette").then((m) => ({
    default: m.CommandPalette,
  })),
);
const ShortcutsDialog = lazy(() =>
  import("@/features/shortcuts/ShortcutsDialog").then((m) => ({
    default: m.ShortcutsDialog,
  })),
);

const SCREEN_NAMES = {
  settings: "settings",
  help: "the guide",
  explore: "explore",
  mywork: "my work",
} as const;

/**
 * Keeps a lazy dialog in the tree once it has been opened at least once, so
 * its open/close animations and internal state survive while its chunk stays
 * off the boot path.
 */
function MountOnce({ when, children }: { when: boolean; children: ReactNode }) {
  const [seen, setSeen] = useState(when);
  if (when && !seen) setSeen(true);
  return seen ? children : null;
}

function App() {
  const view = useUiStore((s) => s.view);
  const openSettings = useUiStore((s) => s.openSettings);
  const openMcpBrowse = useUiStore((s) => s.openMcpBrowse);
  const openHelp = useUiStore((s) => s.openHelp);
  const openExplore = useUiStore((s) => s.openExplore);
  const openMyWork = useUiStore((s) => s.openMyWork);
  const toggleActivity = useUiStore((s) => s.toggleActivity);
  const repoPath = useUiStore((s) => s.repoPath);
  const reconnectOpen = useUiStore((s) => s.reconnectTarget !== null);
  const batchSyncSequence = useBatchSync((s) => s.sequence);
  const openRepoNotifications = useRepoNotificationsDialog((s) => s.open);
  const publishedNotificationsDraft = useNotificationsDraft((s) => s.signature);
  const clearNotificationsDraft = useNotificationsDraft((s) => s.clear);
  const gitInstalled = useGitInstalled();
  useEffect(() => {
    if (!gitInstalled.isPending)
      window.dispatchEvent(new Event("gd:app-ready"));
  }, [gitInstalled.isPending]);
  const queryClient = useQueryClient();
  const settings = useSettings();
  const interfaceZoom = settings.data?.interfaceZoom;
  const saveSettings = useSaveSettings();
  const applyTheme = useApplyTheme();

  useEffect(() => {
    if (interfaceZoom === undefined) return;
    void setInterfaceZoom(interfaceZoom).catch(() => {
      toast.error("Couldn't apply interface zoom");
    });
  }, [interfaceZoom]);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const pickAndOpen = usePickAndOpenRepo();
  const [foldersOpen, setFoldersOpen] = useState(false);
  const [cloneOpen, setCloneOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  // Screens with their own modals (e.g. Explore's clone dialog) register there.
  const screenModalOpen = useModalGateOpen();
  const dialogOpen = foldersOpen || cloneOpen || createOpen || screenModalOpen;

  // SettingsScreen publishes its notifications draft while it is up, and the
  // verdict is screen-scoped: App owns the screen's lifetime, so leaving
  // Settings retires it here.
  useEffect(() => {
    if (view !== "settings") clearNotificationsDraft();
  }, [view, clearNotificationsDraft]);
  const notificationsDraftHeld = notificationsDraftOutOfSync(
    publishedNotificationsDraft,
    settings.data?.notifications,
  );

  // The dialogs live above the view switch, so navigation doesn't unmount them
  // (e.g. the clone dialog's "Open Settings → Accounts") — close them when the
  // screen changes, or the new screen mounts behind a still-open modal.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `view` is an intentional close trigger, not read directly
  useEffect(() => {
    setCloneOpen(false);
    setCreateOpen(false);
  }, [view]);

  // Show a one-time passive notice on first launch, letting users opt out.
  const noticeShown = useRef(false);
  // The notice lingers ~10s; read the LATEST settings at click/dismiss time (not
  // the value frozen when it was shown) so a setting changed in the meantime
  // isn't clobbered when we persist `seenAnalyticsNotice`.
  const settingsRef = useLatestRef(settings.data);
  useEffect(() => {
    if (
      !settings.data ||
      noticeShown.current ||
      settings.data.seenAnalyticsNotice ||
      !analyticsConfigured() ||
      COLD_START
    )
      return;
    noticeShown.current = true;
    const persist = (extra?: { analyticsEnabled: false }) => {
      const latest = settingsRef.current;
      if (latest)
        void saveSettings
          .mutateAsync({
            ...latest,
            ...extra,
            seenAnalyticsNotice: true,
          })
          .catch(toastError);
    };
    toast("GitDesktop sends anonymous usage data", {
      description:
        "No code, paths, or secrets — and no session recordings unless you opt in. Manage in Settings → General.",
      duration: 10000,
      action: {
        label: "Turn off",
        onClick: () => persist({ analyticsEnabled: false }),
      },
      onDismiss: () => persist(),
      onAutoClose: () => persist(),
    });
  }, [settings.data, saveSettings]);

  // Reconcile analytics (events) + replay (opt-in) when either setting changes
  // at runtime. main.tsx already initialized with the persisted values, so skip
  // the first run to avoid a double-init, then reconcile on later changes.
  const analyticsSynced = useRef(false);
  useEffect(() => {
    if (!settings.data) return;
    const { analyticsEnabled, recordReplay } = settings.data;
    if (!analyticsSynced.current) {
      analyticsSynced.current = true;
      return;
    }
    syncAnalytics(analyticsEnabled, recordReplay).catch(() => {
      // Best-effort — analytics failures never surface to the user.
    });
  }, [settings.data]);

  // Track screen changes.
  useEffect(() => {
    track({ name: "screen_viewed", properties: { screen: view } });
  }, [view]);

  // The backend owns the quit decision too, which needs to know about parked
  // writes.
  useQuitGuard();

  // Drop a repo folder anywhere on the window to open it.
  useRepoDrop();

  // Warm the work inbox's sources probe here rather than on its first render:
  // it reads two CLI configs plus the keyring over IPC, and paying for that at
  // app open keeps it off the critical path of the welcome → My work jump.
  usePrefetchMyWorkSources();

  // The app-wide hotkey dispatcher plus the always-available actions.
  useHotkeysListener();
  // The macOS menu bar routes into the same action dispatch; inert elsewhere.
  useMacAppMenu();
  // Settings… is exposed in the macOS menu bar, which stays clickable on the
  // git-missing screen — without the gate it would flip the view to a Settings
  // screen that never renders, surfacing only after Retry.
  useHotkeyAction(
    "open-settings",
    openSettings,
    gitInstalled.isSuccess && !dialogOpen,
  );
  // App owns the three repo actions outright: they must work on every screen
  // (Settings/Help/Explore mount neither the welcome list nor the repo
  // switcher), and duplicate registrations would shadow by mount order.
  // Disabled until git resolves — the dialogs render below the early returns,
  // so a click before then would stash a stale `open` that pops later. Any open
  // dialog suppresses all four: the native menu bar sits outside the webview's
  // modal overlay, so a menu click there would stack a second.
  useHotkeyAction(
    "manage-repository-folders",
    () => setFoldersOpen(true),
    gitInstalled.isSuccess && !dialogOpen,
  );
  useHotkeyAction(
    "add-local-repository",
    pickAndOpen,
    gitInstalled.isSuccess && !dialogOpen,
  );
  useHotkeyAction(
    "clone-repository",
    () => setCloneOpen(true),
    gitInstalled.isSuccess && !dialogOpen,
  );
  useHotkeyAction(
    "new-repository",
    () => setCreateOpen(true),
    gitInstalled.isSuccess && !dialogOpen,
  );
  // Palette-only deep link; hidden alongside the panel when AI features are off.
  useHotkeyAction(
    "open-mcp-servers-settings",
    () => openSettings("mcp-servers"),
    false,
  );
  useHotkeyAction("browse-mcp-registry", openMcpBrowse, false);
  useHotkeyAction(
    "open-notifications-settings",
    () => openSettings("notifications"),
    gitInstalled.isSuccess && !dialogOpen,
  );
  // The palette closes before it dispatches, so both the repo and the settings
  // draft are re-read at fire time rather than captured — the dialog's
  // mint-on-match baseline is the SAVED matrix, so it must not open over a
  // settings form still holding notification edits.
  useHotkeyAction(
    "open-repo-notification-settings",
    () => {
      const path = useUiStore.getState().repoPath;
      if (!path) return;
      if (
        notificationsDraftOutOfSync(
          useNotificationsDraft.getState().signature,
          settings.data?.notifications,
        )
      )
        return;
      openRepoNotifications(path);
    },
    Boolean(repoPath) && !notificationsDraftHeld && !dialogOpen,
  );
  useHotkeyAction("show-help", openHelp);
  useHotkeyAction("open-explore", openExplore);
  useHotkeyAction("open-my-work", openMyWork);
  useHotkeyAction("toggle-notifications", toggleActivity);
  useHotkeyAction("show-shortcuts", () => setShortcutsOpen(true));
  useHotkeyAction("command-palette", () => setPaletteOpen(true));
  useHotkeyAction("cycle-theme", () => {
    const current = settingsRef.current;
    if (!current) return;
    // Step System → Light → Dark → Slate. Shares useApplyTheme with the
    // Appearance picker so both paths apply optimistically + persist identically.
    const next = nextTheme(current.theme);
    applyTheme(current, next);
    toast.success(`Theme: ${THEME_LABELS[next]}`);
  });

  // The webview stays "visible" when the window loses focus, so TanStack's
  // own focus refetch never fires in Tauri; bridge the native focus event.
  // Board lenses a date-shift chase is reading are held (see the helper).
  useEffect(() => {
    const unlisten = getCurrentWindow().onFocusChanged(
      ({ payload: focused }) => {
        if (focused) {
          invalidateRepoOnFocus(queryClient);
          // The MCP server (with --allow-write) can mutate these store files on
          // disk while we're unfocused; reload each from disk BEFORE invalidating
          // so the refetch sees the external writes. Each store is independent.
          for (const { reload, queryKey } of MCP_WRITABLE_STORES) {
            reload()
              .then(() => queryClient.invalidateQueries({ queryKey }))
              .catch(() => {
                // Best-effort: a failed reload just leaves the last known state.
              });
          }
        }
      },
    );
    return () => {
      unlisten.then((f) => f());
    };
  }, [queryClient]);

  if (gitInstalled.isPending) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Spinner className="size-6" />
      </div>
    );
  }
  if (gitInstalled.isError) {
    return <GitMissingScreen onRetry={() => gitInstalled.refetch()} />;
  }

  return (
    <>
      {/* `overflow-clip`, not hidden: a leaking panel never grows a window
          scrollbar, and the root never becomes a scroll container that a focus
          or scrollIntoView could shift with no scrollbar to undo it. */}
      <div className="flex h-screen flex-col overflow-clip">
        {view === "welcome" && <WelcomeScreen />}
        {view === "repo" && (
          <Suspense
            fallback={
              <div
                role="status"
                aria-busy
                className="flex min-h-0 flex-1 items-center justify-center"
              >
                <Spinner className="size-6" />
                <span className="sr-only">Loading repository…</span>
              </div>
            }
          >
            <RepositoryView />
          </Suspense>
        )}
        {view !== "welcome" && view !== "repo" && (
          <Suspense
            fallback={
              <LazyPanelFallback
                name={SCREEN_NAMES[view]}
                className="min-h-0 flex-1 p-4"
              />
            }
          >
            {view === "settings" && <SettingsScreen />}
            {view === "help" && <HelpScreen />}
            {view === "explore" && <ExploreScreen />}
            {view === "mywork" && <MyWorkScreen />}
          </Suspense>
        )}
        {/* A thin activity strip for the headerless screens (the repo view uses
            its in-header dock instead); only present while a review runs. */}
        <ActivityStrip />
      </div>
      <RepoNotificationsDialogHost />
      <MountOnce when={foldersOpen}>
        <Suspense
          fallback={
            <LazyDialogFallback
              name="repository folders"
              title="repository folders"
            />
          }
        >
          <FolderManager open={foldersOpen} onOpenChange={setFoldersOpen} />
        </Suspense>
      </MountOnce>
      <MountOnce when={batchSyncSequence > 0}>
        <Suspense
          fallback={
            <LazyDialogFallback name="batch sync" title="sync repositories" />
          }
        >
          <BatchSyncDialog />
        </Suspense>
      </MountOnce>
      <MountOnce when={cloneOpen}>
        <Suspense
          fallback={
            <LazyDialogFallback name="clone" title="clone a repository" />
          }
        >
          <CloneRepoDialog open={cloneOpen} onOpenChange={setCloneOpen} />
        </Suspense>
      </MountOnce>
      <MountOnce when={createOpen}>
        <Suspense
          fallback={
            <LazyDialogFallback name="create" title="create a repository" />
          }
        >
          <CreateRepoDialog open={createOpen} onOpenChange={setCreateOpen} />
        </Suspense>
      </MountOnce>
      <ConfirmDialogHost />
      <MountOnce when={reconnectOpen}>
        <Suspense
          fallback={
            <LazyDialogFallback name="reconnect" title="reconnect account" />
          }
        >
          <ReconnectDialog />
        </Suspense>
      </MountOnce>
      <UpdateChecker />
      <WhatsNew />
      <MountOnce when={shortcutsOpen}>
        <Suspense
          fallback={
            <LazyDialogFallback name="shortcuts" title="keyboard shortcuts" />
          }
        >
          <ShortcutsDialog
            open={shortcutsOpen}
            onOpenChange={setShortcutsOpen}
          />
        </Suspense>
      </MountOnce>
      <MountOnce when={paletteOpen}>
        <Suspense
          fallback={
            <LazyDialogFallback
              name="command palette"
              title="command palette"
            />
          }
        >
          <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
        </Suspense>
      </MountOnce>
      {COLD_START && (
        <div className="pointer-events-none fixed right-2 bottom-2 z-50 flex items-center gap-1.5 border border-warning/40 bg-warning/10 px-2 py-1 text-[11px] font-medium text-warning">
          <span className="size-1.5 rounded-full bg-warning" />
          Cold-start test mode
          {COLD_INSTANCE_ID ? ` · ${COLD_INSTANCE_ID}` : ""}
        </div>
      )}
    </>
  );
}

export default App;
