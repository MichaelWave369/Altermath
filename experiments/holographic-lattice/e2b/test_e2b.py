from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

import journal as j
import model as m

ROWS = m.fixture()
GENESIS = m.GENESIS


def floor(state):
    return state.seq, state.checkpoint()


class E2B(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / 'lab.db'
        j.initialize(self.path)

    def advance(self, count):
        state = GENESIS
        for raw, _, expected in ROWS[:count]:
            state = j.append(self.path, raw, floor(state))
            self.assertEqual(state, expected)
            self.assertEqual(j.recover(self.path, floor(state)), state)
        return state

    def test_roots_and_policy_rotation(self):
        s1, s2, s3, s4 = [r[2] for r in ROWS]
        self.assertEqual(s1.pockets, (('427',0,6), ('428',1,27), ('430',0,12)))
        self.assertEqual(s2.roots()[1], s1.roots()[1])
        self.assertEqual(s2.roots()[0], s3.roots()[0])
        self.assertNotEqual(s2.roots()[1], s3.roots()[1])
        self.assertNotEqual(s2.history, s3.history)
        self.assertEqual(s4.pockets, (('427',1,18), ('428',2,81), ('430',0,12)))
        self.assertEqual(self.advance(4), s4)
        self.assertEqual(j.recover(self.path, floor(s2)), s4)

    def test_refusals_even_with_synthetic_approval(self):
        s2, s3, s4 = [r[2] for r in ROWS[1:]]
        cases = [
            (GENESIS, m.request(GENESIS,'relay','set','427',0,5), 'authority'),
            (GENESIS, m.request(GENESIS,'relay','set','430',0,5), 'authority'),
            (GENESIS, m.request(GENESIS,'ori','rotate','-',1,2), 'rotation'),
            (GENESIS, m.request(GENESIS,'relay','set','428',1,5), 'version'),
            (s3, m.request(s3,'relay','set','428',1,5), 'authority'),
            (s3, m.request(s3,'admin','rotate','-',2,3), 'unknown next policy'),
            (s3, m.request(s3,'ori','set','428',1,5).replace(b'|2|ori',b'|1|ori'), 'epoch'),
            (s2, ROWS[0][0], 'stale'),
            (s4, m.request(s4,'ori','set','428',2,5).replace(b'|5|',b'|05|',1), 'encoding'),
            (GENESIS, ROWS[0][0]+b'\n', 'encoding'),
            (GENESIS, b'x'*257, 'size'),
        ]
        for state, raw, error in cases:
            with self.subTest(raw=raw):
                with self.assertRaisesRegex(ValueError, error):
                    m.transition(state,raw,{m.digest('approval',raw)})

    def test_approval_and_bounds(self):
        raw = m.request(GENESIS,'relay','set','428',0,28)
        with self.assertRaisesRegex(ValueError,'approval'):
            j.append(self.path,raw,floor(GENESIS))
        self.assertEqual(j.recover(self.path,floor(GENESIS)),GENESIS)
        for state, error in [
            (replace(GENESIS,seq=m.MAX_EVENTS),'sequence exhausted'),
            (replace(GENESIS,pockets=(('427',0,6),('428',9999,9),('430',0,12))),'version'),
        ]:
            raw = m.request(state,'relay','set','428',state.pockets[1][1],27)
            with self.assertRaisesRegex(ValueError,error):
                m.transition(state,raw,{m.digest('approval',raw)})

    def test_hard_exit_matrix(self):
        # Each of four transitions, including policy rotation, at five boundaries.
        for i, (raw, _, updated) in enumerate(ROWS):
            prior = GENESIS if i == 0 else ROWS[i-1][2]
            for boundary in ('before_begin','after_validate','after_event','after_head','after_commit'):
                with self.subTest(event=i+1,boundary=boundary):
                    path = Path(self.tmp.name) / f'{i}-{boundary}.db'
                    j.initialize(path)
                    state = GENESIS
                    for old, _, _ in ROWS[:i]:
                        state = j.append(path,old,floor(state))
                    proc = subprocess.run([sys.executable,str(Path(__file__).with_name('crash_worker.py')),
                                           str(path),str(i),boundary],timeout=10)
                    self.assertEqual(proc.returncode,73)
                    recovered = j.recover(path,floor(prior))
                    if boundary == 'after_commit':
                        self.assertEqual(recovered,updated)
                        with self.assertRaisesRegex(ValueError,'stale'):
                            j.append(path,raw,floor(prior))
                    else:
                        self.assertEqual(recovered,prior)
                        self.assertEqual(j.append(path,raw,floor(prior)),updated)
                    self.assertEqual(j.recover(path,floor(updated)),updated)

    def test_concurrent_duplicate(self):
        raw = ROWS[0][0]
        def writer(_):
            try:
                j.append(self.path,raw,floor(GENESIS))
                return 'accepted'
            except ValueError as e:
                self.assertIn('stale',str(e))
                return 'refused'
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertCountEqual(pool.map(writer,range(2)),['accepted','refused'])
        self.assertEqual(j.recover(self.path,floor(ROWS[0][2])),ROWS[0][2])

    def test_rollback_and_wrong_floor(self):
        old = self.advance(2)
        backup = Path(self.tmp.name) / 'old.db'
        backup.write_bytes(self.path.read_bytes())
        latest = j.append(self.path,ROWS[2][0],floor(old))
        self.assertEqual(j.recover(backup,floor(old)),old)
        for trusted in (floor(latest),(2,'0'*64),(3,None),(-1,'')):
            with self.subTest(trusted=trusted), self.assertRaises(ValueError):
                j.recover(backup,trusted)

    def test_tamper(self):
        self.advance(4)
        for sql in (
            "UPDATE events SET result='bad' WHERE seq=2",
            "UPDATE events SET raw=CAST('bad' AS BLOB) WHERE seq=2",
            "DELETE FROM events WHERE seq=2",
            "UPDATE head SET checkpoint='bad'",
            "DELETE FROM head",
            "DELETE FROM events WHERE seq=4",
        ):
            with self.subTest(sql=sql):
                path = Path(self.tmp.name) / 'tampered.db'
                path.write_bytes(self.path.read_bytes())
                with sqlite3.connect(path) as db:
                    db.execute(sql)
                with self.assertRaises(ValueError):
                    j.recover(path,floor(GENESIS))
        with self.assertRaises(FileExistsError):
            j.initialize(self.path)
        with self.assertRaises(sqlite3.Error):
            j.recover(self.path.with_name('missing.db'),floor(GENESIS))


if __name__ == '__main__':
    unittest.main()
