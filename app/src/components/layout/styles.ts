/** Shared class strings for the shell. Token classes only. */
export const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-strong'

/** Thick outline + hard offset shadow, per UI_SPEC. Add a bg/text colour at the call site. */
export const pill = `inline-flex items-center justify-center gap-1.5 rounded-pill border-[1.5px] border-line font-semibold shadow-hard transition-transform active:translate-x-px active:translate-y-px active:shadow-none ${focusRing}`

/** Quieter square button used for header utilities. */
export const iconButton = `inline-flex size-9 shrink-0 items-center justify-center rounded-pill border-[1.5px] border-ink-2/50 bg-panel-2 hover:border-line xl:size-7 ${focusRing}`

export const panel = 'rounded-card border border-border bg-panel'
