"""Explicit local integration tests: python -I tests/phi-logos-pec-test.py --equivalence-root PATH"""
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
spec=importlib.util.spec_from_file_location("logos_pec_adapter", ROOT/"scripts/phi-logos-pec.py")
adapter=importlib.util.module_from_spec(spec)
spec.loader.exec_module(adapter)
peer=None

class Integration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.claims=json.loads(subprocess.check_output(["node","scripts/phi-logos-pec-fixture.mjs","--all"],cwd=ROOT))
        cls.context=adapter.pinned_equivalence(peer)
        cls.wire,issue,verify=cls.context.__enter__()
        cls.issue=staticmethod(issue)
        cls.verify=staticmethod(verify)
    @classmethod
    def tearDownClass(cls):
        cls.context.__exit__(None,None,None)

    def bundle(self,claim):
        return adapter.issue_bundle(claim,self.wire,self.issue)
    def replay(self,bundle):
        return adapter.replay_bundle(bundle,self.wire,self.verify)["pec_replay"]
    def test_real_native_pec_for_each_gear_and_chain(self):
        self.assertEqual(len(self.claims),10)
        for claim in self.claims:
            self.assertEqual(adapter.oracle(claim["packet"],claim["gears"]),claim["reported"])
            bundle=self.bundle(claim)
            self.assertEqual(bundle["certificate"]["schema"],"phiequivalence.pec.v1")
            first=self.replay(bundle)
            self.assertEqual(first["verification"],"CHECKED")
            self.assertEqual(first["verdict"],"ESTABLISHED_IN_SCOPE")
            self.assertEqual(first["authority"],"none")
            self.assertEqual(self.wire.canonical(bundle),self.wire.canonical(self.bundle(claim)))
    def test_full_r06_census_against_python_oracle(self):
        # Generate actual R06 outputs on public synthetic finite domain; no expected values in producer.
        js="""
import {runLogosABL} from './src/phi-logos-abl.mjs';
const b=(n,w=4)=>n.toString(2).padStart(w,'0');
const rows=[];
function run(packet,gear) {
 const result=runLogosABL({program:'OBSERVE packet\\nGEAR '+gear+'\\nEXECUTE\\nRETURN',
   pockets:{root:{fields:{packet},links:[]}},grants:{root:{observe:['packet'],gear:[gear],execute:[gear]}}});
 rows.push([packet,gear,result.resultType,result.result]);
}
for(let f=0;f<16;f++){
 for(let r=0;r<4;r++)run(b(f)+b(r,2),'logos-evaluate');
 for(let flag=0;flag<16;flag++)run(b(f)+b(flag),'logos-npn');
 for(let g=0;g<16;g++)for(let h=0;h<16;h++)run(b(f)+b(g)+b(h),'logos-compose');
 for(const gear of ['logos-complement','logos-mean','logos-pocket-encode'])run(b(f),gear);
}
for(let index=0;index<9;index++)if(index!==4)for(let inv=0;inv<2;inv++)run(b(index)+inv,'logos-pocket-decode');
for(let n=0;n<8;n++)run(b(n,3),'logos-toffoli');
console.log(JSON.stringify(rows));
"""
        rows=json.loads(subprocess.check_output(["node","--input-type=module","-e",js],cwd=ROOT))
        self.assertEqual(len(rows),4488)
        for packet,gear,kind,result in rows:
            self.assertEqual(adapter.oracle(packet,[gear]),{"type":kind,"value":result})
    def test_false_report_is_checked_refutation_not_success(self):
        claim=copy.deepcopy(self.claims[0]);claim["reported"]["value"]="1001"
        result=self.replay(self.bundle(claim))
        self.assertEqual((result["verification"],result["verdict"]),("CHECKED","REFUTED_IN_SCOPE"))
    def test_tampered_evidence_even_if_rehashed_is_rejected(self):
        b=self.bundle(self.claims[0])
        cert=b["certificate"];cert["evidence"]["verdict"]="REFUTED_IN_SCOPE"
        cert["sha256"]=self.wire.digest({k:v for k,v in cert.items() if k!="sha256"})
        self.assertEqual(self.replay(b)["verification"],"REJECTED")
    def test_valid_unrelated_certificate_cannot_replace_bound_request(self):
        b=self.bundle(self.claims[0]);other=self.bundle(self.claims[2])
        self.assertEqual(self.replay(other)["verification"],"CHECKED")
        b["certificate"]=other["certificate"]
        with self.assertRaisesRegex(ValueError,"not bound"):self.replay(b)
    def test_mutated_claim_source_input_chain_or_receipt_reference_refuses(self):
        for key,val in [("packet","000101100001"),("gears",["logos-compose"]),("receipt_head","a"*64)]:
            b=self.bundle(self.claims[0]);b["claim"]=copy.deepcopy(b["claim"]);b["claim"][key]=val
            with self.assertRaises(ValueError):self.replay(b)
        for key,val in [("authority","execute"),("source_commit","deadbeef"),("scope","PRIVATE")]:
            claim=copy.deepcopy(self.claims[0]);claim[key]=val
            with self.assertRaises(ValueError):self.bundle(claim)
    def test_malformed_or_unsupported_packet_and_chain(self):
        for packet,gears in [("0001\n",["logos-mean"]),("01000",["logos-pocket-decode"]),
                             ("0001",["logos-mean","logos-complement"]),("0",["arbitrary-code"]),
                             ("0001",["logos-complement"]*17)]:
            with self.assertRaises(ValueError):adapter.oracle(packet,gears)
        claim=copy.deepcopy(self.claims[5]);claim["reported"]["value"]=True
        with self.assertRaises(ValueError):self.bundle(claim)
        with self.assertRaises(ValueError):self.wire.loads(b'{"x":1,"x":2}')
    def test_cli_refutation_and_pin_mismatch(self):
        with tempfile.TemporaryDirectory() as temp:
            temp=Path(temp)
            claim=copy.deepcopy(self.claims[0]);claim["reported"]["value"]="1001"
            fixture=temp/"bundle.json";fixture.write_bytes(self.wire.canonical(self.bundle(claim)))
            command=[sys.executable,"-I",str(ROOT/"scripts/phi-logos-pec.py"),"verify",str(fixture),"--equivalence-root"]
            run=subprocess.run(command+[str(peer)],capture_output=True)
            self.assertEqual(run.returncode,3,run.stderr)
            self.assertEqual(json.loads(run.stdout)["pec_replay"]["verdict"],"REFUTED_IN_SCOPE")
            bad=temp/"bad"; package=bad/"phiequivalence";package.mkdir(parents=True)
            for name in adapter.MODULES:
                shutil.copyfile(peer/"phiequivalence"/name,package/name)
            with (package/"verify.py").open("ab") as f:f.write(b"\n# changed")
            run=subprocess.run(command+[str(bad)],capture_output=True)
            self.assertEqual(run.returncode,2)
            self.assertIn(b"pin mismatch",run.stderr)
            self.assertEqual(run.stdout,b"")

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--equivalence-root",required=True,type=Path)
    args,rest=p.parse_known_args();peer=args.equivalence_root.resolve()
    unittest.main(argv=[sys.argv[0],*rest],verbosity=2)
