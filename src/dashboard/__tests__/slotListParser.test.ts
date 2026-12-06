import { parseSlotList, splitNameTag, looksLikeCsv, teamMatchScore, pickAutoMatch, fallbackQuery } from '../slotListParser';

const rows = (text: string) => parseSlotList(text).rows.map(r => [r.slot, r.teamName, r.teamTag]);

describe('parseSlotList', () => {
  test('WhatsApp-style list with emoji, heading and brackets', () => {
    const res = parseSlotList([
      '🔥 *GROUP A SLOT LIST* 🔥',
      '',
      '1️⃣ Team Soul [SOUL]',
      '2️⃣ GodLike Esports (GOD)',
      '3. Orangutan - OG',
      '04) Revenant Esports | RNT',
      '5 - TBD',
      '#6 Global Esports GE',
    ].join('\n'));
    expect(res.groupName).toBe('Group A');
    expect(res.rows.map(r => [r.slot, r.teamName, r.teamTag])).toEqual([
      [1, 'Team Soul', 'SOUL'],
      [2, 'GodLike Esports', 'GOD'],
      [3, 'Orangutan', 'OG'],
      [4, 'Revenant Esports', 'RNT'],
      [6, 'Global Esports', 'GE'],
    ]);
    expect(res.warnings.some(w => /slot 5/.test(w))).toBe(true);
    expect(res.csv.split('\n')[0]).toBe('slot,team_name,team_tag');
  });

  test('spreadsheet paste (tabs) with a header row', () => {
    expect(rows('Slot\tTeam Name\tTag\n1\tTeam Soul\tSOUL\n2\tGodLike Esports\tGOD')).toEqual([
      [1, 'Team Soul', 'SOUL'],
      [2, 'GodLike Esports', 'GOD'],
    ]);
  });

  test('plain CSV and quoted cells', () => {
    expect(rows('1,Team Soul,SOUL\n2,"Hyderabad Hydras, HQ",HH')).toEqual([
      [1, 'Team Soul', 'SOUL'],
      [2, 'Hyderabad Hydras, HQ', 'HH'],
    ]);
  });

  test('Discord markdown and slot prefixes', () => {
    expect(rows('**Slot 1:** Team XSpark - XSPK\nS2: Blind Esports [BLIND]\nNo. 3 Medal Esports MDL')).toEqual([
      [1, 'Team XSpark', 'XSPK'],
      [2, 'Blind Esports', 'BLIND'],
      [3, 'Medal Esports', 'MDL'],
    ]);
  });

  test('lines without a tag get initials, marked as guessed', () => {
    const res = parseSlotList('1. Team Soul Esports\n2. Orangutan');
    expect(res.rows.map(r => [r.teamTag, r.tagGuessed])).toEqual([['TSE', true], ['ORAN', true]]);
  });

  test('un-numbered list keeps a digit-leading name intact', () => {
    expect(rows('4 Man Army [4MA]\nTeam Soul [SOUL]\nGodLike Esports [GOD]')).toEqual([
      [null, '4 Man Army', '4MA'],
      [null, 'Team Soul', 'SOUL'],
      [null, 'GodLike Esports', 'GOD'],
    ]);
  });

  test('tag before the name', () => {
    expect(splitNameTag('SOUL - Team Soul')).toEqual({ teamName: 'Team Soul', teamTag: 'SOUL' });
    expect(splitNameTag('[GOD] GodLike Esports')).toEqual({ teamName: 'GodLike Esports', teamTag: 'GOD' });
  });
});

describe('looksLikeCsv', () => {
  test('detects delimited input', () => {
    expect(looksLikeCsv('1,A,B\n2,C,D')).toBe(true);
    expect(looksLikeCsv('1. Team Soul [SOUL]\n2. GodLike')).toBe(false);
    expect(looksLikeCsv('1. Team Soul, SOUL\n2. GodLike, GOD')).toBe(false);
    expect(looksLikeCsv('Team Soul,SOUL\nGodLike,GOD')).toBe(true);
  });
});

describe('fuzzy matching', () => {
  test('typos still score high; the right team wins over a shared tag', () => {
    const row = { teamName: 'Godlike Esport', teamTag: 'GOD' };
    const right = teamMatchScore(row, { teamFullName: 'GodLike Esports', teamTag: 'GOD' });
    const wrong = teamMatchScore(row, { teamFullName: 'Gods Reign', teamTag: 'GOD' });
    expect(right).toBeGreaterThan(0.9);
    expect(right - wrong).toBeGreaterThan(0.08);
    expect(pickAutoMatch([{ id: 'a', score: right }, { id: 'b', score: wrong }])).toBe('a');
  });

  test('two equally good candidates are left for the user', () => {
    expect(pickAutoMatch([{ id: 'a', score: 0.9 }, { id: 'b', score: 0.88 }])).toBeNull();
  });

  test('guessed tags are ignored when scoring', () => {
    const s = teamMatchScore({ teamName: 'Orangutan', teamTag: 'ORAN', tagGuessed: true }, { teamFullName: 'Orangutan Gaming', teamTag: 'OG' });
    expect(s).toBeGreaterThanOrEqual(0.85);
  });

  test('fallback query uses the distinctive word', () => {
    expect(fallbackQuery({ teamName: 'Team Revenent Esports', teamTag: 'RNT' }).teamName).toBe('reven');
  });
});
