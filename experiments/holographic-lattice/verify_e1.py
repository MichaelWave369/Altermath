"""Reproduce the frozen E1 fixture; not an independent crypto verifier."""
from hashlib import sha256
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent / "e1"
SOURCE = ROOT / "phi_lattice_e1.py"
REPORT = ROOT / "phi_lattice_e1_results.json"
EXPECTED = {
    SOURCE: "a22235755b9d7403df464308f2319fb28b435e054ac3cf7d4308e4cb3ce49b90",
    REPORT: "e0f3343f0f7dc5117250c576d4e0769f90aa16b326636833f2fd81335c172ccc",
}

def main():
    for path, expected in EXPECTED.items():
        if sha256(path.read_bytes()).hexdigest() != expected:
            raise SystemExit(f"Frozen artifact digest mismatch: {path.name}")
    expected_bytes = REPORT.read_bytes()
    for run in range(1, 3):
        actual = subprocess.run(
            [sys.executable, "-I", str(SOURCE)],
            capture_output=True, check=True, timeout=120,
        ).stdout
        if actual != expected_bytes:
            raise SystemExit(f"Run {run}: byte mismatch")
    print("E1: frozen digests match; two byte-identical reproductions.")

if __name__ == "__main__":
    main()
