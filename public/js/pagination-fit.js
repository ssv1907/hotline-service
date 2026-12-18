/**
 * @file public/js/pagination-fit.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Responsive viewport-height calculator that automatically adjusts table page size
 * and persists the optimal row count in the `tableLimit` cookie.
 */

/**
 * Calculates the maximum number of table rows that fit within the current viewport height.
 */
function calculateOptimalRows() {
  const tableCard = document.getElementById('calls-table-card')
  const tbody = document.getElementById('calls-table-body')
  if (!tableCard || !tbody) return null

  const header = document.querySelector('header')
  const footer = document.querySelector('footer')
  const main = document.querySelector('main')
  const thead = tableCard.querySelector('thead')
  const paginationBar = document.getElementById('pagination-bar')

  const headerH = header ? header.offsetHeight : 68
  const footerH = footer ? footer.offsetHeight : 52
  const tableTopOffset = tableCard.getBoundingClientRect().top - (header ? header.getBoundingClientRect().bottom : 0)
  const theadH = thead ? thead.offsetHeight : 44
  const paginationH = paginationBar ? paginationBar.offsetHeight : 48
  const mainBottomPad = main ? parseFloat(getComputedStyle(main).paddingBottom) || 20 : 20

  const firstRow = tbody.querySelector('tr')
  const rowH = firstRow && firstRow.offsetHeight > 30 ? firstRow.offsetHeight : 53

  const availableForRows = window.innerHeight - headerH - Math.max(0, tableTopOffset) - theadH - paginationH - footerH - mainBottomPad - 8

  return Math.max(4, Math.min(50, Math.floor(availableForRows / rowH)))
}

/**
 * Applies the optimal row limit on initial load and debounced window resize events.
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
