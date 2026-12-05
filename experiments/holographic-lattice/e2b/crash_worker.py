"""Test helper: exit without Python cleanup at a selected boundary."""
import os
import sys
from journal import append
from model import GENESIS, fixture

path, index, boundary = sys.argv[1:]
rows = fixture()
i = int(index)
prior = GENESIS if i == 0 else rows[i-1][2]


def interrupt(stage):
    if stage == boundary:
        os._exit(73)


append(path, rows[i][0], (prior.seq, prior.checkpoint()), fault=interrupt)
raise SystemExit('fault boundary did not fire')
