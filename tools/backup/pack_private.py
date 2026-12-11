"""올리지 않는 자료(.gitignore 에 걸리거나 아직 git 에 없는 파일)를 묶음별 zip 으로 만든다 — 2026-12-11 대표.

  python tools/backup/pack_private.py            바뀐 묶음만 zip 으로 만들고, 올릴 것 목록을 출력
  python tools/backup/pack_private.py --done <zip 이름> [...]   올린 묶음을 '올림'으로 표시(zip 은 지움)
  python tools/backup/pack_private.py --list     아직 안 올린 zip 목록만 출력

zip 과 상태 파일은 프로젝트 안 `.private-backup/`(.gitignore)에 둔다. 구글 드라이브로 올리는 것은 Claude 앱의 예약 작업이 한다
(이 스크립트는 인터넷에 아무것도 보내지 않는다). 서명 열쇠(android/)·빌드 산출물·node_modules 는 넣지 않는다.
"""
import hashlib, io, json, os, subprocess, sys, time, zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
STAGE = os.environ.get("KN_PRIVATE_STAGE", os.path.join(ROOT, ".private-backup"))   # 프로젝트 폴더 안이어야 Claude 앱이 드라이브로 올릴 수 있다(.gitignore)
STATE = os.path.join(STAGE, "state.json")
SKIP = (".private-backup/", "node_modules/", "android/", "ios/", ".claude/", "_shots/", "plugins/", ".git/")
SKIP_PART = ("/build/", "/__pycache__/", "/node_modules/")
MAX_ZIP = 180 * 1024 * 1024   # 한 zip 이 이보다 커지면 나눔


def files():
    out = set()
    for extra in (["--ignored"], []):
        r = subprocess.run(["git", "-c", "core.quotepath=false", "ls-files", "--others", "--exclude-standard", "-z"] + extra,
                           cwd=ROOT, capture_output=True)
        out.update(p for p in r.stdout.decode("utf-8", "replace").split("\0") if p)
    keep = []
    for p in sorted(out):
        if p.startswith(SKIP) or any(s in "/" + p for s in SKIP_PART):
            continue
        fp = os.path.join(ROOT, p)
        if os.path.isfile(fp):
            keep.append(p)
    return keep


def group_of(p):
    parts = p.split("/")
    if len(parts) >= 4:   # resources/yarn/lala/…  →  resources__yarn__lala
        return "__".join(parts[:3])
    if len(parts) == 3:
        return "__".join(parts[:2]) + "___files"
    return "_root_files"


def load():
    try:
        return json.load(io.open(STATE, encoding="utf-8"))
    except Exception:
        return {"groups": {}, "pending": {}}


def save(st):
    os.makedirs(STAGE, exist_ok=True)
    io.open(STATE, "w", encoding="utf-8").write(json.dumps(st, ensure_ascii=False, indent=1))


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def show(st):
    pend = st.get("pending", {})
    print(json.dumps({"stage": STAGE.replace("\\", "/"),
                      "pending": [{"name": n, "sha256": v["sha256"], "mb": round(v["size"] / 1e6, 1),
                                   "ref": "sha256:%s:%s/%s" % (v["sha256"], STAGE.replace("\\", "/"), n)} for n, v in sorted(pend.items())]},
                     ensure_ascii=False, indent=1))


def main():
    st = load()
    if "--done" in sys.argv:
        for n in sys.argv[sys.argv.index("--done") + 1:]:
            v = st["pending"].pop(n, None)
            if v:
                st["groups"][v["group"]] = {"sig": v["sig"], "uploaded": time.strftime("%Y-%m-%d"), "zip": n}
                try:
                    os.remove(os.path.join(STAGE, n))
                except OSError:
                    pass
        save(st)
        return show(st)
    if "--list" in sys.argv:
        return show(st)

    os.makedirs(STAGE, exist_ok=True)
    groups = {}
    for p in files():
        groups.setdefault(group_of(p), []).append(p)
    day = time.strftime("%Y%m%d")
    for g, ps in sorted(groups.items()):
        h = hashlib.sha256()
        for p in ps:
            s = os.stat(os.path.join(ROOT, p))
            h.update(("%s|%d|%d\n" % (p, s.st_size, int(s.st_mtime))).encode("utf-8"))
        sig = h.hexdigest()
        if st["groups"].get(g, {}).get("sig") == sig:
            continue                                   # 이미 올린 그대로
        if any(v["group"] == g and v["sig"] == sig for v in st["pending"].values()):
            continue                                   # 만들어 두고 아직 못 올림
        for n in [n for n, v in st["pending"].items() if v["group"] == g]:   # 옛 대기분은 버림
            st["pending"].pop(n)
            try:
                os.remove(os.path.join(STAGE, n))
            except OSError:
                pass
        # 큰 묶음은 여러 zip 으로
        chunks, cur, size = [], [], 0
        for p in ps:
            s = os.path.getsize(os.path.join(ROOT, p))
            if cur and size + s > MAX_ZIP:
                chunks.append(cur); cur, size = [], 0
            cur.append(p); size += s
        if cur:
            chunks.append(cur)
        for i, ch in enumerate(chunks):
            name = "%s__%s%s.zip" % (g, day, "" if len(chunks) == 1 else "_%d" % (i + 1))
            zp = os.path.join(STAGE, name)
            with zipfile.ZipFile(zp, "w", zipfile.ZIP_STORED if g.startswith("resources__ads") else zipfile.ZIP_DEFLATED) as z:
                for p in ch:
                    z.write(os.path.join(ROOT, p), p)
            st["pending"][name] = {"group": g, "sig": sig, "sha256": sha256(zp), "size": os.path.getsize(zp)}
    save(st)
    show(st)


if __name__ == "__main__":
    main()
