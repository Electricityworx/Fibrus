/* Which region this site plans for. The Northern Ireland and Cumbria sites share every other file;
   only this one (and firebase-config.js) differs. Anything not set here uses the Northern Ireland default. */
const REGION = {
  id: 'ni',
  name: 'Northern Ireland',
  short: 'NI',
  ls: '',                                   // saved data keeps its original names on the NI site
  bounds: { lat0: 53.98, lat1: 55.36, lon0: -8.25, lon1: -5.35 },
  mid: [54.64, -6.74],                      // Cookstown: where a run starts if someone's home isn't set
  // Northern Ireland bank holidays (gov.uk)
  bh: ['2026-01-01', '2026-03-17', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-07-13', '2026-08-31', '2026-12-25', '2026-12-28',
    '2027-01-01', '2027-03-17', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-07-12', '2027-08-30', '2027-12-27', '2027-12-28'],
  zones: { Green: 'Acorn', White: 'Stratum', Grey: 'Stratum' },
  solo: { full: 3, int: 1 },                // 1-man crews: most full installs and internal installs a day
  // the Install forecast workbook
  rota: /^ni$/i,                            // sheets with the crew rota
  fcSheet: /ni\s*forecast/i, fcRow: /^ew\s*ni$/i,
  ovFibrus: /^ni volumes/i, ovPlan: /delivery plan ni/i
};
