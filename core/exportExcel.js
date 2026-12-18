/**
 * @file core/exportExcel.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Generates and streams an `.xlsx` spreadsheet report of hotline calls filtered by date range.
 * Uses `ExcelJS` with styled headers, auto-sized row heights, and localized column/status labels.
 */

import ExcelJS from 'exceljs'
import { getCallsByDateRange } from '../calls/queries.js'
import { formatDurationMMSS, getStatusLabel } from './export.js'

/**
 * Exports calls within `[dateFrom, dateTo]` as an `.xlsx` download response.
 */
export async function exportCallsToExcel(res, dateFrom, dateTo, t) {
  const rows = getCallsByDateRange(dateFrom, dateTo)

  const workbook = new ExcelJS.Workbook()
  const worksheet = workbook.addWorksheet(t('export.sheetName'), {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  })

  worksheet.columns = [
    { header: t('table.id'), key: 'id', width: 8 },
    { header: t('table.date'), key: 'callDate', width: 13 },
    { header: t('table.time'), key: 'callTime', width: 11 },
    { header: t('table.duration'), key: 'duration', width: 9 },
    { header: t('table.caller'), key: 'caller', width: 18 },
    { header: t('table.status'), key: 'status', width: 16 },
    { header: t('table.transcript'), key: 'transcript', width: 65 },
  ]

  const headerRow = worksheet.getRow(1)
  headerRow.height = 24
  headerRow.font = { bold: true, size: 11 }
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' }
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE2E8F0' },
    }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    }
  })

  for (const r of rows) {
    const transcript = r.transcript || ''
    const row = worksheet.addRow({
      id: r.id,
      callDate: r.callDate,
      callTime: r.callTime,
      duration: formatDurationMMSS(r.durationSec),
      caller: r.caller,
      status: getStatusLabel(r.status, t),
      transcript,
    })

    const approxLines = Math.max(1, Math.ceil(transcript.length / 58))
    row.height = Math.max(22, approxLines * 16 + 8)

    row.eachCell((cell, colNumber) => {
      cell.font = { size: 10 }
      cell.alignment = {
        vertical: 'top',
        horizontal: colNumber === 7 || colNumber === 5 ? 'left' : 'center',
        wrapText: colNumber === 7,
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      }
    })
  }

  const buffer = await workbook.xlsx.writeBuffer()
  const fileName = `hotline_${dateFrom || 'all'}_${dateTo || 'all'}.xlsx`
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
  res.send(Buffer.from(buffer))
}
