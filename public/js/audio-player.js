/**
 * @file public/js/audio-player.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Ensures exclusive audio playback on the call log page by pausing any other
 * active `<audio>` elements whenever a recording starts playing.
 */

/**
 * Registers a capture-phase `play` listener on `document` to pause sibling `<audio>` tags.
 */
export function initExclusiveAudioPlayback() {
  document.addEventListener(
    'play',
    (e) => {
      const target = e.target
      if (!(target instanceof HTMLAudioElement)) return

      document.querySelectorAll('audio').forEach((audioEl) => {
        if (audioEl !== target && !audioEl.paused) {
          audioEl.pause()
        }
      })
    },
    true,
  )
}
