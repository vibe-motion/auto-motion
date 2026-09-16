import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync, cpSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync, spawnSync} from 'node:child_process';
import {parseSrt, validateTimeline, validate} from './validate.mjs';

const srt = '\uFEFF1\r\n00:00:02,100 --> 00:00:02,333\r\nFirst\r\nline\r\n\r\n2\r\n00:00:02,700 --> 00:00:03,100\r\nSecond\r\n';
const scenes = [{id: 'scene-001', startMs: 2100, endMs: 2600}, {id: 'scene-002', startMs: 2600, endMs: 3100}];
test('SRT preserves milliseconds, nonzero start, gaps, BOM, CRLF and multiline text', () => {
  assert.deepEqual(parseSrt(srt), [{startMs: 2100, endMs: 2333}, {startMs: 2700, endMs: 3100}]);
  validateTimeline(parseSrt(srt), scenes);
});
test('invalid SRT and incomplete scene timelines fail', () => {
  for (const text of ['', '1\ninvalid\ntext', srt.replace('02,700', '02,200'), srt.replace('03,100', '02,600')]) assert.throws(() => parseSrt(text));
  for (const plan of [[], scenes.slice(0, 1), [scenes[0], {...scenes[1], startMs: 2601}], [scenes[0], {...scenes[1], startMs: 2599}], [{...scenes[0], id: 'scene-002'}, scenes[1]], [{...scenes[0], startMs: 2100.5}, scenes[1]]]) assert.throws(() => validateTimeline(parseSrt(srt), plan));
});

test('real FFmpeg fixtures validate both scenes, final output and legacy single-scene mode', () => {
  for (const tool of ['ffmpeg', 'ffprobe']) assert.equal(spawnSync(tool, ['-version']).status, 0, `${tool} required`);
  const root = mkdtempSync(join(tmpdir(), 'auto-motion-validation-'));
  const video = (file, duration, size = '1080x1440', fps = 30, audio = false) => {
    const args = ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=teal:s=${size}:r=${fps}`];
    if (audio) args.push('-f', 'lavfi', '-i', 'anullsrc');
    execFileSync('ffmpeg', [...args, '-t', String(duration), '-c:v', 'libx264', '-preset', 'ultrafast', '-threads', '1', '-pix_fmt', 'yuv420p', file]);
  };
  const logs = id => `需求理解和素材检查已完成\n开始联网搜索\n代码已完成，开始渲染\n视频已渲染完成：${id}.mp4`;
  try {
    writeFileSync(join(root, 'transcription.srt'), srt);
    writeFileSync(join(root, 'scenes.json'), JSON.stringify(scenes));
    for (const scene of scenes) {
      const dir = join(root, 'scenes', scene.id);
      mkdirSync(dir, {recursive: true});
      writeFileSync(join(dir, `claude-${scene.id}.user.log`), logs(scene.id));
      video(join(dir, `${scene.id}.mp4`), 0.5);
    }
    const final = join(root, 'final.mp4');
    const second = join(root, 'scenes/scene-002/scene-002.mp4');
    video(final, 1);
    validate(root);
    rmSync(second);
    assert.throws(() => validate(root), /ENOENT/);
    for (const [duration, size, fps, audio, expected] of [[0.8, '1080x1440', 30, false, /duration/], [0.5, '320x240', 30, false, /1080x1440/], [0.5, '1080x1440', 24, false, /30fps/], [0.5, '1080x1440', 30, true, /no audio/]]) {
      video(second, duration, size, fps, audio);
      assert.throws(() => validate(root), expected);
    }
    video(second, 0.5);
    video(final, 0.5);
    assert.throws(() => validate(root), /duration/);
    video(final, 1);
    const log = join(root, 'scenes/scene-002/claude-scene-002.user.log');
    writeFileSync(log, 'incomplete');
    assert.throws(() => validate(root), /missing progress/);
    writeFileSync(log, logs('scene-002'));
    rmSync(join(root, 'scenes.json'));
    assert.throws(() => validate(root), /requires scenes.json/);
    rmSync(join(root, 'scenes/scene-002'), {recursive: true});
    cpSync(final, join(root, 'scenes/scene-001/scene-001.mp4'));
    validate(root);
    writeFileSync(join(root, 'scenes.json'), '{');
    assert.throws(() => validate(root), SyntaxError);
  } finally { rmSync(root, {recursive: true, force: true}); }
});
