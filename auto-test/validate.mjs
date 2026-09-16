import {readFileSync, readdirSync, statSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const assert = (condition, message) => { if (!condition) throw new Error(message); };
export function parseSrt(text) {
  const blocks = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim().split(/\n[ \t]*\n/);
  const stamp = '(\\d{2,}):([0-5]\\d):([0-5]\\d),(\\d{3})';
  const pattern = new RegExp(`^${stamp} --> ${stamp}$`);
  const ms = p => ((Number(p[0]) * 60 + Number(p[1])) * 60 + Number(p[2])) * 1000 + Number(p[3]);
  let previousEnd = -1;
  return blocks.map((block, index) => {
    const lines = block.split('\n');
    const match = lines[1]?.trim().match(pattern);
    assert(/^\d+$/.test(lines[0]) && match && lines.slice(2).join('').trim(), `Invalid SRT cue ${index + 1}`);
    const startMs = ms(match.slice(1, 5));
    const endMs = ms(match.slice(5, 9));
    assert(startMs >= previousEnd && endMs > startMs, `Overlapping, unordered or empty SRT cue ${index + 1}`);
    previousEnd = endMs;
    return {startMs, endMs};
  });
}

export function validateTimeline(cues, scenes) {
  assert(Array.isArray(scenes) && scenes.length > 0, 'scenes.json must be a nonempty array');
  let next = cues[0].startMs;
  scenes.forEach((scene, index) => {
    assert(scene.id === `scene-${String(index + 1).padStart(3, '0')}`, 'Scene IDs must be consecutive from scene-001');
    assert(Number.isSafeInteger(scene.startMs) && Number.isSafeInteger(scene.endMs), `${scene.id}: timestamps must be integer milliseconds`);
    assert(scene.startMs === next && scene.endMs > scene.startMs, `${scene.id}: timeline gap, overlap or empty interval`);
    next = scene.endMs;
  });
  assert(next === cues.at(-1).endMs, 'Scene timeline does not cover the SRT span');
}

function probe(file, expectedSeconds) {
  assert(statSync(file).size > 0, `Empty video: ${file}`);
  const data = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], {encoding: 'utf8'}));
  const videos = data.streams.filter(s => s.codec_type === 'video');
  assert(videos.length === 1, `${file}: expected one video stream`);
  const video = videos[0];
  const [num, den] = video.avg_frame_rate.split('/').map(Number);
  assert(video.width === 1080 && video.height === 1440, `${file}: expected 1080x1440`);
  assert(Number.isFinite(num / den) && Math.abs(num / den - 30) <= 0.2, `${file}: expected 30fps`);
  assert(!data.streams.some(s => s.codec_type === 'audio'), `${file}: expected no audio`);
  // Allow two frames for quantization, including the final concatenated output.
  const duration = Number(data.format.duration);
  assert(Number.isFinite(duration) && Math.abs(duration - expectedSeconds) <= 2 / 30 + 0.001, `${file}: duration ${duration}, expected ${expectedSeconds}`);
  return duration;
}

export function validate(root) {
  const cues = parseSrt(readFileSync(join(root, 'transcription.srt'), 'utf8'));
  const ids = readdirSync(join(root, 'scenes'), {withFileTypes: true}).filter(d => d.isDirectory() && d.name.startsWith('scene-')).map(d => d.name).sort();
  let scenes;
  try { scenes = JSON.parse(readFileSync(join(root, 'scenes.json'), 'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    assert(ids.length === 1 && ids[0] === 'scene-001', 'Multi-scene validation requires scenes.json');
    scenes = [{id: 'scene-001', startMs: cues[0].startMs, endMs: cues.at(-1).endMs}];
  }
  validateTimeline(cues, scenes);
  assert(JSON.stringify(ids) === JSON.stringify(scenes.map(s => s.id).sort()), 'Scene directories do not match scenes.json');
  let sum = 0;
  for (const scene of scenes) {
    const dir = join(root, 'scenes', scene.id);
    const log = readFileSync(join(dir, `claude-${scene.id}.user.log`), 'utf8');
    for (const message of ['需求理解和素材检查已完成', '开始联网搜索', '代码已完成，开始渲染', `视频已渲染完成：${scene.id}.mp4`]) {
      assert(log.includes(message), `${scene.id}: missing progress message: ${message}`);
    }
    sum += probe(join(dir, `${scene.id}.mp4`), (scene.endMs - scene.startMs) / 1000);
  }
  const span = (cues.at(-1).endMs - cues[0].startMs) / 1000;
  const final = probe(join(root, 'final.mp4'), span);
  assert(Math.abs(sum - final) <= 2 / 30 + 0.001, 'Final duration differs from scene duration sum');
  console.log(`auto-test PASS: ${scenes.length} scene(s), ${span}s, 1080x1440, 30fps, silent, stage messages complete.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { validate(resolve(process.argv[2] || '.')); }
  catch (error) { console.error(`auto-test FAIL: ${error.message}`); process.exitCode = 1; }
}
