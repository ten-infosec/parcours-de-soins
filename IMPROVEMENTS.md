# Improvements

## Backlog

- [x] Hospital detail as its own screen (Goodoc-style): weekly hours table with today highlighted, lunch time, departments, doctor count, address, call, NAVER directions, small map position, back button
- [ ] Loading state while a district file loads (skeleton rows), and a clear message when no data is near
- [ ] Add dentistry (치과의원/치과병원) and Korean medicine (한의원) from the HIRA data with new departments and KO/EN/FR symptom keywords (toothache etc.); rebuild data files with the same format
- [ ] Expand symptom keywords and red-flag phrases in KO/EN/FR; add tests for 10 sample sentences per language
- [ ] Emergency screen: nearest real ER-capable hospitals by distance from the base point with call and directions buttons
- [ ] Save consultation history, favourites and check-in to localStorage (wrapped in try/catch) so they survive reloads
- [ ] Show a romanized name under Korean hospital names in EN/FR
- [ ] Accessibility pass: focus outlines, aria-labels, colour contrast, keyboard use of all buttons
- [ ] PWA: manifest.json, theme colour, app icon from existing assets, add-to-home-screen
- [ ] Family profiles (adult/child) that pre-fill age in the consultation

## Log

- 2026-12-15: Hospital detail screen added (view `hos`). Opens from any hospital row, from the "See details" link on the map-pin card and on consultation result cards; back returns to the previous screen. Shows call / NAVER directions / check-in buttons, a Mon–Sun hours table with today highlighted, lunch break (times reformatted for EN/FR), departments, doctor count, address with copy button, a small map (NAVER map where the key works, drawn map elsewhere), subway steps, and the HIRA source note. No ratings, languages or waiting times are shown. Tested KO/EN/FR with headless Playwright (onboarding, home, department list, detail, consultation, emergency, My visits, More): no page errors.
- 2026-12-15: Noticed for the emergency item: the "Nearest emergency room" list uses the `er` flag from the data and sorts by walk time from the station, not by distance from the base point; near Sinchon it shows local clinics (의원) first. Worth checking the `er` flag and sorting by distance in that item.
