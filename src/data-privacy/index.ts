import { normalizeUiLocale, type UiLocale } from '../../shared/locales'
import { addPage } from '../lab/routes'
import { addNavItem } from '../lab/useShell'
import { openEditionUrl } from '../../shared/edition-links'

export function registerDataPrivacy(publicBase?: string) {
  addPage({ path: 'privacy', component: () => import('./DataPrivacy.vue') })
  const privacy = {
    to: '/privacy', icon: 'lock' as const, label: 'settings.dataTitle',
    href: publicBase === undefined ? undefined : (locale: string) => openEditionUrl(publicBase, normalizeUiLocale(locale), 'privacy'),
  }
  addNavItem(privacy, 'before-settings')
  addNavItem(privacy, 'welcome')
}
