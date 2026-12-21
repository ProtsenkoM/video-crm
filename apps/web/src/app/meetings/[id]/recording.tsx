'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  transcriptionStatuses,
  type Recording,
  type TranscriptionStatus,
} from './recording-types';

const maxSize = 1_000_000_000;

function TranscriptionStatusView({
  status: initialStatus,
  url,
}: {
  status: TranscriptionStatus;
  url: string;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [accessLost, setAccessLost] = useState(false);

  useEffect(() => {
    if (status === 'completed' || status === 'failed' || accessLost) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch(url, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if ([401, 403, 404].includes(response.status)) {
          setAccessLost(true);
          return;
        }
        if (response.ok) {
          const data = await response.json();
          if (transcriptionStatuses.includes(data.transcriptionStatus)) {
            setStatus(data.transcriptionStatus);
            if (
              data.transcriptionStatus === 'completed' ||
              data.transcriptionStatus === 'failed'
            )
              return;
          }
        }
      } catch {
        if (controller.signal.aborted) return;
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, 5000);
    }
    timer = setTimeout(poll, 5000);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [status, url, accessLost]);

  const labels: Record<TranscriptionStatus, string> = {
    queued: 'В очереди',
    processing: 'В процессе',
    completed: 'Готово',
    failed: 'Ошибка',
  };
  return (
    <p className="transcription-status" role="status" aria-atomic="true">
      Транскрибация: {accessLost ? 'нет доступа к статусу' : labels[status]}
    </p>
  );
}

export default function RecordingSection({
  id,
  recording,
}: {
  id: string;
  recording: Recording | null;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const url = `/api/meetings/${encodeURIComponent(id)}/recording`;

  function select(selected: File | null) {
    setFile(null);
    setError('');
    if (!selected) return;
    if (
      !selected.name.toLowerCase().endsWith('.mp4') ||
      (selected.type && selected.type !== 'video/mp4')
    ) {
      setError('Выберите видео в формате MP4.');
    } else if (selected.size === 0 || selected.size > maxSize) {
      setError('Размер файла должен быть больше 0 и не превышать 1 ГБ.');
    } else setFile(selected);
  }

  function upload() {
    if (!file || saving) return;
    setError('');
    setSaving(true);
    setProgress(0);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable)
        setProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onerror = () => {
      setSaving(false);
      setProgress(null);
      setError('Ошибка сети. Проверьте подключение и повторите попытку.');
    };
    xhr.onabort = xhr.onerror;
    xhr.onload = () => {
      setSaving(false);
      setProgress(null);
      if ((xhr.status >= 200 && xhr.status < 300) || xhr.status === 409) {
        router.refresh();
        if (xhr.status === 409)
          setError('Запись уже загружена. Обновляем страницу.');
        return;
      }
      let message = '';
      try {
        const body = JSON.parse(xhr.responseText);
        if (typeof body.message === 'string') message = body.message;
      } catch {
        /* use fallback */
      }
      const reasons: Record<string, string> = {
        'File exceeds 1 GB': 'Размер файла превышает 1 ГБ.',
        'File is not an MP4': 'Файл не является MP4.',
        'Unsupported MP4 brand': 'Формат MP4 не поддерживается.',
        'MP4 has no video track': 'В файле нет видеодорожки.',
        'Invalid or unsupported MP4': 'Видео повреждено или не поддерживается.',
        'Upload was interrupted or malformed':
          'Загрузка прервана. Повторите попытку.',
      };
      setError(
        reasons[message] ??
          (message || 'Не удалось загрузить видео. Повторите попытку.'),
      );
    };
    const data = new FormData();
    data.append('file', file);
    xhr.send(data);
  }

  return (
    <section
      className="dashboard-panel recording-panel"
      aria-labelledby="recording-heading"
    >
      <span className="panel-kicker">ВИДЕО</span>
      <h2 id="recording-heading">Запись встречи</h2>
      {recording ? (
        <>
          <p className="recording-name">{recording.originalName}</p>
          <p className="panel-description">
            {(recording.sizeBytes / 1_000_000).toLocaleString('ru-RU', {
              maximumFractionDigits: 2,
            })}{' '}
            МБ
          </p>
          <TranscriptionStatusView
            key={`${id}:${recording.transcriptionStatus}`}
            status={recording.transcriptionStatus}
            url={url}
          />
          <video
            className="recording-video"
            controls
            preload="metadata"
            src={`${url}/file`}
          >
            Ваш браузер не поддерживает видео.
          </video>
          <a className="recording-action" href={`${url}/file?download=1`}>
            Скачать
          </a>
        </>
      ) : (
        <>
          <p className="panel-description" id="upload-hint">
            Выберите один файл MP4 размером до 1 ГБ.
          </p>
          <label className="upload-label" htmlFor="recording-file">
            Выбрать видео
          </label>
          <input
            id="recording-file"
            type="file"
            accept=".mp4,video/mp4"
            disabled={saving}
            aria-describedby="upload-hint"
            onChange={(event) => select(event.target.files?.[0] ?? null)}
          />
          {file && (
            <p className="recording-name">
              {file.name} ·{' '}
              {(file.size / 1_000_000).toLocaleString('ru-RU', {
                maximumFractionDigits: 2,
              })}{' '}
              МБ
            </p>
          )}
          {error && (
            <p className="form-error recording-error" role="alert">
              {error}
            </p>
          )}
          {progress !== null && (
            <div className="upload-progress">
              <label htmlFor="upload-progress">
                {progress === 100
                  ? 'Проверяем и сохраняем видео…'
                  : `Загрузка: ${progress}%`}
              </label>
              <progress id="upload-progress" max="100" value={progress} />
            </div>
          )}
          <button
            className="recording-action"
            type="button"
            disabled={!file || saving}
            onClick={upload}
          >
            {saving ? 'Загрузка…' : 'Загрузить видео'}
          </button>
        </>
      )}
    </section>
  );
}
