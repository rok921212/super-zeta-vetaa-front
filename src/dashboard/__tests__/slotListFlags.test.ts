import { parseSlotList } from '../slotListParser';
import { flagCodesFromEmoji, countryCodeFromName, flagCodeFromCell } from '../../utils/countryFlags';

describe('slot list flags', () => {
  test('flag emoji per line, with ✦ separators and dot before the emoji', () => {
    const res = parseSlotList([
      'SLOT 04 ✦ KARO ESPORTS🇳🇵( KARO )',
      'SLOT 07 ✦ GALAXY ESPORTS.🇵🇰( GLX )',
      'SLOT 11 ✦ EAGLES V ESPORTS🇻🇳 ( EVE )',
      'SLOT 12 ✦ LONG SHOT ESPORTS.🇨🇳 ( LSE )',
      'SLOT 13 ✦ ROYAL NEPAL.🇳🇵( RN )',
      'SLOT 16 ✦ HIMLAYAN FORCE x FCG🇳🇵(HFxFCG) ',
      'SLOT 21 ✦ CODExESPORTS🇵🇰',
    ].join('\n'));
    expect(res.rows.map(r => [r.slot, r.teamName, r.teamTag, r.flag])).toEqual([
      [4, 'KARO ESPORTS', 'KARO', 'np'],
      [7, 'GALAXY ESPORTS', 'GLX', 'pk'],
      [11, 'EAGLES V ESPORTS', 'EVE', 'vn'],
      [12, 'LONG SHOT ESPORTS', 'LSE', 'cn'],
      [13, 'ROYAL NEPAL', 'RN', 'np'],
      [16, 'HIMLAYAN FORCE x FCG', 'HFxFCG', 'np'],
      [21, 'CODExESPORTS', 'CODE', 'pk'],
    ]);
    expect(res.csv.split('\n')[0]).toBe('slot,team_name,team_tag,flag');
    expect(res.csv.split('\n')[1]).toBe('4,KARO ESPORTS,KARO,np');
  });

  test('country written as text', () => {
    const res = parseSlotList('1. Team Soul (India) [SOUL]\n2. GodLike | GOD | Nepal\n3. Royal Nepal [RN]\n4. Gulf Kings (UAE)');
    expect(res.rows.map(r => [r.teamName, r.teamTag, r.flag])).toEqual([
      ['Team Soul', 'SOUL', 'in'],
      ['GodLike', 'GOD', 'np'],
      ['Royal Nepal', 'RN', null],
      ['Gulf Kings', 'UAE', null],
    ]);
  });

  test('no flags → no flag column', () => {
    expect(parseSlotList('1. Team Soul [SOUL]').csv.split('\n')[0]).toBe('slot,team_name,team_tag');
  });

  test('readers', () => {
    expect(flagCodesFromEmoji('🇳🇵 vs 🇵🇰')).toEqual(['np', 'pk']);
    expect(countryCodeFromName('NEPAL')).toBe('np');
    expect(countryCodeFromName('np')).toBe(null);
    expect(flagCodeFromCell('np')).toBe('np');
    expect(flagCodeFromCell('Pakistan')).toBe('pk');
    expect(flagCodeFromCell('🇻🇳')).toBe('vn');
  });
});
