import { describe, expect, it } from 'vitest';

import { channelNames, connectedName } from './channels';

const account = (id: string, platform: string, display_name: string | null, status = 'connected') => ({
  id,
  platform,
  display_name,
  status,
});

describe('Kanalnamen', () => {
  const accounts = [
    account('1', 'instagram', 'max.builds'),
    account('2', 'youtube', 'Max baut'),
    account('3', 'tiktok', 'TikTok'),
    account('4', 'instagram', 'money'),
  ];

  it('nimmt den Main-Account, sonst alle, und keine Ersatznamen', () => {
    expect(connectedName(accounts, 'instagram', '4')).toBe('@money');
    expect(connectedName(accounts, 'instagram')).toBe('@max.builds, @money');
    expect(connectedName(accounts, 'youtube')).toBe('Max baut');
    expect(connectedName(accounts, 'tiktok')).toBeNull();
    expect(connectedName([account('5', 'youtube', 'x', 'expired')], 'youtube')).toBeNull();
  });

  it('lässt Eingetragenes vorgehen und nennt jeden Namen einmal', () => {
    const manual = [
      { platform: 'instagram', handle: 'eigen' },
      { platform: 'snapchat', handle: '@eigen' },
    ];
    expect(channelNames(['instagram', 'youtube', 'snapchat'], manual, accounts)).toEqual(['@eigen', 'Max baut']);
  });
});
