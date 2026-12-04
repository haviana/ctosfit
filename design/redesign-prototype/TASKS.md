# Proposed tasks for the frontend redesign

Example only. These are not Jira issues. Order is the suggested build sequence. Each item is one slice of the React app in `web/`.

1. Add design tokens and a light coach / dark athlete theme that match `styles.css` (`--color-*`, `--font-*`, `--text-*`, `--space-*`, `--radius-*`).
2. Ship Barlow and Barlow Condensed (or the chosen faces) from the app instead of naming fonts that are not loaded.
3. Build a small component set: button, text field, segmented control, status pill, section card, score field, empty state, toast.
4. Rebuild the app shell: role-specific nav, coach rail, athlete tab bar, skip link, and page titles that are not marketing headlines.
5. Replace the member-workspace sign-in block with a focused sign-in screen, including invite-only copy, loading, and error states.
6. Redesign the public landing page: hero for CrossFit boxes, studio and phone preview, programming / prescriptions / logging / history, pilot call to action, and footer.
7. Redesign the coach workout studio so a day reads as a board: ordered sections, movements, and RX / Scaled / Beginner side by side, with save draft kept separate from publish.
8. Add a weekly programming calendar that shows draft vs published sessions and opens a day in the studio.
9. Redesign athlete today for a phone: class header, part cards (warm-up, strength, workout, cool-down), a prescription switch that changes loads, movement rows with standards, last result and a suggested load, class roster, and a sticky log plus timer.
10. Redesign result logging as a typed score for that published version (time, load, rounds + reps, and the other supported types), with validation and a saved confirmation.
11. Redesign history and personal bests so each row shows workout name, date, prescription and score, and a PR is marked without raw ids.
12. Restyle the movement library and the owner overview with the same components, after the training screens.
13. Make the coach desk usable on a tablet and the athlete views mobile-first, including safe areas and no clipped controls.
14. Accessibility pass: contrast, focus, names, 44px targets, and reduced motion on the new components.
15. Add visual regression checks for the landing page, sign-in, studio, week, athlete today and history at desktop and phone widths.
16. Follow-up: athlete week on the phone, using the Mon–Sun strip (programmed and logged markers) and the same session cards for any selected day.
17. After every sign-in, and when a returning session opens the site root, send owners, admins and coaches to the coach studio and athletes to athlete today.
