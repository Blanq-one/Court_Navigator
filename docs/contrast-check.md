# Contrast check for the notice colors (WCAG AA)

The default notice changed from yellow (--gold-soft) to the calm blue --accent-soft with an --accent border. Ratios are computed from the CSS variables in index.html for light, dark and high contrast. Text needs 4.5:1, non-text (borders, focus outlines, nav underline) needs 3:1. Gold is kept for the countdown middle state, the nav underline, focus outlines on navy, and the skip link, and its text and outline ratios are listed too. To recompute, run `node tests/contrast-check.mjs`; `tests/contrast.test.js` fails if any pair drops below AA.

| Theme | Pair | Foreground | Background | Ratio | Needs (AA) | Result |
| --- | --- | --- | --- | --- | --- | --- |
| light | text on the new default notice (calm blue) | --ink #0A1F44 | --accent-soft #E3ECFA | 13.65:1 | 4.5:1 | pass |
| light | notice left border vs notice background (non-text) | --accent #0B3C8C | --accent-soft #E3ECFA | 8.65:1 | 3:1 | pass |
| light | notice left border vs page background (non-text) | --accent #0B3C8C | --bg #FFFFFF | 10.30:1 | 3:1 | pass |
| light | text on the old yellow notice (for comparison) | --ink #0A1F44 | --gold-soft #FBF0CF | 14.29:1 | 4.5:1 | pass |
| light | text on yellow-tinted "Gather if you can" tag | --ink #0A1F44 | --warn-soft #FFF3D6 | 14.74:1 | 4.5:1 | pass |
| light | text on gold (countdown middle state, skip link) | --on-gold #0A1F44 | --gold #D9A520 | 7.24:1 | 4.5:1 | pass |
| light | gold nav underline / focus outline on navy (non-text) | --gold #D9A520 | --navy #0A1F44 | 7.24:1 | 3:1 | pass |
| light | focus outline on page background (non-text) | --focus #0A1F44 | --bg #FFFFFF | 16.25:1 | 3:1 | pass |
| light | focus outline on the new notice (non-text) | --focus #0A1F44 | --accent-soft #E3ECFA | 13.65:1 | 3:1 | pass |
| dark | text on the new default notice (calm blue) | --ink #EEF3FC | --accent-soft #1C3466 | 10.89:1 | 4.5:1 | pass |
| dark | notice left border vs notice background (non-text) | --accent #8FB4FF | --accent-soft #1C3466 | 5.85:1 | 3:1 | pass |
| dark | notice left border vs page background (non-text) | --accent #8FB4FF | --bg #0A1226 | 8.99:1 | 3:1 | pass |
| dark | text on the old yellow notice (for comparison) | --ink #EEF3FC | --gold-soft #3B2F0C | 11.80:1 | 4.5:1 | pass |
| dark | text on yellow-tinted "Gather if you can" tag | --ink #EEF3FC | --warn-soft #3a2807 | 12.69:1 | 4.5:1 | pass |
| dark | text on gold (countdown middle state, skip link) | --on-gold #0A1F44 | --gold #F0BE3C | 9.39:1 | 4.5:1 | pass |
| dark | gold nav underline / focus outline on navy (non-text) | --gold #F0BE3C | --navy #050B1A | 11.35:1 | 3:1 | pass |
| dark | focus outline on page background (non-text) | --focus #F0BE3C | --bg #0A1226 | 10.76:1 | 3:1 | pass |
| dark | focus outline on the new notice (non-text) | --focus #F0BE3C | --accent-soft #1C3466 | 7.00:1 | 3:1 | pass |
| high contrast | text on the new default notice (calm blue) | --ink #fff | --accent-soft #1a1a00 | 17.62:1 | 4.5:1 | pass |
| high contrast | notice left border vs notice background (non-text) | --accent #ffe600 | --accent-soft #1a1a00 | 13.91:1 | 3:1 | pass |
| high contrast | notice left border vs page background (non-text) | --accent #ffe600 | --bg #000 | 16.57:1 | 3:1 | pass |
| high contrast | text on the old yellow notice (for comparison) | --ink #fff | --gold-soft #1a1400 | 18.36:1 | 4.5:1 | pass |
| high contrast | text on yellow-tinted "Gather if you can" tag | --ink #fff | --warn-soft #1a1200 | 18.58:1 | 4.5:1 | pass |
| high contrast | text on gold (countdown middle state, skip link) | --on-gold #000 | --gold #FFD23F | 14.54:1 | 4.5:1 | pass |
| high contrast | gold nav underline / focus outline on navy (non-text) | --gold #FFD23F | --navy #000 | 14.54:1 | 3:1 | pass |
| high contrast | focus outline on page background (non-text) | --focus #00e5ff | --bg #000 | 13.65:1 | 3:1 | pass |
| high contrast | focus outline on the new notice (non-text) | --focus #00e5ff | --accent-soft #1a1a00 | 11.46:1 | 3:1 | pass |
