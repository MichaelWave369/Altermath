import unittest
from pathlib import Path
import model as m

class TransitionTests(unittest.TestCase):
    def setUp(self):
        self.raw=m.request(1,'relay','428',0,27,m.ANCHOR)
    def deny(self,raw,approvals=m.APPROVED):
        state=dict(m.GENESIS)
        with self.assertRaises(ValueError):
            m.transition(state,m.EMPTY,0,raw,approvals)
        self.assertEqual(state,m.GENESIS)
    def test_fixture(self):
        self.assertEqual(m.fixture(),Path(__file__).with_name('fixture.txt').read_bytes())
    def test_success(self):
        state,h,s=m.transition(m.GENESIS,m.EMPTY,0,self.raw)
        self.assertEqual(state,{'427':(0,6),'428':(1,27)})
        self.assertEqual(m.GENESIS['428'],(0,9))
        self.assertEqual(s,1)
        self.assertNotEqual(h,m.EMPTY)
    def test_wrong_actor_even_with_approval(self):
        raw=self.raw.replace(b'relay',b'ori')
        self.deny(raw,{m.digest(b'approval',raw)})
    def test_sibling_even_with_approval(self):
        raw=self.raw.replace(b'428',b'427',1)
        self.deny(raw,{m.digest(b'approval',raw)})
    def test_changed_value(self): self.deny(self.raw.replace(b'|27|',b'|28|'))
    def test_no_approval(self): self.deny(self.raw,set())
    def test_stale_version(self):
        raw=self.raw.replace(b'|0|27|',b'|1|27|')
        self.deny(raw,{m.digest(b'approval',raw)})
    def test_stale_anchor(self): self.deny(self.raw[:-64]+b'0'*64)
    def test_future_seq(self): self.deny(self.raw.replace(b'|1|1|',b'|2|1|'))
    def test_epoch(self): self.deny(self.raw.replace(b'|1|1|',b'|1|2|'))
    def test_noncanonical(self):
        for raw in [self.raw+b'\n',self.raw+b'|extra',self.raw.replace(b'|27|',b'|027|'),self.raw.replace(b'428',b'429',1),self.raw.replace(b'|27|',b'|-1|'),b'\xff',b'x'*4097]:
            with self.subTest(raw=raw[:100]): self.deny(raw)
    def test_replay(self):
        state,h,s=m.transition(m.GENESIS,m.EMPTY,0,self.raw)
        before=dict(state)
        with self.assertRaises(ValueError): m.transition(state,h,s,self.raw)
        self.assertEqual(state,before)

if __name__=='__main__': unittest.main()
