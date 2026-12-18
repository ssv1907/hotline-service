/**
 * @file public/js/status-toggle.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * AJAX click handler for toggling call status badges between `'new'` and `'done'`
 * without reloading the page.
 */

import { escapeHtml } from './utils.js'
import { t } from './i18n.js'

/**
 * Registers delegated click handling for `[data-action="toggle-status"]` buttons.
 */
export function initStatusToggle() {
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action="toggle-status"]')
    if (!btn) return

    e.preventDefault()

    const id = btn.dataset.id
    if (!id) return

    const row = btn.closest('tr[data-call-id]')
    btn.disabled = true

    try {
      const res = await fetch(`/calls/${encodeURIComponent(id)}/toggle`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
        },
      })

      if (!res.ok) throw new Error(`HTTP ${res.status}`)

      const data = await res.json()
      if (!data.ok || !data.status) return

      const isDone = data.status === 'done'

      btn.className = isDone
        ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 hover:bg-emerald-100/80 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30 dark:hover:bg-emerald-500/20 transition-colors cursor-pointer'
        : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200/80 hover:bg-blue-100/80 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/30 dark:hover:bg-blue-500/20 transition-colors cursor-pointer'

      btn.title = isDone ? t('status.toggleToNew') : t('status.toggleToDone')

      btn.innerHTML = isDone ? `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span><span>${escapeHtml(t('status.done'))}</span>` : `<span class="w-1.5 h-1.5 rounded-full bg-blue-500"></span><span>${escapeHtml(t('status.new'))}</span>`

      if (row) {
        row.className = isDone ? 'transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40' : 'transition-colors bg-blue-50/30 dark:bg-blue-950/10 hover:bg-blue-50/60 dark:hover:bg-blue-950/20'
      }
    } catch (err) {
      console.error('[Toggle Status Error]:', err)
    } finally {
      btn.disabled = false
    }
  })
}
