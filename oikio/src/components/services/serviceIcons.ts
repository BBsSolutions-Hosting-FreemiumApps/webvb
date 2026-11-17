import { BrainCircuit, Mail, Palette, Server, type LucideIcon } from 'lucide-react'
import type { ServiceId } from '../../types/domain'

export const SERVICE_ICONS: Record<ServiceId, LucideIcon> = {
  hosting: Server,
  email: Mail,
  webdesign: Palette,
  ai: BrainCircuit,
}
