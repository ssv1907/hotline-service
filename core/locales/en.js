/**
 * @file core/locales/en.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Reference English (`en`) translation dictionary used as the base and fallback
 * locale across the web UI, real-time SSE badges, email digests, Excel exports,
 * and printable reports.
 */

export default {
  'app.name': 'Hotline',
  'app.title': 'Hotline — Call Log',
  'app.subtitle': 'Call registration and transcription',
  'app.today': 'Today',
  'app.total': 'Total',
  'app.footer': 'All rights reserved. Architecture & development: Sergey Sergeev',

  'theme.light': 'Light theme',
  'theme.dark': 'Dark theme',

  'status.connected': 'Connected',
  'status.disconnected': 'Disconnected',
  'status.ready': 'Ready',
  'status.disabled': 'Disabled',
  'status.loading': 'Loading...',
  'status.working': 'Working #{id}',
  'status.ok': 'OK',
  'status.error': 'Error',
  'status.new': 'New',
  'status.done': 'Processed',
  'status.transcribing': 'Transcribing',
  'status.toggleToNew': 'Click to mark as new',
  'status.toggleToDone': 'Click to mark as processed',
  'status.toggleGeneric': 'Click to toggle status',

  'model.asrRole': 'Speech recognition (9 languages)',
  'model.llmRole': 'Translation and spellcheck',

  'stage.connecting': 'Connecting',
  'stage.langSelect': 'Language menu ({number})...',
  'stage.greeting': 'Greeting ({lang})',
  'stage.recording': 'Recording ({lang})...',
  'stage.preparing': 'Preparing audio',
  'stage.transcribing': 'Transcribing ({lang})',
  'stage.spellcheck': 'Proofreading',
  'stage.translating': 'Translating ({from} -> {to})',

  'live.heading': 'Active calls on line (Live)',
  'live.asrLabel': 'Transcription:',
  'live.llmLabel': 'Translation / text:',
  'live.onLine': 'On line: {count}',
  'live.idle': 'Line is free — no incoming calls at the moment.',
  'live.caller': 'Caller: {caller}',

  'archive.heading': 'Recorded Calls Archive',
  'filter.search': 'Search by ID, caller number, or transcript...',
  'filter.statusAria': 'Filter by status',
  'filter.statusAll': 'Status: all',
  'filter.statusOption': 'Status: {label}',
  'filter.dateFrom': 'From date',
  'filter.dateTo': 'To date',

  'table.id': 'ID',
  'table.date': 'Date',
  'table.time': 'Time',
  'table.duration': 'Dur.',
  'table.caller': 'Caller',
  'table.audio': 'Recording',
  'table.transcript': 'Transcript',
  'table.status': 'Status',
  'table.empty': 'No calls recorded yet or nothing matches your filter.',
  'queue.waiting': 'Waiting in queue...',

  'pagination.info': 'Page {page} of {totalPages} (total records: {totalItems})',
  'pagination.prev': 'Previous',
  'pagination.next': 'Next',

  'action.search': 'Search',
  'action.reset': 'Reset',
  'action.play': 'Listen',
  'action.download': 'Download',
  'action.print': 'Print',
  'action.copy': 'Copy text',
  'action.copied': 'Copied!',
  'action.close': 'Close',
  'action.delete': 'Delete record',
  'action.viewFull': 'Open full transcript',
  'confirm.deleteCall': 'Delete call #{id}?',

  'modal.defaultTitle': 'Full Call Transcript',
  'modal.title': 'Call #{id} from {caller}',
  'modal.meta': 'Date: {date} | Time: {time}',

  'copy.title': 'Copy transcript #{id}',
  'copy.progress': 'Copying transcript #{id}...',
  'copy.success': 'Transcript #{id} copied!',
  'copy.fallback': 'Press "Copy text" or Ctrl+C',

  'play.title': 'Recording #{id} — {caller}',
  'play.unsupported': 'Your browser does not support audio playback.',
  'play.hint': 'Press Play to start',
  'play.playing': 'Playing...',
  'play.paused': 'Paused — press Play to resume',
  'play.ended': 'Finished, closing...',
  'play.finished': 'Playback finished',

  'print.title': 'Hotline Calls Report',
  'print.subtitle': 'Period: {from} to {to} | Total records: {count}',
  'export.sheetName': 'Calls',
  'export.beginning': 'beginning',
  'export.today': 'today',
  'export.empty': 'No calls found for the selected period.',
  'export.noTranscript': 'No transcript',

  'mail.pendingSubject': 'Hotline: new calls on {date} ({count})',
  'mail.dailySubject': 'Hotline: daily summary for {date} (calls: {count})',
  'mail.title': 'Hotline Calls Summary',
  'mail.summary': 'Date: {date} • Total calls: {count}',
  'mail.openWeb': 'Open web log',
  'mail.empty': 'No hotline calls were received on {date}.',

  'error.notFound': 'Record not found',
  'error.fileMissing': 'Audio file not found on disk',
  'error.copyFailed': 'Failed to copy text',

  'footer.authorPrefix': 'Architecture & development:',
  'footer.authorName': 'Sergey Sergeev',
  'footer.licenseName': 'Apache License 2.0',
}
