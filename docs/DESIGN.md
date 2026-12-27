# Tosho design system

Tosho uses a calm, retro witch look. Deep plum surfaces, a warm amber accent
and Palatino display type give it a night-kitchen feel. All rules live in
`src/renderer/src/design.css`, loaded after `styles.css`, and in the color
tokens in `src/shared/themes.ts`.

## Direction

- Plum and ink surfaces with the original amber accent. Subtle purple and
  amber glows in the app shell keep the witch mood.
- Headings use Palatino Linotype, Book Antiqua, Palatino, Noto Serif, Georgia
  and serif fallbacks. Body text uses Segoe UI Variable with system fallbacks.
- Flat controls with clear states. Motion is short and uses transforms and
  opacity only.
- Short, plain labels. Controls name the action. Errors name the fix.

## Tokens

- Radius: controls 10px, cards 12px, panels 14px. Small icon buttons 8px.
  True pills (switch, round covers) stay round.
- Size: body 14px, meta 12.5 to 13px, section heading 19px, page heading
  26 to 34px, tabular numerals on times, counts and track numbers.
- Labels (`.sidebar-label`, `.account-label`, `.eyebrow`) are plain muted
  text. No uppercase kicker style.
- Accent use: `--accent` for primary fills, `--accent-strong` for focus and
  active text, `--active-tint` for selected rows, `--hover-tint` for hover.
  Tints use `color-mix` from theme colors so every preset works.
- Surfaces: `--surface-raised` sits above the page. `--line` is the border.
- Shadows: `--shadow-pop` for menus and popovers, `--shadow-panel` for
  modals and panels.

## Component rules

- Buttons: primary is solid accent with ink text, 42px high. Ghost is a 1px
  border with no fill. Hover changes color only.
- Inputs: one look for fields, search, settings and menus. 42px high, 10px
  radius, raised surface, 1px border. Focus uses a 2px accent outline.
- Menus and popovers: surface fill, 12px radius, `--shadow-pop`, 7px rows.
- Modals: centered panel, 14px radius, solid dim backdrop, `--shadow-panel`.
- Lists and tracks: 52px rows, 1px separators, zero radius, hover tint.
- Cards (albums, playlists, podcasts, artists, genres): raised surface,
  1px border, 12px radius.
- Player bar: solid surface mix, top border, 50px cover with 8px radius,
  40px primary play button. Keep each player layout position unchanged.
- View changes: `.view-stage` plays `view-enter` (fade, small rise) when the
  view changes in the app and on the phone.
- Homepage cauldron (`VinylCauldron.tsx`): up to seven vinyl records rise
  from an animated cauldron. Pick a record to lift it, spin it while its
  album plays, switch between Records and List, or play and open the album.
- Smart playlist cauldron (`AsciiCauldron.tsx`, `WitchCauldron.tsx`): shows
  track count and the first titles in a bubbling cauldron. The SVG uses CSS
  keyframes for steam, bubbles, glow, sparks and a gentle bob.

## Themes

- Light, dark and all golden presets get their colors from CSS variables set
  on the root. Design rules must use variables, not fixed hex values.
- Base dark: bg `#0f0b16`, surface `#1a1226`, text `#f5eefb`, accent
  `#ffb454`. Base light: bg `#f3ede4`, surface `#fffaf2`, accent `#9a4e14`.
- Do not hide real content in light or dark mode. Contrast must hold in both.

## Accessibility

- Body and placeholder text at least 4.5:1. Large text at least 3:1.
- `:focus-visible` shows a 2px `--accent-strong` outline, 2px offset.
- Keyboard focus order follows the page. Menus and dialogs trap focus and
  return focus to the trigger on close.
- Touch targets on the phone layout are at least 44px, even when the icon is
  smaller. Do not reduce phone tap areas to match desktop sizes.
- Respect `prefers-reduced-motion`: `view-enter`, cauldron and vinyl spin
  animations turn off, and smooth scrolling turns off.
- Selection, caret and scrollbars use the theme palette so browser defaults
  do not break the look. Never use color alone to show state.
- The phone layout keeps its own `html.is-ios` rules in `styles.css`. The
  design layer must not shrink tap targets or hide interactive controls.
