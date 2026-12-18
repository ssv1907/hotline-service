/**
 * @file public/js/modal.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Controller for the full-transcript `<dialog>` modal and one-click clipboard copy button.
 */

import { t } from './i18n.js'

const modal = document.getElementById('transcriptModal')
const modalTitle = document.getElementById('modalTitle')
const modalMeta = document.getElementById('modalMeta')
const modalBody = document.getElementById('modalBody')
const copyBtn = document.getElementById('copyBtn')

/**
 * Returns `true` when the transcript modal dialog is currently open.
 */
export function isModalOpen() {
  return Boolean(modal && modal.open)
}

/**
 * Registers event listeners for opening, closing, and copying from `#transcriptModal`.
 */
export function initModal() {
  if (!modal) return

  document.addEventListener('click', (e) => {
    const openBtn = e.target.closest('[data-action="open-modal"]')
    if (openBtn) {
      modalTitle.textContent = t('modal.title', { id: openBtn.dataset.id, caller: openBtn.dataset.caller })
      modalMeta.textContent = t('modal.meta', { date: openBtn.dataset.date, time: openBtn.dataset.time })
      modalBody.textContent = openBtn.dataset.text || ''
      if (copyBtn) copyBtn.textContent = t('action.copy')
      modal.showModal()
      return
    }

    if (e.target.closest('[data-action="close-modal"]')) {
      modal.close()
    }
  })

  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.close()
  })

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(modalBody.textContent)
        copyBtn.textContent = t('action.copied')
        setTimeout(() => {
          copyBtn.textContent = t('action.copy')
        }, 2000)
      } catch {
        alert(t('error.copyFailed'))
      }
    })
  }
}
