# Phone page rules

These rules keep the iPhone app (Capacitor, `html.is-ios`) the same on every page.
All pages in `src/renderer/src/views/` must obey them. The checks are in `src/renderer/src/App.tsx` and the `html.is-ios` block at the end of `src/renderer/src/styles.css`.

## 1. Page top

- The `.app-shell` holds the safe-area padding (`--sat`, `--sab`, `--sal`, `--sar`). No page adds its own status-bar padding.
- The first element of every page stays below the status bar. Do not use a negative top margin on the first element of a page. The one exception is `.detail-topbar`: it has `margin-top: -14px` to cancel the `.content` padding of 14px.
- `.content` scrolls to the top each time the page changes. The page top must be fully visible when the page opens.
- The pull-to-refresh indicator is an overlay. It has height 0 at rest and must not move the page.

## 2. Page head

- Root pages (tabs and pages in the More sheet) start with `<header className="page-head">`.
- The head holds one `.eyebrow`, one `h1` with an id, and one `.page-subtitle`.
- Home is the only exception: it uses `.home-hero`, with the same eyebrow, h1 and subtitle, and the same phone spacing as `.page-head`.
- Phone spacing is set once in `html.is-ios .page-head` and `html.is-ios .home-hero`. Do not add a second rule for one page.

## 3. Back button

- Every child page shows one back button at the top left.
- A page that has its own back button uses `.back-btn` or `.detail-topbar`. The list of these pages is `viewHasOwnBack` in `App.tsx`.
- Every other page gets the shared `.phone-back-bar` from `App.tsx` when it has a page to go back to.
- On the phone, Back always leaves the page. "Back to top" is for desktop only.
- A tap target is at least 44 px high (`html.is-ios .back-btn`).

## 4. Swipe back

- Swipe right from the left edge (start x <= 56 px, move right > 64 px, more right than up or down) goes back one page.
- Page back is handled once, in the `.content` touch handlers in `App.tsx`. The More sheet has its own touch handlers.
- The More sheet closes with the same swipe right gesture.
- A touch that starts on an input, textarea, select or editable field never starts the back swipe.

## 5. Touch controls

- A control must not depend on hover. If a desktop control shows on `:hover`, add `html.is-ios ... { opacity: 1; }` or hide it on the phone.
- Drag and reorder with the pointer is off on the phone. Reorder buttons stay visible.
- Sliders show their thumb without hover (`html.is-ios .range::-webkit-slider-thumb { opacity: 1; }`).
- The Back button is at least 44 px high. Small icon buttons (track move, episode play, sheet close) are at least 34 x 34 px.

## 6. Width and overflow

- Content card grids on the phone (albums, artists, genres, playlists) use `repeat(2, minmax(0, 1fr))`.
- Do not use a fixed width on a card. A wide row control such as the playlist search box goes full width on the phone (`flex: 1 1 100%; min-width: 0`).
- Long text uses `min-width: 0` with `overflow: hidden; text-overflow: ellipsis; white-space: nowrap` in a flex child.
- The page must not scroll side to side. `html.is-ios .content` has `overflow-x: hidden`, but do not use it to hide a layout error.
- Selects and inputs fit their row on a 320 px wide screen.

## 7. Overlays

- Every fixed overlay (modal, side panel, sheet, toast, player, tab bar) keeps clear of the safe areas with `--sat`, `--sab`, `--sal`, `--sar`.
- A modal uses `max-height: calc(100dvh - var(--sat) - var(--sab) - 24px)`.
- The player bar and tab bar use one height only: `--phone-bar-h: 121px`, `--phone-tabbar-h: 58px`.

## How to check a new page

1. Open the page on the phone layout (or set `html.is-ios` on the root element in a narrow browser window).
2. Check that the top of the page is below the status bar, and that the page opens at the top.
3. Check that Back works with the button and with the swipe right gesture.
4. Check that the page does not scroll side to side at 320 px.
5. Check that every control is visible and has no hover-only state.
