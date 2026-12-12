"""올리지 않는 자료(.gitignore 에 걸리거나 아직 git 에 없는 파일)를 구글 드라이브 폴더로 복사한다 — 2026-12-11 대표.

  python tools/backup/pack_private.py          새로 생겼거나 바뀐 파일만 복사
  python tools/backup/pack_private.py --dry    무엇을 복사할지만 보여 줌

- 받는 곳: 데스크톱용 Google Drive 가 만든 드라이브(G: 등) 안의 폴더. 경로는 `.private-backup/dest.txt` 한 줄
  (저장소에 올리지 않는 파일 — 없으면 멈춘다). 실제로 드라이브에 올리는 것은 Google Drive 프로그램이 한다.
- 폴더 모양 그대로 복사한다. 노트북에서 지운 파일은 드라이브에서 지우지 않는다(실수로 지운 것을 되찾을 수 있게).
- Claude 의 메모 폴더(`~/.claude/projects/…/memory`)도 `resources/private/claude_memory/` 로 복사해 함께 보낸다
- 넣지 않는 것: 서명 열쇠(android/) · ios/ · node_modules · 빌드 산출물 · .claude/
- 매일 실행: 윈도우 작업 스케줄러의 'knitup-private-backup'(이 PC 에만 있음). 기록은 `.private-backup/last.log`
"""
import io, os, shutil, subprocess, sys, time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
STAGE = os.path.join(ROOT, ".private-backup")
SKIP = (".private-backup/", "node_modules/", "android/", "ios/", ".claude/", "_shots/", "plugins/", ".git/")
SKIP_PART = ("/build/", "/__pycache__/", "/node_modules/")


def files():
    out = set()
    for extra in (["--ignored"], []):
        r = subprocess.run(["git", "-c", "core.quotepath=false", "ls-files", "--others", "--exclude-standard", "-z"] + extra,
                           cwd=ROOT, capture_output=True)
        out.update(p for p in r.stdout.decode("utf-8", "replace").split("\0") if p)
    return [p for p in sorted(out)
            if not p.startswith(SKIP) and not any(s in "/" + p for s in SKIP_PART) and os.path.isfile(os.path.join(ROOT, p))]


def main():
    dry = "--dry" in sys.argv
    os.makedirs(STAGE, exist_ok=True)
    log = io.open(os.path.join(STAGE, "last.log"), "w", encoding="utf-8")

    def say(s):
        log.write(s + "\n"); log.flush()
        try:
            print(s)
        except Exception:
            pass

    try:
        dest = io.open(os.path.join(STAGE, "dest.txt"), encoding="utf-8").read().strip()
    except OSError:
        say("FAIL: .private-backup/dest.txt 가 없어요(받는 폴더 경로 한 줄)"); return 2
    if not os.path.isdir(dest):
        say("FAIL: 받는 폴더가 안 보여요 — Google Drive 프로그램이 켜져 있는지 확인: " + dest); return 2

    # Claude 의 메모(노트북의 다른 폴더에만 있음 — 공개 못 하는 것 포함)를 올리지 않는 폴더로 먼저 복사해 함께 보낸다
    mem = os.path.join(os.path.expanduser("~"), ".claude", "projects", "C--Users-yesbe-OneDrive-Documents-Claude-Projects-knit-neighbors", "memory")
    if os.path.isdir(mem) and not dry:
        keep = os.path.join(ROOT, "resources", "private", "claude_memory")
        os.makedirs(keep, exist_ok=True)
        for f in os.listdir(mem):
            if f.endswith(".md"):
                try:
                    shutil.copy2(os.path.join(mem, f), os.path.join(keep, f))
                except Exception as e:
                    say("ERR memo %s: %s" % (f, str(e)[:80]))

    n = size = bad = 0
    ps = files()
    for p in ps:
        src = os.path.join(ROOT, p); dst = os.path.join(dest, p.replace("/", os.sep))
        try:
            s = os.stat(src)
            if os.path.exists(dst):
                d = os.stat(dst)
                if d.st_size == s.st_size and abs(d.st_mtime - s.st_mtime) < 3:
                    continue
            n += 1; size += s.st_size
            if not dry:
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copy2(src, dst)
        except Exception as e:
            bad += 1; say("ERR %s: %s" % (p, str(e)[:120]))
    say("%s %s — 전체 %d개 가운데 %d개(%.1f MB) %s, 실패 %d" % ("DRY" if dry else "OK", time.strftime("%Y-%m-%d %H:%M"), len(ps), n, size / 1e6, "복사할 것" if dry else "복사", bad))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
