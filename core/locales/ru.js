/**
 * @file core/locales/ru.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Russian (`ru`) translation dictionary overriding keys from `core/locales/en.js`.
 */

export default {
  'app.name': 'Горячая линия',
  'app.title': 'Горячая линия — Журнал обращений',
  'app.subtitle': 'Регистрация и транскрибация обращений',
  'app.today': 'Сегодня',
  'app.total': 'Всего',
  'app.footer': 'Все права защищены. Разработка и архитектура: Сергей Сергеев',

  'theme.light': 'Светлая тема',
  'theme.dark': 'Тёмная тема',

  'status.connected': 'Подключен',
  'status.disconnected': 'Нет связи',
  'status.ready': 'Готов',
  'status.disabled': 'Отключен',
  'status.loading': 'Определение...',
  'status.working': 'В работе #{id}',
  'status.ok': 'OK',
  'status.error': 'Ошибка',
  'status.new': 'Новое',
  'status.done': 'Обработано',
  'status.transcribing': 'В расшифровке',
  'status.toggleToNew': 'Нажмите, чтобы вернуть в новые',
  'status.toggleToDone': 'Нажмите, чтобы отметить как обработанное',
  'status.toggleGeneric': 'Нажмите, чтобы сменить статус',

  'model.asrRole': 'Распознавание речи (9 языков)',
  'model.llmRole': 'Перевод и коррекция',

  'stage.connecting': 'Подключение',
  'stage.langSelect': 'Выбор языка ({number})...',
  'stage.greeting': 'Приветствие ({lang})',
  'stage.recording': 'Идет запись ({lang})...',
  'stage.preparing': 'Подготовка аудио',
  'stage.transcribing': 'Расшифровка ({lang})',
  'stage.spellcheck': 'Коррекция текста',
  'stage.translating': 'Перевод ({from} -> {to})',

  'live.heading': 'Активные звонки на линии (Live)',
  'live.asrLabel': 'Транскрибация:',
  'live.llmLabel': 'Перевод / текст:',
  'live.onLine': 'На линии: {count}',
  'live.idle': 'Линия свободна — входящих вызовов в данный момент нет.',
  'live.caller': 'Абонент: {caller}',

  'archive.heading': 'Архив принятых обращений',
  'filter.search': 'Поиск по ID, номеру абонента или тексту...',
  'filter.statusAria': 'Фильтр по статусу',
  'filter.statusAll': 'Статус: все',
  'filter.statusOption': 'Статус: {label}',
  'filter.dateFrom': 'С даты',
  'filter.dateTo': 'По дату',

  'table.id': 'ID',
  'table.date': 'Дата',
  'table.time': 'Время',
  'table.duration': 'Длит.',
  'table.caller': 'Абонент',
  'table.audio': 'Аудиозапись',
  'table.transcript': 'Транскрибация',
  'table.status': 'Статус',
  'table.empty': 'Обращений пока нет или по вашему фильтру ничего не найдено.',
  'queue.waiting': 'Ожидает в очереди...',

  'pagination.info': 'Страница {page} из {totalPages} (всего записей: {totalItems})',
  'pagination.prev': 'Назад',
  'pagination.next': 'Вперёд',

  'action.search': 'Найти',
  'action.reset': 'Сбросить',
  'action.play': 'Прослушать',
  'action.download': 'Скачать',
  'action.print': 'Печать',
  'action.copy': 'Скопировать текст',
  'action.copied': 'Скопировано!',
  'action.close': 'Закрыть',
  'action.delete': 'Удалить запись',
  'action.viewFull': 'Открыть полный текст',
  'confirm.deleteCall': 'Удалить обращение #{id}?',

  'modal.defaultTitle': 'Полный текст обращения',
  'modal.title': 'Обращение #{id} от абонента {caller}',
  'modal.meta': 'Дата: {date} | Время: {time}',

  'copy.title': 'Копирование текста #{id}',
  'copy.progress': 'Копирование текста #{id}...',
  'copy.success': 'Текст обращения #{id} скопирован!',
  'copy.fallback': 'Нажмите «Скопировать» или Ctrl+C',

  'play.title': 'Запись #{id} — {caller}',
  'play.unsupported': 'Ваш браузер не поддерживает воспроизведение аудио.',
  'play.hint': 'Нажмите ▶ для запуска',
  'play.playing': 'Идет воспроизведение...',
  'play.paused': 'Пауза — нажмите ▶ для запуска',
  'play.ended': 'Завершено, закрытие...',
  'play.finished': 'Воспроизведение завершено',

  'print.title': 'Отчет по обращениям на Горячую линию',
  'print.subtitle': 'Период: с {from} по {to} | Всего записей: {count}',
  'export.sheetName': 'Обращения',
  'export.beginning': 'начала',
  'export.today': 'текущую дату',
  'export.empty': 'За выбранный период обращений не найдено.',
  'export.noTranscript': 'Текст отсутствует',

  'mail.pendingSubject': 'Горячая линия: новые обращения за {date} ({count} шт.)',
  'mail.dailySubject': 'Горячая линия: сводка за {date} (обращений: {count})',
  'mail.title': 'Сводка обращений на Горячую линию',
  'mail.summary': 'Дата: {date} • Всего обращений: {count}',
  'mail.openWeb': 'Открыть веб-журнал',
  'mail.empty': 'За {date} обращений на горячую линию не поступало.',

  'error.notFound': 'Запись не найдена',
  'error.fileMissing': 'Аудиофайл не найден на диске',
  'error.copyFailed': 'Не удалось скопировать текст',

  'footer.authorPrefix': 'Разработка и архитектура:',
  'footer.authorName': 'Сергей Сергеев',
  'footer.licenseName': 'Лицензия Apache 2.0',
}
