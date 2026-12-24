export const tw = {
  background: {
    app: 'bg-[var(--window)]',
    toolbar: 'bg-[var(--toolbar)]',
  },
  text: {
    primary: 'text-[var(--ink)]',
    secondary: 'text-[var(--muted)]',
    accent: 'text-[var(--accent)]',
  },
  border: {
    divider: 'border-[var(--line)]',
  },
  button: {
    icon: 'flex items-center justify-center w-6 h-6 rounded-md bg-transparent border-none cursor-default text-[var(--ink)] hover:bg-[var(--hover)] active:bg-[var(--line)] disabled:opacity-40',
    secondary:
      'px-3 h-6 min-w-[64px] rounded-md text-[12px] border border-[var(--line)] cursor-default bg-[var(--toolbar)] text-[var(--ink)] hover:bg-[var(--hover)] disabled:opacity-40',
  },
  status: {
    dot: 'w-1.5 h-1.5 rounded-full',
    running: 'bg-[var(--success)]',
    idle: 'bg-[var(--muted)]',
    error: 'bg-[var(--danger)]',
  },
  log: {
    view: 'mt-3 max-h-40 overflow-y-auto rounded-md border border-[var(--line)] bg-[var(--log-bg)] p-2 font-mono text-[11px] leading-relaxed text-[var(--muted)] whitespace-pre-wrap break-all',
  },
  toast: {
    root: 'bg-[var(--toast-bg)] rounded-md shadow-md px-3 py-2 flex items-center gap-2',
    success: 'text-[var(--toast-ink)]',
    error: 'text-[var(--toast-danger)]',
    description: 'flex-1 min-w-0 text-[12px]',
    close:
      'text-[var(--toast-ink)] opacity-60 hover:opacity-100 cursor-default bg-transparent border-none p-0',
    viewport: 'fixed bottom-3 right-3 flex flex-col gap-1.5 w-64 z-50',
  },
}
