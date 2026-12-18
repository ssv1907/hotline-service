/**
 * @file transcription/audio.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Audio inspection, normalization, segmentation, and silence-trimming helpers built on `ffmpeg`.
 * Prepares recorded SIP WAV files into clean 16 kHz mono PCM streams before ASR transcription,
 * filtering out silent or corrupted recordings.
 */

import { execFile } from 'node:child_process'
import fs from 'node:fs'
import { createLogger } from '../core/logger.js'

const log = createLogger('Audio')

/**
 * Executes an `ffmpeg` command with the given argument list.
 */
function runFfmpeg(args, maxBuffer = 1024 * 1024 * 10) {
  return new Promise((resolve, reject) => {
    execFile('ffmpeg', args, { maxBuffer }, (err) => {
      if (err) return reject(err)
      resolve()
    })
  })
}

/**
 * Reads the RIFF/WAV header to calculate the audio duration in whole seconds.
 */
export function getWavDurationSec(filePath) {
  try {
    if (!fs.existsSync(filePath)) return 0
    const stat = fs.statSync(filePath)
    if (stat.size <= 44) return 0

    const fd = fs.openSync(filePath, 'r')
    const header = Buffer.alloc(44)
    fs.readSync(fd, header, 0, 44, 0)
    fs.closeSync(fd)

    const byteRate = header.readUInt32LE(28)
    if (byteRate > 0) {
      return Math.max(0, Math.round((stat.size - 44) / byteRate))
    }
    return Math.max(0, Math.round((stat.size - 44) / 32000))
  } catch {
    return 0
  }
}

/**
 * Extracts a 16 kHz mono PCM WAV slice starting at `startSec` for `durationSec` seconds.
 */
export function extractAudioSegment(inputPath, outputPath, startSec, durationSec = null) {
  const args = ['-y', '-ss', String(startSec), '-i', inputPath]
  if (durationSec !== null && durationSec > 0) {
    args.push('-t', String(durationSec))
  }
  args.push('-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', outputPath)
  return runFfmpeg(args)
}

/**
 * Normalizes an input audio file to 16 kHz mono 16-bit PCM WAV.
 */
function runFfmpegNormalize(inputPath, outputPath) {
  return runFfmpeg(['-y', '-i', inputPath, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', outputPath])
}

/**
 * Removes leading, trailing, and long internal pauses below `-32 dB` using `silenceremove`.
 */
function runFfmpegTrimSilence(inputPath, outputPath) {
  const filter = ['silenceremove=start_periods=1', 'start_duration=0.1', 'start_threshold=-32dB', 'start_silence=0.5', 'stop_periods=-1', 'stop_duration=1.0', 'stop_threshold=-32dB', 'stop_silence=0.9', 'detection=peak'].join(':')

  return runFfmpeg(['-y', '-i', inputPath, '-af', filter, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', outputPath])
}

/**
 * Measures the peak volume in dB of an audio file using `ffmpeg` `volumedetect`.
 */
function detectMaxVolumeDb(filePath) {
  return new Promise((resolve) => {
    const args = ['-i', filePath, '-af', 'volumedetect', '-f', 'null', '-']

    execFile('ffmpeg', args, { maxBuffer: 1024 * 1024 * 5 }, (_err, _stdout, stderr) => {
      const match = String(stderr || '').match(/max_volume:\s*([-\d.]+)\s*dB/i)
      if (!match) {
        return resolve(0)
      }
      const db = parseFloat(match.at(1))
      resolve(Number.isFinite(db) ? db : 0)
    })
  })
}

/**
 * Normalizes a recording, rejects silent/corrupted files, and trims dead air before ASR.
 */
export async function prepareAudioFile(fullAudioPath, cleanedAudioPath) {
  if (!fs.existsSync(fullAudioPath) || fs.statSync(fullAudioPath).size < 1000) {
    return { status: 'invalid', durationSec: 0 }
  }

  await runFfmpegNormalize(fullAudioPath, cleanedAudioPath)

  if (!fs.existsSync(cleanedAudioPath) || fs.statSync(cleanedAudioPath).size < 4000) {
    if (fs.existsSync(cleanedAudioPath)) fs.unlinkSync(cleanedAudioPath)
    return { status: 'silence', durationSec: 0 }
  }

  fs.renameSync(cleanedAudioPath, fullAudioPath)
  const originalDurationSec = getWavDurationSec(fullAudioPath)

  const maxDb = await detectMaxVolumeDb(fullAudioPath)
  if (maxDb < -36) {
    return { status: 'silence', durationSec: originalDurationSec }
  }

  try {
    await runFfmpegTrimSilence(fullAudioPath, cleanedAudioPath)
    if (fs.existsSync(cleanedAudioPath) && fs.statSync(cleanedAudioPath).size >= 16000) {
      fs.renameSync(cleanedAudioPath, fullAudioPath)
    } else if (fs.existsSync(cleanedAudioPath)) {
      fs.unlinkSync(cleanedAudioPath)
    }
  } catch (err) {
    if (fs.existsSync(cleanedAudioPath)) fs.unlinkSync(cleanedAudioPath)
    log.warn(`Failed to trim silence (${err.message}), keeping normalized file`)
  }

  const finalDurationSec = getWavDurationSec(fullAudioPath)
  return { status: 'ready', durationSec: finalDurationSec }
}
