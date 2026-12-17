import fleet from '../data/fleet.json'

export const publicPRsUrl = 'https://github.com/pulls?q=is%3Apr+is%3Amerged+author%3Aheggria+org%3Anexu-io+is%3Apublic'
export const publicMerges = (fleet as { org_public?: { merged_prs?: number | null } | null }).org_public?.merged_prs
const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
})
export const since = formatDate(fleet.since)
export const updated = formatDate(fleet.updated_date)
