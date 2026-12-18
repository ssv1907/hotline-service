// scripts/test-translation.js
// Прогнать все 9 языков подряд: node scripts/test-translation.js
// Прогнать только один нужный язык (например, немецкий de, английский en или албанский sq):
// node scripts/test-translation.js de
// node scripts/test-translation.js en

import { correctTranscript, refreshSpellcheckHealth, getSpellcheckStatus } from '../transcription/spellcheck.js'

const TEST_CASES = [
  {
    lang: 'ru',
    label: 'Русский (коррекция орфографии)',
    text: 'здраствуйте я званю с иркутского алюминевого завода у нас в третем корпусе сломался кран балка прошу прислать ремонтную бригаду',
  },
  {
    lang: 'en',
    label: 'Английский (EN -> RU)',
    text: "My name is John, and I'm black British, working at a rusal plant in Mongolia. Don't ask me how I ended up here, just heading home with some Russian pilots. For now, I want to earn some money, and then I'm off to learn how to wave a white flag and blow bubbles.",
  },
  {
    lang: 'de',
    label: 'Немецкий (DE -> RU)',
    text: 'Mein Name ist Klaus und ich arbeite im Werk für Geflügeltes Metall von Rusal in der Mongolei. Hier ist es kalt. Ich habe weder Stiefel noch eine Mütze. Bitte geben Sie mir auch Fäustlinge. Außerdem möchte ich eine Ausbildung zum fünften Assistenten des Meisters für das Schwenken weißer Fahnen und das Aufblasen von Seifenblasen absolvieren. Vielen Dank.',
  },
  {
    lang: 'zh',
    label: 'Китайский (ZH -> RU)',
    text: '你好，我在俄铝工厂工作，今天早上车间的通风系统突然停止运行了，请尽快派技术人员过来检查。',
  },
  {
    lang: 'es',
    label: 'Испанский (ES -> RU)',
    text: 'Buenos días, llamo para informar que en el almacén número cuatro hay una fuga de agua cerca del cuadro eléctrico principal.',
  },
  {
    lang: 'fr',
    label: 'Французский (FR -> RU)',
    text: 'Bonjour, je travaille à la fonderie Rusal et je voudrais signaler un problème avec le système de sécurité à l’entrée nord.',
  },
  {
    lang: 'hi',
    label: 'Хинди (HI -> RU)',
    text: 'नमस्ते, मैं रुसाल संयंत्र में काम करता हूँ। आज सुबह हमारी शिफ्ट में सुरक्षा उपकरणों की कमी है, कृपया मदद करें।',
  },
  {
    lang: 'ko',
    label: 'Корейский (KO -> RU)',
    text: '안녕하세요, 저는 루살 공장에서 일하고 있습니다. 제2작업장의 난방 장치가 고장 나서 작업하기가 매우 춥습니다.',
  },
  {
    lang: 'sq',
    label: 'Албанский (SQ -> RU)',
    text: 'Përshëndetje, po telefonoj nga fabrika Rusal. Kemi një problem teknik me linjën e transportit dhe na duhet një inxhinier menjëherë.',
  },
]

async function run() {
  await refreshSpellcheckHealth()
  const status = getSpellcheckStatus()
  console.log('Статус LLM-сервера:', status)

  if (!status.ok || status.disabled) {
    console.error('LLM-сервер недоступен или отключен в .env (LLM_ENABLED=true).')
    process.exit(1)
  }

  const filterLang = process.argv.at(2)?.toLowerCase()
  const casesToRun = filterLang ? TEST_CASES.filter((item) => item.lang === filterLang) : TEST_CASES

  if (casesToRun.length === 0) {
    console.error(`Неизвестный код языка "${filterLang}". Доступные: ${TEST_CASES.map((c) => c.lang).join(', ')}`)
    process.exit(1)
  }

  for (const item of casesToRun) {
    console.log('\n' + '='.repeat(70))
    console.log(`ТЕСТ: ${item.label}`)
    console.log('='.repeat(70))
    const started = Date.now()
    const result = await correctTranscript(item.text, 'TEST', item.lang)
    const sec = ((Date.now() - started) / 1000).toFixed(1)
    console.log(result)
    console.log(`\n[Время обработки: ${sec} сек.]`)
  }
}

run()
