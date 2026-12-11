"""Run the same dependency-free site checks locally and in GitHub Actions."""

from pathlib import Path
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[1]


def run(*args):
    result = subprocess.run(args, cwd=ROOT)
    if result.returncode:
        raise SystemExit(result.returncode)


def main():
    run("git", "diff", "--check", "HEAD")
    paths = subprocess.check_output(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard",
         "--", "preview", "research"],
        cwd=ROOT,
    ).decode("utf-8")
    print("Checking source syntax", flush=True)
    for name in paths.split("\0"):
        source = ROOT / name
        if not source.is_file():
            continue
        if source.suffix == ".py":
            compile(source.read_bytes(), name, "exec")
        elif source.suffix in {".js", ".cjs", ".mjs"}:
            run("node", "--check", name)

    print("Running Python and JavaScript tests", flush=True)
    run(sys.executable, "-B", "-m", "unittest", "discover", "-s", "research", "-p", "test_*.py")
    tests = sorted(path.relative_to(ROOT) for path in (ROOT / "research").glob("test_*.cjs"))
    run("node", "--test", *tests)


if __name__ == "__main__":
    main()
