/**
 * @file public/js/app.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Frontend entry point for the Hotline web dashboard.
 * Bootstraps theme toggling, health status polling, SSE live updates,
 * transcript modal dialogs, responsive table pagination, AJAX status toggles,
 * and exclusive audio playback.
 */

import { initTheme } from './theme.js'
import { initHealthPolling } from './health.js'
import { initLiveUpdates, hasActiveJob } from './live.js'
import { initModal } from './modal.js'
import { initResponsivePagination } from './pagination-fit.js'
import { initStatusToggle } from './status-toggle.js'
import { initExclusiveAudioPlayback } from './audio-player.js'

initTheme()
initHealthPolling(hasActiveJob)
initLiveUpdates()
initModal()
initResponsivePagination()
initStatusToggle()
initExclusiveAudioPlayback()
