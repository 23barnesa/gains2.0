# GainLog 3.0

GainLog is a mobile workout log with a personal exercise library, adaptive session planning, bodyweight tracking and an in-workout coach. GitHub Pages serves the app from `docs/`. The Vercel project serves `backend/api/coach.js` from the `backend/` root.

## Exercise selection and workout changes

- Each custom machine has a permanent ID. Two stations with the same name can have separate weights, reps, RIR and rest histories. Enter the station or brand in the name to recognize it at the gym.
- Enter a custom exercise from Library or Swap. AI can suggest its primary and secondary muscles, movement pattern, sets, rep range and rest. An ambiguous description prompts a question. You can complete the form manually or correct it later.
- Swap for today, the week or future sessions, or add an exercise. If you have entered any part of a set, its row stays attached to the original machine.
- Recommendations consider compatible movements, favorites, availability, discomfort, recent swaps, completed sessions, performance and recovery. Accessory choices vary by week. You can pick a different machine in every slot.
- In Workout, choose **Adjust with Coach** and describe your remaining time, soreness or priorities. Review the set changes, exercises, follow-up workout and any proposed split. Applying a preview preserves entered sets. A split change takes effect after the current workout is saved. Follow-up sessions appear on Today.

## Existing data and offline updates

The app continues to use the device's existing `gainlog` storage key. Legacy drafts retain their row order and set entries. Food records and older coach transcripts stay in backups. The active screens, notifications and training coach omit food tracking. Bodyweight, workout history, calendar corrections and rest timers remain available.

The versioned service worker caches the application shell, including the exercise library. AI requests require an internet connection. Manual logging, substitutions and classification work offline after the app has been cached.

## Verification

Run `node --test backend/api/coach.test.js backend/coach.test.js tests/*.cjs` from the repository root. The browser regression uses headless Edge on Windows. Set `CHROME_BIN` to a Chromium executable on another platform. Tests use synthetic workout data.
