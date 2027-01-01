#!/usr/bin/env node
// Werkzeug für eigene Agents (D-112): Rohclips mit ffmpeg schneiden, hochladen, posten, nachsehen.
// Braucht Node 20+ und ffmpeg/ffprobe, sonst nichts. Für alles außer „cut“: CLIPPILOT_API_KEY.
import { spawn } from 'node:child_process';
import { copyFile, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const DEFAULT_URL = 'https://mzivmfnscntoktlbmkpu.supabase.co/functions/v1/agent';
const MAX_BYTES = 50 * 1024 * 1024;
const PAD = 0.15;

const HELP = `clippilot <Befehl>

  cut <clip…> -o video.mp4     Pausen raus, 9:16, 1080×1920
      [--keep-silence] [--fit crop|blur] [--subs untertitel.srt] [--noise -32] [--pause 0.6]
  post video.mp4 --platform instagram|tiktok|youtube --caption "…"
      [--caption-file f] [--title t] [--at 2027-01-05T18:00:00+01:00] [--ai]
      [--footage name]… [--brand id] [--account id] [--key einmalig]
  post --video <videoId> --platform …   dasselbe Video auf einer weiteren Plattform
  accounts | posts | status <id> | cancel <id> | footage | ideas`;

const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', short: 'o' },
    'keep-silence': { type: 'boolean' },
    fit: { type: 'string', default: 'crop' },
    subs: { type: 'string' },
    noise: { type: 'string', default: '-32' },
    pause: { type: 'string', default: '0.6' },
    platform: { type: 'string' },
    caption: { type: 'string' },
    'caption-file': { type: 'string' },
    title: { type: 'string' },
    at: { type: 'string' },
    ai: { type: 'boolean' },
    footage: { type: 'string', multiple: true },
    brand: { type: 'string' },
    account: { type: 'string' },
    video: { type: 'string' },
    key: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  },
});

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** Programm ohne Shell starten, damit Dateinamen nie als Befehl gelesen werden. */
function run(command, args, cwd) {
  return new Promise((done, reject) => {
    const child = spawn(command, args, { cwd });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr = (stderr + d).slice(-200_000)));
    child.on('error', () => reject(new Error(`${command} ist nicht installiert`)));
    child.on('close', (code) =>
      code === 0 ? done({ stdout, stderr }) : reject(new Error(`${command}: ${stderr.slice(-1500)}`)),
    );
  });
}
const ffmpeg = (args, cwd) => run('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], cwd);

async function probe(file) {
  const { stdout } = await run('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration:stream=codec_type',
    '-of',
    'json',
    file,
  ]);
  const info = JSON.parse(stdout);
  return {
    duration: Number(info.format?.duration) || 0,
    audio: (info.streams ?? []).some((s) => s.codec_type === 'audio'),
  };
}

/** Abschnitte, in denen gesprochen wird: alles außer den Pausen, mit etwas Luft davor und danach. */
async function speech(file, duration) {
  const { stderr } = await ffmpeg([
    '-i',
    file,
    '-vn',
    '-af',
    `silencedetect=noise=${Number(opt.noise)}dB:d=${Number(opt.pause)}`,
    '-f',
    'null',
    '-',
  ]);
  const starts = [...stderr.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const keep = [];
  let from = 0;
  for (let i = 0; i <= starts.length; i++) {
    const to = i < starts.length ? Math.min(duration, starts[i] + PAD) : duration;
    if (to - from > 0.3) keep.push([from, to]);
    if (i < starts.length) from = Math.max(0, (ends[i] ?? duration) - PAD);
  }
  // Nur Stille erkannt (z. B. leise Aufnahme): lieber alles behalten
  return keep.length ? keep : [[0, duration]];
}

const FRAME = 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920';
const BLUR =
  'split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24[bg];' +
  '[b]scale=1080:1920:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2';
const ENCODE = [
  '-c:v',
  'libx264',
  '-preset',
  'veryfast',
  '-pix_fmt',
  'yuv420p',
  '-c:a',
  'aac',
  '-ar',
  '48000',
  '-ac',
  '2',
  '-b:a',
  '128k',
];

async function cut(clips) {
  if (!clips.length || !opt.out) fail(HELP);
  const out = resolve(opt.out);
  if (clips.some((c) => resolve(c) === out)) fail('Die Ausgabe darf keine Rohdatei überschreiben.');
  const dir = await mkdtemp(join(tmpdir(), 'clippilot-'));
  try {
    const parts = [];
    for (const [i, clip] of clips.entries()) {
      const file = resolve(clip);
      const { duration, audio } = await probe(file);
      const keep = !opt['keep-silence'] && audio && duration ? await speech(file, duration) : null;
      const when = keep?.map(([a, b]) => `between(t,${a.toFixed(3)},${b.toFixed(3)})`).join('+');
      const picture = [
        opt.fit === 'blur' ? BLUR : FRAME,
        'setsar=1',
        'fps=30',
        ...(when ? [`select='${when}'`, 'setpts=N/30/TB'] : []),
      ].join(',');
      const sound = when ? `aresample=48000,aselect='${when}',asetpts=N/SR/TB` : 'aresample=48000';
      const part = join(dir, `part${i}.mp4`);
      await ffmpeg([
        '-i',
        file,
        // Clips ohne Ton bekommen Stille, sonst passen die Teile nicht zusammen
        ...(audio ? [] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']),
        '-filter_complex',
        `[0:v]${picture}[v];[${audio ? '0:a' : '1:a'}]${sound}[a]`,
        '-map',
        '[v]',
        '-map',
        '[a]',
        ...(audio ? [] : ['-t', String(duration)]),
        ...ENCODE,
        '-crf',
        '20',
        part,
      ]);
      parts.push(`file 'part${i}.mp4'`);
    }
    await writeFile(join(dir, 'parts.txt'), parts.join('\n'));
    // Feste Namen im Arbeitsordner: der Untertitelfilter verträgt keine beliebigen Pfade
    if (opt.subs) await copyFile(resolve(opt.subs), join(dir, 'subs.srt'));
    const subs = opt.subs ? ['-vf', "subtitles=subs.srt:force_style='Fontsize=14,Bold=1,Outline=2,MarginV=70'"] : [];
    const join_ = ['-f', 'concat', '-safe', '0', '-i', 'parts.txt', ...subs, ...ENCODE, '-movflags', '+faststart'];
    await ffmpeg([...join_, '-crf', '23', out], dir);
    if ((await stat(out)).size > MAX_BYTES) {
      const { duration } = await probe(out);
      const rate = Math.floor((MAX_BYTES * 8 * 0.92) / duration - 128_000);
      await ffmpeg([...join_, '-b:v', String(rate), '-maxrate', String(rate), '-bufsize', String(rate * 2), out], dir);
      if ((await stat(out)).size > MAX_BYTES) fail('Das Video ist auch verkleinert über 50 MB. Bitte kürzen.');
    }
    const { duration } = await probe(out);
    console.log(JSON.stringify({ file: out, seconds: Math.round(duration), bytes: (await stat(out)).size }));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const base = () => (process.env.CLIPPILOT_URL || DEFAULT_URL).replace(/\/$/, '');

async function api(method, path, body, headers = {}) {
  const key = process.env.CLIPPILOT_API_KEY;
  if (!key) fail('CLIPPILOT_API_KEY fehlt (Schlüssel aus der App unter Profil → Agents).');
  const res = await fetch(`${base()}/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, ...(body && { 'Content-Type': 'application/json' }), ...headers },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) fail(JSON.stringify({ status: res.status, ...data }));
  return data;
}

async function post(file) {
  if (!opt.platform || (!file && !opt.video)) fail(HELP);
  const caption = opt['caption-file'] ? await readFile(opt['caption-file'], 'utf8') : (opt.caption ?? '');
  let videoId = opt.video;
  if (!videoId) {
    const data = await readFile(file);
    if (data.length > MAX_BYTES) fail('Das Video ist über 50 MB.');
    const slot = await api('POST', '/videos');
    const res = await fetch(slot.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: data });
    if (!res.ok) fail(`Hochladen fehlgeschlagen (${res.status}): ${await res.text()}`);
    videoId = slot.videoId;
    console.error(`Hochgeladen, videoId ${videoId}`);
  }
  const result = await api('POST', '/posts', {
    videoId,
    platform: opt.platform,
    caption: caption.trim(),
    title: opt.title ?? (file ? basename(file).replace(/\.[^.]+$/, '') : undefined),
    publishAt: opt.at,
    aiGenerated: Boolean(opt.ai),
    footage: opt.footage ?? [],
    brandId: opt.brand,
    accountId: opt.account,
    idempotencyKey: opt.key,
  });
  console.log(JSON.stringify(result));
}

const [command, ...rest] = positionals;
const print = async (promise) => console.log(JSON.stringify(await promise, null, 2));
const commands = {
  cut: () => cut(rest),
  post: () => post(rest[0]),
  accounts: () => print(api('GET', '/accounts')),
  posts: () => print(api('GET', '/posts')),
  footage: () => print(api('GET', '/footage')),
  ideas: () => print(api('GET', '/ideas/today')),
  status: () => print(api('GET', `/posts/${encodeURIComponent(rest[0] ?? fail(HELP))}`)),
  cancel: () => print(api('DELETE', `/posts/${encodeURIComponent(rest[0] ?? fail(HELP))}`)),
};
if (opt.help || !Object.hasOwn(commands, command ?? '')) {
  console.log(HELP);
  process.exit(opt.help ? 0 : 1);
}
commands[command]().catch((err) => fail(String(err.message ?? err)));
