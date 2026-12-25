- **Faster startup and smoother repository tabs.** The welcome screen no longer
  parses the repository view, overlay screens, settings, help, explore, My work
  or secondary dialogs up front — each loads on first use. Repository tab panels
  and detail views mount the first time their tab opens, while `<Activity>` still
  preserves their state afterwards; release builds use thin LTO and a single
  codegen unit, and boot shares one settings read between the theme mirror and
  the app.
