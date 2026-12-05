"""SQLite atomic journal and full replay; synthetic, single local database."""
from pathlib import Path
import sqlite3

from model import APPROVALS, GENESIS, MAX_EVENTS, transition


def connect(path):
    db = sqlite3.connect(Path(path).resolve().as_uri() + '?mode=rw',
                         uri=True, isolation_level=None, timeout=5)
    try:
        if db.execute('PRAGMA journal_mode').fetchone()[0] != 'delete':
            raise ValueError('unsupported journal mode')
        db.execute('PRAGMA synchronous=FULL')
        return db
    except BaseException:
        db.close()
        raise


def initialize(path):
    # Refuse to silently replace/reset an existing store.
    with open(path, 'xb'):
        pass
    db = connect(path)
    try:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE events(seq INTEGER PRIMARY KEY, raw BLOB NOT NULL, result TEXT NOT NULL)')
        db.execute('CREATE TABLE head(id INTEGER PRIMARY KEY CHECK(id=1), seq INTEGER NOT NULL, checkpoint TEXT NOT NULL)')
        db.execute('INSERT INTO head VALUES(1,0,?)', (GENESIS.checkpoint(),))
        db.commit()
    finally:
        db.close()


def replay(db, floor, approvals):
    """Caller holds a transaction. floor=(seq, digest) from outside this DB."""
    seq, checkpoint = floor
    if type(seq) is not int or not 0 <= seq <= MAX_EVENTS:
        raise ValueError('invalid trusted floor')
    state = GENESIS
    checkpoints = {0: state.checkpoint()}
    rows = db.execute('SELECT seq, raw, result FROM events ORDER BY seq LIMIT ?', (MAX_EVENTS+1,))
    for index, raw, result in rows:
        state = transition(state, raw, approvals)
        if index != state.seq or result != state.checkpoint():
            raise ValueError('journal mismatch')
        checkpoints[index] = result
    heads = db.execute('SELECT id, seq, checkpoint FROM head LIMIT 2').fetchall()
    if heads != [(1, state.seq, state.checkpoint())]:
        raise ValueError('head mismatch')
    if seq not in checkpoints or checkpoints[seq] != checkpoint:
        raise ValueError('trusted floor mismatch/rollback')
    return state


def recover(path, floor, approvals=APPROVALS):
    db = connect(path)
    try:
        db.execute('BEGIN')
        return replay(db, floor, approvals)
    finally:
        db.close()


def append(path, raw, floor, approvals=APPROVALS, fault=lambda stage: None):
    db = connect(path)
    try:
        fault('before_begin')
        db.execute('BEGIN IMMEDIATE')
        state = replay(db, floor, approvals)
        updated = transition(state, raw, approvals)
        fault('after_validate')
        db.execute('INSERT INTO events VALUES(?,?,?)',
                   (updated.seq, raw, updated.checkpoint()))
        fault('after_event')
        db.execute('UPDATE head SET seq=?, checkpoint=? WHERE id=1',
                   (updated.seq, updated.checkpoint()))
        fault('after_head')
        db.commit()
        fault('after_commit')
        return updated
    finally:
        db.close()
