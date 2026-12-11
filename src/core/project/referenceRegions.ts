// SPDX-License-Identifier: AGPL-3.0-only
import { REGION_KINDS, REGION_PROFILES, type ReferenceRegion } from '../referenceRegions'
import type { ArchiveMember } from './archive'

export interface ReferenceRegionsPart {
  member: string
  triangleCount: number
  regions: (Omit<ReferenceRegion, 'faces'> & { count: number })[]
}

const packed = new WeakMap<ReferenceRegion[], { part: ReferenceRegionsPart; member: ArchiveMember }>()

export function packRegions(regions: ReferenceRegion[], triangleCount: number) {
  const previous = packed.get(regions)
  if (previous?.part.triangleCount === triangleCount) return previous
  const name = 'reference-regions.u32'
  const bytes = new Uint8Array(regions.reduce((sum, region) => sum + region.faces.length * 4, 0))
  const data = new DataView(bytes.buffer)
  let offset = 0
  const part: ReferenceRegionsPart = { member: name, triangleCount, regions: regions.map(({ faces, ...region }) => {
    for (const face of faces) { data.setUint32(offset, face, true); offset += 4 }
    return { ...region, count: faces.length }
  }) }
  const result = { part, member: { name, bytes } }
  packed.set(regions, result)
  return result
}

export function unpackRegions(part: ReferenceRegionsPart | undefined, members: ReadonlyMap<string, Uint8Array>): ReferenceRegion[] {
  if (part === undefined) return []
  const invalid = () => new Error('Malformed project: Reference Regions.')
  if (!part || part.member !== 'reference-regions.u32' || !Number.isSafeInteger(part.triangleCount) || part.triangleCount < 1 || !Array.isArray(part.regions)) throw invalid()
  const bytes = members.get(part.member)
  if (!bytes || bytes.length % 4 !== 0 || bytes.length / 4 > part.triangleCount) throw invalid()
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0
  const ids = new Set<number>(), owned = new Set<number>()
  const regions = part.regions.map(region => {
    if (!region || !Number.isSafeInteger(region.id) || region.id < 1 || ids.has(region.id) || !REGION_KINDS.includes(region.kind) ||
      typeof region.name !== 'string' || !region.name.trim() || !/^#[0-9a-f]{6}$/i.test(region.color) || typeof region.visible !== 'boolean' ||
      !Number.isSafeInteger(region.count) || region.count < 1 || region.count > (bytes.length - offset) / 4) throw invalid()
    const { count, id, kind, name, color, visible, profile } = region
    if (profile !== undefined && !REGION_PROFILES.includes(profile)) throw invalid()
    ids.add(id)
    const faces = new Uint32Array(count)
    for (let i = 0; i < count; i++) {
      const face = data.getUint32(offset, true)
      offset += 4
      if (face >= part.triangleCount || owned.has(face)) throw invalid()
      owned.add(face)
      faces[i] = face
    }
    return { id, kind, name, color, visible, faces, ...(profile ? { profile } : {}) }
  })
  if (offset !== bytes.length) throw invalid()
  return regions
}
