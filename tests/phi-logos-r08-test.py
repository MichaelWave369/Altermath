"""Explicit integration: run with the three exact peer roots."""
import argparse
import copy
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("logos_r08",ROOT/"scripts/phi-logos-r08.py")
r08=importlib.util.module_from_spec(spec);spec.loader.exec_module(r08)
roots=None

class Integration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw=r08.execute(*roots)
        cls.receipt=json.loads(cls.raw)

    def test_real_four_repo_chain(self):
        d=self.receipt
        self.assertEqual(len(d["formation"]["states"]),4)
        self.assertEqual([(e["before"],e["after"]) for e in d["formation"]["transitions"]],[(6,9),(3,6),(9,6)])
        for c in d["certificates"]:
            self.assertEqual(c["replay"]["pec_replay"]["verdict"],"ESTABLISHED_IN_SCOPE")
            self.assertEqual(c["replay"]["pec_replay"]["verification"],"CHECKED")
        self.assertTrue(d["memory"]["native_integrity"]["ok"])
        self.assertEqual(d["memory"]["native_integrity"]["events"],18)
        self.assertEqual([r["status"] for r in d["memory"]["records"]],["active","retired","retired","retired","active"])
        self.assertEqual([r["stages"] for r in d["memory"]["records"]],
          [["ENTER","BIRTH","TRANSFER","LOOP"]]+[["ENTER","BIRTH","RENEW","DEATH"]]*3+[["ENTER","BIRTH"]])
        self.assertTrue(d["memory"]["duplicate_refused"])
        self.assertEqual(d["memory"]["records"][0]["fingerprint"],d["memory"]["records"][1]["fingerprint"])

    def test_exact_raster_and_returned_leaf(self):
        states=self.receipt["formation"]["states"]
        for s in states:self.assertEqual(r08.restore(s["packet"]),s["raster"])
        self.assertEqual(len(states[0]["raster"]),81)
        transitions=self.receipt["formation"]["transitions"]
        first=transitions[0]["index"]
        self.assertEqual(states[-1]["raster"][first],states[0]["raster"][first])
        diffs=[i for i,(a,b) in enumerate(zip(states[0]["raster"],states[-1]["raster"])) if a!=b]
        self.assertEqual(diffs,[0])

    def test_normalized_receipt_repeat(self):
        self.assertEqual(r08.execute(*roots),self.raw)

    def test_corrupt_residual_wrong_address_or_unrelated_claim_refused(self):
        baseline=self.receipt["formation"]
        with r08.pec.pinned_equivalence(roots[2]) as (wire,issue,verify):
            for change in ("residual","address","claim","reported","cell","mean"):
                d=copy.deepcopy(baseline)
                if change=="residual":d["states"][1]["packet"]["pockets"][0][0]="0"
                elif change=="address":d["transitions"][0]["index"]=0
                elif change=="claim":d["transitions"][0]["claim"]=copy.deepcopy(d["transitions"][1]["claim"])
                elif change=="reported":d["transitions"][0]["claim"]["reported"]["value"]="0000"
                elif change=="cell":d["states"][2]["raster"][4]^=1
                else:d["states"][0]["packet"]["common"]="0"
                with self.subTest(change=change),self.assertRaises(ValueError):
                    r08.validate_formation(d,wire,issue,verify)

    def test_memory_source_tamper_refused(self):
        with tempfile.TemporaryDirectory() as temp:
            p=Path(temp)/"src"/"phimemory9";p.mkdir(parents=True)
            for n in r08.MEM_MODULES:shutil.copyfile(roots[1]/"src"/"phimemory9"/n,p/n)
            with (p/"core.py").open("ab") as f:f.write(b"\n# changed")
            with self.assertRaisesRegex(ValueError,"pin mismatch"):
                with r08.pinned_memory(Path(temp)):self.fail("changed peer imported")

    def test_infinitum_source_tamper_refused(self):
        with tempfile.TemporaryDirectory() as temp:
            p=Path(temp)/"src"/"first-machine";p.mkdir(parents=True)
            for n in ("pockets.js","contracts.js"):shutil.copyfile(roots[0]/"src"/"first-machine"/n,p/n)
            with (p/"pockets.js").open("ab") as f:f.write(b"\n// changed")
            proc=subprocess.run(["node",str(ROOT/"scripts/phi-logos-r08-formation.mjs"),"--infinitum-root",temp],capture_output=True)
            self.assertNotEqual(proc.returncode,0);self.assertIn(b"pin mismatch",proc.stderr);self.assertEqual(proc.stdout,b"")

if __name__=="__main__":
    p=argparse.ArgumentParser()
    for n in ("infinitum","memory","equivalence"):p.add_argument("--"+n+"-root",required=True,type=Path)
    a,rest=p.parse_known_args();roots=tuple(getattr(a,n+"_root").resolve() for n in ("infinitum","memory","equivalence"))
    unittest.main(argv=[sys.argv[0],*rest],verbosity=2)
