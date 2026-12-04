# Ctosfit redesign prototype

A clickable HTML example of a cleaner coach and athlete interface. It does not replace the React app and it does not call the API. Sample content is the fictional Northline box in Lisbon, for the week of 30 November–6 December 2026 (Friday 4 December is “today”).

Open `index.html` in a browser, or serve this folder:

```bash
python3 -m http.server 4173 --directory design/redesign-prototype
```

Then open `http://127.0.0.1:4173/`. Views: `#home` (landing), `#sign-in`, `#studio`, `#week`, `#athlete`, `#history`. Add `?clean=1` to hide the prototype bar. The landing page links to sign-in.

Sign-in asks for a demo role. Owner / admin and coach open the studio. Athlete opens today’s workout. The choice is stored in `sessionStorage` for this tab only (`ctosfit.prototype.session`). Opening the site root again, including a reload, returns to that home. Sign out clears it and shows the landing page. Any password is accepted. Nothing is checked against an account.

## Direction

Hugo has not set a visual preference, so this example picks one and keeps it small enough to change.

- **Light coach desk.** Programming is a work surface: white cards on a cool off-white page, a dark rail, and the workout written the way a coach reads a board.
- **Dark athlete screens.** The phone view is dark so a bright gym floor does not blow out the session. Today is a class board: header, Mon–Sun strip, and separate cards for warm-up, strength, the workout and cool-down. RX, Scaled and Beginner change the loads. A Week toggle lists the same seven days.
- **One accent.** Volt yellow-green (`#dff23a`) is the only brand color. It marks the primary action, the active tab, and the RX column. Status (published vs draft) uses separate green and amber pills so “live” is not the same thing as “click me”.
- **Two typefaces.** Barlow Condensed for session titles and scores. Barlow for UI text. Both are shipped as woff2 files (SIL Open Font License, see `fonts/OFL.txt`) so the example does not depend on a font CDN.
- **The workout is the content.** RX, Scaled and Beginner are columns on the coach board and a segmented control on the phone. The athlete logs a time for the published version (`mm:ss`), not a free-text note. Save draft and publish stay separate: athletes keep seeing the last published snapshot.

What this example does not do: real authentication, tenant checks, drag-and-drop editing, or persistence beyond the example sign-in in this tab. Suggested loads are written out for Joana (front squat 1RM 102 kg), not calculated. Buttons that sound like save or publish only explain that, in the page.

## Tokens

Defined on `:root` in `styles.css`. A later React theme can map these names straight across.

| Token | Value | Use |
| --- | --- | --- |
| `--color-accent` | `#dff23a` | Primary button, active nav, RX highlight |
| `--color-accent-strong` | `#c6dc22` | Hover and focus edge |
| `--color-accent-ink` | `#14180c` | Text on the accent |
| `--color-ink` | `#141816` | Coach text |
| `--color-muted` | `#5c675f` | Coach secondary text |
| `--color-line` | `#e1e6df` | Coach borders |
| `--color-paper` | `#f3f4f0` | Coach page background |
| `--color-surface` | `#ffffff` | Coach cards |
| `--color-surface-2` | `#f7f8f4` | Nested coach fills |
| `--color-dark` | `#0b0d0b` | Athlete background |
| `--color-dark-2` | `#161a17` | Athlete cards |
| `--color-dark-3` | `#222823` | Athlete chips |
| `--color-dark-text` | `#f4f7f2` | Athlete text |
| `--color-dark-muted` | `#c5cfc8` | Athlete secondary text |
| `--color-dark-line` | `#2c362f` | Athlete borders |
| `--color-danger` | `#ff5d5d` | Invalid score |
| `--color-live` / `--color-live-bg` | `#1d4d12` / `#e7f6c4` | Published |
| `--color-draft` / `--color-draft-bg` | `#8a5a00` / `#fff1cc` | Draft |
| `--font-display` | Barlow Condensed | Titles and scores |
| `--font-ui` | Barlow | Everything else |
| `--text-xs` … `--text-score` | `0.75rem` to `3.5rem` | 12, 14, 16, 20, 28, 44, 56 |
| `--space-1` … `--space-8` | `4, 8, 12, 16, 24, 32, 48, 64` px | Spacing scale |
| `--radius-sm` / `md` / `lg` | `8 / 14 / 20` px | Controls, cards, phone sheets |
| `--radius-pill` | `999px` | Status and filters |
| `--rail` | `232px` | Coach navigation width |

Athlete screens are laid out for a 390px-wide phone. From 521px up they sit in a centered phone frame so the same files can be reviewed on a laptop. Coach studio and week are desktop-first and stack under 800px.
