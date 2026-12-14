/**
 * BCP › Manage: the details a picked user brings to a person field of the BCP (Crisis teams,
 * Escalation, Staff, internal contacts, Histori dokumen). People are picked from Users and their
 * numbers stay editable; a name may still be typed for someone not in BCM Tools (D28).
 */
import type { PickedUser } from '~/components/UserPicker.vue'
import type { BcpPersonRow } from '~/composables/useBcp'

export interface BcpPersonDetails {
  name: string
  position: string
  organization: string
  phone_mobile: string
  phone_office: string
  email: string
}

/** A saved person as a draft row: the save body has no id, team or level (the API refuses
 * fields it does not know). */
export function bcpPersonDraft({ id: _id, team: _team, org_level: _level, ...row }: BcpPersonRow): BcpPersonRow {
  return row
}

/** Example values shown in empty person fields (fake numbers, in the format people use). */
export const BCP_EXAMPLES = {
  position: 'e.g. Trade Operations Head',
  mobile: 'e.g. 0812-3456-7890',
  office: 'e.g. 021-2997-8888',
} as const

/** The `levels` search value for users with no level recorded (`GET /api/users`). */
export const BCP_NO_LEVEL = 'none'

/**
 * The organization levels that meet a crisis role's minimum. The template writes it as "D2" or
 * "D2/D3" (the second for a Ketua Alternatif); the highest number is the limit, and D-1 is the
 * top level, so "D2/D3" is D-1 to D-3 (D101). Undefined when the role has no minimum.
 */
export function bcpLevelsMeeting(minimum: string | null | undefined): string[] | undefined {
  const numbers = (minimum ?? '').match(/\d+/g)?.map(Number) ?? []
  if (!numbers.length) return undefined
  return Array.from({ length: Math.max(...numbers) }, (_, index) => `D-${index + 1}`)
}

/** What to tell the coordinator about a person's level for a role with a minimum: a warning,
 * not a block, since HR may not have recorded the level yet. */
export function bcpLevelWarning(person: { name: string, picked: boolean, level: string | null | undefined }, role: { label: string, ui_label?: string, min_level: string | null }) {
  const meeting = bcpLevelsMeeting(role.min_level)
  const name = bcpRoleLabel(role)
  if (!meeting || !person.name.trim()) return undefined
  if (!person.picked) return `Typed name: check they are ${role.min_level} or above for ${name}.`
  if (!person.level) return `No level recorded for ${person.name}: check they are ${role.min_level} or above.`
  if (!meeting.includes(person.level)) return `${person.name} is ${person.level}; ${name} should be ${role.min_level} or above.`
  return undefined
}

/** What a picked user fills in; empty strings where the profile has nothing. */
export function bcpPersonFromUser(user: PickedUser | null): BcpPersonDetails {
  return {
    name: user ? user.display_name || user.email || '' : '',
    position: user?.job_title ?? '',
    organization: user ? user.division || user.department || user.org_group || '' : '',
    phone_mobile: user?.mobile_phone ?? '',
    // The directory may list several office numbers: the first one is the desk phone.
    phone_office: user?.business_phones?.find((phone) => phone.trim()) ?? '',
    email: user?.email ?? '',
  }
}
