export const videoPlayPolicies = ['visible', 'enter', 'manual'] as const;
export type VideoPlayPolicy = typeof videoPlayPolicies[number];

export function parseVideoPlayPolicy(raw: string | null | undefined): VideoPlayPolicy | null {
  const value = raw?.trim().toLowerCase();
  if (!value) return null;
  return (videoPlayPolicies as readonly string[]).includes(value) ? (value as VideoPlayPolicy) : null;
}
