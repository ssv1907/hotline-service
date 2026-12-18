/**
 * @file public/js/theme.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Light/dark color theme switcher persisted in `localStorage` with localized labels.
 */

import { t } from './i18n.js'

/**
 * Binds click handling on `#theme-toggle` and keeps `#theme-label` synchronized.
 */
export function initTheme() {
  const toggleBtn = document.getElementById('theme-toggle')
  const label = document.getElementById('theme-label')
  if (!toggleBtn) return

  const syncLabel = () => {
    const isDark = document.documentElement.classList.contains('dark')
    if (label) {
      label.textContent = isDark ? t('theme.light') : t('theme.dark')
    }
  }

  syncLabel()

  toggleBtn.addEventListener('click', () => {
    const isDark = document.documentElement.classList.toggle('dark')
    localStorage.theme = isDark ? 'dark' : 'light'
    syncLabel()
  })
}
