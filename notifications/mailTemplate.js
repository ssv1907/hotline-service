/**
 * @file notifications/mailTemplate.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Responsive HTML email template builder for hotline call digests.
 * Renders localized call cards with playback, download, copy, and fallback
 * Google Translate links targeting `config.primaryLanguage`.
 */

import { config } from '../core/config.js'
import { formatDurationMMSS, getStatusLabel } from '../core/export.js'

/**
 * Escapes special HTML characters to prevent markup injection in email bodies.
 */
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Builds a pre-filled Google Translate URL for foreign-language transcripts,
 * or returns `null` when the call is already in `config.primaryLanguage`.
 */
function buildGoogleTranslateUrl(call) {
  const transcript = String(call.transcript || '').trim()
  if (!transcript) return null

  const primaryLang = config.primaryLanguage
  const langRaw = String(call.language || primaryLang)
    .trim()
    .toLowerCase()
  const originalMatch = transcript.match(
    /(?:^|\n)(?:Original|Оригинал)\s*\(([A-Za-z-]+)\):\s*\n([\s\S]+)$/i,
  )

  const detectedLang = (originalMatch?.at(1) || langRaw).toLowerCase()
  if (!detectedLang || detectedLang === primaryLang) {
    return null
  }

  let sourceText = originalMatch?.at(2)?.trim() || transcript
  sourceText = sourceText.replace(/^\[(?:Language|Язык):[^\]]+\]\s*\n?/i, '').trim()
  if (!sourceText) return null

  const clippedText = sourceText.slice(0, 1500)
  const googleLang = detectedLang === 'zh' ? 'zh-CN' : detectedLang

  return `https://translate.google.com/?sl=${encodeURIComponent(googleLang)}&tl=${encodeURIComponent(primaryLang)}&text=${encodeURIComponent(clippedText)}&op=translate`
}

/**
 * Renders the complete HTML email document for a list of calls on `targetDate`.
 */
export function buildDailyCallsHtml(targetDate, calls, t) {
  const baseUrl = config.appBaseUrl

  const cardsHtml = calls
    .map((call) => {
      const playUrl = `${baseUrl}/calls/${encodeURIComponent(call.id)}/play`
      const downloadUrl = `${baseUrl}/calls/${encodeURIComponent(call.id)}/download`
      const copyUrl = `${baseUrl}/calls/${encodeURIComponent(call.id)}/copy`
      const translateUrl = buildGoogleTranslateUrl(call)
      const duration = formatDurationMMSS(call.durationSec)
      const statusText = getStatusLabel(call.status, t)
      const transcriptHtml = escapeHtml(call.transcript || `[${t('export.noTranscript')}]`).replace(/\n/g, '<br>')

      const translateButtonHtml = translateUrl
        ? `
          <a href="${escapeHtml(translateUrl)}" target="_blank" style="
            display: inline-block;
            padding: 7px 14px;
            margin-bottom: 4px;
            background-color: #f1f5f9;
            color: #0f172a;
            border: 1px solid #cbd5e1;
            text-decoration: none;
            font-size: 13px;
            font-weight: 600;
            border-radius: 6px;
          ">🌐 Google Translate</a>
        `
        : ''

      return `
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="
          margin-bottom: 16px;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          background-color: #ffffff;
          border-collapse: separate;
        ">
          <tr>
            <td style="
              padding: 14px 16px;
              border-bottom: 1px solid #f1f5f9;
              background-color: #f8fafc;
              border-radius: 8px 8px 0 0;
            ">
              <span style="font-family: monospace; font-size: 13px; font-weight: bold; color: #475569;">#${escapeHtml(call.id)}</span>
              <span style="margin: 0 8px; color: #cbd5e1;">|</span>
              <span style="font-size: 15px; font-weight: bold; color: #0f172a;">${escapeHtml(call.caller)}</span>
              <span style="margin: 0 8px; color: #cbd5e1;">|</span>
              <span style="font-size: 13px; color: #64748b;">${escapeHtml(call.callDate)} ${escapeHtml(call.callTime)} (${duration})</span>
              <span style="
                margin-left: 8px;
                font-size: 12px;
                color: #475569;
                background-color: #e2e8f0;
                padding: 2px 8px;
                border-radius: 10px;
              ">${escapeHtml(statusText)}</span>
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 16px 4px 16px;">
              <a href="${playUrl}" target="_blank" style="
                display: inline-block;
                padding: 7px 14px;
                margin-right: 8px;
                margin-bottom: 4px;
                background-color: #2563eb;
                color: #ffffff;
                text-decoration: none;
                font-size: 13px;
                font-weight: 600;
                border-radius: 6px;
              ">▶ ${escapeHtml(t('action.play'))}</a>
              <a href="${downloadUrl}" target="_blank" style="
                display: inline-block;
                padding: 7px 14px;
                margin-right: 8px;
                margin-bottom: 4px;
                background-color: #f1f5f9;
                color: #0f172a;
                border: 1px solid #cbd5e1;
                text-decoration: none;
                font-size: 13px;
                font-weight: 600;
                border-radius: 6px;
              ">⬇ ${escapeHtml(t('action.download'))}</a>
              <a href="${copyUrl}" target="_blank" style="
                display: inline-block;
                padding: 7px 14px;
                margin-right: 8px;
                margin-bottom: 4px;
                background-color: #f1f5f9;
                color: #0f172a;
                border: 1px solid #cbd5e1;
                text-decoration: none;
                font-size: 13px;
                font-weight: 600;
                border-radius: 6px;
              ">📋 ${escapeHtml(t('action.copy'))}</a>
              ${translateButtonHtml}
            </td>
          </tr>
          <tr>
            <td style="
              padding: 10px 16px 16px 16px;
              font-size: 14px;
              line-height: 1.55;
              color: #1e293b;
            ">
              ${transcriptHtml}
            </td>
          </tr>
        </table>
      `
    })
    .join('')

  const emptyBlock = `
    <div style="
      padding: 20px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      background-color: #ffffff;
      color: #64748b;
      font-size: 14px;
    ">
      ${escapeHtml(t('mail.empty', { date: targetDate }))}
    </div>
  `

  return `
    <!DOCTYPE html>
    <html lang="${escapeHtml(config.primaryLanguage)}">
      <head>
        <meta charset="UTF-8">
      </head>
      <body style="
        margin: 0;
        padding: 20px;
        background-color: #f1f5f9;
        font-family: Arial, Helvetica, sans-serif;
      ">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 720px; margin: 0 auto;">
          <tr>
            <td style="padding-bottom: 16px;">
              <div style="
                font-size: 12px;
                font-weight: 600;
                color: #64748b;
                text-transform: uppercase;
                letter-spacing: 0.04em;
                margin-bottom: 4px;
              ">${escapeHtml(config.companyName)}</div>
              <h2 style="margin: 0 0 6px 0; font-size: 20px; color: #0f172a;">
                ${escapeHtml(t('mail.title'))}
              </h2>
              <p style="margin: 0; font-size: 14px; color: #475569;">
                ${escapeHtml(t('mail.summary', { date: targetDate, count: calls.length }))} &bull;
                <a href="${baseUrl}" target="_blank" style="color: #2563eb; text-decoration: none;">
                  ${escapeHtml(t('mail.openWeb'))}
                </a>
              </p>
            </td>
          </tr>
          <tr>
            <td>
              ${calls.length > 0 ? cardsHtml : emptyBlock}
            </td>
          </tr>
        </table>
      </body>
    </html>
  `
}
