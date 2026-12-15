# Improvements

## Backlog

- [x] Hospital detail as its own screen (Goodoc-style): weekly hours table with today highlighted, lunch time, departments, doctor count, address, call, NAVER directions, small map position, back button
- [x] Loading state while a district file loads (skeleton rows), and a clear message when no data is near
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
- 2026-12-15: Loading and empty states added. While a district file loads, Home, the department list, consultation results, pharmacies and the emergency screen show skeleton rows (animation off with reduced motion) and a short status line. When nothing is within a 40-minute walk of the base point (e.g. a station outside Seoul such as Ilsan), a card explains the data covers Seoul's 25 districts and offers "Change base point". A failed district file now shows a warning with a retry button. Also fixed: Gastroenterology and Pulmonology showed no clinics because the HIRA data lists them as Internal medicine (0 and 18 entries); those departments now include Internal medicine clinics with a note saying so. NAVER map instances are destroyed before each re-render. Tested KO/EN/FR with headless Playwright (onboarding, home, department list, detail, consultation, emergency, My visits, More, pharmacies, slow/failed/out-of-Seoul loading): no app errors.
- 2026-12-15: Known third-party issue: when district files load slowly and the NAVER map script fails auth (localhost in the test sandbox), maps.js throws "Cannot read properties of null (reading 'isArray')" inside its own removeDOMListener. It also happens on the previous version and does not affect the app; the test script ignores errors whose stack is only in oapi.map.naver.com.
- 2026-12-15: Still open for the emergency item: the ER list sorts by walk time from the station and is not limited to the base point's area (from Ilsan it still lists Sinchon ERs).
