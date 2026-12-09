#!/usr/bin/env python3
"""Record a real Xvfb/xterm session with ffmpeg; no credentials or browser profile."""
import os
import pathlib
import signal
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / 'demo/output'
OUT.mkdir(parents=True, exist_ok=True)
mode = 'final' if sys.argv[1:] == ['--live'] else 'first-cut'
if sys.argv[1:] not in ([], ['--live']):
    raise SystemExit('Usage: record-first-cut.py [--live]')
video = OUT / f'agent-spend-guard-{mode}.mp4'
processes = []
try:
    xvfb = subprocess.Popen(['Xvfb', '-displayfd', '1', '-screen', '0', '1280x720x24', '-nolisten', 'tcp'],
                            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    processes.append(xvfb)
    display = ':' + xvfb.stdout.readline().strip()
    if display == ':':
        raise RuntimeError('Xvfb did not allocate a display')
    env = dict(os.environ, DISPLAY=display)
    with (OUT / f'ffmpeg-{mode}.log').open('w') as log:
        recorder = subprocess.Popen(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'warning',
            '-f', 'x11grab', '-video_size', '1280x720', '-framerate', '15', '-i', display,
            '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
            '-movflags', '+faststart', str(video)], stdout=log, stderr=log)
        processes.append(recorder)
        terminal = subprocess.Popen(['xterm', '-geometry', '100x30+0+0', '-fa', 'DejaVu Sans Mono',
            '-fs', '15', '-bg', '#0b1220', '-fg', '#e6edf3', '-b', '20', '+sb',
            '-e', 'python3', str(ROOT / f'demo/present-{mode}.py')], env=env,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        processes.append(terminal)
        result = terminal.wait(timeout=175)
        recorder.send_signal(signal.SIGINT)
        recorder.wait(timeout=20)
        if result != 0 or recorder.returncode not in (0, 255) or not video.exists():
            raise RuntimeError('Recording failed; inspect demo/output/ffmpeg-first-cut.log')
    print(video)
finally:
    for process in reversed(processes):
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
