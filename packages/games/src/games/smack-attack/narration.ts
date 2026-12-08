export type NarrationAssetMap = Record<string, { intro?: string; question?: string; explanation?: string }>

/** Resolves generated, prerecorded clips by question id; missing clips fall back to browser speech. */
export function narrationAsset(questionId: string, kind: 'intro' | 'question' | 'explanation', assets: NarrationAssetMap): string | undefined {
  const path = assets[questionId]?.[kind]
  return typeof path === 'string' && path.length ? path : undefined
}
