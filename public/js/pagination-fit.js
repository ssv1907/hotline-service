/**
 * @file public/js/pagination-fit.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Responsive viewport-height calculator that automatically adjusts table page size
 * and persists the optimal row count in the `tableLimit` cookie without post-render layout shifts.
 */

const FIXED_ROW_HEIGHT = 54

/**
 * Computes the maximum number of fixed-height rows that fit cleanly above the footer.
 */
function calculateOptimalRows() {
  const tableCard = document.getElementById('calls-table-card')
  if (!tableCard) return null

  const footer = document.querySelector('footer')
  const main = document.querySelector('main')
  const thead = tableCard.querySelector('thead')

  const footerTop = footer ? footer.getBoundingClientRect().top : window.innerHeight - 48
  const cardTop = tableCard.getBoundingClientRect().top
  const theadH = thead ? thead.offsetHeight : 44
  const mainBottomPad = main ? parseFloat(getComputedStyle(main).paddingBottom) || 20 : 20

  const availableForRows = Math.max(0, footerTop - cardTop - theadH - mainBottomPad - 2)
  return Math.max(4, Math.min(50, Math.floor(availableForRows / FIXED_ROW_HEIGHT)))
}

/**
 * Applies the optimal row limit on initial load (only when cookie is absent or window resized).
 */
export function initResponsivePagination() {
  const tableCard = document.getElementById('calls-table-card')
  if (!tableCard) return

  const applyOptimalLimit = () => {
    const optimal = calculateOptimalRows()
    if (!optimal) return

    document.cookie = `tableLimit=${optimal}; path=/; max-age=31536000; SameSite=Lax`

    const currentLimit = parseInt(tableCard.dataset.currentLimit || '10', 10)
    const totalItems = parseInt(tableCard.dataset.totalItems || '0', 10)

    const needsReload = currentLimit !== optimal && (totalItems > Math.min(currentLimit, optimal) || new URLSearchParams(window.location.search).has('limit'))

    if (needsReload) {
      const url = new URL(window.location.href)
      url.searchParams.set('limit', String(optimal))
      url.searchParams.set('page', '1')
      window.location.replace(url.toString())
    }
  }

  requestAnimationFrame(applyOptimalLimit)

  let resizeTimer = null
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer)
    resizeTimer = setTimeout(applyOptimalLimit, 300)
  })
}
